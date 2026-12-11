import { ButtonPrimitive } from "@lens/ui/components/button";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProjectContext } from "../../projects/hooks/use-project";
import type { ProjectWithRole } from "../../projects/types";
import { validateTracesSearch } from "../utils";
import { useTraces } from "./use-traces";

const project: ProjectWithRole = {
  id: "project-1",
  teamId: "team-1",
  name: "Project",
  slug: "project",
  state: "active",
  settings: { retentionDays: 30 },
  createdAt: "2026-08-05T00:00:00.000Z",
  updatedAt: "2026-08-05T00:00:00.000Z",
  role: "owner",
};

let client: QueryClient;

beforeEach(() => {
  window.localStorage.clear();
  vi.spyOn(globalThis, "fetch").mockImplementation(
    async () =>
      new Response(JSON.stringify({ items: [], total: 0 }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
  );
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

afterEach(() => {
  cleanup();
  client.clear();
  vi.restoreAllMocks();
});

function Probe() {
  const state = useTraces();
  return (
    <ButtonPrimitive type="button" onClick={() => state.setRefreshInterval("30s")}>
      {state.refreshInterval}
    </ButtonPrimitive>
  );
}

async function mount() {
  const root = createRootRoute({ component: Outlet });
  const tracesRoute = createRoute({
    getParentRoute: () => root,
    path: "/$projectId/traces",
    validateSearch: validateTracesSearch,
    component: Probe,
  });
  const router = createRouter({
    routeTree: root.addChildren([tracesRoute]),
    history: createMemoryHistory({ initialEntries: ["/project-1/traces?range=24h"] }),
  });
  await router.load();
  return render(
    <QueryClientProvider client={client}>
      <ProjectContext.Provider value={{ project, projects: [project] }}>
        <RouterProvider router={router} />
      </ProjectContext.Provider>
    </QueryClientProvider>,
  );
}

describe("refresh interval preference", () => {
  it("keeps the chosen cadence for the page after a remount", async () => {
    const first = await mount();
    expect(screen.getByRole("button").textContent).toBe("5s");

    act(() => screen.getByRole("button").click());
    expect(screen.getByRole("button").textContent).toBe("30s");
    first.unmount();

    await mount();

    expect(screen.getByRole("button").textContent).toBe("30s");
  });

  it("is scoped per page so one slow list does not slow the others", async () => {
    window.localStorage.setItem("lens:ui:refresh-interval:traces", JSON.stringify("Off"));
    await mount();
    expect(screen.getByRole("button").textContent).toBe("Off");
    expect(window.localStorage.getItem("lens:ui:refresh-interval:runs")).toBeNull();
  });

  it("falls back to the default when the stored value is not a known interval", async () => {
    window.localStorage.setItem("lens:ui:refresh-interval:traces", JSON.stringify("forever"));
    await mount();
    expect(screen.getByRole("button").textContent).toBe("5s");
  });
});
