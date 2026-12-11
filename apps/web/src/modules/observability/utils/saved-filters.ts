import { redirect } from "@tanstack/react-router";

const STORAGE_PREFIX = "lens:filters:v1";

const TRANSIENT_KEYS = new Set(["page", "traceId"]);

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
  } catch {}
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
        const conflicts = differingKeys(search, savedTable);

        if (conflicts.length > 0) throw redirectTo(to, projectId, { ...search, ...savedTable });
      }
    }

    writeSavedFilters(projectId, routeKey, search);
    writeSavedTablePreferences(projectId, routeKey, search);
  };
}

export const savedFiltersSearch = {} as never;
