import { loadConfig } from "@lens/config";
import type {
  AlertIncident,
  EvaluationResult,
  EvaluationRun,
  NormalizedSpan,
  QualityGateInput,
} from "@lens/contracts";
import { decodeOtlpLogsRequest, normalizeOtlpLogsRequest } from "@lens/telemetry";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  archiveManagedDataset,
  archivePrompt,
  claimJobOutbox,
  compareEvaluationRuns,
  compareEvaluationRunAggregates,
  listRunResults,
  completeJobOutbox,
  createAlertChannel,
  createAlertRule,
  createClickHouse,
  createManagedDataset,
  createManagedDatasetVersion,
  createManagedDatasetWithCases,
  createPostgres,
  createPrompt,
  createPromptVersion,
  createQualityGate,
  deleteAlertChannel,
  deleteAlertRule,
  deleteManagedDatasetCase,
  deleteProjectTelemetry,
  deleteQualityGate,
  deleteTelemetryEntities,
  getAlertIncident,
  getAlertRule,
  getEvaluationDatasetDetail,
  getEvaluationRunDetail,
  getManagedDataset,
  getManagedDatasetVersion,
  getPrompt,
  getPromptDeployment,
  getPublishedManagedDataset,
  getPublishedManagedDatasetCases,
  getQualityGate,
  getSpan,
  getTrace,
  getTraceSummary,
  importManagedDatasetCases,
  insertEvaluationRuns,
  insertEvaluations,
  insertSpans,
  jobOutbox,
  jobOutboxValues,
  getAlertChannelWithConfig,
  listAlertChannels as listAlertChannelsPublic,
  listAlertRules,
  listEvaluationRuns,
  listEvaluationRunsForDataset,
  listIncidentDeliveries,
  listManagedDatasets,
  listPromptLabelEvents,
  listPrompts,
  listQualityGates,
  listTraces,
  loadDeliveryForDispatch,
  managedDataset,
  managedDatasetCase,
  managedDatasetVersion,
  materializeTrace,
  openAlertIncident,
  raiseAlertIncident,
  organization,
  project,
  publishManagedDatasetVersion,
  queryAlertContributorAnalysis,
  queryAlertMeasurement,
  queryAlertSignalSeries,
  queryMetrics,
  reconcileProjectRetention,
  retryJobOutbox,
  setPromptLabel,
  updateManagedDataset,
  updatePrompt,
  updateQualityGate,
  upsertManagedDatasetCase,
  user,
} from "../../src/index.js";
import { compareCases } from "../../src/evaluation-comparison.js";
import { runMigrations } from "../../src/migration-runner.js";

const projectId = "10000000-0000-4000-8000-000000000001";
const traceId = "1".repeat(32);
const rootSpanId = "1".repeat(16);
const generationSpanId = "2".repeat(16);
const now = new Date(Math.floor(Date.now() / 60_000) * 60_000 - 60_000);
const expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1_000).toISOString();
const unixNano = (offsetMs = 0) => (BigInt(now.getTime() + offsetMs) * 1_000_000n).toString();

