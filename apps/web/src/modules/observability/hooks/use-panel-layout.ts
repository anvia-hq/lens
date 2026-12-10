import { useMemo } from "react";
import { persistedPanelLayout } from "../utils/panel-layout";

/**
 * `persistedPanelLayout` memoized for render paths.
 *
 * The underlying helper reads `localStorage` and creates a new callback, which is fine once per
 * mount but not on every render of a page whose table re-renders as data streams in.
 */
export function usePanelLayout(key: string, panelIds: readonly string[]) {
  const idKey = panelIds.join("|");
  return useMemo(
    () => persistedPanelLayout(key, idKey.split("|")),
    // `idKey` stands in for the panel id array, which callers pass as an inline literal.
    [key, idKey],
  );
}
