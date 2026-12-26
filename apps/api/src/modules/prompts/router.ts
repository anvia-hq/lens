import {
  type PromptLabelInput,
  type PromptUpdate,
  promptInputSchema,
  promptLabelInputSchema,
  promptLabelQuerySchema,
  promptUpdateSchema,
  promptVersionCommitSchema,
} from "@lens/contracts";
import { Hono } from "hono";
import { projectAdmin, projectMember } from "../../middleware/access.js";
import {
  apiError,
  conflictOrThrow,
  isUuidParam,
  jsonInput,
  requiredSession,
} from "../../middleware/http.js";
import { requireProjectAccess } from "../../utils/access.js";
import type { ApiDependencies, AppEnv } from "../../utils/types.js";
import {
  addPrompt,
  addPromptVersion,
  assignPromptLabel,
  editPrompt,
  fetchPrompt,
  fetchPromptLabelEvents,
  fetchPrompts,
  removePrompt,
} from "./service.js";

export type PromptsRouterOverrides = {
  requireProjectAccess?: typeof requireProjectAccess;
};

export const createPromptsRouter = (deps: ApiDependencies, overrides?: PromptsRouterOverrides) => {
  const checkAccess = overrides?.requireProjectAccess ?? requireProjectAccess;
  return new Hono<AppEnv>()
    .get("/:projectId/prompts", projectMember(deps, checkAccess), async (c) => {
      const access = c.get("access");

      return c.json({
        items: await fetchPrompts(deps, access.project.id, {
          includeArchived: c.req.query("archived") === "true",
        }),
      });
    })
    .post(
      "/:projectId/prompts",
      projectAdmin(deps, checkAccess),
      jsonInput(promptInputSchema, "invalid_prompt", "Invalid prompt"),
      async (c) => {
        const access = c.get("access");

        try {
          return c.json(
            await addPrompt(
              deps,
              access.project.id,
              requiredSession(c).user.id,
              c.req.valid("json"),
            ),
            201,
          );
        } catch (error) {
          return conflictOrThrow(
            c,
            error,
            "duplicate_prompt",
            "A prompt with this name already exists",
          );
        }
      },
    )
    .get("/:projectId/prompts/:promptId", projectMember(deps, checkAccess), async (c) => {
      const access = c.get("access");

      const promptId = c.req.param("promptId");

      if (!isUuidParam(promptId)) return apiError(c, 404, "not_found", "Prompt not found");

      const detail = await fetchPrompt(deps, access.project.id, promptId);
      return detail === undefined
        ? apiError(c, 404, "not_found", "Prompt not found")
        : c.json(detail);
    })
    .patch(
      "/:projectId/prompts/:promptId",
      projectAdmin(deps, checkAccess),
      jsonInput(promptUpdateSchema, "invalid_prompt", "Invalid prompt update"),
      async (c) => {
        const access = c.get("access");

        const promptId = c.req.param("promptId");

        if (!isUuidParam(promptId)) return apiError(c, 404, "not_found", "Prompt not found");

        const updated = await editPrompt(
          deps,
          access.project.id,
          promptId,
          c.req.valid("json") as PromptUpdate,
        );
        return updated === undefined
          ? apiError(c, 404, "not_found", "Prompt not found")
          : c.json(updated);
      },
    )
    .delete("/:projectId/prompts/:promptId", projectAdmin(deps, checkAccess), async (c) => {
      const access = c.get("access");

      const promptId = c.req.param("promptId");

      if (!isUuidParam(promptId)) return apiError(c, 404, "not_found", "Prompt not found");

      const archived = await removePrompt(deps, access.project.id, promptId);
      return archived ? c.body(null, 204) : apiError(c, 404, "not_found", "Prompt not found");
    })
    .post(
      "/:projectId/prompts/:promptId/versions",
      projectAdmin(deps, checkAccess),
      jsonInput(promptVersionCommitSchema, "invalid_version", "Invalid prompt version"),
      async (c) => {
        const access = c.get("access");

        const promptId = c.req.param("promptId");

        if (!isUuidParam(promptId)) return apiError(c, 404, "not_found", "Prompt not found");

        const detail = await addPromptVersion(
          deps,
          access.project.id,
          promptId,
          requiredSession(c).user.id,
          c.req.valid("json"),
        );
        return detail === undefined
          ? apiError(c, 404, "not_found", "Prompt not found")
          : c.json(detail, 201);
      },
    )
    .post(
      "/:projectId/prompts/:promptId/labels",
      projectAdmin(deps, checkAccess),
      jsonInput(promptLabelInputSchema, "invalid_label", "Invalid prompt label"),
      async (c) => {
        const access = c.get("access");

        const promptId = c.req.param("promptId");

        if (!isUuidParam(promptId)) return apiError(c, 404, "not_found", "Prompt not found");

        const result = await assignPromptLabel(
          deps,
          access.project.id,
          promptId,
          requiredSession(c).user.id,
          c.req.valid("json") as PromptLabelInput,
        );

        if (result === "unknown_version") {
          return apiError(c, 404, "unknown_version", "Prompt version not found");
        }

        return result === undefined
          ? apiError(c, 404, "not_found", "Prompt not found")
          : c.json(result);
      },
    )
    .get("/:projectId/prompts/:promptId/history", projectMember(deps, checkAccess), async (c) => {
      const access = c.get("access");

      const promptId = c.req.param("promptId");

      if (!isUuidParam(promptId)) return apiError(c, 404, "not_found", "Prompt not found");

      const parsed = promptLabelQuerySchema.safeParse({
        label: c.req.query("label") || undefined,
        limit: c.req.query("limit"),
      });

      if (!parsed.success) {
        return apiError(c, 400, "invalid_query", "Invalid history query");
      }

      const events = await fetchPromptLabelEvents(deps, access.project.id, promptId, parsed.data);
      return c.json({ items: events });
    });
};
