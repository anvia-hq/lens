import { Hono } from "hono";
import { workspaceAdmin, workspaceMember } from "../../middleware/access.js";
import { apiError, jsonInput, requiredSession } from "../../middleware/http.js";
import type { ApiDependencies, AppEnv } from "../../utils/types.js";
import { memberRoleSchema } from "./schema.js";
import {
  changeMemberRole,
  getMembersDirectory,
  getOrganizationMember,
  removeMember,
} from "./service.js";

export const createMembersRouter = (deps: ApiDependencies) =>
  new Hono<AppEnv>()
    .get("/", workspaceMember(deps), async (c) => {
      const session = requiredSession(c);
      const app = c.get("workspace");

      return c.json(
        await getMembersDirectory(
          deps.postgres.db,
          app.organization.id,
          app.membership.role,
          session.user.id,
        ),
      );
    })
    .patch(
      "/:memberId",
      workspaceAdmin(deps),
      jsonInput(memberRoleSchema, "invalid_role", "Role must be admin or member"),
      async (c) => {
        const app = c.get("workspace");

        const { role } = c.req.valid("json");
        const target = await getOrganizationMember(
          deps.postgres.db,
          c.req.param("memberId"),
          app.organization.id,
        );

        if (target === undefined) return apiError(c, 404, "not_found", "Member not found");

        if (target.role === "owner") {
          return apiError(c, 403, "owner_protected", "The owner role cannot be changed");
        }

        const updated = await changeMemberRole(deps.postgres.db, target.id, role);
        return c.json({ id: updated?.id, role: updated?.role });
      },
    )
    .delete("/:memberId", workspaceAdmin(deps), async (c) => {
      const session = requiredSession(c);
      const app = c.get("workspace");

      const target = await getOrganizationMember(
        deps.postgres.db,
        c.req.param("memberId"),
        app.organization.id,
      );

      if (target === undefined) return apiError(c, 404, "not_found", "Member not found");

      if (target.role === "owner") {
        return apiError(c, 403, "owner_protected", "The owner cannot be removed");
      }

      if (target.userId === session.user.id) {
        return apiError(c, 403, "self_removal", "The current user cannot remove themselves");
      }

      await removeMember(deps.postgres.db, target.id);
      return c.body(null, 204);
    });
