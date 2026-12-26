import type { Context } from "hono";
import { createMiddleware } from "hono/factory";
import { authenticateIngestionKey } from "../modules/ingestion/services.js";
import {
  appMembership,
  canManage,
  type ProjectAccess,
  requireProjectAccess,
} from "../utils/access.js";
import { parseBasicAuthorization } from "../utils/security.js";
import type { ApiDependencies, AppEnv } from "../utils/types.js";
import { apiError, requiredSession } from "./http.js";
import { enforcePublicApiRateLimit } from "./rate-limit.js";

type ProjectEnv = AppEnv & { Variables: { access: ProjectAccess } };
type WorkspaceEnv = AppEnv & {
  Variables: { workspace: NonNullable<Awaited<ReturnType<typeof appMembership>>> };
};
type ProjectKeyEnv = AppEnv & {
  Variables: {
    projectKey: NonNullable<Awaited<ReturnType<typeof authenticateIngestionKey>>>;
  };
};

const adminRequired = (c: Context) => apiError(c, 403, "forbidden", "Admin access is required");

const createProjectAccess = (
  deps: ApiDependencies,
  checkAccess: typeof requireProjectAccess,
  adminOnly: boolean,
) =>
  createMiddleware<ProjectEnv>(async (c, next) => {
    const access = await checkAccess(
      deps.postgres.db,
      c.req.param("projectId") ?? "",
      requiredSession(c).user.id,
    );

    if (access === undefined) return apiError(c, 404, "not_found", "Project not found");

    if (adminOnly && !canManage(access.role)) return adminRequired(c);

    c.set("access", access);
    return next();
  });

const createWorkspaceAccess = (
  deps: ApiDependencies,
  loadMembership: typeof appMembership,
  adminOnly: boolean,
) =>
  createMiddleware<WorkspaceEnv>(async (c, next) => {
    const workspace = await loadMembership(deps.postgres.db, requiredSession(c).user.id);

    if (workspace === undefined) return apiError(c, 403, "forbidden", "Membership is required");

    if (adminOnly && !canManage(workspace.membership.role)) return adminRequired(c);

    c.set("workspace", workspace);
    return next();
  });

export const projectMember = (deps: ApiDependencies, checkAccess = requireProjectAccess) =>
  createProjectAccess(deps, checkAccess, false);

export const projectAdmin = (deps: ApiDependencies, checkAccess = requireProjectAccess) =>
  createProjectAccess(deps, checkAccess, true);

export const workspaceMember = (deps: ApiDependencies, loadMembership = appMembership) =>
  createWorkspaceAccess(deps, loadMembership, false);

export const workspaceAdmin = (deps: ApiDependencies, loadMembership = appMembership) =>
  createWorkspaceAccess(deps, loadMembership, true);

export const projectKey = (
  deps: ApiDependencies,
  realm: string,
  authenticateKey = authenticateIngestionKey,
) =>
  createMiddleware<ProjectKeyEnv>(async (c, next) => {
    const credentials = parseBasicAuthorization(c.req.header("authorization"));

    if (credentials === undefined) {
      c.header("WWW-Authenticate", `Basic realm="${realm}"`);
      return apiError(c, 401, "unauthorized", "Lens public and secret keys are required");
    }

    const key = await authenticateKey(
      deps.postgres.db,
      credentials.publicKey,
      credentials.secretKey,
      deps.config.INGESTION_KEY_PEPPER,
    );

    if (key === undefined || key.project.state !== "active") {
      return apiError(c, 401, "unauthorized", "Invalid or revoked project key");
    }

    const rateLimited = await enforcePublicApiRateLimit(c, deps, key.project.id);

    if (rateLimited !== undefined) return rateLimited;

    c.set("projectKey", key);
    return next();
  });
