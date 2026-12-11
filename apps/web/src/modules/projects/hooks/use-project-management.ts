import type { Metrics, MetricsRangePreset, Project } from "@lens/contracts";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { api } from "../../../lib/api";
import { suggestOverviewRange } from "../../observability/utils/overview-range";
import type { MemberDirectory, MemberInvitation } from "../types";
import { notify, slugify } from "../utils";
import { useProject } from "./use-project";

export function useProjectManagement(options: { includeMetrics?: boolean } = {}) {
  const { includeMetrics = true } = options;
  const { projects } = useProject();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const directory = useQuery({
    queryKey: ["members"],
    queryFn: ({ signal }) => api<MemberDirectory>("/api/v1/members", { signal }),
  });
  const metricsTargets = includeMetrics ? projects : [];
  const metricsQueries = useQueries({
    queries: metricsTargets.map((item) => ({
      queryKey: ["metrics", item.id, "24h"],
      queryFn: ({ signal }) =>
        api<Metrics>(`/api/v1/projects/${item.id}/metrics?range=24h`, { signal }),
      staleTime: 30_000,
    })),
  });
  const fallbackTargets: Array<{ projectId: string; range: MetricsRangePreset }> = [];

  for (const [index, item] of metricsTargets.entries()) {
    const primary = metricsQueries[index]?.data;

    if (!primary || primary.current.traces > 0) continue;

    const range = suggestOverviewRange("24h", primary.lastEventAt);

    if (range !== null) {
      fallbackTargets.push({ projectId: item.id, range });
    }
  }

  const fallbackQueries = useQueries({
    queries: fallbackTargets.map((target) => ({
      queryKey: ["metrics", target.projectId, target.range],
      queryFn: ({ signal }) =>
        api<Metrics>(`/api/v1/projects/${target.projectId}/metrics?range=${target.range}`, {
          signal,
        }),
      staleTime: 30_000,
    })),
  });
  const fallbackByProject = new Map(
    fallbackTargets.map((target, index) => [
      target.projectId,
      { range: target.range, query: fallbackQueries[index] },
    ]),
  );
  const projectMetrics = Object.fromEntries(
    metricsTargets.map((item, index) => {
      const primaryQuery = metricsQueries[index];
      const fallbackEntry = fallbackByProject.get(item.id);
      const fallbackQuery = fallbackEntry?.query;
      const useFallback = fallbackEntry !== undefined && fallbackQuery?.data !== undefined;
      return [
        item.id,
        {
          data: useFallback ? fallbackQuery.data : primaryQuery?.data,
          range: useFallback ? fallbackEntry.range : ("24h" as MetricsRangePreset),
          isFallback: useFallback,
          isLoading:
            (primaryQuery?.isLoading ?? false) ||
            (fallbackEntry !== undefined && (fallbackQuery?.isLoading ?? false)),
          isError:
            (primaryQuery?.isError ?? false) ||
            (fallbackEntry !== undefined && (fallbackQuery?.isError ?? false)),
        },
      ];
    }),
  );
  const [projectName, setProjectNameState] = useState("");
  const [projectSlug, setProjectSlug] = useState("");
  const [createProjectOpen, setCreateProjectOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"admin" | "member">("member");
  const [inviteMemberOpen, setInviteMemberOpen] = useState(false);
  const [removeMemberId, setRemoveMemberId] = useState<string | null>(null);

  const setProjectName = (value: string) => {
    setProjectNameState(value);
    setProjectSlug(slugify(value));
  };
  const invalidateDirectory = () => queryClient.invalidateQueries({ queryKey: ["members"] });
  const createProject = useMutation({
    mutationFn: () =>
      api<Project>("/api/v1/projects", {
        method: "POST",
        body: JSON.stringify({ name: projectName, slug: projectSlug }),
      }),
    onSuccess: async (created) => {
      setProjectNameState("");
      setProjectSlug("");
      setCreateProjectOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["projects"] });
      await navigate({
        to: "/$projectId",
        params: { projectId: created.id },
        search: { range: "24h" },
      });
      notify("Project created");
    },
  });
  const inviteMember = useMutation({
    mutationFn: () =>
      api<MemberInvitation>("/api/auth/organization/invite-member", {
        method: "POST",
        body: JSON.stringify({
          organizationId: directory.data?.organizationId,
          email: inviteEmail,
          role: inviteRole,
        }),
      }),
    onSuccess: async () => {
      setInviteEmail("");
      await invalidateDirectory();
      notify("Invitation created");
    },
  });
  const updateRole = useMutation({
    mutationFn: (input: { memberId: string; role: "admin" | "member" }) =>
      api<{ id: string; role: string }>(`/api/v1/members/${input.memberId}`, {
        method: "PATCH",
        body: JSON.stringify({ role: input.role }),
      }),
    onSuccess: async () => {
      await invalidateDirectory();
      notify("Member role updated");
    },
  });
  const removeMember = useMutation({
    mutationFn: (memberId: string) =>
      api<void>(`/api/v1/members/${memberId}`, { method: "DELETE" }),
    onSuccess: async () => {
      setRemoveMemberId(null);
      await invalidateDirectory();
      notify("Member removed");
    },
  });
  const cancelInvitation = useMutation({
    mutationFn: (invitationId: string) =>
      api<unknown>("/api/auth/organization/cancel-invitation", {
        method: "POST",
        body: JSON.stringify({ invitationId }),
      }),
    onSuccess: async () => {
      await invalidateDirectory();
      notify("Invitation canceled", "info");
    },
  });
  const managementError =
    directory.error ?? updateRole.error ?? removeMember.error ?? cancelInvitation.error;

  return {
    cancelInvitation,
    createProject,
    createProjectOpen,
    directory,
    inviteEmail,
    inviteMember,
    inviteMemberOpen,
    inviteRole,
    managementError,
    projectMetrics,
    projectName,
    projectSlug,
    projects,
    removeMember,
    removeMemberId,
    setCreateProjectOpen,
    setInviteEmail,
    setInviteMemberOpen,
    setInviteRole,
    setProjectName,
    setProjectSlug,
    setRemoveMemberId,
    updateRole,
  };
}

export type ProjectManagementState = ReturnType<typeof useProjectManagement>;
