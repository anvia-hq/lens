import { redirect } from "@tanstack/react-router";

const STORAGE_PREFIX = "lens:filters:v1";

/** Search params that describe a position or a drill-down, not a reusable filter. */
const TRANSIENT_KEYS = new Set(["page", "traceId"]);

/**
 * Display habits rather than filters. They are still carried in the URL so a page renders from one
 * source of truth, but they are saved and restored separately:
 *
 * - They survive a link that passes explicit search (a breadcrumb, "back to runs", a deep link with
 *   `?range=24h`). Before this split, any such link silently reset a reader's columns and page size.
 * - They are never overwritten by a navigation that omits them, so the layout is stable across
 *   filter changes.
 */
const TABLE_PREFERENCE_KEYS = new Set(["columns", "pageSize", "sort", "order"]);

type SavedFilters = Record<string, unknown>;

function storageKey(projectId: string, routeKey: string) {
  return `${STORAGE_PREFIX}:${projectId}:${routeKey}`;
}

function tableStorageKey(projectId: string, routeKey: string) {
  return `${STORAGE_PREFIX}:table:${projectId}:${routeKey}`;
}

export function pickSavedFilters(search: Record<string, unknown>): SavedFilters {
  return Object.fromEntries(
    Object.entries(search).filter(
      ([key, value]) =>
        !TRANSIENT_KEYS.has(key) && !TABLE_PREFERENCE_KEYS.has(key) && value !== undefined,
    ),
  );
}

export function pickTablePreferences(search: Record<string, unknown>): SavedFilters {
  return Object.fromEntries(
    Object.entries(search).filter(
      ([key, value]) => TABLE_PREFERENCE_KEYS.has(key) && value !== undefined,
    ),
  );
}

function readRecord(key: string): SavedFilters | undefined {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return undefined;
    const value: unknown = JSON.parse(raw);
    return typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as SavedFilters)
      : undefined;
  } catch {
    return undefined;
  }
}

function writeRecord(key: string, value: SavedFilters) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be unavailable (private mode, quota); preferences then simply don't persist.
  }
}

export function readSavedFilters(projectId: string, routeKey: string): SavedFilters | undefined {
  return readRecord(storageKey(projectId, routeKey));
}

export function writeSavedFilters(
  projectId: string,
  routeKey: string,
  search: Record<string, unknown>,
) {
  writeRecord(storageKey(projectId, routeKey), pickSavedFilters(search));
}

export function readSavedTablePreferences(
  projectId: string,
  routeKey: string,
): SavedFilters | undefined {
  return readRecord(tableStorageKey(projectId, routeKey));
}

/**
 * Remember the display preferences a page is currently rendering with. Called on every navigation
 * so an in-page column or sort change is kept, without letting a search that omits those keys clear
 * them.
 */
export function writeSavedTablePreferences(
  projectId: string,
  routeKey: string,
  search: Record<string, unknown>,
) {
  const next = pickTablePreferences(search);
  if (Object.keys(next).length === 0) return;
  writeRecord(tableStorageKey(projectId, routeKey), next);
}

type BeforeLoadContext = {
  params: { projectId: string };
  search: Record<string, unknown>;
  location: { searchStr: string };
  cause: "preload" | "enter" | "stay";
};

function redirectTo(to: string, projectId: string, search: SavedFilters) {
  return redirect({
    to: to as never,
    params: { projectId } as never,
    search: search as never,
    replace: true,
  });
}

/** Keys the saved values disagree with; empty when the incoming search already matches. */
function differingKeys(incoming: Record<string, unknown>, saved: SavedFilters): string[] {
  return Object.keys(saved).filter((key) => {
    const current = incoming[key];
    const stored = saved[key];
    if (Array.isArray(stored)) {
      return !Array.isArray(current) || current.join("\u0000") !== stored.join("\u0000");
    }
    return current !== stored;
  });
}

/**
 * Route `beforeLoad` that keeps a page's filters and display preferences in localStorage.
 *
 * - Landing on the page with no search params restores everything via a redirect, which resolves
 *   before the first render, so the page never paints defaults and then jumps.
 * - Landing with an explicit search keeps that search but re-applies the saved column, page-size and
 *   sort preferences. The redirect happens at most once: it lands on a URL that already matches, so
 *   the second pass writes instead of redirecting.
 * - Every other navigation (including in-page filter changes) saves the validated search.
 * - Preloads (link hover) are ignored so they can't overwrite what the user actually chose.
 */
export function restoreSavedFilters(routeKey: string, to: string) {
  return ({ params, search, location, cause }: BeforeLoadContext) => {
    if (cause === "preload") return;
    const { projectId } = params;
    const savedFilters = readSavedFilters(projectId, routeKey);
    const savedTable = readSavedTablePreferences(projectId, routeKey);

    if (cause === "enter") {
      if (location.searchStr === "") {
        const restored = { ...savedFilters, ...savedTable };
        if (Object.keys(restored).length > 0) throw redirectTo(to, projectId, restored);
      } else if (savedTable !== undefined) {
        // Keep the incoming filters, but never let a bare link reset the table layout.
        const conflicts = differingKeys(search, savedTable);
        if (conflicts.length > 0) throw redirectTo(to, projectId, { ...search, ...savedTable });
      }
    }

    writeSavedFilters(projectId, routeKey, search);
    writeSavedTablePreferences(projectId, routeKey, search);
  };
}

/**
 * Link `search` that is deliberately empty. Route search types require the validated keys, so
 * links can't just omit `search`; this lands on the page bare and lets `restoreSavedFilters`
 * apply the user's saved filters (or the defaults when nothing is saved yet).
 */
export const savedFiltersSearch = {} as never;