describe("database integration", () => {
  const config = integrationConfig();
  const postgres = createPostgres(config);
  const clickhouse = createClickHouse(config);

  beforeAll(async () => {
    await runMigrations(config);
    await postgres.db
      .insert(organization)
      .values({ id: "integration-org", name: "Integration", slug: "integration" })
      .onConflictDoNothing();
    await postgres.db
      .insert(user)
      .values({ id: "integration-user", name: "Integration", email: "integration@lens.test" })
      .onConflictDoNothing();
    await postgres.db
      .insert(project)
      .values({
        id: projectId,
        organizationId: "integration-org",
        name: "Integration",
        slug: "integration",
      })
      .onConflictDoNothing();
  }, 30_000);

  afterAll(async () => {
    await deleteProjectTelemetry(clickhouse, projectId);
    await postgres.close();
    await clickhouse.close();
  });

  it("applies PostgreSQL and ClickHouse migrations idempotently", async () => {
    await runMigrations(config);
    const result = await clickhouse.query({
      query: "SELECT countDistinct(filename) AS count FROM schema_migrations",
      format: "JSONEachRow",
    });
    expect(await result.json<{ count: number }[]>()).toEqual([{ count: 15 }]);
    const tables = await postgres.sql<{ table_name: string }[]>`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name IN ('alert_incidents', 'alert_rules', 'data_deletion_requests', 'job_outbox', 'managed_dataset_cases', 'managed_dataset_versions', 'managed_datasets', 'mcp_tokens', 'prompt_label_events', 'prompt_labels', 'prompt_versions', 'prompts', 'projects', 'quality_gates')
      ORDER BY table_name
    `;
    expect(tables.map((row) => row.table_name)).toEqual([
      "alert_incidents",
      "alert_rules",
      "data_deletion_requests",
      "job_outbox",
      "managed_dataset_cases",
      "managed_dataset_versions",
      "managed_datasets",
      "mcp_tokens",
      "projects",
      "prompt_label_events",
      "prompt_labels",
      "prompt_versions",
      "prompts",
      "quality_gates",
    ]);
  });

  it("isolates prompt versions, serializes commits and deployments, and preserves rollback history", async () => {
    const otherProjectId = "10000000-0000-4000-8000-000000000099";
    await postgres.db
      .insert(project)
      .values({
        id: otherProjectId,
        organizationId: "integration-org",
        name: "Other prompts",
        slug: "other-prompts",
      })
      .onConflictDoNothing();
    const name = `integration/support-${crypto.randomUUID()}`;
    const created = await createPrompt(postgres.db, projectId, "integration-user", {
      name,
      content: { type: "text", template: "Initial {{question}}", config: { temperature: 0 } },
      labels: ["production"],
    });
    const other = await createPrompt(postgres.db, otherProjectId, "integration-user", {
      name,
      content: { type: "text", template: "Other tenant" },
      labels: ["production"],
    });
    try {
      expect(created.versions).toHaveLength(1);
      expect(await getPromptDeployment(postgres.db, projectId, name)).toMatchObject({
        name,
        version: 1,
        selector: { label: "production" },
        type: "text",
        template: "Initial {{question}}",
        messages: null,
        config: { temperature: 0 },
      });
      expect(await getPrompt(postgres.db, otherProjectId, created.id)).toBeUndefined();
      expect(await getPromptDeployment(postgres.db, otherProjectId, name)).toMatchObject({
        template: "Other tenant",
      });
      expect(
        await createPromptVersion(postgres.db, otherProjectId, created.id, "integration-user", {
          type: "text",
          template: "Forbidden",
        }),
      ).toBeUndefined();
      expect(
        await setPromptLabel(postgres.db, otherProjectId, created.id, "integration-user", {
          label: "production",
          version: 1,
        }),
      ).toBeUndefined();
      expect(await archivePrompt(postgres.db, otherProjectId, created.id)).toBe(false);

      await Promise.all(
        ["A", "B", "C"].map((content) =>
          createPromptVersion(postgres.db, projectId, created.id, "integration-user", {
            type: "chat",
            messages: [{ role: "user", content }],
            changeMessage: content,
          }),
        ),
      );
      const committed = await getPrompt(postgres.db, projectId, created.id);
      expect(committed?.versions.map((version) => version.version)).toEqual([4, 3, 2, 1]);
      expect(
        committed?.versions
          .flatMap((version) => (version.type === "chat" ? [version.changeMessage] : []))
          .sort(),
      ).toEqual(["A", "B", "C"]);
      expect(await getPromptDeployment(postgres.db, projectId, name)).toMatchObject({ version: 1 });
      expect(await getPromptDeployment(postgres.db, projectId, name, { version: 4 })).toMatchObject(
        {
          type: "chat",
          template: null,
          version: 4,
          selector: { version: 4 },
          labels: [],
        },
      );
      expect(
        await getPromptDeployment(postgres.db, projectId, name, {
          version: 2_147_483_647,
        }),
      ).toBe("unknown_version");
      await expect(
        getPromptDeployment(postgres.db, projectId, name, {
          version: Number.MAX_SAFE_INTEGER,
        }),
      ).rejects.toThrow();
      expect(await getPromptDeployment(postgres.db, projectId, name, { label: "missing" })).toBe(
        "no_deployment",
      );
      expect(
        await setPromptLabel(postgres.db, projectId, created.id, "integration-user", {
          label: "production",
          version: 99,
        }),
      ).toBe("unknown_version");

      await Promise.all(
        [2, 3, 4].map((version) =>
          setPromptLabel(postgres.db, projectId, created.id, "integration-user", {
            label: "production",
            version,
          }),
        ),
      );
      const deployed = await getPromptDeployment(postgres.db, projectId, name);

      if (typeof deployed !== "object") throw new Error("Expected deployed prompt");

      expect([2, 3, 4]).toContain(deployed.version);
      const concurrentEvents = await listPromptLabelEvents(postgres.db, projectId, created.id);
      expect(concurrentEvents).toHaveLength(4);

      let previous = 1;
      const remaining = concurrentEvents.filter((event) => event.fromVersion !== null);
      while (remaining.length > 0) {
        const index = remaining.findIndex((event) => event.fromVersion === previous);
        expect(index).toBeGreaterThanOrEqual(0);
        const [event] = remaining.splice(index, 1);

        if (event === undefined) throw new Error("Missing deployment transition");

        previous = event.toVersion;
      }
      expect(previous).toBe(deployed.version);

      await setPromptLabel(postgres.db, projectId, created.id, "integration-user", {
        label: "production",
        version: 1,
      });
      expect(await getPromptDeployment(postgres.db, projectId, name)).toMatchObject({
        version: 1,
        template: "Initial {{question}}",
      });
      expect(await listPromptLabelEvents(postgres.db, projectId, created.id)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ fromVersion: deployed.version, toVersion: 1 }),
        ]),
      );
      expect(await archivePrompt(postgres.db, projectId, created.id)).toBe(true);
      expect(await getPromptDeployment(postgres.db, projectId, name)).toBeUndefined();
      expect(
        await getPromptDeployment(postgres.db, projectId, name, { version: 1 }),
      ).toBeUndefined();
      expect(await listPrompts(postgres.db, projectId)).not.toEqual(
        expect.arrayContaining([expect.objectContaining({ id: created.id })]),
      );
      expect(await listPrompts(postgres.db, projectId, { includeArchived: true })).toEqual(
        expect.arrayContaining([expect.objectContaining({ id: created.id })]),
      );
      expect(
        await createPromptVersion(postgres.db, projectId, created.id, "integration-user", {
          type: "text",
          template: "Too late",
        }),
      ).toBeUndefined();
      expect(
        await setPromptLabel(postgres.db, projectId, created.id, "integration-user", {
          label: "production",
          version: 2,
        }),
      ).toBeUndefined();
      expect(await getPrompt(postgres.db, projectId, created.id)).toMatchObject({
        versionCount: 4,
      });
      expect(await getPromptDeployment(postgres.db, otherProjectId, name)).toMatchObject({
        version: 1,
        template: "Other tenant",
      });
    } finally {
      await postgres.sql`DELETE FROM prompts WHERE id IN (${created.id}, ${other.id})`;
    }
  });

  it("updates prompt metadata and rejects unknown prompts", async () => {
    const created = await createPrompt(postgres.db, projectId, "integration-user", {
      name: `integration/update-${crypto.randomUUID()}`,
      description: "Before",
      content: { type: "text", template: "Hello {{name}}" },
    });
    try {
      expect(
        await updatePrompt(postgres.db, projectId, created.id, { description: "After" }),
      ).toMatchObject({ description: "After", versionCount: 1 });
      expect(await getPrompt(postgres.db, projectId, created.id)).toMatchObject({
        description: "After",
      });
      expect(
        await updatePrompt(postgres.db, projectId, crypto.randomUUID(), { description: "Missing" }),
      ).toBeUndefined();
    } finally {
      await postgres.sql`DELETE FROM prompts WHERE id = ${created.id}`;
    }
  });

  it("leases, retries, and completes transactional outbox events", async () => {
    const start = new Date("2026-08-07T01:00:00.000Z");
    const [created] = await postgres.db
      .insert(jobOutbox)
      .values({
        ...jobOutboxValues({
          queue: "maintenance",
          name: "reconcile-retention",
          payload: { projectId },
        }),
        availableAt: start,
      })
      .returning();

    if (created === undefined) throw new Error("Expected an outbox event");

    const claimed = await claimJobOutbox(postgres.db, {
      batchSize: 10,
      leaseMs: 60_000,
      now: start,
    });
    expect(claimed).toContainEqual(expect.objectContaining({ id: created.id, attempts: 1 }));
    expect(
      await claimJobOutbox(postgres.db, { batchSize: 10, leaseMs: 60_000, now: start }),
    ).toHaveLength(0);

    await retryJobOutbox(postgres.db, created.id, new Error("redis unavailable"), 2_000, start);
    expect(
      await claimJobOutbox(postgres.db, {
        batchSize: 10,
        leaseMs: 60_000,
        now: new Date(start.getTime() + 1_000),
      }),
    ).toHaveLength(0);
    const retried = await claimJobOutbox(postgres.db, {
      batchSize: 10,
      leaseMs: 60_000,
      now: new Date(start.getTime() + 2_000),
    });
    expect(retried).toContainEqual(expect.objectContaining({ id: created.id, attempts: 2 }));

    await completeJobOutbox(postgres.db, created.id);
    expect(await postgres.db.select().from(jobOutbox).where(eq(jobOutbox.id, created.id))).toEqual(
      [],
    );
  });

  it("keeps an alert rule snapshot after deleting its rule", async () => {
    const rule = await createAlertRule(postgres.db, projectId, "integration-user", {
      name: "Integration errors",
      enabled: true,
      channelIds: [],
      kind: "trace_error_rate",
      threshold: 0.05,
      windowMinutes: 15,
      minimumSamples: 20,
      environment: "production",
      serviceName: undefined,
    });
    const stored = await getAlertRule(postgres.db, projectId, rule.id);

    if (!stored) throw new Error("Expected stored alert rule");

    expect(await listAlertRules(postgres.db, projectId)).toContainEqual(
      expect.objectContaining({ id: rule.id, name: "Integration errors" }),
    );
    await openAlertIncident(postgres.db, stored, {
      subjectKey: "threshold",
      summary: "Trace error rate breached",
      observedValue: 0.1,
      sampleCount: 25,
      evidence: { traceIds: [traceId] },
    });
    const [created] = await postgres.sql<{ id: string }[]>`
      SELECT id FROM alert_incidents WHERE rule_id = ${rule.id}
    `;

    if (!created) throw new Error("Expected alert incident");

    await deleteAlertRule(postgres.db, projectId, rule.id);
    const detail = await getAlertIncident(postgres.db, projectId, created.id);

    expect(detail?.incident).toMatchObject({ ruleId: null, status: "resolved" });
    expect(detail?.rule).toEqual(
      expect.objectContaining({
        name: "Integration errors",
        kind: "trace_error_rate",
        environment: "production",
      }),
    );
  });

  it("stores channels, creates pending deliveries, and detaches deleted channels", async () => {
    const channel = await createAlertChannel(postgres.db, projectId, "integration-user", {
      type: "webhook",
      name: "Integration hook",
      url: "https://example.com/hook",
      secret: "integration-secret-16",
    });
    const rule = await createAlertRule(postgres.db, projectId, "integration-user", {
      name: "Integration dispatch",
      enabled: true,
      kind: "trace_error_rate",
      threshold: 0.05,
      windowMinutes: 15,
      minimumSamples: 20,
      environment: "production",
      serviceName: undefined,
      channelIds: [channel.id],
    });
    const stored = await getAlertRule(postgres.db, projectId, rule.id);

    if (!stored) throw new Error("Expected stored alert rule");

    expect(stored.channelIds).toEqual([channel.id]);

    const withConfig = await getAlertChannelWithConfig(postgres.db, projectId, channel.id);
    expect(withConfig?.config).toEqual({
      url: "https://example.com/hook",
      secret: "integration-secret-16",
    });

    const publicChannels = await listAlertChannelsPublic(postgres.db, projectId);
    expect(publicChannels).toHaveLength(1);
    expect(publicChannels[0]).not.toHaveProperty("config");

    const breach = {
      subjectKey: "threshold",
      summary: "Trace error rate breached",
      observedValue: 0.1,
      sampleCount: 25,
      evidence: { traceIds: [traceId] },
    };
    await postgres.sql`ALTER TABLE job_outbox ADD CONSTRAINT reject_dispatch CHECK (name <> 'dispatch-alert') NOT VALID`;
    try {
      await expect(raiseAlertIncident(postgres.db, stored, breach)).rejects.toThrow();
    } finally {
      await postgres.sql`ALTER TABLE job_outbox DROP CONSTRAINT reject_dispatch`;
    }
    const incidentsFor = () =>
      postgres.sql<
        Array<{ id: string }>
      >`SELECT id FROM alert_incidents WHERE rule_id = ${rule.id}`;
    expect(await incidentsFor()).toHaveLength(0);

    const opened = await raiseAlertIncident(postgres.db, stored, breach);
    expect(opened.created).toBe(true);

    if (opened.incidentId === null) throw new Error("Expected opened incident id");

    expect(await raiseAlertIncident(postgres.db, stored, breach)).toEqual({
      incidentId: opened.incidentId,
      created: false,
    });
    expect(await incidentsFor()).toHaveLength(1);

    const deliveries = await listIncidentDeliveries(postgres.db, projectId, opened.incidentId);
    expect(deliveries).toHaveLength(1);
    expect(deliveries[0]).toMatchObject({
      incidentId: opened.incidentId,
      channelId: channel.id,
      channelName: "Integration hook",
      channelType: "webhook",
      status: "pending",
      attempts: 0,
      error: null,
      deliveredAt: null,
    });
    const queued = await postgres.sql`
      SELECT id FROM job_outbox
      WHERE name = 'dispatch-alert' AND payload->>'deliveryId' = ${deliveries[0]?.id ?? ""}
    `;
    expect(queued).toHaveLength(1);

    const payload = await loadDeliveryForDispatch(postgres.db, deliveries[0]?.id ?? "");
    expect(payload?.projectName).toBe("Integration");
    expect(payload?.channel?.id).toBe(channel.id);
    expect(payload?.incident).toMatchObject({ id: opened.incidentId, status: "open" });

    expect(await deleteAlertChannel(postgres.db, projectId, channel.id)).toBe(true);
    expect((await getAlertRule(postgres.db, projectId, rule.id))?.channelIds).toEqual([]);
    const afterDelete = await loadDeliveryForDispatch(postgres.db, deliveries[0]?.id ?? "");
    expect(afterDelete?.channel).toBeNull();
    expect(afterDelete?.delivery.channelId).toBeNull();
    expect(afterDelete?.delivery.channelName).toBe("Integration hook");
  });

  it("round-trips project-scoped quality gates", async () => {
    const input: QualityGateInput = {
      name: "Production",
      suiteName: "support",
      environment: "production",
      minimumCaseCount: 10,
      rules: [
        {
          type: "evaluation_threshold",
          metricName: "quality",
          measure: "pass_rate",
          operator: "gte",
          value: 0.9,
          evidence: { minimumValidCases: 10, maxInvalidRate: 0, maxUnknownRate: 0.05 },
        },
      ],
    };
    const created = await createQualityGate(postgres.db, projectId, input);
    expect(await getQualityGate(postgres.db, projectId, created.id)).toMatchObject(input);
    expect(await listQualityGates(postgres.db, projectId)).toHaveLength(1);
    const updated = await updateQualityGate(postgres.db, projectId, created.id, {
      ...input,
      name: "Updated",
    });
    expect(updated?.name).toBe("Updated");
    expect(await deleteQualityGate(postgres.db, projectId, created.id)).toBe(true);
    expect(await deleteQualityGate(postgres.db, projectId, created.id)).toBe(false);
  });

  it("manages immutable, versioned evaluation datasets", async () => {
    const name = `integration-${Date.now()}`;
    const created = await createManagedDataset(postgres.db, projectId, "integration-user", {
      name,
      description: "Managed integration cases",
    });
    const draft = created.draft;
    expect(draft).toMatchObject({ version: "v1", status: "draft", caseCount: 0 });

    if (draft === null) throw new Error("Expected a v1 draft");

    await upsertManagedDatasetCase(postgres.db, projectId, created.id, draft.id, {
      id: "case-1",
      input: { question: "Hello" },
      expected: "Hi",
    });
    const published = await publishManagedDatasetVersion(
      postgres.db,
      projectId,
      created.id,
      draft.id,
    );
    expect(published).toMatchObject({ status: "published", caseCount: 1 });
    expect(await getPublishedManagedDataset(postgres.db, projectId, name)).toMatchObject({
      version: "v1",
      items: [{ id: "case-1", expected: "Hi" }],
    });
    expect(
      await upsertManagedDatasetCase(postgres.db, projectId, created.id, draft.id, {
        id: "case-2",
        input: "immutable",
      }),
    ).toBeUndefined();
    const next = await createManagedDatasetVersion(
      postgres.db,
      projectId,
      created.id,
      "integration-user",
      "v2",
    );
    expect(next).toMatchObject({ status: "draft", items: [{ id: "case-1" }] });
    expect(
      await getManagedDatasetVersion(postgres.db, projectId, created.id, next?.id ?? ""),
    ).toMatchObject({
      version: "v2",
    });
    expect(await getManagedDataset(postgres.db, projectId, created.id)).toMatchObject({
      name,
      draft: { version: "v2" },
      latestPublished: { version: "v1" },
    });
    expect(
      await importManagedDatasetCases(postgres.db, projectId, created.id, next?.id ?? "", [
        { id: "case-1", input: "updated" },
        { id: "case-2", input: "new" },
      ]),
    ).toMatchObject({ items: [{ id: "case-1" }, { id: "case-2" }] });
    expect(
      await deleteManagedDatasetCase(postgres.db, projectId, created.id, next?.id ?? "", "case-2"),
    ).toBe(true);
    expect(
      await updateManagedDataset(postgres.db, projectId, created.id, { description: "Updated" }),
    ).toMatchObject({ description: "Updated" });
    expect(await listManagedDatasets(postgres.db, projectId)).toContainEqual(
      expect.objectContaining({ id: created.id, description: "Updated" }),
    );
    expect(await archiveManagedDataset(postgres.db, projectId, created.id)).toBe(true);
    expect(await archiveManagedDataset(postgres.db, projectId, created.id)).toBe(false);
    await postgres.db.delete(managedDataset).where(eq(managedDataset.id, created.id));

    const seeded = await createManagedDatasetWithCases(
      postgres.db,
      projectId,
      "integration-user",
      { name: `${name}-seeded` },
      "2026-08",
      [{ id: "seed", input: { prompt: "Hello" } }],
    );
    expect(seeded).toMatchObject({ draft: { caseCount: 1 } });
    await postgres.db.delete(managedDataset).where(eq(managedDataset.id, seeded.id));
  });

  it("hydrates only requested published dataset cases with project, name, and version isolation", async () => {
    const otherProject = crypto.randomUUID();
    const name = `bounded-hydration-${crypto.randomUUID()}`;
    const datasetIds: string[] = [];
    await postgres.db.insert(project).values({
      id: otherProject,
      organizationId: "integration-org",
      name: "Other hydration",
      slug: otherProject,
    });
    try {
      for (const [owner, datasetName, versions] of [
        [
          projectId,
          name,
          [
            ["V1", "published", 150],
            ["V2", "published", 1],
            ["draft", "draft", 1],
          ],
        ],
        [otherProject, name, [["V1", "published", 1]]],
        [projectId, `${name}-other`, [["V1", "published", 1]]],
      ] as const) {
        const datasetId = crypto.randomUUID();
        datasetIds.push(datasetId);
        await postgres.db.insert(managedDataset).values({
          id: datasetId,
          projectId: owner,
          name: datasetName,
          createdBy: "integration-user",
        });
        for (const [version, status, count] of versions) {
          const versionId = crypto.randomUUID();
          await postgres.db.insert(managedDatasetVersion).values({
            id: versionId,
            datasetId,
            version,
            status,
            createdBy: "integration-user",
            publishedAt: status === "published" ? new Date() : null,
          });
          await postgres.db.insert(managedDatasetCase).values(
            Array.from({ length: count }, (_, index) => ({
              versionId,
              caseId: `case-${index}`,
              position: index,
              item: {
                id: `case-${index}`,
                input: `${owner}/${datasetName}/${version}/${index}`,
                expected: "x".repeat(2048),
              },
            })),
          );
        }
      }
      const items = await getPublishedManagedDatasetCases(
        postgres.db,
        projectId,
        name.toUpperCase(),
        "v1",
        ["case-149", "case-0", "case-0", "absent"],
      );
      expect(items.map((item) => item.id).sort()).toEqual(["case-0", "case-149"]);
      expect(items.every((item) => String(item.input).startsWith(`${projectId}/${name}/V1/`))).toBe(
        true,
      );
      expect(
        await getPublishedManagedDatasetCases(postgres.db, projectId, name, "V2", [
          "case-0",
          "case-149",
        ]),
      ).toMatchObject([{ id: "case-0", input: `${projectId}/${name}/V2/0` }]);
      expect(
        await getPublishedManagedDatasetCases(postgres.db, projectId, name, "draft", ["case-0"]),
      ).toEqual([]);
      expect(
        await getPublishedManagedDatasetCases(postgres.db, crypto.randomUUID(), name, "v1", [
          "case-0",
        ]),
      ).toEqual([]);
      expect(
        await getPublishedManagedDatasetCases(postgres.db, projectId, "missing-dataset", "v1", [
          "case-0",
        ]),
      ).toEqual([]);
      expect(
        await getPublishedManagedDatasetCases(postgres.db, projectId, name, "missing-version", [
          "case-0",
        ]),
      ).toEqual([]);
      const ids = Array.from({ length: 100 }, (_, index) => `case-${index}`);
      expect(
        await getPublishedManagedDatasetCases(postgres.db, projectId, name, "v1", [...ids, ...ids]),
      ).toHaveLength(100);
      await expect(
        getPublishedManagedDatasetCases(postgres.db, projectId, name, "v1", [...ids, "case-100"]),
      ).rejects.toThrow("limited to 100");
      const select = vi.spyOn(postgres.db, "select");
      try {
        expect(
          await getPublishedManagedDatasetCases(postgres.db, projectId, name, "v1", []),
        ).toEqual([]);
        expect(select).not.toHaveBeenCalled();
      } finally {
        select.mockRestore();
      }
      expect(
        (await getPublishedManagedDataset(postgres.db, projectId, name, "v1"))?.items,
      ).toHaveLength(150);
      await archiveManagedDataset(postgres.db, projectId, datasetIds[0]!);
      expect(
        await getPublishedManagedDatasetCases(postgres.db, projectId, name, "v1", ["case-0"]),
      ).toEqual([]);
    } finally {
      for (const datasetId of datasetIds)
        await postgres.db.delete(managedDataset).where(eq(managedDataset.id, datasetId));
      await postgres.db.delete(project).where(eq(project.id, otherProject));
    }
  });

  it("inserts, materializes, queries, and deletes telemetry", async () => {
    const [root, generation] = spans();

    if (root === undefined || generation === undefined)
      throw new Error("Expected integration spans");

    await insertSpans(clickhouse, [{ ...generation, status: "error" }]);
    await materializeTrace(clickhouse, projectId, traceId);
    const partial = await listTraces(clickhouse, projectId, {
      statuses: ["running"],
      page: 1,
      pageSize: 10,
    });
    expect(partial.items[0]).toMatchObject({
      traceId,
      status: "running",
      spanCount: 1,
      errorCount: 1,
    });

    await insertSpans(clickhouse, [root]);
    await materializeTrace(clickhouse, projectId, traceId);

    const page = await listTraces(clickhouse, projectId, {
      statuses: ["ok"],
      models: ["gpt-test"],
      page: 1,
      pageSize: 10,
      sort: "startedAt",
      order: "desc",
    });
    expect(page).toMatchObject({ total: 1, pageCount: 1 });
    expect(page.items[0]).toMatchObject({
      traceId,
      spanCount: 2,
      generationCount: 1,
      errorCount: 1,
      model: "gpt-test",
      totalTokens: 15,
    });
    expect(await getTrace(clickhouse, projectId, traceId)).toMatchObject({
      summary: { traceId },
      spans: [{ spanId: rootSpanId }, { spanId: generationSpanId }],
    });
    await insertEvaluations(clickhouse, [evaluationResult()]);
    expect(
      await getTrace(clickhouse, projectId, traceId, {
        spanLimit: 1,
        includeEvaluationPayloads: false,
      }),
    ).toMatchObject({
      spans: [{ spanId: rootSpanId }],
      evaluations: [{ payload: null, metadata: {} }],
    });
    expect(
      await getSpan(clickhouse, projectId, traceId, generationSpanId, {
        includePayloads: false,
      }),
    ).toMatchObject({
      resourceAttributes: {},
      spanAttributes: {},
      events: [],
      links: [],
      input: null,
      output: null,
    });
    const metrics = await queryMetrics(
      clickhouse,
      projectId,
      "24h",
      new Date(now.getTime() + 2_000),
    );
    expect(metrics.current).toMatchObject({ traces: 1, spans: 2, generations: 1 });
    const measurement = await queryAlertMeasurement(
      clickhouse,
      {
        id: "30000000-0000-4000-8000-000000000001",
        projectId,
        name: "Slow traces",
        enabled: true,
        channelIds: [],
        kind: "trace_p95_latency_ms",
        threshold: 500,
        windowMinutes: 15,
        minimumSamples: 1,
        environment: "test",
        serviceName: "integration-service",
        lastEvaluatedAt: null,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
        consecutiveBreaches: 1,
        cooldownUntil: null,
      },
      new Date(now.getTime() + 2_000),
    );
    expect(measurement).toMatchObject({ sampleCount: 1, evidence: { traceIds: [traceId] } });
    const signal = await queryAlertSignalSeries(
      clickhouse,
      projectId,
      {
        name: "Slow traces",
        enabled: true,
        channelIds: [],
        kind: "trace_p95_latency_ms",
        threshold: 500,
        windowMinutes: 15,
        minimumSamples: 1,
        environment: "test",
        serviceName: "integration-service",
      },
      signalIncident("trace_p95_latency_ms"),
      new Date(now.getTime() + 2_000),
    );
    expect(signal?.points.some((point) => point.value === 1_000)).toBe(true);
    await expect(
      queryAlertContributorAnalysis(
        clickhouse,
        projectId,
        {
          name: "Slow traces",
          enabled: true,
          channelIds: [],
          kind: "trace_p95_latency_ms",
          threshold: 500,
          windowMinutes: 15,
          minimumSamples: 1,
          environment: "test",
          serviceName: "integration-service",
        },
        signalIncident("trace_p95_latency_ms"),
      ),
    ).resolves.toMatchObject({ hints: [], unavailableReason: "insufficient_data" });
    await expect(
      queryAlertSignalSeries(
        clickhouse,
        projectId,
        {
          name: "Tool errors",
          enabled: true,
          kind: "tool_error_rate",
          channelIds: [],
          threshold: 0.1,
          windowMinutes: 15,
          minimumSamples: 1,
          toolName: "search",
          environment: undefined,
          serviceName: undefined,
        },
        signalIncident("tool_error_rate"),
        new Date(now.getTime() + 2_000),
      ),
    ).resolves.not.toBeNull();

    await reconcileProjectRetention(clickhouse, projectId, 7);
  });

  it("round-trips evaluation runs, results, and dataset details", async () => {
    await insertEvaluationRuns(clickhouse, [evaluationRun()]);
    await insertEvaluations(clickhouse, [evaluationResult()]);

    const runs = await listEvaluationRuns(clickhouse, projectId, { page: 1, pageSize: 10 });
    expect(runs.items[0]).toMatchObject({ id: "run-1", results: 1, actualPassed: 1 });
    expect(await getEvaluationRunDetail(clickhouse, projectId, "run-1")).toMatchObject({
      run: { id: "run-1" },
      metrics: [{ metricName: "quality", passed: 1 }],
      cases: [{ caseId: "case-1", outcome: "pass" }],
    });
    expect(
      await getEvaluationDatasetDetail(clickhouse, projectId, "support-cases", "v1"),
    ).toMatchObject({
      name: "support-cases",
      selectedVersion: { version: "v1", status: "complete" },
      cases: [{ caseId: "case-1", conflict: false }],
    });
  });

  it("round-trips multi-trial evaluation attributes and groups per-trial consistency in ClickHouse", async () => {
    const trialRunId = "run-multi-trial";
    const trialTrace1 = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    const trialTrace2 = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
    await insertEvaluationRuns(clickhouse, [{ ...evaluationRun(), id: trialRunId }]);
    await insertEvaluations(clickhouse, [
      {
        ...evaluationResult(),
        id: "mt-t1-det",
        runId: trialRunId,
        caseId: "case-mt",
        trial: 1,
        trialCount: 2,
        cached: true,
        traceId: trialTrace1,
        metricName: "contains",
        metricProvider: null,
        metricModel: null,
        payload: { input: "q", expected: "a", output: "trial-1-out" },
      },
      {
        ...evaluationResult(),
        id: "mt-t2-judge",
        runId: trialRunId,
        caseId: "case-mt",
        trial: 2,
        trialCount: 2,
        cached: false,
        traceId: trialTrace2,
        metricName: "faithfulness",
        metricProvider: "openai",
        metricModel: "gpt-4.1",
        payload: { input: "q", expected: "a", output: "trial-2-out" },
      },
    ]);

    const detail = await getEvaluationRunDetail(clickhouse, projectId, trialRunId);
    expect(detail?.cases).toHaveLength(1);
    expect(detail?.cases[0]).toMatchObject({
      caseId: "case-mt",
      payloadConsistent: true,
      trialCount: 2,
      passedTrials: 2,
      cached: true,
      traceIds: [trialTrace1, trialTrace2],
    });
    expect(detail?.cases[0]?.trials).toMatchObject([
      {
        trial: 1,
        cached: true,
        traceId: trialTrace1,
        results: [{ id: "mt-t1-det", metricProvider: null, metricModel: null }],
      },
      {
        trial: 2,
        cached: false,
        traceId: trialTrace2,
        results: [{ id: "mt-t2-judge", metricProvider: "openai", metricModel: "gpt-4.1" }],
      },
    ]);
  });

  it("keeps the corrected terminal evaluation run after stale finishes and starts arrive", async () => {
    const id = "corrected-run";
    const records = [
      { eventName: "anvia.eval.run.started", timeUnixNano: unixNano(2_000), status: "running" },
      { eventName: "anvia.eval.run.finished", timeUnixNano: unixNano(), status: "completed" },
      {
        eventName: "anvia.eval.run.finished",
        timeUnixNano: (BigInt(unixNano()) + 1n).toString(),
        status: "failed",
      },
    ].map(({ eventName, timeUnixNano, status }) => ({
      eventName,
      timeUnixNano,
      attributes: Object.entries({
        "anvia.eval.run.id": id,
        "anvia.eval.suite.name": "support",
        "anvia.eval.run.started_at": now.toISOString(),
        "anvia.eval.run.completed_at": now.toISOString(),
        "anvia.eval.run.status": status,
        "anvia.eval.run.dataset.name": "corrected-dataset",
      }).map(([key, stringValue]) => ({ key, value: { stringValue } })),
    }));
    const request = decodeOtlpLogsRequest(
      new TextEncoder().encode(
        JSON.stringify({ resourceLogs: [{ scopeLogs: [{ logRecords: records }] }] }),
      ),
      "application/json",
    );
    const { runs } = normalizeOtlpLogsRequest(request, { projectId, retentionDays: 30, now });
    expect(runs).toHaveLength(3);
    const [start, stale, corrected] = runs as [EvaluationRun, EvaluationRun, EvaluationRun];
    await insertEvaluationRuns(clickhouse, [start, stale, corrected]);

    await insertEvaluationRuns(clickhouse, [stale]);
    await insertEvaluationRuns(clickhouse, [{ ...stale, stateVersion: 2 }]);
    await insertEvaluationRuns(clickhouse, [start]);
    const expected = { id, status: "failed", stateVersion: corrected.stateVersion };
    expect(await getEvaluationRunDetail(clickhouse, projectId, id)).toMatchObject({
      run: expected,
    });
    expect((await listEvaluationRuns(clickhouse, projectId, {})).items).toContainEqual(
      expect.objectContaining(expected),
    );
    expect(
      await listEvaluationRunsForDataset(clickhouse, projectId, "corrected-dataset", null),
    ).toEqual([expect.objectContaining(expected)]);
    await clickhouse.command({ query: "OPTIMIZE TABLE evaluation_runs FINAL" });
    expect(await getEvaluationRunDetail(clickhouse, projectId, id)).toMatchObject({
      run: expected,
    });
  });

  it("pages run fields before hydration while preserving global aggregate sorting", async () => {
    const isolatedProject = crypto.randomUUID();
    await insertEvaluationRuns(
      clickhouse,
      Array.from({ length: 26 }, (_, index) => ({
        ...evaluationRun(),
        projectId: isolatedProject,
        id: `paged-${String(index).padStart(2, "0")}`,
        startedAt: new Date(now.getTime() + index * 1_000).toISOString(),
      })),
    );
    await insertEvaluations(
      clickhouse,
      ["paged-00", "paged-00", "paged-25"].map((runId, index) => ({
        ...evaluationResult(),
        projectId: isolatedProject,
        id: `paged-result-${index}`,
        runId,
      })),
    );

    const first = await listEvaluationRuns(clickhouse, isolatedProject, {});
    expect(first).toMatchObject({ total: 26, page: 1, pageSize: 25, pageCount: 2 });
    expect(first.items).toHaveLength(25);
    expect(first.items[0]).toMatchObject({ id: "paged-25", results: 1 });
    expect(first.items.at(-1)).toMatchObject({ id: "paged-01", results: 0 });

    const second = await listEvaluationRuns(clickhouse, isolatedProject, { page: 2 });
    expect(second.items).toHaveLength(1);
    expect(second.items[0]).toMatchObject({ id: "paged-00", results: 2 });
    const byResults = await listEvaluationRuns(clickhouse, isolatedProject, { sort: "results" });
    expect(byResults.items[0]).toMatchObject({ id: "paged-00", results: 2 });
    expect(byResults.items[1]).toMatchObject({ id: "paged-25", results: 1 });
  });

  it("aggregates distinct usable metric cases and excludes unusable scores without loading cases", async () => {
    const isolatedProject = crypto.randomUUID();
    await insertEvaluationRuns(
      clickhouse,
      ["evidence-candidate", "evidence-baseline"].map((id) => ({
        ...evaluationRun(),
        id,
        projectId: isolatedProject,
      })),
    );
    const judgments: Array<Partial<EvaluationResult>> = [
      { caseId: "duplicate", outcome: "pass", numericValue: 1 },
      { caseId: "duplicate", outcome: "pass", numericValue: 1 },
      { caseId: "negative-control", outcome: "fail", numericValue: 0 },
      { caseId: "categorical", outcome: "pass", numericValue: null },
      { caseId: "invalid", outcome: "invalid", numericValue: 100 },
      { caseId: "unknown", outcome: "unknown", numericValue: 200 },
      { caseId: null, outcome: "pass", numericValue: 0 },
      { caseId: "other", metricName: "other-metric", outcome: "pass", numericValue: 1 },
    ];
    await insertEvaluations(
      clickhouse,
      judgments.map((judgment, index) => ({
        ...evaluationResult(),
        ...judgment,
        id: `evidence-${index}`,
        projectId: isolatedProject,
        runId: "evidence-candidate",
      })),
    );
    const comparison = await compareEvaluationRunAggregates(
      clickhouse,
      isolatedProject,
      "evidence-candidate",
      "evidence-baseline",
    );
    expect(
      comparison?.metrics.find((metric) => metric.metricName === "quality")?.candidate,
    ).toMatchObject({
      results: 7,
      passed: 4,
      failed: 1,
      invalid: 1,
      unknown: 1,
      validCaseCount: 3,
      validScoreCaseCount: 2,
      averageValidScore: 0.5,
    });
    expect(
      comparison?.metrics.find((metric) => metric.metricName === "other-metric")?.candidate
        ?.validCaseCount,
    ).toBe(1);
  });

  it("compares exact case changes without payload reads and pages run inspection", async () => {
    const isolatedProject = crypto.randomUUID();
    const candidateRunId = "bounded-candidate";
    const baselineRunId = "bounded-baseline";
    await insertEvaluationRuns(
      clickhouse,
      [candidateRunId, baselineRunId].map((id) => ({
        ...evaluationRun(),
        projectId: isolatedProject,
        id,
      })),
    );
    const fixtures: EvaluationResult[] = [];
    const outcomes = ["pass", "fail", "invalid", "unknown"] as const;
    for (const candidateOutcome of outcomes) {
      for (const baselineOutcome of outcomes) {
        for (const [runId, outcome] of [
          [candidateRunId, candidateOutcome],
          [baselineRunId, baselineOutcome],
        ] as const) {
          const caseId = `${candidateOutcome}-${baselineOutcome}`;
          fixtures.push({
            ...evaluationResult(),
            projectId: isolatedProject,
            id: `${runId}-${caseId}`,
            runId,
            caseId,
            outcome,
          });
        }
      }
    }
    fixtures.push(
      {
        ...evaluationResult(),
        projectId: isolatedProject,
        id: "new-failure",
        runId: candidateRunId,
        caseId: "new",
        outcome: "invalid",
        numericValue: null,
        categoricalValue: "bad",
        traceId: null,
      },
      {
        ...evaluationResult(),
        projectId: isolatedProject,
        id: "removed",
        runId: baselineRunId,
        caseId: "removed",
        outcome: "unknown",
      },
      {
        ...evaluationResult(),
        projectId: isolatedProject,
        id: "null-case",
        runId: candidateRunId,
        caseId: null,
        outcome: "fail",
      },

      {
        ...evaluationResult(),
        projectId: isolatedProject,
        id: "zz-duplicate",
        runId: candidateRunId,
        caseId: "pass-pass",
        outcome: "fail",
      },
    );
    await insertEvaluations(clickhouse, fixtures);
    const expected = compareCases(
      await listRunResults(clickhouse, isolatedProject, candidateRunId),
      await listRunResults(clickhouse, isolatedProject, baselineRunId),
    );
    const first = await compareEvaluationRuns(
      clickhouse,
      isolatedProject,
      candidateRunId,
      baselineRunId,
    );
    expect(first?.caseChanges).toEqual(expected);
    expect(first?.caseChangesTruncated).toBe(false);
    const query = vi.spyOn(clickhouse, "query");
    try {
      const aggregate = await compareEvaluationRunAggregates(
        clickhouse,
        isolatedProject,
        candidateRunId,
        baselineRunId,
      );
      expect(aggregate).not.toHaveProperty("caseChanges");
      expect(aggregate?.metrics).toEqual(first?.metrics);
      expect(query).toHaveBeenCalledTimes(8);
      expect(
        query.mock.calls.every(
          ([args]) => !args.query.includes("payload") && !args.query.includes("per_run AS"),
        ),
      ).toBe(true);
      query.mockClear();
      const detail = await getEvaluationRunDetail(clickhouse, isolatedProject, candidateRunId);
      expect(query).toHaveBeenCalledTimes(5);
      expect(
        query.mock.calls.filter(([args]) => args.query.includes("count() AS total")),
      ).toHaveLength(0);
      expect(detail?.resultsPage?.pageCount).toBe(1);
    } finally {
      query.mockRestore();
    }
    await insertEvaluations(
      clickhouse,
      Array.from({ length: 250 }, (_, index) => ({
        ...evaluationResult(),
        projectId: isolatedProject,
        id: `extra-${index}`,
        runId: candidateRunId,
        caseId: `extra-${index}`,
        outcome: "fail" as const,
      })),
    );
    const comparison = await compareEvaluationRuns(
      clickhouse,
      isolatedProject,
      candidateRunId,
      baselineRunId,
    );
    expect(comparison?.caseChangeCounts.new_failure).toBe(252);
    expect(comparison?.caseChanges).toHaveLength(100);
    expect(comparison?.caseChangesTruncated).toBe(true);
    const page1 = await getEvaluationRunDetail(clickhouse, isolatedProject, candidateRunId);
    const page2 = await getEvaluationRunDetail(clickhouse, isolatedProject, candidateRunId, {
      page: 2,
    });
    const page3 = await getEvaluationRunDetail(clickhouse, isolatedProject, candidateRunId, {
      page: 3,
    });
    expect(page1?.run.results).toBe(269);
    expect(page1?.resultsPage).toEqual({ page: 1, pageSize: 100, total: 269, pageCount: 3 });
    expect(page1?.results).toHaveLength(100);
    expect(page2?.results).toHaveLength(100);
    expect(page3?.results).toHaveLength(69);
    expect(
      new Set([...page1!.results, ...page2!.results, ...page3!.results].map((item) => item.id))
        .size,
    ).toBe(269);
    await deleteProjectTelemetry(clickhouse, isolatedProject);
  });

  it("warns only when compared runs differ in dataset or prompt identity", async () => {
    await insertEvaluationRuns(clickhouse, [
      evaluationRun(),
      {
        ...evaluationRun(),
        id: "run-other-prompt",
        promptName: "support/triage",
        promptVersion: "4",
        ingestVersion: (BigInt(unixNano()) + 3n).toString(),
      },
      {
        ...evaluationRun(),
        id: "run-same-prompt",
        ingestVersion: (BigInt(unixNano()) + 4n).toString(),
      },
    ]);

    const differing = await compareEvaluationRuns(
      clickhouse,
      projectId,
      "run-1",
      "run-other-prompt",
    );
    expect(differing?.warnings).toEqual(
      expect.arrayContaining(["Runs use different prompts", "Runs use different prompt versions"]),
    );

    const matching = await compareEvaluationRuns(clickhouse, projectId, "run-1", "run-same-prompt");
    expect(matching?.warnings).not.toContain("Runs use different prompts");
    expect(matching?.warnings).not.toContain("Runs use different prompt versions");

    expect(
      await compareEvaluationRuns(clickhouse, projectId, "run-1", crypto.randomUUID()),
    ).toBeUndefined();
  });

  it("deletes sessions, traces, and runs with their safe cascades", async () => {
    await insertSpans(clickhouse, spans());
    await materializeTrace(clickhouse, projectId, traceId);
    const linked = await clickhouse.query({
      query: `SELECT id FROM evaluation_results FINAL
              WHERE project_id = {projectId:UUID} AND toString(trace_id) = {traceId:String}`,
      query_params: { projectId, traceId },
      format: "JSONEachRow",
    });
    expect(await linked.json()).toEqual([{ id: "result-1" }]);
    await deleteTelemetryEntities(clickhouse, projectId, "session", ["session-1"]);
    expect(await getTrace(clickhouse, projectId, traceId)).toBeUndefined();
    expect(await getEvaluationRunDetail(clickhouse, projectId, "run-1")).toMatchObject({
      run: { id: "run-1", results: 0 },
      results: [],
    });

    await deleteTelemetryEntities(clickhouse, projectId, "evaluation_run", ["run-1"]);
    expect(await getEvaluationRunDetail(clickhouse, projectId, "run-1")).toBeUndefined();

    await insertEvaluationRuns(clickhouse, [
      { ...evaluationRun(), id: "run-delete", datasetName: null, datasetVersion: null },
    ]);
    await insertEvaluations(clickhouse, [
      { ...evaluationResult(), id: "result-delete", runId: "run-delete", traceId: null },
    ]);
    await deleteTelemetryEntities(clickhouse, projectId, "evaluation_run", ["run-delete"]);
    const deletedRunResults = await clickhouse.query({
      query: `SELECT count() AS count FROM evaluation_results FINAL
              WHERE project_id = {projectId:UUID} AND id = 'result-delete'`,
      query_params: { projectId },
      format: "JSONEachRow",
    });
    expect(await deletedRunResults.json()).toEqual([{ count: 0 }]);

    const nextTraceId = "2".repeat(32);
    await insertSpans(
      clickhouse,
      spans().map((span) => ({ ...span, traceId: nextTraceId, sessionId: "session-2" })),
    );
    await materializeTrace(clickhouse, projectId, nextTraceId);
    await insertEvaluationRuns(clickhouse, [
      { ...evaluationRun(), id: "run-2", datasetName: null, datasetVersion: null },
    ]);
    await insertEvaluations(clickhouse, [
      { ...evaluationResult(), id: "result-2", runId: "run-2", traceId: nextTraceId },
    ]);

    await deleteTelemetryEntities(clickhouse, projectId, "trace", [nextTraceId]);
    expect(await getTrace(clickhouse, projectId, nextTraceId)).toBeUndefined();
    expect(await getEvaluationRunDetail(clickhouse, projectId, "run-2")).toMatchObject({
      run: { id: "run-2", results: 0 },
      results: [],
    });
  });

  it("preserves representative metadata fallbacks and tag order during materialization", async () => {
    const [baseRoot, baseChild] = spans();

    if (baseRoot === undefined || baseChild === undefined)
      throw new Error("Expected integration spans");

    const fallbackTraceId = "3".repeat(32);
    const firstRootSpanId = "3".repeat(16);
    const laterRootSpanId = "4".repeat(16);
    const childSpanId = "5".repeat(16);
    await insertSpans(clickhouse, [
      {
        ...baseChild,
        traceId: fallbackTraceId,
        spanId: childSpanId,
        parentSpanId: firstRootSpanId,
        startTimeUnixNano: unixNano(),
        endTimeUnixNano: unixNano(100),
        userId: "child-user",
        sessionId: "child-session",
        tags: ["child", "shared"],
        version: "child-version",
        release: "child-release",
        serviceVersion: "child-service-version",
        model: "child-model",
      },
      {
        ...baseRoot,
        traceId: fallbackTraceId,
        spanId: firstRootSpanId,
        name: "first-root",
        traceName: "",
        status: "error",
        startTimeUnixNano: unixNano(200),
        endTimeUnixNano: unixNano(300),
        userId: null,
        sessionId: "",
        tags: ["first-root", "shared"],
        version: "",
        environment: "",
        release: null,
        serviceVersion: null,
      },
      {
        ...baseRoot,
        traceId: fallbackTraceId,
        spanId: laterRootSpanId,
        name: "later-root",
        traceName: "Later root",
        startTimeUnixNano: unixNano(400),
        endTimeUnixNano: unixNano(500),
        userId: "later-root-user",
        sessionId: "later-root-session",
        tags: ["later-root"],
        version: "later-root-version",
        release: "later-root-release",
        serviceVersion: "later-root-service-version",
      },
    ]);

    await materializeTrace(clickhouse, projectId, fallbackTraceId);

    expect(await getTraceSummary(clickhouse, projectId, fallbackTraceId)).toMatchObject({
      traceId: fallbackTraceId,
      name: "",
      status: "error",
      userId: "child-user",
      sessionId: "",
      tags: ["child", "shared", "first-root", "later-root"],
      model: "child-model",
      environment: "default",
      release: "child-release",
      version: "",
      serviceVersion: "child-service-version",
    });
  });
});

