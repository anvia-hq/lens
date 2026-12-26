import { createProjectSchema, projectSettingsSchema } from "@lens/contracts";
import { Hono } from "hono";
import { projectAdmin, workspaceAdmin, workspaceMember } from "../../middleware/access.js";
import { apiError, conflictOrThrow, jsonInput } from "../../middleware/http.js";
import type { ApiDependencies, AppEnv } from "../../utils/types.js";
import {
  createProjectForOrganization,
  listProjectsForOrganization,
  startProjectDeletion,
  updateProjectRetention,
} from "./services.js";

export const createProjectsRouter = (deps: ApiDependencies) =>
  new Hono<AppEnv>()
    .get("/", workspaceMember(deps), async (c) => {
      const app = c.get("workspace");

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
      workspaceAdmin(deps),
      jsonInput(createProjectSchema, "invalid_project", "Invalid project data"),
      async (c) => {
        const parsed = c.req.valid("json");
        const app = c.get("workspace");

        let created: Awaited<ReturnType<typeof createProjectForOrganization>>;
        try {
          created = await createProjectForOrganization(deps.postgres.db, {
            organizationId: app.organization.id,
            name: parsed.name,
            slug: parsed.slug,
          });
        } catch (error) {
          return conflictOrThrow(
            c,
            error,
            "duplicate_project",
            "A project with this slug already exists",
          );
        }

        if (created === undefined) {
          return apiError(c, 500, "create_failed", "Project was not created");
        }

        return c.json(created, 201);
      },
    )
    .patch(
      "/:projectId/settings",
      projectAdmin(deps),
      jsonInput(projectSettingsSchema, "invalid_settings", "Invalid project settings"),
      async (c) => {
        const access = c.get("access");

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
    .delete("/:projectId", projectAdmin(deps), async (c) => {
      const access = c.get("access");

      if (access.project.state === "deleting") return c.body(null, 202);

      await startProjectDeletion(deps.postgres.db, access.project.id);
      return c.body(null, 202);
    });
