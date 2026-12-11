import { isOneOf, readStoredValue } from "@lens/ui/hooks/use-stored-state";
import { createFileRoute } from "@tanstack/react-router";
import { UserDetailView } from "../../../modules/observability/components/user-detail-view";
import { useUserDetail } from "../../../modules/observability/hooks/use-user-detail";
import type { UserDetailSearch } from "../../../modules/observability/types";
import { validateUserDetailSearch as normalizeUserDetailSearch } from "../../../modules/observability/utils";

const userDetailTabs = ["traces", "sessions"] as const;
const isUserDetailTab = isOneOf(userDetailTabs);

function isUserDetailPageSize(value: unknown): value is 25 | 50 | 100 {
  return value === 25 || value === 50 || value === 100;
}

export function validateUserDetailSearch(search: Record<string, unknown>): UserDetailSearch {
  const tab =
    search.tab === undefined
      ? readStoredValue<"traces" | "sessions">("user-detail-tab", "traces", isUserDetailTab)
      : search.tab;
  const pageSize =
    search.pageSize === undefined
      ? readStoredValue<25 | 50 | 100>("user-detail-page-size", 50, isUserDetailPageSize)
      : search.pageSize;

  return normalizeUserDetailSearch({ ...search, tab, pageSize });
}

export const Route = createFileRoute("/$projectId/users/$userId")({
  validateSearch: validateUserDetailSearch,
  component: UserDetailPage,
});

function UserDetailPage() {
  return <UserDetailView state={useUserDetail()} />;
}
