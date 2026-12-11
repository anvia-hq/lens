import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { render } from "@testing-library/react";
import type { ReactNode } from "react";

const APP_ROUTE_PATHS = [
  "/",
  "/members",
  "/cost-settings",
  "/system",
  "/mcp",
  "/$projectId",
  "/$projectId/traces",
  "/$projectId/traces/$traceId",
  "/$projectId/runs",
  "/$projectId/threads",
  "/$projectId/threads/$sessionId",
  "/$projectId/users",
  "/$projectId/alerts",
  "/$projectId/evaluations/runs",
  "/$projectId/evaluations/runs/$runId",
  "/$projectId/evaluations/results",
  "/$projectId/evaluations/compare",
  "/$projectId/evaluations/gates",
  "/$projectId/evaluations/datasets",
  "/$projectId/evaluations/datasets/managed/$datasetId",
  "/$projectId/evaluations/datasets/observed/$datasetName",
  "/$projectId/prompts",
  "/$projectId/connect",
  "/$projectId/settings",
] as const;

type RenderWithRouterOptions = {
  initialEntry?: string;
  renderOutlet?: boolean;
  routeContent?: () => ReactNode;
};

export async function renderWithRouter(
  ui: ReactNode,
  { initialEntry = "/", renderOutlet = false, routeContent }: RenderWithRouterOptions = {},
) {
  const root = createRootRoute({
    component: () => (
      <>
        {ui}
        {renderOutlet ? <Outlet /> : null}
      </>
    ),
  });
  const childComponent = routeContent ?? (() => null);
  const children = APP_ROUTE_PATHS.map((path) =>
    createRoute({
      getParentRoute: () => root,
      path,
      component: childComponent,
    }),
  );
  const router = createRouter({
    routeTree: root.addChildren(children),
    history: createMemoryHistory({ initialEntries: [initialEntry] }),
  });

  await router.load();
  const result = render(<RouterProvider router={router} />);
  return { ...result, router };
}
