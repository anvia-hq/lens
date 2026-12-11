import { Hono } from "hono";
import { apiError } from "../../middleware/http.js";
import type { ApiDependencies, AppEnv } from "../../utils/types.js";
import { getInvitationSummary } from "./service.js";

export const createInvitationsRouter = (deps: ApiDependencies) =>
  new Hono<AppEnv>().get("/:invitationId", async (c) => {
    const result = await getInvitationSummary(deps.postgres.db, c.req.param("invitationId"));

    if (result === undefined) return apiError(c, 404, "not_found", "Invitation not found");

    return c.json(result);
  });
