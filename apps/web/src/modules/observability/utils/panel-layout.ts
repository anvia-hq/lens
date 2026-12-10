import { readStoredValue, writeStoredValue } from "@lens/ui/hooks/use-stored-state";

/** A panel id mapped to its persisted share of the group, in percent. */
export type StoredPanelLayout = Record<string, number>;

/** Mirrors the subset of `react-resizable-panels` types this helper uses. */
type LayoutChangedMeta = { isUserInteraction: boolean; requestedLayout?: Record<string, number> };

function isStoredPanelLayout(value: unknown): value is StoredPanelLayout {
  return (
    typeof value === "object" &&
    value !== null &&
    Object.values(value).every((size) => typeof size === "number" && Number.isFinite(size))
  );
}

/**
 * Read the persisted widths for one split view. Every id present is required, so a layout saved
 * before a panel was added falls back to the defaults instead of half-applying.
 */
export function readStoredPanelLayout(
  key: string,
  panelIds: readonly string[],
): StoredPanelLayout | undefined {
  const stored = readStoredValue<StoredPanelLayout | undefined>(
    key,
    undefined,
    (value): value is StoredPanelLayout | undefined =>
      value === undefined || isStoredPanelLayout(value),
  );
  if (stored === undefined) return undefined;
  return panelIds.every((id) => typeof stored[id] === "number") ? stored : undefined;
}

/**
 * Build the `defaultLayout`/`onLayoutChanged` pair for a resizable group.
 *
 * Only user drags are written: mount-time and constraint-driven recomputes would otherwise
 * overwrite a deliberate width on every window resize. `requestedLayout` is preferred over the
 * validated layout because the latter can be clamped by a pixel minimum in a narrow window.
 */
export function persistedPanelLayout(key: string, panelIds: readonly string[]) {
  return {
    defaultLayout: readStoredPanelLayout(key, panelIds),
    onLayoutChanged: (layout: Record<string, number>, meta?: LayoutChangedMeta) => {
      if (meta !== undefined && !meta.isUserInteraction) return;
      const next = meta?.requestedLayout ?? layout;
      const filtered: StoredPanelLayout = {};
      for (const id of panelIds) {
        const size = next[id];
        if (typeof size === "number") filtered[id] = size;
      }
      writeStoredValue(key, filtered);
    },
  };
}
