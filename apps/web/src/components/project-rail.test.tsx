import { TooltipProvider } from "@lens/ui/components/tooltip";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ProjectContext } from "../modules/projects/hooks/use-project";
import type { ProjectWithRole } from "../modules/projects/types";
import { renderWithRouter } from "../testing/render-with-router";
import { ProjectRail } from "./project-rail";

afterEach(cleanup);

const projects: ProjectWithRole[] = [
  {
    id: "project-alpha",
    teamId: "anvia-lens",
    name: "Alpha",
    slug: "alpha",
    state: "active",
    settings: { retentionDays: 30 },
    createdAt: "2026-08-06T00:00:00.000Z",
    updatedAt: "2026-08-06T00:00:00.000Z",
    role: "owner",
  },
  {
    id: "project-beta",
    teamId: "anvia-lens",
    name: "Beta",
    slug: "beta",
    state: "active",
    settings: { retentionDays: 30 },
    createdAt: "2026-08-06T00:00:00.000Z",
    updatedAt: "2026-08-06T00:00:00.000Z",
    role: "owner",
  },
];

function renderRail(logoOnly = false) {
  return renderWithRouter(
    <TooltipProvider>
      <ProjectContext.Provider value={{ project: projects[0] as ProjectWithRole, projects }}>
        <ProjectRail logoOnly={logoOnly} />
      </ProjectContext.Provider>
    </TooltipProvider>,
    { initialEntry: "/project-alpha" },
  );
}

describe("ProjectRail", () => {
  it("renders accessible project links and marks the active project", async () => {
    await renderRail();

    const alpha = screen.getByRole("link", { name: "Switch to Alpha" });
    const beta = screen.getByRole("link", { name: "Switch to Beta" });

    expect(alpha.getAttribute("href")).toBe("/project-alpha");
    expect(beta.getAttribute("href")).toBe("/project-beta");
    expect(alpha.getAttribute("aria-current")).toBe("page");
    expect(beta.hasAttribute("aria-current")).toBe(false);
    expect(screen.getByText("A")).toBeTruthy();
    expect(screen.getByText("B")).toBeTruthy();
  });

  it("keeps long project lists in an independently scrollable navigation area", async () => {
    const { container } = await renderRail();

    expect(container.querySelector("nav")?.classList.contains("overflow-y-auto")).toBe(true);
  });

  it("can render only the logo for workspace pages", async () => {
    await renderRail(true);

    expect(screen.getByRole("link", { name: "Projects" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Switch to Alpha" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Switch to Beta" })).toBeNull();
  });

  it("shows the full project name in a tooltip", async () => {
    await renderRail();

    fireEvent.mouseEnter(screen.getByRole("link", { name: "Switch to Beta" }));
    expect(await screen.findByText("Beta")).toBeTruthy();
  });
});
