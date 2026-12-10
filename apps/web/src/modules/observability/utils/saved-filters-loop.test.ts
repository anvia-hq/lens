// @vitest-environment happy-dom

import { isRedirect } from "@tanstack/react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { restoreSavedFilters } from "./saved-filters";

const beforeLoad = restoreSavedFilters("traces", "/$projectId/traces");
const params = { projectId: "p1" };

beforeEach(() => window.localStorage.clear());

/**
 * Applying a redirect to a real route means `beforeLoad` runs again with the redirected search.
 * These tests replay that second pass to prove the restore cannot loop.
 */
function applyAndReplay(search: Record<string, unknown>, location: { searchStr: string }) {
  let thrown: unknown;
  try {
    beforeLoad({ params, search, location, cause: "enter" });
  } catch (error) {
    thrown = error;
  }
  if (!isRedirect(thrown)) return { redirected: false as const };
  const next = (thrown as unknown as { options: { search: Record<string, unknown> } }).options
    .search;
  const searchStr = `?${new URLSearchParams(
    Object.entries(next).flatMap(([key, value]) =>
      Array.isArray(value) ? value.map((item) => [key, String(item)]) : [[key, String(value)]],
    ),
  ).toString()}`;
  return { redirected: true as const, next, searchStr };
}

describe("saved filter restore terminates", () => {
  it("does not redirect twice for a bare visit", () => {
    const first = applyAndReplay({ range: "24h" }, { searchStr: "?range=24h" });
    // The first pass saves the defaults, so a bare visit restores them without a redirect.
    expect(first.redirected).toBe(false);
  });

  it("redirects once when saved values differ, then settles", () => {
    // Seed a saved state by navigating once with an explicit layout.
    applyAndReplay(
      {
        range: "7d",
        columns: ["startedAt", "trace"],
        pageSize: 100,
        sort: "durationMs",
        order: "asc",
      },
      { searchStr: "?range=7d" },
    );

    const first = applyAndReplay({ range: "24h" }, { searchStr: "?range=24h" });
    expect(first.redirected).toBe(true);
    if (!first.redirected) return;

    // Replaying the redirect's own result must not redirect again.
    const second = applyAndReplay(first.next, { searchStr: first.searchStr });
    expect(second.redirected).toBe(false);
  });
});
