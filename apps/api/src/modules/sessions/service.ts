import { getSession, listSessionFacets, listSessions } from "@lens/db";
import type { ApiDependencies } from "../../utils/types.js";
import type { SessionDetailRequest, SessionRequest } from "./schema.js";

export function querySessions(deps: ApiDependencies, projectId: string, query: SessionRequest) {
  return listSessions(deps.clickhouse, projectId, query);
}

export function querySessionFacets(
  deps: ApiDependencies,
  projectId: string,
  query: SessionRequest,
) {
  return listSessionFacets(deps.clickhouse, projectId, query);
}

export function querySessionDetail(
  deps: ApiDependencies,
  projectId: string,
  sessionId: string,
  query: SessionDetailRequest,
) {
  return getSession(deps.clickhouse, projectId, sessionId, query);
}
