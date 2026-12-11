import { SidebarProvider } from "@lens/ui/components/sidebar";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProjectContext } from "../modules/projects/hooks/use-project";
import type { ProjectWithRole } from "../modules/projects/types";
import { renderWithRouter } from "../testing/render-with-router";
import { AppSidebar } from "./app-sidebar";
import { githubPromoStorageKey } from "./github-star-banner";

const project: ProjectWithRole = {
  id: "project-alpha",
  teamId: "anvia-lens",
  name: "Alpha",
  slug: "alpha",
  state: "active",
  settings: { retentionDays: 30 },
  createdAt: "2026-08-06T00:00:00.000Z",
  updatedAt: "2026-08-06T00:00:00.000Z",
  role: "owner",
};

function renderSidebar(alertCounts = { count: 0, openCount: 0, acknowledgedCount: 0 }) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY } },
  });
  queryClient.setQueryData(["alert-active-count", project.id], alertCounts);
  return renderWithRouter(
    <QueryClientProvider client={queryClient}>
      <SidebarProvider>
        <ProjectContext.Provider value={{ project, projects: [project] }}>
          <AppSidebar user={{ name: "Ada", email: "ada@example.com" }} />
        </ProjectContext.Provider>
      </SidebarProvider>
    </QueryClientProvider>,
    { initialEntry: "/project-alpha/prompts" },
  );
}

beforeEach(() => {
  window.localStorage.removeItem(githubPromoStorageKey);
  vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(JSON.stringify({ count: 0 }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("AppSidebar prompt management navigation", () => {
  it("places prompts in its own section outside evaluations", async () => {
    await renderSidebar();

    const observabilityGroup = screen
      .getByText("Observability")
      .closest('[data-slot="sidebar-group"]');
    const promptGroup = screen
      .getByText("Prompt Management")
      .closest('[data-slot="sidebar-group"]');
    const evaluationGroup = screen.getByText("Evaluations").closest('[data-slot="sidebar-group"]');

    expect(observabilityGroup).not.toBeNull();
    expect(promptGroup).not.toBeNull();
    expect(evaluationGroup).not.toBeNull();
    expect(within(observabilityGroup as HTMLElement).getByText("Insights")).toBeTruthy();
    expect(screen.getByText("Insights").closest("a")?.getAttribute("href")).toBe(
      "/project-alpha/insights",
    );
    expect(within(observabilityGroup as HTMLElement).getByText("Traces")).toBeTruthy();
    expect(within(observabilityGroup as HTMLElement).getByText("Runs")).toBeTruthy();
    expect(within(observabilityGroup as HTMLElement).getByText("Threads")).toBeTruthy();
    expect(screen.getByText("Runs").closest("a")?.getAttribute("href")).toBe("/project-alpha/runs");
    expect(screen.getByText("Threads").closest("a")?.getAttribute("href")).toBe(
      "/project-alpha/threads",
    );
    expect(within(evaluationGroup as HTMLElement).getByText("Experiments")).toBeTruthy();
    expect(within(evaluationGroup as HTMLElement).queryByText("Runs")).toBeNull();
    expect(within(promptGroup as HTMLElement).getByText("Prompts")).toBeTruthy();
    expect(within(evaluationGroup as HTMLElement).queryByText("Prompts")).toBeNull();
    expect(screen.getByText("Prompts").closest("a")?.getAttribute("href")).toBe(
      "/project-alpha/prompts",
    );
  });

  it("lets the user dismiss the GitHub star promo and remembers the dismissal", async () => {
    const { unmount } = await renderSidebar();

    expect(screen.getByText("Enjoying Anvia Lens?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Dismiss GitHub star prompt" }));
    expect(screen.queryByText("Enjoying Anvia Lens?")).toBeNull();
    expect(window.localStorage.getItem(githubPromoStorageKey)).toBe("true");

    unmount();
    await renderSidebar();
    expect(screen.queryByText("Enjoying Anvia Lens?")).toBeNull();
  });

  it("distinguishes open alerts from all-acknowledged alerts in the sidebar badge", async () => {
    const { unmount } = await renderSidebar({ count: 2, openCount: 2, acknowledgedCount: 0 });
    expect(screen.getByText("open alerts", { exact: false })).toBeTruthy();
    expect(screen.getByText("2").className).toContain("bg-destructive");
    unmount();

    await renderSidebar({ count: 1, openCount: 0, acknowledgedCount: 1 });
    expect(screen.getByText("acknowledged alerts", { exact: false })).toBeTruthy();
    expect(screen.getByText("1").className).toContain("bg-secondary");
  });
});
