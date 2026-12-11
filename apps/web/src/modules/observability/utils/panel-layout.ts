import { readStoredValue, writeStoredValue } from "@lens/ui/hooks/use-stored-state";

export type StoredPanelLayout = Record<string, number>;

type LayoutChangedMeta = { isUserInteraction: boolean; requestedLayout?: Record<string, number> };

function isStoredPanelLayout(value: unknown): value is StoredPanelLayout {
  return (
    typeof value === "object" &&
    value !== null &&
    Object.values(value).every((size) => typeof size === "number" && Number.isFinite(size))
  );
}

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