function signalIncident(kind: AlertIncident["kind"]): AlertIncident {
  return {
    id: "20000000-0000-4000-8000-000000000001",
    projectId,
    ruleId: "30000000-0000-4000-8000-000000000001",
    ruleName: "Integration alert",
    kind,
    status: "open",
    summary: "Signal breached",
    observedValue: 1,
    threshold: 0.5,
    sampleCount: 1,
    evidence: {},
    firstTriggeredAt: now.toISOString(),
    lastTriggeredAt: now.toISOString(),
    acknowledgedAt: null,
    acknowledgedBy: null,
    resolvedAt: null,
    resolvedBy: null,
    resolution: null,
  };
}

function integrationConfig() {
  const required = ["POSTGRES_URL", "CLICKHOUSE_URL", "REDIS_URL"] as const;
  for (const key of required) {
    if (process.env[key] === undefined) throw new Error(`${key} is required for integration tests`);
  }
  return loadConfig({
    NODE_ENV: "test",
    POSTGRES_URL: process.env.POSTGRES_URL as string,
    CLICKHOUSE_URL: process.env.CLICKHOUSE_URL as string,
    REDIS_URL: process.env.REDIS_URL as string,
    LOG_LEVEL: "error",
  });
}

function spans(): NormalizedSpan[] {
  const common = {
    projectId,
    traceId,
    traceState: "",
    kind: 1,
    status: "ok" as const,
    statusMessage: "",
    serviceName: "integration-service",
    scopeName: "integration",
    scopeVersion: "1.0.0",
    resourceAttributes: {},
    spanAttributes: {},
    events: [],
    links: [],
    userId: "customer-1",
    sessionId: "session-1",
    tags: ["integration"],
    version: "v1",
    environment: "test",
    release: "release-1",
    serviceVersion: "1.0.0",
    cachedInputTokens: 0,
    inputCost: null,
    outputCost: null,
    totalCost: null,
    input: null,
    output: null,
    expiresAt,
    ingestedAt: now.toISOString(),
    ingestVersion: unixNano(),
  };
  return [
    {
      ...common,
      spanId: rootSpanId,
      parentSpanId: null,
      name: "support-agent",
      observationKind: "agent",
      startTimeUnixNano: unixNano(),
      endTimeUnixNano: unixNano(1_000),
      durationNano: "1000000000",
      traceName: "Support request",
      model: null,
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      ingestedAt: new Date(now.getTime() + 1_000).toISOString(),
      ingestVersion: unixNano(1_000),
    },
    {
      ...common,
      spanId: generationSpanId,
      parentSpanId: rootSpanId,
      name: "generation",
      observationKind: "generation",
      startTimeUnixNano: unixNano(100),
      endTimeUnixNano: unixNano(600),
      durationNano: "500000000",
      traceName: null,
      model: "gpt-test",
      inputTokens: 10,
      outputTokens: 5,
      totalTokens: 15,
    },
  ];
}

