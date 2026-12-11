import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@lens/ui/components/alert-dialog";
import { Button, ButtonPrimitive } from "@lens/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@lens/ui/components/dialog";
import { Field, FieldGroup, FieldLabel } from "@lens/ui/components/field";
import { Form } from "@lens/ui/components/form";
import { Input } from "@lens/ui/components/input";
import { SelectField } from "@lens/ui/components/select";
import { Copy, LayersThree as Layers3, UserPlus as MailPlus, Plus } from "@mynaui/icons-react";
import { EmptyState } from "../../../components/empty-state";
import { ErrorAlert } from "../../../components/error-alert";
import { Page } from "../../../components/page";
import type { ProjectManagementState } from "../hooks/use-project-management";
import { notify } from "../utils";
import { MembersPanel } from "./members-panel";
import { ProjectTraceCard } from "./project-trace-card";

export function ProjectsView({
  state,
  section,
}: {
  state: ProjectManagementState;
  section: "projects" | "members";
}) {
  const {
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
  } = state;
  const invitationUrl = (invitationId: string) =>
    new URL(`/accept-invitation/${invitationId}`, window.location.origin).toString();
  const copyInvitation = async (invitationId: string) => {
    try {
      await navigator.clipboard.writeText(invitationUrl(invitationId));
      notify("Invitation link copied");
    } catch {
      notify("Could not copy invitation link", "error");
    }
  };

  const renderAction = () => {
    if (section === "projects") {
      let totalTraces = 0;
      let totalCost = 0;
      let loadedCount = 0;

      for (const item of projects) {
        const entry = projectMetrics[item.id];
        const snapshot = entry?.data;

        if (snapshot !== undefined) {
          loadedCount += 1;

          if (!entry?.isFallback) {
            totalTraces += snapshot.current.traces;
            totalCost += snapshot.current.totalCost;
          }
        }
      }

      if (projects.length === 0) return null;

      return (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-logo text-xs tabular-nums text-muted-foreground">
          <span>
            {projects.length} {projects.length === 1 ? "project" : "projects"}
          </span>
          {loadedCount > 0 ? (
            <>
              <span aria-hidden="true" className="text-border-strong">
                /
              </span>
              <span>{totalTraces.toLocaleString()} traces · 24h</span>
              <span aria-hidden="true" className="text-border-strong">
                /
              </span>
              <span>${totalCost.toFixed(2)}</span>
            </>
          ) : null}
        </div>
      );
    }

    if (!directory.data?.canManage) return null;

    return (
      <Button size="sm" onClick={() => setInviteMemberOpen(true)}>
        <MailPlus /> Invite member
      </Button>
    );
  };

  const renderProjectsList = () => {
    if (projects.length === 0 && !directory.data?.canManage) {
      return (
        <EmptyState
          icon={<Layers3 />}
          title="No projects yet"
          text="Create your first telemetry project."
        />
      );
    }

    return (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {projects.map((item) => (
          <ProjectTraceCard key={item.id} project={item} metrics={projectMetrics[item.id]} />
        ))}
        {directory.data?.canManage ? (
          <ButtonPrimitive
            type="button"
            onClick={() => setCreateProjectOpen(true)}
            className="group flex min-h-[214px] w-full cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border/80 bg-transparent p-6 text-center transition-all duration-200 outline-hidden hover:border-border-strong hover:bg-card/50 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex size-10 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors duration-200 group-hover:border-border-strong group-hover:text-foreground">
              <Plus className="size-4" />
            </span>
            <span className="grid gap-0.5">
              <span className="text-sm font-medium text-foreground">New project</span>
              <span className="text-xs text-muted-foreground">
                Create a telemetry project &amp; ingestion key
              </span>
            </span>
          </ButtonPrimitive>
        ) : null}
      </div>
    );
  };

  return (
    <Page
      action={renderAction()}
      className={section === "members" ? "mx-auto max-w-5xl" : undefined}
      title={section === "projects" ? "Projects" : "Members"}
      description={
        section === "projects"
          ? "Live 24-hour trace activity across your workspace"
          : "Manage workspace roles, access, and pending invitations"
      }
    >
      {managementError ? <ErrorAlert error={managementError} /> : null}
      {section === "projects" ? (
        renderProjectsList()
      ) : (
        <MembersPanel
          directory={directory.data}
          isLoading={directory.isLoading}
          isError={directory.isError}
          isUpdatingRole={updateRole.isPending}
          isCancelingInvitation={cancelInvitation.isPending}
          onUpdateRole={(input) => updateRole.mutate(input)}
          onRemoveMember={(memberId) => setRemoveMemberId(memberId)}
          onCopyInvitation={(invitationId) => void copyInvitation(invitationId)}
          onCancelInvitation={(invitationId) => cancelInvitation.mutate(invitationId)}
        />
      )}

      <Dialog
        open={createProjectOpen}
        onOpenChange={(open) => {
          setCreateProjectOpen(open);

          if (!open) createProject.reset();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create project</DialogTitle>
            <DialogDescription>
              Create an isolated destination for telemetry, settings, and ingestion keys.
            </DialogDescription>
          </DialogHeader>
          {createProject.error ? <ErrorAlert error={createProject.error} /> : null}
          <Form
            id="create-project-form"
            onSubmit={(event) => {
              event.preventDefault();
              createProject.mutate();
            }}
          >
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="project-name">Name</FieldLabel>
                <Input
                  id="project-name"
                  required
                  autoFocus
                  placeholder="Production agents"
                  value={projectName}
                  onChange={(event) => setProjectName(event.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="project-slug">Slug</FieldLabel>
                <Input
                  id="project-slug"
                  required
                  placeholder="production-agents"
                  value={projectSlug}
                  onChange={(event) => setProjectSlug(event.target.value)}
                />
              </Field>
            </FieldGroup>
          </Form>
          <DialogFooter showCloseButton>
            <Button form="create-project-form" type="submit" disabled={createProject.isPending}>
              <Plus /> Create project
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={inviteMemberOpen}
        onOpenChange={(open) => {
          setInviteMemberOpen(open);

          if (!open) inviteMember.reset();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add member</DialogTitle>
            <DialogDescription>
              Create a private invitation link to share with the new member.
            </DialogDescription>
          </DialogHeader>
          {inviteMember.error ? <ErrorAlert error={inviteMember.error} /> : null}
          {inviteMember.data ? (
            <Field>
              <FieldLabel htmlFor="invitation-link">Invitation link</FieldLabel>
              <div className="flex gap-2">
                <Input id="invitation-link" readOnly value={invitationUrl(inviteMember.data.id)} />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void copyInvitation(inviteMember.data.id)}
                >
                  <Copy /> Copy
                </Button>
              </div>
            </Field>
          ) : (
            <Form
              id="invite-member-form"
              onSubmit={(event) => {
                event.preventDefault();
                inviteMember.mutate();
              }}
            >
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="invite-email">Email</FieldLabel>
                  <Input
                    id="invite-email"
                    required
                    autoFocus
                    type="email"
                    placeholder="teammate@company.com"
                    value={inviteEmail}
                    onChange={(event) => setInviteEmail(event.target.value)}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="invite-role">Role</FieldLabel>
                  <SelectField
                    id="invite-role"
                    value={inviteRole}
                    onValueChange={(value) => setInviteRole(value as "admin" | "member")}
                    className="w-full"
                    options={[
                      { value: "member", label: "Member" },
                      { value: "admin", label: "Admin" },
                    ]}
                  />
                </Field>
              </FieldGroup>
            </Form>
          )}
          <DialogFooter showCloseButton>
            {inviteMember.data ? null : (
              <Button form="invite-member-form" type="submit" disabled={inviteMember.isPending}>
                <MailPlus /> Create invitation
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={removeMemberId !== null}
        onOpenChange={(open) => {
          if (!open) setRemoveMemberId(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this member?</AlertDialogTitle>
            <AlertDialogDescription>
              They will immediately lose access to every project in Anvia Lens.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={removeMember.isPending}
              onClick={() => {
                if (removeMemberId) removeMember.mutate(removeMemberId);
              }}
            >
              Remove member
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Page>
  );
}
