import type {
  PromptDeploymentQuery,
  PromptInput,
  PromptLabelInput,
  PromptLabelQuery,
  PromptUpdate,
  PromptVersionCommit,
} from "@lens/contracts";
import {
  archivePrompt,
  createPrompt,
  createPromptVersion,
  getPrompt,
  getPromptDeployment,
  listPromptLabelEvents,
  listPrompts,
  setPromptLabel,
  updatePrompt,
} from "@lens/db";
import type { ApiDependencies } from "../../utils/types.js";

export function fetchPrompts(
  deps: ApiDependencies,
  projectId: string,
  options: { includeArchived: boolean },
) {
  return listPrompts(deps.postgres.db, projectId, options);
}

export function addPrompt(
  deps: ApiDependencies,
  projectId: string,
  userId: string,
  input: PromptInput,
) {
  return createPrompt(deps.postgres.db, projectId, userId, input);
}

export function fetchPrompt(deps: ApiDependencies, projectId: string, promptId: string) {
  return getPrompt(deps.postgres.db, projectId, promptId);
}

export function editPrompt(
  deps: ApiDependencies,
  projectId: string,
  promptId: string,
  input: PromptUpdate,
) {
  return updatePrompt(deps.postgres.db, projectId, promptId, input);
}

export function removePrompt(deps: ApiDependencies, projectId: string, promptId: string) {
  return archivePrompt(deps.postgres.db, projectId, promptId);
}

export function addPromptVersion(
  deps: ApiDependencies,
  projectId: string,
  promptId: string,
  userId: string,
  input: PromptVersionCommit,
) {
  return createPromptVersion(deps.postgres.db, projectId, promptId, userId, input);
}

export function assignPromptLabel(
  deps: ApiDependencies,
  projectId: string,
  promptId: string,
  userId: string,
  input: PromptLabelInput,
) {
  return setPromptLabel(deps.postgres.db, projectId, promptId, userId, input);
}

export function fetchPromptLabelEvents(
  deps: ApiDependencies,
  projectId: string,
  promptId: string,
  query: PromptLabelQuery,
) {
  return listPromptLabelEvents(deps.postgres.db, projectId, promptId, query);
}

export function fetchPromptDeployment(
  deps: ApiDependencies,
  projectId: string,
  name: string,
  query: PromptDeploymentQuery,
) {
  return getPromptDeployment(deps.postgres.db, projectId, name, query);
}
