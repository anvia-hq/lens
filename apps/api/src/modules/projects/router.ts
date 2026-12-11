import { createProjectSchema, projectSettingsSchema } from "@lens/contracts";
import { Hono } from "hono";
import {
  apiError,
  isPgUniqueViolation,
  jsonInput,
  requiredSession,
} from "../../middleware/http.js";
import { appMembership, canManage, requireProjectAccess } from "../../utils/access.js";
import type { ApiDependencies, AppEnv } from "../../utils/types.js";
import {
  createProjectForOrganization,
  listProjectsForOrganization,
  startProjectDeletion,
  updateProjectRetention,
} from "./services.js";

export const createProjectsRouter = (deps: ApiDependencies) =>
  new Hono<AppEnv>()
    .get("/", async (c) => {
      const session = requiredSession(c);
      const app = await appMembership(deps.postgres.db, session.user.id);

      if (app === undefined) return apiError(c, 403, "forbidden", "Membership is required");

      return c.json({
        items: await listProjectsForOrganization(
          deps.postgres.db,
          app.organization.id,
          app.membership.role,
        ),
      });
    })
    .post(
      "/",
      jsonInput(createProjectSchema, "invalid_project", "Invalid project data"),
      async (c) => {
        const session = requiredSession(c);
        const parsed = c.req.valid("json");
        const app = await appMembership(deps.postgres.db, session.user.id);

        if (app === undefined) return apiError(c, 403, "forbidden", "Membership is required");

        if (!canManage(app.membership.role)) {
          return apiError(c, 403, "forbidden", "Admin access is required");
        }

        let created: Awaited<ReturnType<typeof createProjectForOrganization>>;
        try {
          created = await createProjectForOrganization(deps.postgres.db, {
            organizationId: app.organization.id,
            name: parsed.name,
            slug: parsed.slug,
          });
        } catch (error) {
          if (isPgUniqueViolation(error)) {
            return apiError(c, 409, "duplicate_project", "A project with this slug already exists");
          }

          throw error;
        }

        if (created === undefined) {
          return apiError(c, 500, "create_failed", "Project was not created");
        }

        return c.json(created, 201);
      },
    )
    .patch(
      "/:projectId/settings",
      jsonInput(projectSettingsSchema, "invalid_settings", "Invalid project settings"),
      async (c) => {
        const access = await requireProjectAccess(
          deps.postgres.db,
          c.req.param("projectId"),
          requiredSession(c).user.id,
        );

        if (access === undefined) return apiError(c, 404, "not_found", "Project not found");

        if (!canManage(access.role)) {
          return apiError(c, 403, "forbidden", "Admin access is required");
        }

        if (access.project.state !== "active") {
          return apiError(c, 409, "project_deleting", "Project deletion is already in progress");
        }

        const parsed = c.req.valid("json");
        const updated = await updateProjectRetention(
          deps.postgres.db,
          access.project.id,
          parsed.retentionDays,
        );

        if (updated === null) {
          return apiError(c, 409, "project_deleting", "Project deletion is already in progress");
        }

        return c.json(updated);
      },
    )
    .delete("/:projectId", async (c) => {
      const access = await requireProjectAccess(
        deps.postgres.db,
        c.req.param("projectId"),
        requiredSession(c).user.id,
      );

      if (access === undefined) return apiError(c, 404, "not_found", "Project not found");

      if (!canManage(access.role)) {
        return apiError(c, 403, "forbidden", "Admin access is required");
      }

      if (access.project.state === "deleting") return c.body(null, 202);

      await startProjectDeletion(deps.postgres.db, access.project.id);
      return c.body(null, 202);
    });