function evaluationRun(): EvaluationRun {
  return {
    projectId,
    id: "run-1",
    status: "completed",
    suiteName: "support",
    startedAt: now.toISOString(),
    completedAt: new Date(now.getTime() + 1_000).toISOString(),
    durationMs: 1_000,
    caseCount: 1,
    metricNames: ["quality"],
    passed: 1,
    failed: 0,
    invalid: 0,
    serviceName: "integration-service",
    environment: "test",
    release: "release-1",
    datasetName: "support-cases",
    datasetVersion: "v1",
    promptName: "support/reply",
    promptVersion: "5",
    metadata: {},
    expiresAt,
    ingestedAt: now.toISOString(),
    ingestVersion: (BigInt(unixNano()) + 1n).toString(),
    stateVersion: 2,
  };
}

function evaluationResult(): EvaluationResult {
  return {
    projectId,
    id: "result-1",
    runId: "run-1",
    timestamp: now.toISOString(),
    traceId,
    observationId: generationSpanId,
    responseId: null,
    suiteName: "support",
    caseId: "case-1",
    trial: null,
    trialCount: null,
    cached: null,
    metricName: "quality",
    metricProvider: null,
    metricModel: null,
    outcome: "pass",
    dataType: "BOOLEAN",
    numericValue: 1,
    categoricalValue: null,
    explanation: "correct",
    payload: { input: "question", expected: "answer", output: "answer" },
    payloadStatus: "captured",
    configId: null,
    serviceName: "integration-service",
    environment: "test",
    release: "release-1",
    metadata: {},
    source: "telemetry",
    reviewer: null,
    expiresAt,
    ingestedAt: now.toISOString(),
    ingestVersion: (BigInt(unixNano()) + 2n).toString(),
  };
}
