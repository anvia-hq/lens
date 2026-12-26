import { useState } from "react";

const MAX_SELECTED_ROWS = 100;

export function useRowSelection() {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const toggleVisible = (ids: string[], selected: boolean) => {
    setSelectedIds((current) => {
      if (!selected) return current.filter((item) => !ids.includes(item));

      const next = new Set(current);
      for (const id of ids) {
        if (next.size >= MAX_SELECTED_ROWS) break;

        next.add(id);
      }
      return [...next];
    });
  };

  return {
    clear: () => setSelectedIds([]),
    selectedIds,
    toggle: (id: string, selected: boolean) => toggleVisible([id], selected),
    toggleVisible,
  };
}
