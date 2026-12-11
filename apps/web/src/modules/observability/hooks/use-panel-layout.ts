import { useMemo } from "react";
import { persistedPanelLayout } from "../utils/panel-layout";

export function usePanelLayout(key: string, panelIds: readonly string[]) {
  const idKey = panelIds.join("|");
  return useMemo(
    () => persistedPanelLayout(key, idKey.split("|")),

    [key, idKey],
  );
}
