import type { CreatedMcpToken } from "@lens/contracts";
import { toast } from "@lens/ui/components/toast";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProjectContext } from "../../projects/hooks/use-project";
import type { ProjectWithRole } from "../../projects/types";
import { useMcpAccess } from "./use-mcp-access";

const project: ProjectWithRole = {
  id: "10000000-0000-4000-8000-000000000001",
  teamId: "anvia-lens",
  name: "Alpha",
  slug: "alpha",
  state: "active",
  settings: { retentionDays: 30 },
  createdAt: "2026-08-06T00:00:00.000Z",
  updatedAt: "2026-08-06T00:00:00.000Z",
  role: "owner",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("useMcpAccess", () => {
  it("creates workspace tokens and resets raw payload access", async () => {
    const created: CreatedMcpToken = {
      id: "20000000-0000-4000-8000-000000000001",
      organizationId: "org-1",
      name: "AI assistant",
      tokenPrefix: "mcp-lens-prefix",
      token: `mcp-lens-${"a".repeat(43)}`,
      allowRawPayloads: true,
      createdAt: "2026-08-25T00:00:00.000Z",
      expiresAt: null,
      lastUsedAt: null,
      revokedAt: null,
    };
    const toastSpy = vi.spyOn(toast, "add").mockImplementation(() => "");
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
      if (init?.method === "POST") return jsonResponse(created, 201);

      return jsonResponse({ items: [] });
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>
        <ProjectContext.Provider value={{ project, projects: [project] }}>
          {children}
        </ProjectContext.Provider>
      </QueryClientProvider>
    );
    const { result } = renderHook(() => useMcpAccess(), { wrapper });

    act(() => result.current.setAllowRawPayloads(true));
    await waitFor(() => expect(result.current.allowRawPayloads).toBe(true));
    await act(() => result.current.createMcpToken.mutateAsync());

    const createCall = fetchSpy.mock.calls.find(([, options]) => options?.method === "POST");
    expect(createCall?.[0]).toBe("/api/v1/mcp-tokens");
    expect(JSON.parse(String(createCall?.[1]?.body))).toMatchObject({ allowRawPayloads: true });
    expect(result.current.allowRawPayloads).toBe(false);
    expect(result.current.newMcpToken).toMatchObject({ token: created.token });
    expect(toastSpy).toHaveBeenCalledWith({
      title: "MCP token created",
      type: "success",
      priority: "low",
    });

    const listCall = fetchSpy.mock.calls.find(
      ([path, options]) => path === "/api/v1/mcp-tokens" && options?.method === undefined,
    );
    expect(listCall).toBeDefined();
  });

  it("revokes tokens through the workspace endpoint", async () => {
    const toastSpy = vi.spyOn(toast, "add").mockImplementation(() => "");
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
      if (init?.method === "DELETE") return new Response(null, { status: 204 });

      return jsonResponse({ items: [] });
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>
        <ProjectContext.Provider value={{ project, projects: [project] }}>
          {children}
        </ProjectContext.Provider>
      </QueryClientProvider>
    );
    const { result } = renderHook(() => useMcpAccess(), { wrapper });

    await act(() =>
      result.current.revokeMcpToken.mutateAsync("20000000-0000-4000-8000-000000000001"),
    );

    const revokeCall = fetchSpy.mock.calls.find(([, options]) => options?.method === "DELETE");
    expect(revokeCall?.[0]).toBe("/api/v1/mcp-tokens/20000000-0000-4000-8000-000000000001");
    expect(toastSpy).toHaveBeenCalledWith({
      title: "MCP token revoked",
      type: "success",
      priority: "low",
    });
  });
});
