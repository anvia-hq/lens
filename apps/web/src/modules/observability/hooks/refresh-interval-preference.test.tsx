// @vitest-environment happy-dom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../../../lib/api";
import { validateTracesSearch } from "../utils";
import { useTraces } from "./use-traces";

const router = vi.hoisted(() => ({ filters: {}, navigate: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  useSearch: () => router.filters,
  useNavigate: () => router.navigate,
}));
vi.mock("./use-observability-project", () => ({
  useObservabilityProject: () => ({ project: { id: "project-1" } }),
}));
vi.mock("./use-data-deletions", () => ({ useDataDeletions: () => ({}) }));
vi.mock("../../../lib/api", async (original) => ({
  ...(await original<typeof import("../../../lib/api")>()),
  api: vi.fn(),
}));

let client: QueryClient;

beforeEach(() => {
  window.localStorage.clear();
  router.filters = validateTracesSearch({ range: "24h" });
  vi.mocked(api)
    .mockReset()
    .mockImplementation(async () => ({ items: [], total: 0 }) as never);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

afterEach(() => {
  cleanup();
  client.clear();
});

function Probe() {
  const state = useTraces();
  return (
    <button type="button" onClick={() => state.setRefreshInterval("30s")}>
      {state.refreshInterval}
    </button>
  );
}

function mount() {
  return render(
    <QueryClientProvider client={client}>
      <Probe />
    </QueryClientProvider>,
  );
}

describe("refresh interval preference", () => {
  it("keeps the chosen cadence for the page after a remount", () => {
    const first = mount();
    expect(screen.getByRole("button").textContent).toBe("5s");

    act(() => screen.getByRole("button").click());
    expect(screen.getByRole("button").textContent).toBe("30s");
    first.unmount();

    mount();
    // Previously this reset to the hardcoded default on every navigation.
    expect(screen.getByRole("button").textContent).toBe("30s");
  });

  it("is scoped per page so one slow list does not slow the others", () => {
    window.localStorage.setItem("lens:ui:refresh-interval:traces", JSON.stringify("Off"));
    mount();
    expect(screen.getByRole("button").textContent).toBe("Off");
    expect(window.localStorage.getItem("lens:ui:refresh-interval:runs")).toBeNull();
  });

  it("falls back to the default when the stored value is not a known interval", () => {
    window.localStorage.setItem("lens:ui:refresh-interval:traces", JSON.stringify("forever"));
    mount();
    expect(screen.getByRole("button").textContent).toBe("5s");
  });
});
