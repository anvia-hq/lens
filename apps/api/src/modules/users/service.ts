import type { UserFilters } from "@lens/contracts";
import { getUser, listUsers } from "@lens/db";
import type { ApiDependencies } from "../../utils/types.js";
import type { UserRequest } from "./schema.js";

export function fetchUsers(deps: ApiDependencies, projectId: string, query: UserRequest) {
  return listUsers(deps.clickhouse, projectId, query);
}

export function fetchUser(
  deps: ApiDependencies,
  projectId: string,
  userId: string,
  filters: UserFilters,
) {
  return getUser(deps.clickhouse, projectId, userId, filters);
}
