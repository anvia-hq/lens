import type {
  ManagedDatasetCaseInput,
  ManagedDatasetInput,
  ManagedDatasetUpdate,
} from "@lens/contracts";
import {
  archiveManagedDataset,
  createManagedDataset,
  createManagedDatasetVersion,
  createManagedDatasetWithCases,
  deleteManagedDatasetCase,
  getEvaluationDatasetDetail,
  getManagedDataset,
  getManagedDatasetVersion,
  getPublishedManagedDataset,
  importManagedDatasetCases,
  listManagedDatasets,
  publishManagedDatasetVersion,
  updateManagedDataset,
  upsertManagedDatasetCase,
} from "@lens/db";
import type { ApiDependencies } from "../../utils/types.js";

export function fetchManagedDatasets(deps: ApiDependencies, projectId: string) {
  return listManagedDatasets(deps.postgres.db, projectId);
}

export function addManagedDataset(
  deps: ApiDependencies,
  projectId: string,
  userId: string,
  input: ManagedDatasetInput,
) {
  return createManagedDataset(deps.postgres.db, projectId, userId, input);
}

export function fetchObservedDatasetForImport(
  deps: ApiDependencies,
  projectId: string,
  sourceName: string,
  sourceVersion: string | null | undefined,
) {
  return getEvaluationDatasetDetail(deps.clickhouse, projectId, sourceName, sourceVersion);
}

export function addManagedDatasetWithCases(
  deps: ApiDependencies,
  projectId: string,
  userId: string,
  input: ManagedDatasetInput,
  version: string,
  items: ManagedDatasetCaseInput[],
) {
  return createManagedDatasetWithCases(deps.postgres.db, projectId, userId, input, version, items);
}

export function fetchManagedDataset(deps: ApiDependencies, projectId: string, datasetId: string) {
  return getManagedDataset(deps.postgres.db, projectId, datasetId);
}

export function editManagedDataset(
  deps: ApiDependencies,
  projectId: string,
  datasetId: string,
  input: ManagedDatasetUpdate,
) {
  return updateManagedDataset(deps.postgres.db, projectId, datasetId, input);
}

export function removeManagedDataset(deps: ApiDependencies, projectId: string, datasetId: string) {
  return archiveManagedDataset(deps.postgres.db, projectId, datasetId);
}

export function addManagedDatasetVersion(
  deps: ApiDependencies,
  projectId: string,
  datasetId: string,
  userId: string,
  version: string,
) {
  return createManagedDatasetVersion(deps.postgres.db, projectId, datasetId, userId, version);
}

export function fetchManagedDatasetVersion(
  deps: ApiDependencies,
  projectId: string,
  datasetId: string,
  versionId: string,
) {
  return getManagedDatasetVersion(deps.postgres.db, projectId, datasetId, versionId);
}

export function saveManagedDatasetCase(
  deps: ApiDependencies,
  projectId: string,
  datasetId: string,
  versionId: string,
  input: ManagedDatasetCaseInput,
) {
  return upsertManagedDatasetCase(deps.postgres.db, projectId, datasetId, versionId, input);
}

export function bulkImportManagedDatasetCases(
  deps: ApiDependencies,
  projectId: string,
  datasetId: string,
  versionId: string,
  items: ManagedDatasetCaseInput[],
) {
  return importManagedDatasetCases(deps.postgres.db, projectId, datasetId, versionId, items);
}

export function removeManagedDatasetCase(
  deps: ApiDependencies,
  projectId: string,
  datasetId: string,
  versionId: string,
  caseId: string,
) {
  return deleteManagedDatasetCase(deps.postgres.db, projectId, datasetId, versionId, caseId);
}

export function publishDatasetVersion(
  deps: ApiDependencies,
  projectId: string,
  datasetId: string,
  versionId: string,
) {
  return publishManagedDatasetVersion(deps.postgres.db, projectId, datasetId, versionId);
}

export function fetchPublishedManagedDataset(
  deps: ApiDependencies,
  projectId: string,
  name: string,
  version: string | undefined,
) {
  return getPublishedManagedDataset(deps.postgres.db, projectId, name, version);
}
