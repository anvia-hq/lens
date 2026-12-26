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
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";
import { ProjectContext } from "../../projects/hooks/use-project";
import type { ProjectWithRole } from "../../projects/types";
import {
  validateEvaluationResultsSearch,
  validateEvaluationRunsSearch,
  validateRunsSearch,
  validateSessionsSearch,
  validateTracesSearch,
  validateUsersSearch,
} from "../utils";
import { useEvaluationRuns } from "./use-evaluation-runs";
import { useEvaluations } from "./use-evaluations";
import { useRuns } from "./use-runs";
import { useSessions } from "./use-sessions";
import { useTraces } from "./use-traces";
import { useUsers } from "./use-users";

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

const initialTime = Date.parse("2026-10-06T12:00:00Z");
const activityTime = initialTime + 2_000;
const cases = [
  {
    name: "runs",
    validate: validateRunsSearch,
    useState: () => {
      const state = useRuns();
      return { ...state, list: state.runs };
    },
  },
  {
    name: "traces",
    validate: validateTracesSearch,
    useState: () => {
      const state = useTraces();
      return { ...state, list: state.traces };
    },
  },
  {
    name: "sessions",
    validate: validateSessionsSearch,
    useState: () => {
      const state = useSessions();
      return { ...state, list: state.sessions };
    },
  },
  {
    name: "evaluation-runs",
    validate: validateEvaluationRunsSearch,
    useState: () => {
      const state = useEvaluationRuns();
      return { ...state, list: state.runs };
    },
  },
  {
    name: "evaluations",
    validate: validateEvaluationResultsSearch,
    useState: () => {
      const state = useEvaluations();
      return { ...state, list: state.evaluations };
    },
  },
  {
    name: "users",
    validate: validateUsersSearch,
    useState: () => {
      const state = useUsers();
      return { ...state, list: state.users };
    },
  },
];
let client: QueryClient;
let fetchSpy: MockInstance<typeof fetch>;

function requestPath(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;

  if (input instanceof URL) return input.href;

  return input.url;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(initialTime);
  fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const url = new URL(requestPath(input), "http://localhost");
    const to = url.searchParams.get("to");
    const total = to === null || Date.parse(to) >= activityTime ? 1 : 0;
    return new Response(JSON.stringify({ items: [], total }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  });
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

afterEach(() => {
  cleanup();
  client.clear();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

async function advance(milliseconds: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(milliseconds);
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1);
  });
}

function requests(name: string) {
  return fetchSpy.mock.calls.flatMap(([input]) => {
    const url = new URL(requestPath(input), "http://localhost");
    return url.pathname.endsWith(`/${name}`) || url.pathname.endsWith(`/${name}/facets`)
      ? [url]
      : [];
  });
}

