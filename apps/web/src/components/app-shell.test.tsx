import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProjectWithRole } from "../modules/projects/types";
import { renderWithRouter } from "../testing/render-with-router";
import { AuthenticatedApp } from "./app-shell";
import { ThemeProvider } from "./theme-provider";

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

const secondProject: ProjectWithRole = {
  id: "project-beta",
  teamId: "anvia-lens",
  name: "Beta",
  slug: "beta",
  state: "active",
  settings: { retentionDays: 30 },
  createdAt: "2026-08-06T00:00:00.000Z",
  updatedAt: "2026-08-06T00:00:00.000Z",
  role: "owner",
};

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

function renderShell(pathname: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY } },
  });
  queryClient.setQueryData(["projects"], { items: [project, secondProject] });
  queryClient.setQueryData(["alert-active-count", project.id], { count: 0 });
  return renderWithRouter(
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthenticatedApp user={{ name: "Alex", email: "alex@example.com" }} />
      </QueryClientProvider>
    </ThemeProvider>,
    {
      initialEntry: pathname,
      routeContent: () => <div>Route content</div>,
    },
  );
}

beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockReturnValue({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }),
  );
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const url = String(input);

    if (url.endsWith("/api/v1/projects")) return jsonResponse({ items: [project, secondProject] });

    if (url.endsWith("/alerts/active-count")) return jsonResponse({ count: 0 });

    return jsonResponse({});
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("AuthenticatedApp shell", () => {
  it("renders a single sidebar with a project selector on top instead of a separate project rail", async () => {
    await renderShell("/project-alpha");

    expect(screen.queryByRole("complementary", { name: "Projects" })).toBeNull();
    expect(screen.getByText("Observability").closest('[data-slot="sidebar"]')).not.toBeNull();

    const selector = screen.getByRole("button", { name: "Select project" });
    expect(selector.textContent).toContain("Alpha");

    fireEvent.click(selector);
    expect(await screen.findByRole("menuitem", { name: /Beta/i })).toBeTruthy();
    expect(screen.getByText("Route content")).toBeTruthy();
  });

  it("renders the workspace sidebar with the project selector on workspace pages", async () => {
    await renderShell("/");

    expect(screen.queryByRole("complementary", { name: "Projects" })).toBeNull();
    expect(screen.getByRole("button", { name: "Select project" }).textContent).toContain(
      "All projects",
    );
    expect(screen.getByRole("link", { name: "Members" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Cost Settings" })).toBeTruthy();
    expect(screen.queryByText("Observability")).toBeNull();
    expect(screen.getByRole("button", { name: /theme\. Switch to .* theme/i })).toBeTruthy();
  });

  it.each(["/members", "/cost-settings", "/system", "/mcp"])(
    "keeps workspace navigation on %s",
    async (pathname) => {
      await renderShell(pathname);

      expect(screen.queryByRole("complementary", { name: "Projects" })).toBeNull();
      expect(screen.getByRole("button", { name: "Select project" })).toBeTruthy();
      expect(screen.getByRole("link", { name: "Members" })).toBeTruthy();
      expect(screen.getByRole("link", { name: "Cost Settings" })).toBeTruthy();
      expect(screen.getByRole("button", { name: /theme\. Switch to .* theme/i })).toBeTruthy();
    },
  );
});
