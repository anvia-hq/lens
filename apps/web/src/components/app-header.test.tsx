import { SidebarProvider } from "@lens/ui/components/sidebar";
import { cleanup, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ThemeContext } from "../hooks/use-theme";
import { ProjectContext } from "../modules/projects/hooks/use-project";
import type { ProjectWithRole } from "../modules/projects/types";
import { renderWithRouter } from "../testing/render-with-router";
import { AppHeader } from "./app-header";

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

afterEach(cleanup);

function renderHeader(pathname: string) {
  return renderWithRouter(
    <ThemeContext.Provider value={{ theme: "system", setTheme: vi.fn() }}>
      <SidebarProvider>
        <ProjectContext.Provider value={{ project, projects: [project] }}>
          <AppHeader />
        </ProjectContext.Provider>
      </SidebarProvider>
    </ThemeContext.Provider>,
    { initialEntry: pathname },
  );
}

describe("AppHeader evaluation breadcrumbs", () => {
  it.each([
    ["runs", "Experiments"],
    ["datasets", "Datasets"],
    ["results", "Results"],
    ["compare", "Compare"],
    ["gates", "Quality gates"],
  ])("identifies the %s evaluation page", async (route, label) => {
    await renderHeader(`/project-alpha/evaluations/${route}`);

    expect(screen.getByText(label)).toBeTruthy();
    expect(screen.queryByText("Evaluations")).toBeNull();
  });

  it("shows the evaluation hierarchy for a run detail", async () => {
    await renderHeader("/project-alpha/evaluations/runs/run-123456789");

    expect(screen.getByText("Experiments").closest("a")?.getAttribute("href")).toBe(
      "/project-alpha/evaluations/runs",
    );
    expect(screen.getByText("run-12…6789")).toBeTruthy();
  });

  it("links dataset detail breadcrumbs back to Datasets and shows the dataset identifier", async () => {
    const managed = await renderHeader(
      "/project-alpha/evaluations/datasets/managed/dataset-123456789",
    );

    expect(screen.getByText("Datasets").closest("a")?.getAttribute("href")).toBe(
      "/project-alpha/evaluations/datasets?tab=managed&page=1",
    );
    expect(screen.getByText("datase…6789")).toBeTruthy();
    managed.unmount();

    await renderHeader("/project-alpha/evaluations/datasets/observed/support-eval");

    expect(screen.getByText("Datasets").closest("a")?.getAttribute("href")).toBe(
      "/project-alpha/evaluations/datasets?tab=observed&page=1",
    );
    expect(screen.getByText("support-eval")).toBeTruthy();
  });
});

describe("AppHeader prompt management breadcrumbs", () => {
  it("identifies prompts as a top-level product capability", async () => {
    await renderHeader("/project-alpha/prompts");

    expect(screen.getByText("Prompt Management")).toBeTruthy();
    expect(screen.queryByText("Evaluations")).toBeNull();
  });
});

describe("AppHeader observability breadcrumbs", () => {
  it("identifies Runs and Threads top-level pages and thread detail links", async () => {
    const runsView = await renderHeader("/project-alpha/runs");
    expect(screen.getByText("Runs")).toBeTruthy();
    runsView.unmount();

    await renderHeader("/project-alpha/threads/thread-42");
    expect(screen.getByText("Threads").closest("a")?.getAttribute("href")).toBe(
      "/project-alpha/threads",
    );
    expect(screen.getByText("thread-42")).toBeTruthy();
  });
});