async function mountRoute<TSearch extends Record<string, unknown>>(options: {
  validate: (input: Record<string, unknown>) => TSearch;
  initialSearch: TSearch;
  Component: () => ReactNode;
}) {
  const root = createRootRoute({ component: Outlet });
  const indexRoute = createRoute({
    getParentRoute: () => root,
    path: "/",
    validateSearch: options.validate,
    component: options.Component,
  });
  const router = createRouter({
    routeTree: root.addChildren([indexRoute]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await router.navigate({ to: "/", search: options.initialSearch as never });
  const navigateSpy = vi.spyOn(router, "navigate");
  render(
    <QueryClientProvider client={client}>
      <ProjectContext.Provider value={{ project, projects: [project] }}>
        <RouterProvider router={router} />
      </ProjectContext.Provider>
    </QueryClientProvider>,
  );
  return {
    router,
    navigateSpy,
    pushSearch: async (nextSearch: TSearch) => {
      const location = router.buildLocation({ to: "/", search: nextSearch as never });
      await act(async () => {
        router.history.push(location.href);
        await router.load();
      });
    },
  };
}

describe("rolling list refresh", () => {
  it.each(cases)(
    "advances $name bounds and displayed activity without changing keys or filters",
    async (entry) => {
      function View() {
        const { list } = entry.useState();
        return <output>{list.data?.total ?? "loading"}</output>;
      }
      const { navigateSpy } = await mountRoute({
        validate: entry.validate,
        initialSearch: entry.validate({ range: "24h", page: 3, search: "service" }),
        Component: View,
      });
      await advance(1);
      expect(screen.getByRole("status").textContent).toBe("0");
      const keys = client
        .getQueryCache()
        .getAll()
        .map((query) => query.queryHash);
      const initial = requests(entry.name);
      const count = initial.length;
      expect(count).toBe(entry.name === "users" ? 1 : 2);
      expect(
        initial.every((url) => url.searchParams.get("to") === new Date(initialTime).toISOString()),
      ).toBe(true);

      await advance(entry.name === "users" ? 30_000 : 5_000);
      expect(screen.getByRole("status").textContent).toBe("1");
      const refreshed = requests(entry.name).slice(count);
      expect(refreshed).toHaveLength(count);
      for (const url of refreshed) {
        expect(Date.parse(url.searchParams.get("to")!)).toBeGreaterThanOrEqual(activityTime);
        expect(
          Date.parse(url.searchParams.get("to")!) - Date.parse(url.searchParams.get("from")!),
        ).toBe(86_400_000);
        expect(url.searchParams.get("search")).toBe("service");

        if (!url.pathname.endsWith("/facets")) expect(url.searchParams.get("page")).toBe("3");
      }
      expect(
        client
          .getQueryCache()
          .getAll()
          .map((query) => query.queryHash),
      ).toEqual(keys);
      expect(navigateSpy).not.toHaveBeenCalled();
      await advance(500);
      expect(requests(entry.name)).toHaveLength(count * 2);
    },
  );

  it("does not refetch traces when only visible columns change and forwards AbortSignal", async () => {
    function View() {
      useTraces();
      return null;
    }
    const { pushSearch } = await mountRoute({
      validate: validateTracesSearch,
      initialSearch: validateTracesSearch({ range: "24h", columns: ["startedAt", "trace"] }),
      Component: View,
    });
    await advance(1);
    expect(requests("traces")).toHaveLength(2);
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining("/api/v1/projects/project-1/traces?"),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );

    await pushSearch(
      validateTracesSearch({
        range: "24h",
        columns: ["startedAt", "trace", "status", "totalCost"],
      }),
    );
    await advance(1);
    expect(requests("traces")).toHaveLength(2);
  });

  it("refetches list and facets when the preset changes without resetting pagination", async () => {
    function View() {
      useTraces();
      return null;
    }
    const { navigateSpy, pushSearch } = await mountRoute({
      validate: validateTracesSearch,
      initialSearch: validateTracesSearch({ range: "24h", page: 3 }),
      Component: View,
    });
    await advance(1);
    await pushSearch(validateTracesSearch({ range: "30d", page: 3 }));
    await advance(1);
    const changed = requests("traces").slice(2);
    expect(changed).toHaveLength(2);
    for (const url of changed) {
      expect(
        Date.parse(url.searchParams.get("to")!) - Date.parse(url.searchParams.get("from")!),
      ).toBe(30 * 86_400_000);

      if (!url.pathname.endsWith("/facets")) expect(url.searchParams.get("page")).toBe("3");
    }
    expect(navigateSpy).not.toHaveBeenCalled();
  });

  it("keeps all-time users unbounded across polling", async () => {
    function View() {
      useUsers();
      return null;
    }
    await mountRoute({
      validate: validateUsersSearch,
      initialSearch: validateUsersSearch({ range: "all" }),
      Component: View,
    });
    await advance(1);
    await advance(30_000);
    expect(requests("users")).toHaveLength(2);
    for (const url of requests("users")) {
      expect(url.searchParams.has("from")).toBe(false);
      expect(url.searchParams.has("to")).toBe(false);
    }
  });

  it("stops polling when Off and resolves a fresh range for manual refresh", async () => {
    let state: ReturnType<typeof useTraces>;
    function View() {
      state = useTraces();
      return null;
    }
    await mountRoute({
      validate: validateTracesSearch,
      initialSearch: validateTracesSearch({ range: "7d" }),
      Component: View,
    });
    await advance(1);
    act(() => state.setRefreshInterval("Off"));
    await advance(30_000);
    expect(requests("traces")).toHaveLength(2);
    await act(async () => {
      await state.traces.refetch();
      await state.facets.refetch();
    });
    for (const url of requests("traces").slice(2)) {
      expect(Date.parse(url.searchParams.get("to")!)).toBeGreaterThan(initialTime + 30_000);
      expect(
        Date.parse(url.searchParams.get("to")!) - Date.parse(url.searchParams.get("from")!),
      ).toBe(7 * 86_400_000);
    }
  });
});
