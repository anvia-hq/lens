import { Hono } from "hono";
import { apiError, jsonInput, requiredSession } from "../../middleware/http.js";
import { appMembership, canManage } from "../../utils/access.js";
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
    .get("/", async (c) => {
      const session = requiredSession(c);
      const app = await appMembership(deps.postgres.db, session.user.id);

      if (app === undefined) return apiError(c, 403, "forbidden", "Membership is required");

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
      jsonInput(memberRoleSchema, "invalid_role", "Role must be admin or member"),
      async (c) => {
        const session = requiredSession(c);
        const app = await appMembership(deps.postgres.db, session.user.id);

        if (app === undefined) return apiError(c, 403, "forbidden", "Membership is required");

        if (!canManage(app.membership.role)) {
          return apiError(c, 403, "forbidden", "Admin access is required");
        }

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
    .delete("/:memberId", async (c) => {
      const session = requiredSession(c);
      const app = await appMembership(deps.postgres.db, session.user.id);

      if (app === undefined) return apiError(c, 403, "forbidden", "Membership is required");

      if (!canManage(app.membership.role)) {
        return apiError(c, 403, "forbidden", "Admin access is required");
      }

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
