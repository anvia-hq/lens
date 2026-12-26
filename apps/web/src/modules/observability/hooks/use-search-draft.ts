import { useEffect, useState } from "react";

export function useSearchDraft(
  search: string | undefined,
  setFilters: (changes: { search: string | undefined }) => void,
) {
  const [searchDraft, setSearchDraft] = useState(search ?? "");

  useEffect(() => setSearchDraft(search ?? ""), [search]);
  useEffect(() => {
    if (searchDraft === (search ?? "")) return;

    const timeout = window.setTimeout(
      () => setFilters({ search: searchDraft.trim() || undefined }),
      300,
    );
    return () => window.clearTimeout(timeout);
  }, [search, searchDraft, setFilters]);

  return [searchDraft, setSearchDraft] as const;
}
