import { spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { pnpmCommand } from "./pnpm-command.mjs";

const ROOT_DIR = resolve(import.meta.dirname, "..");
const ENV_PATH = resolve(ROOT_DIR, ".env");
const DEMO_EMAIL = "demo@lens.local";
const DEMO_PROJECT_ID = "11111111-1111-4111-8111-111111111111";

const SEED_PROMPTS = [
  {
    name: "support-concierge",
    description: "Primary customer support agent system and response policy.",
    labels: ["production"],
    changeMessage: "Initial production support concierge prompt",
    content: {
      type: "chat",
      messages: [
        {
          role: "system",
          content:
            "You are Support Concierge for Acme AI. Verify shipment, refund, and account status before proposing credits or links. Keep answers concise and cite policy thresholds accurately.",
        },
        {
          role: "user",
          content: "Customer channel: {{channel}}\nCustomer message: {{message}}",
        },
      ],
      config: { model: "gpt-4.1-mini", temperature: 0.2 },
    },
    followUpVersion: {
      type: "chat",
      changeMessage: "Tighten escalation handoff for high-value refund requests",
      messages: [
        {
          role: "system",
          content:
            "You are Support Concierge for Acme AI. Verify order eligibility before issuing shipping credits up to $15 or prepaid returns within 30 days. Escalate disputes above $250 to billing operations.",
        },
        {
          role: "user",
          content: "Customer channel: {{channel}}\nCustomer message: {{message}}",
        },
      ],
      config: { model: "gpt-4.1-mini", temperature: 0.15 },
    },
    followUpLabel: "staging",
  },
  {
    name: "incident-commander-triage",
    description: "Runbook-grounded triage template for production incident alerts.",
    labels: ["production"],
    changeMessage: "Initial incident triage template",
    content: {
      type: "text",
      template:
        "Analyze the alert for {{service}} in {{region}}. Correlate recent deployments, summarize probable root cause, propose rollback steps, and list the owning team to page.",
      config: { model: "claude-sonnet-4-5", temperature: 0.1 },
    },
  },
];

const SEED_ALERT_RULES = [
  {
    name: "Checkout error rate spike",
    kind: "trace_error_rate",
    enabled: true,
    channelIds: [],
    threshold: 0.05,
    windowMinutes: 60,
    minimumSamples: 5,
    environment: "production",
  },
  {
    name: "Support agent p95 latency regression",
    kind: "trace_p95_latency_ms",
    enabled: true,
    channelIds: [],
    threshold: 2500,
    windowMinutes: 60,
    minimumSamples: 5,
    serviceName: "customer-support-agent",
  },
];

const EXTRA_PROJECTS = [
  {
    name: "Customer Support Copilot",
    slug: "customer-support-copilot",
    serviceName: "support-copilot",
    environment: "production",
    models: ["gpt-4.1-mini", "claude-sonnet-4-5"],
    tools: ["lookup_order", "issue_shipping_credit", "verify_return_window"],
    traceNames: [
      "Resolve delayed shipment",
      "Check return eligibility",
      "Apply loyalty credit",
      "Update delivery address",
    ],
    traceCount: 18,
    errorEvery: 8,
    suiteName: "support-policy-v2",
    prompt: {
      name: "copilot-triage-system",
      description: "System policy for support ticket triage and automated credit checks.",
      labels: ["production"],
      changeMessage: "Initial support copilot triage prompt",
      content: {
        type: "chat",
        messages: [
          {
            role: "system",
            content:
              "Classify incoming tickets, verify order records via lookup_order, and propose policy-compliant resolutions.",
          },
          { role: "user", content: "Ticket: {{ticket}}" },
        ],
        config: { model: "gpt-4.1-mini", temperature: 0.2 },
      },
    },
    alertRule: {
      name: "Support copilot error threshold",
      kind: "trace_error_rate",
      enabled: true,
      channelIds: [],
      threshold: 0.08,
      windowMinutes: 60,
      minimumSamples: 5,
      serviceName: "support-copilot",
    },
  },
  {
    name: "Code Review Agents",
    slug: "code-review-agents",
    serviceName: "pr-reviewer",
    environment: "production",
    models: ["claude-sonnet-4-5", "gpt-4.1"],
    tools: ["fetch_pr_diff", "check_type_contracts", "scan_migration_safety"],
    traceNames: [
      "Review API auth middleware diff",
      "Audit Postgres migration safety",
      "Check queue retry idempotency",
      "Verify OTLP schema validation",
    ],
    traceCount: 16,
    errorEvery: 10,
    suiteName: "pr-review-precision",
    prompt: {
      name: "diff-reviewer-policy",
      description: "Focused review rubric prioritizing correctness, migrations, and security.",
      labels: ["production"],
      changeMessage: "Initial PR review rubric",
      content: {
        type: "text",
        template:
          "Review pull request {{pr_number}} diff. Flag security issues, breaking schema changes, and race conditions with line references.",
        config: { model: "claude-sonnet-4-5", temperature: 0.1 },
      },
    },
    alertRule: {
      name: "PR reviewer latency budget",
      kind: "trace_p95_latency_ms",
      enabled: true,
      channelIds: [],
      threshold: 4000,
      windowMinutes: 60,
      minimumSamples: 5,
      serviceName: "pr-reviewer",
    },
  },
  {
    name: "Billing & Finance Ops",
    slug: "billing-finance-ops",
    serviceName: "billing-analyst",
    environment: "production",
    models: ["gpt-4.1", "gemini-2.5-pro"],
    tools: ["query_usage_ledger", "reconcile_invoice", "check_seat_tier"],
    traceNames: [
      "Explain enterprise overage invoice",
      "Reconcile monthly seat proration",
      "Draft credit memo summary",
      "Audit metered token billing",
    ],
    traceCount: 14,
    errorEvery: 6,
    suiteName: "billing-accuracy-suite",
    prompt: {
      name: "invoice-variance-explainer",
      description: "Explains metered overage charges using verified ledger rows.",
      labels: ["production"],
      changeMessage: "Initial billing explanation template",
      content: {
        type: "text",
        template:
          "Summarize invoice variance for account {{account_id}} in period {{period}}. Cite exact line items from query_usage_ledger.",
        config: { model: "gpt-4.1", temperature: 0.05 },
      },
    },
    alertRule: {
      name: "Billing tool error monitor",
      kind: "tool_error_rate",
      enabled: true,
      channelIds: [],
      threshold: 0.05,
      windowMinutes: 60,
      minimumSamples: 4,
      serviceName: "billing-analyst",
    },
  },
  {
    name: "Research & RAG Pipeline",
    slug: "research-rag-pipeline",
    serviceName: "rag-researcher",
    environment: "production",
    models: ["gemini-2.5-pro", "gpt-4.1-mini"],
    tools: ["vector_search", "rerank_passages", "extract_citations"],
    traceNames: [
      "Synthesize architecture brief",
      "Answer multi-hop policy question",
      "Compare quarterly usage trends",
      "Verify compliance citations",
    ],
    traceCount: 20,
    errorEvery: 12,
    suiteName: "rag-faithfulness-v3",
    prompt: {
      name: "grounded-citation-synth",
      description: "Requires inline source citations for every factual claim.",
      labels: ["production"],
      changeMessage: "Initial RAG grounded synthesis prompt",
      content: {
        type: "chat",
        messages: [
          {
            role: "system",
            content:
              "Answer strictly from retrieved passages. Quote source IDs inline and state clearly when evidence is insufficient.",
          },
          { role: "user", content: "Question: {{question}}\nContext: {{passages}}" },
        ],
        config: { model: "gemini-2.5-pro", temperature: 0.15 },
      },
    },
    alertRule: {
      name: "RAG p95 retrieval latency",
      kind: "trace_p95_latency_ms",
      enabled: true,
      channelIds: [],
      threshold: 3200,
      windowMinutes: 60,
      minimumSamples: 5,
      serviceName: "rag-researcher",
    },
  },
  {
    name: "Staging Sandbox",
    slug: "staging-sandbox",
    serviceName: "sandbox-canary",
    environment: "staging",
    models: ["gpt-4.1-mini", "claude-haiku-4-5"],
    tools: ["call_canary_api", "validate_json_output", "simulate_retry"],
    traceNames: [
      "Canary prompt regression check",
      "Tool timeout recovery probe",
      "Structured JSON schema stress test",
      "Fallback model routing test",
    ],
    traceCount: 12,
    errorEvery: 4,
    suiteName: "staging-canary-smoke",
    prompt: {
      name: "canary-structured-router",
      description: "Canary prompt testing strict JSON tool-call routing.",
      labels: ["staging"],
      changeMessage: "Initial canary routing prompt",
      content: {
        type: "text",
        template: "Route request {{request_id}} to the matching tool and return valid JSON.",
        config: { model: "gpt-4.1-mini", temperature: 0.1 },
      },
    },
    alertRule: {
      name: "Staging canary failure rate",
      kind: "trace_error_rate",
      enabled: true,
      channelIds: [],
      threshold: 0.15,
      windowMinutes: 60,
      minimumSamples: 4,
      environment: "staging",
    },
  },
  {
    name: "Legacy Support Bot",
    slug: "legacy-support-bot",
    serviceName: "legacy-support-bot",
    environment: "production",
    ageOffsetDays: 8,
    models: ["gpt-4.1-mini", "claude-haiku-4-5"],
    tools: ["lookup_legacy_ticket", "fetch_faq_article"],
    traceNames: [
      "Answer legacy billing FAQ",
      "Lookup archived support ticket",
      "Forward escalation note",
    ],
    traceCount: 10,
    errorEvery: 5,
    suiteName: "legacy-faq-baseline",
    prompt: {
      name: "legacy-faq-responder",
      description: "Archived FAQ responder kept for historical trace comparison.",
      labels: ["production"],
      changeMessage: "Final legacy FAQ prompt before migration",
      content: {
        type: "text",
        template: "Answer customer FAQ {{question}} using fetch_faq_article.",
        config: { model: "gpt-4.1-mini", temperature: 0.2 },
      },
    },
    alertRule: {
      name: "Legacy bot error threshold",
      kind: "trace_error_rate",
      enabled: true,
      channelIds: [],
      threshold: 0.1,
      windowMinutes: 60,
      minimumSamples: 3,
      serviceName: "legacy-support-bot",
    },
  },
];

function stripQuotes(value) {
  if (
    value.length >= 2 &&
    ((value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'")))
  ) {
    return value.slice(1, -1);
  }

  return value;
}

async function loadDotEnv(filePath) {
  let raw;

  try {
    raw = await readFile(filePath, "utf8");
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
      return {};
    }

    throw error;
  }

  const parsed = {};

  for (const line of raw.split(/\r?\n/u)) {
    const trimmed = line.trim();

    if (trimmed === "" || trimmed.startsWith("#")) continue;

    const separator = trimmed.indexOf("=");

    if (separator === -1) continue;

    const key = trimmed.slice(0, separator).trim();
    const value = stripQuotes(trimmed.slice(separator + 1).trim());

    if (key !== "") parsed[key] = value;
  }

  return parsed;
}

function runPnpm(args, env) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(...pnpmCommand(args), {
      cwd: ROOT_DIR,
      env,
      stdio: "inherit",
    });
    child.once("error", reject);
    child.once("exit", (code, signal) => {
      if (code === 0) resolvePromise();
      else reject(new Error(`pnpm ${args.join(" ")} exited with ${code ?? signal}`));
    });
  });
}

function createApiClient(baseUrl, origin) {
  let cookie = "";

  async function request(path, options = {}) {
    const headers = {
      Origin: origin,
    };

    if (options.body !== undefined) {
      headers["Content-Type"] = "application/json";
    }

    if (options.authorization !== undefined) {
      headers.Authorization = options.authorization;
    } else if (cookie !== "") {
      headers.Cookie = cookie;
    }

    const response = await fetch(`${baseUrl}${path}`, {
      method: options.method ?? (options.body === undefined ? "GET" : "POST"),
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: AbortSignal.timeout(15_000),
    });

    const setCookies = response.headers.getSetCookie();

    if (setCookies.length > 0 && options.authorization === undefined) {
      cookie = setCookies.map((value) => value.split(";")[0]).join("; ");
    }

    const text = await response.text();
    let data = null;

    if (text.length > 0) {
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
    }

    return { ok: response.ok, status: response.status, data };
  }

  return { request, resetCookie: () => (cookie = "") };
}

async function isApiHealthy(baseUrl) {
  try {
    const response = await fetch(`${baseUrl}/health/ready`, {
      signal: AbortSignal.timeout(3_000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

function otlpAttr(key, value) {
  if (typeof value === "number") {
    return Number.isInteger(value)
      ? { key, value: { intValue: String(value) } }
      : { key, value: { doubleValue: value } };
  }

  if (typeof value === "boolean") {
    return { key, value: { boolValue: value } };
  }

  return { key, value: { stringValue: String(value) } };
}

function buildProjectOtlpBatch(spec, nowMs) {
  const spans = [];
  const traceRefs = [];
  const users = ["user-elena", "user-marcus", "user-priya", "user-daniel", "user-sara"];
  const anchorMs = nowMs - (spec.ageOffsetDays ?? 0) * 86_400_000;

  for (let index = 0; index < spec.traceCount; index += 1) {
    const traceId = randomBytes(16).toString("hex");
    const rootSpanId = randomBytes(8).toString("hex");
    const toolSpanId = randomBytes(8).toString("hex");
    const genSpanId = randomBytes(8).toString("hex");
    const isError = (index + 1) % spec.errorEvery === 0;
    const model = spec.models[index % spec.models.length];
    const toolName = spec.tools[index % spec.tools.length];
    const traceName = spec.traceNames[index % spec.traceNames.length];
    const userId = users[index % users.length];
    const sessionId = `${spec.slug}-session-${(index % 4) + 1}`;
    const offsetMinutes = index === 0 ? 0 : Math.round((index / spec.traceCount) * 22 * 60);
    const startMs = anchorMs - offsetMinutes * 60_000;
    const toolDurationMs = 90 + (index % 5) * 45;
    const genDurationMs = 420 + (index % 7) * 210;
    const totalDurationMs = toolDurationMs + genDurationMs + 85;
    const inputTokens = 650 + (index % 6) * 280;
    const outputTokens = 180 + (index % 5) * 95;
    const inputCost = Number((inputTokens * 0.0000018).toFixed(6));
    const outputCost = Number((outputTokens * 0.0000072).toFixed(6));
    const totalCost = Number((inputCost + outputCost).toFixed(6));

    const toNano = (ms) => String(BigInt(ms) * 1_000_000n);

    spans.push(
      {
        traceId,
        spanId: rootSpanId,
        name: `agent.${spec.serviceName}`,
        kind: 1,
        startTimeUnixNano: toNano(startMs),
        endTimeUnixNano: toNano(startMs + totalDurationMs),
        status: isError ? { code: 2, message: "Upstream provider timeout" } : { code: 1 },
        attributes: [
          otlpAttr("anvia.run.id", `run-${spec.slug}-${index + 1}`),
          otlpAttr("anvia.trace.name", traceName),
          otlpAttr("langfuse.trace.name", traceName),
          otlpAttr("langfuse.user.id", userId),
          otlpAttr("langfuse.session.id", sessionId),
          otlpAttr("langfuse.version", "v1.4.2"),
          otlpAttr(
            "langfuse.observation.input",
            JSON.stringify({ prompt: `${traceName} for ${userId}`, channel: "api" }),
          ),
          otlpAttr(
            "langfuse.observation.output",
            JSON.stringify(
              isError
                ? { error: "Upstream provider timeout after retry" }
                : { status: "completed", summary: `${traceName} resolved successfully.` },
            ),
          ),
        ],
      },
      {
        traceId,
        spanId: toolSpanId,
        parentSpanId: rootSpanId,
        name: `tool.${toolName}`,
        kind: 1,
        startTimeUnixNano: toNano(startMs + 25),
        endTimeUnixNano: toNano(startMs + 25 + toolDurationMs),
        status:
          isError && index % 2 === 0 ? { code: 2, message: `${toolName} failed` } : { code: 1 },
        attributes: [
          otlpAttr("anvia.tool.name", toolName),
          otlpAttr("gen_ai.operation.name", "execute_tool"),
          otlpAttr("gen_ai.tool.name", toolName),
          otlpAttr("langfuse.observation.type", "tool"),
          otlpAttr("langfuse.observation.input", JSON.stringify({ tool: toolName, userId })),
          otlpAttr("langfuse.observation.output", JSON.stringify({ ok: !isError, tool: toolName })),
        ],
      },
      {
        traceId,
        spanId: genSpanId,
        parentSpanId: rootSpanId,
        name: `gen_ai.${model}`,
        kind: 3,
        startTimeUnixNano: toNano(startMs + 45 + toolDurationMs),
        endTimeUnixNano: toNano(startMs + 45 + toolDurationMs + genDurationMs),
        status: isError ? { code: 2, message: "Model completion interrupted" } : { code: 1 },
        attributes: [
          otlpAttr("anvia.generation.model", model),
          otlpAttr("gen_ai.operation.name", "chat"),
          otlpAttr("gen_ai.request.model", model),
          otlpAttr("gen_ai.response.model", model),
          otlpAttr("gen_ai.usage.input_tokens", inputTokens),
          otlpAttr("gen_ai.usage.output_tokens", outputTokens),
          otlpAttr("anvia.usage.input_cost", inputCost),
          otlpAttr("anvia.usage.output_cost", outputCost),
          otlpAttr("anvia.usage.total_cost", totalCost),
          otlpAttr("langfuse.observation.type", "generation"),
          otlpAttr(
            "langfuse.observation.input",
            JSON.stringify([{ role: "user", content: `${traceName} (${sessionId})` }]),
          ),
          otlpAttr(
            "langfuse.observation.output",
            JSON.stringify({
              role: "assistant",
              content: isError ? "Request failed." : `Completed ${traceName} via ${toolName}.`,
            }),
          ),
        ],
      },
    );

    traceRefs.push({ traceId, rootSpanId, isError, startMs });
  }

  const tracesPayload = {
    resourceSpans: [
      {
        resource: {
          attributes: [
            otlpAttr("service.name", spec.serviceName),
            otlpAttr("service.version", "1.4.2"),
            otlpAttr("deployment.environment", spec.environment),
          ],
        },
        scopeSpans: [{ spans }],
      },
    ],
  };

  const runId = randomUUID();
  const runStartMs = anchorMs - 45 * 60_000;
  const runEndMs = runStartMs + 18_400;
  const toNano = (ms) => String(BigInt(ms) * 1_000_000n);
  const logRecords = [
    {
      timeUnixNano: toNano(runStartMs),
      eventName: "anvia.eval.run.started",
      attributes: [
        otlpAttr("anvia.eval.run.id", runId),
        otlpAttr("anvia.eval.suite.name", spec.suiteName),
        otlpAttr("anvia.eval.run.status", "running"),
        otlpAttr("anvia.eval.run.started_at", new Date(runStartMs).toISOString()),
      ],
    },
  ];

  for (const [caseIndex, ref] of traceRefs.slice(0, 6).entries()) {
    const score = ref.isError ? 0.42 : Number((0.86 + (caseIndex % 3) * 0.04).toFixed(2));
    logRecords.push({
      traceId: ref.traceId,
      spanId: ref.rootSpanId,
      timeUnixNano: toNano(runStartMs + (caseIndex + 1) * 2_000),
      eventName: "gen_ai.evaluation.result",
      attributes: [
        otlpAttr("anvia.eval.run.id", runId),
        otlpAttr("anvia.eval.suite.name", spec.suiteName),
        otlpAttr("anvia.eval.case.id", `case-${caseIndex + 1}`),
        otlpAttr("gen_ai.evaluation.name", "task_accuracy"),
        otlpAttr("gen_ai.evaluation.score.value", score),
        otlpAttr("anvia.eval.outcome", ref.isError ? "fail" : "pass"),
        otlpAttr(
          "gen_ai.evaluation.explanation",
          ref.isError
            ? "Tool or model call failed before completing the policy checklist."
            : "Response matched expected rubric and cited verified tool output.",
        ),
      ],
    });
  }

  logRecords.push({
    timeUnixNano: toNano(runEndMs),
    eventName: "anvia.eval.run.finished",
    attributes: [
      otlpAttr("anvia.eval.run.id", runId),
      otlpAttr("anvia.eval.suite.name", spec.suiteName),
      otlpAttr("anvia.eval.run.status", "completed"),
      otlpAttr("anvia.eval.run.started_at", new Date(runStartMs).toISOString()),
      otlpAttr("anvia.eval.run.completed_at", new Date(runEndMs).toISOString()),
      otlpAttr("anvia.eval.run.duration_ms", 18_400),
    ],
  });

  const logsPayload = {
    resourceLogs: [
      {
        resource: {
          attributes: [
            otlpAttr("service.name", spec.serviceName),
            otlpAttr("deployment.environment", spec.environment),
          ],
        },
        scopeLogs: [{ logRecords }],
      },
    ],
  };

  return { tracesPayload, logsPayload };
}

async function seedPromptsForProject(client, projectId, prompts) {
  const existingResponse = await client.request(`/api/v1/projects/${projectId}/prompts`);

  if (!existingResponse.ok) {
    throw new Error(`Failed to list prompts for ${projectId}: HTTP ${existingResponse.status}`);
  }

  const existingNames = new Set((existingResponse.data?.items ?? []).map((item) => item.name));
  let created = 0;

  for (const spec of prompts) {
    if (existingNames.has(spec.name)) continue;

    const createResponse = await client.request(`/api/v1/projects/${projectId}/prompts`, {
      body: {
        name: spec.name,
        description: spec.description,
        content: spec.content,
        changeMessage: spec.changeMessage,
        labels: spec.labels,
      },
    });

    if (!createResponse.ok) {
      throw new Error(`Failed to create prompt ${spec.name}: HTTP ${createResponse.status}`);
    }

    created += 1;

    if (spec.followUpVersion !== undefined && createResponse.data?.id) {
      const versionResponse = await client.request(
        `/api/v1/projects/${projectId}/prompts/${createResponse.data.id}/versions`,
        { body: spec.followUpVersion },
      );

      if (
        versionResponse.ok &&
        spec.followUpLabel !== undefined &&
        versionResponse.data?.version !== undefined
      ) {
        await client.request(
          `/api/v1/projects/${projectId}/prompts/${createResponse.data.id}/labels`,
          {
            method: "PUT",
            body: {
              label: spec.followUpLabel,
              version: versionResponse.data.version,
            },
          },
        );
      }
    }
  }

  return created;
}

async function seedAlertRulesForProject(client, projectId, rules) {
  const existingResponse = await client.request(`/api/v1/projects/${projectId}/alert-rules`);

  if (!existingResponse.ok) {
    throw new Error(`Failed to list alert rules for ${projectId}: HTTP ${existingResponse.status}`);
  }

  const existingNames = new Set((existingResponse.data?.items ?? []).map((item) => item.name));
  let created = 0;

  for (const rule of rules) {
    if (existingNames.has(rule.name)) continue;

    const createResponse = await client.request(`/api/v1/projects/${projectId}/alert-rules`, {
      body: rule,
    });

    if (!createResponse.ok) {
      throw new Error(`Failed to create alert rule ${rule.name}: HTTP ${createResponse.status}`);
    }

    created += 1;
  }

  return created;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

function assertLocalTarget(urlString, label, allowNonLocal) {
  if (allowNonLocal) return;

  const parsed = new URL(urlString);

  if (!LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error(
      `Refusing to seed non-local ${label} (${parsed.hostname}). Set LENS_ALLOW_SEED=1 in process env to override.`,
    );
  }
}

async function runClickHouseQuery(env, query, queryParams = {}) {
  const baseUrl = env.CLICKHOUSE_URL || "http://localhost:8123";
  const database = env.CLICKHOUSE_DATABASE || "lens";
  const username = env.CLICKHOUSE_USERNAME || "lens";
  const password = env.CLICKHOUSE_PASSWORD ?? "lens";
  const url = new URL("/", baseUrl);
  url.searchParams.set("database", database);

  for (const [key, value] of Object.entries(queryParams)) {
    url.searchParams.set(`param_${key}`, String(value));
  }

  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}`,
      "Content-Type": "text/plain; charset=utf-8",
    },
    body: query,
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`ClickHouse query failed (HTTP ${response.status}): ${body}`);
  }
}

async function waitForProjectTraces(client, projectId, expectedCount, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const [tracesCheck, runsCheck] = await Promise.all([
      client.request(`/api/v1/projects/${projectId}/traces?limit=1&range=30d`),
      client.request(`/api/v1/projects/${projectId}/evaluation-runs?limit=1&range=30d`),
    ]);

    if (
      tracesCheck.ok &&
      runsCheck.ok &&
      Number(tracesCheck.data?.total ?? 0) >= expectedCount &&
      Number(runsCheck.data?.total ?? 0) >= 1
    ) {
      return;
    }

    await new Promise((resolvePromise) => setTimeout(resolvePromise, 400));
  }

  throw new Error(
    `Timed out waiting for ${expectedCount} seeded traces and evaluation run to materialize for ${projectId}`,
  );
}

async function backdateProjectIngestionTimestamps(env, projectId) {
  if (!UUID_PATTERN.test(projectId)) {
    throw new Error(`Invalid project ID for backdating: ${projectId}`);
  }

  const statements = [
    "ALTER TABLE spans UPDATE ingested_at = toDateTime64(end_time, 3, 'UTC') WHERE project_id = {projectId:UUID} SETTINGS mutations_sync = 1",
    "ALTER TABLE trace_summaries UPDATE last_seen_at = toDateTime64(ended_at, 3, 'UTC') WHERE project_id = {projectId:UUID} SETTINGS mutations_sync = 1",
    "ALTER TABLE evaluation_results UPDATE ingested_at = timestamp WHERE project_id = {projectId:UUID} SETTINGS mutations_sync = 1",
    "ALTER TABLE evaluation_runs UPDATE ingested_at = coalesce(completed_at, started_at) WHERE project_id = {projectId:UUID} SETTINGS mutations_sync = 1",
  ];

  for (const statement of statements) {
    await runClickHouseQuery(env, statement, { projectId });
  }
}

async function revokeSeedKey(client, projectId, keyId) {
  if (!keyId) return;

  await client.request(`/api/v1/projects/${projectId}/keys/${keyId}`, { method: "DELETE" });
}

async function seedExtraProjects(client, env) {
  const projectsResponse = await client.request("/api/v1/projects");

  if (!projectsResponse.ok) {
    throw new Error(`Failed to list projects: HTTP ${projectsResponse.status}`);
  }

  const bySlug = new Map((projectsResponse.data?.items ?? []).map((item) => [item.slug, item]));
  const nowMs = Date.now();
  let projectsCreated = 0;
  let telemetryProjectsSeeded = 0;
  let promptsCreated = 0;
  let alertRulesCreated = 0;

  for (const spec of EXTRA_PROJECTS) {
    let target = bySlug.get(spec.slug);

    if (target === undefined) {
      const createdResponse = await client.request("/api/v1/projects", {
        body: { name: spec.name, slug: spec.slug },
      });

      if (!createdResponse.ok || !createdResponse.data?.id) {
        throw new Error(
          `Failed to create project ${spec.name}: HTTP ${createdResponse.status} ${JSON.stringify(createdResponse.data)}`,
        );
      }

      target = createdResponse.data;
      projectsCreated += 1;
    }

    const tracesCheck = await client.request(
      `/api/v1/projects/${target.id}/traces?limit=1&range=30d`,
    );

    if (!tracesCheck.ok) {
      throw new Error(
        `Failed to check existing traces for ${spec.name}: HTTP ${tracesCheck.status}`,
      );
    }

    const hasTraces = (tracesCheck.data?.items?.length ?? 0) > 0;

    if (!hasTraces) {
      const keyResponse = await client.request(`/api/v1/projects/${target.id}/keys`, {
        body: { name: "Dev seed exporter" },
      });

      if (!keyResponse.ok || !keyResponse.data?.publicKey || !keyResponse.data?.secretKey) {
        throw new Error(`Failed to create API key for ${spec.name}: HTTP ${keyResponse.status}`);
      }

      const authorization = `Basic ${Buffer.from(`${keyResponse.data.publicKey}:${keyResponse.data.secretKey}`).toString("base64")}`;
      const { tracesPayload, logsPayload } = buildProjectOtlpBatch(spec, nowMs);

      try {
        const traceIngest = await client.request("/api/public/otel/v1/traces", {
          body: tracesPayload,
          authorization,
        });

        if (!traceIngest.ok) {
          throw new Error(
            `Failed to ingest traces for ${spec.name}: HTTP ${traceIngest.status} ${JSON.stringify(traceIngest.data)}`,
          );
        }

        const evalIngest = await client.request("/api/public/otel/v1/logs", {
          body: logsPayload,
          authorization,
        });

        if (!evalIngest.ok) {
          throw new Error(
            `Failed to ingest evaluations for ${spec.name}: HTTP ${evalIngest.status} ${JSON.stringify(evalIngest.data)}`,
          );
        }
      } finally {
        await revokeSeedKey(client, target.id, keyResponse.data?.id);
      }

      telemetryProjectsSeeded += 1;

      if ((spec.ageOffsetDays ?? 0) > 0) {
        await waitForProjectTraces(client, target.id, spec.traceCount);
        await backdateProjectIngestionTimestamps(env, target.id);
      }
    }

    promptsCreated += await seedPromptsForProject(client, target.id, [spec.prompt]);
    alertRulesCreated += await seedAlertRulesForProject(client, target.id, [spec.alertRule]);
  }

  return {
    totalExtraProjects: EXTRA_PROJECTS.length,
    projectsCreated,
    telemetryProjectsSeeded,
    promptsCreated,
    alertRulesCreated,
  };
}

async function ensureExtraUser(baseUrl, origin, ownerClient, extraUser) {
  const membersResponse = await ownerClient.request("/api/v1/members");

  if (!membersResponse.ok) {
    throw new Error(`Failed to list members: HTTP ${membersResponse.status}`);
  }

  const alreadyMember = (membersResponse.data?.members ?? []).some(
    (entry) => entry.email?.toLowerCase() === extraUser.email.toLowerCase(),
  );

  if (alreadyMember) {
    return { status: "existing" };
  }

  const inviteResponse = await ownerClient.request("/api/auth/organization/invite-member", {
    body: {
      email: extraUser.email,
      role: extraUser.role,
      organizationId: membersResponse.data?.organization?.id,
    },
  });

  if (!inviteResponse.ok || !inviteResponse.data?.id) {
    throw new Error(
      `Failed to invite ${extraUser.email}: HTTP ${inviteResponse.status} ${JSON.stringify(inviteResponse.data)}`,
    );
  }

  const claimClient = createApiClient(baseUrl, origin);
  const claimResponse = await claimClient.request("/api/auth/claim-invitation", {
    body: {
      invitationId: inviteResponse.data.id,
      name: extraUser.name,
      password: extraUser.password,
    },
  });

  if (!claimResponse.ok) {
    throw new Error(
      `Failed to claim invitation for ${extraUser.email}: HTTP ${claimResponse.status} ${JSON.stringify(claimResponse.data)}`,
    );
  }

  return { status: "created", password: extraUser.password };
}

const rawArgs = process.argv.slice(2);
const cliArgs = rawArgs[0] === "--" ? rawArgs.slice(1) : rawArgs;

const { values } = parseArgs({
  args: cliArgs,
  options: {
    "api-url": { type: "string" },
    origin: { type: "string" },
    password: { type: "string" },
    email: { type: "string" },
    name: { type: "string" },
    role: { type: "string", default: "admin" },
    "skip-migrate": { type: "boolean", default: false },
  },
});

const dotEnv = await loadDotEnv(ENV_PATH);
const { LENS_ALLOW_SEED: _ignoredAllowSeed, ...safeDotEnv } = dotEnv;
const mergedEnv = { ...safeDotEnv, ...process.env };
const allowSeedExplicitly = process.env.LENS_ALLOW_SEED === "1";

if (mergedEnv.NODE_ENV === "production" && !allowSeedExplicitly) {
  throw new Error(
    "Refusing to seed in production. Set LENS_ALLOW_SEED=1 in process env to confirm.",
  );
}

const apiPort = mergedEnv.API_PORT || "3001";
const apiUrl = values["api-url"] ?? mergedEnv.LENS_API_URL ?? `http://127.0.0.1:${apiPort}`;
const clickHouseUrl = mergedEnv.CLICKHOUSE_URL || "http://localhost:8123";
assertLocalTarget(apiUrl, "API", allowSeedExplicitly);
assertLocalTarget(clickHouseUrl, "ClickHouse", allowSeedExplicitly);

const explicitPassword = values.password ?? process.env.LENS_SEED_DEMO_PASSWORD;
const demoPassword = explicitPassword ?? `lens-dev-${randomBytes(12).toString("base64url")}`;
const seedEnv = {
  ...mergedEnv,
  LENS_SEED_DEMO_PASSWORD: demoPassword,
};

if (!values["skip-migrate"]) {
  await runPnpm(["db:migrate"], seedEnv);
}

await runPnpm(["db:seed"], seedEnv);

const origin =
  values.origin ?? mergedEnv.WEB_ORIGIN ?? mergedEnv.PUBLIC_APP_URL ?? "http://localhost:3000";

if (!(await isApiHealthy(apiUrl))) {
  console.log(
    `\nAPI not reachable at ${apiUrl}; skipped API-backed projects, prompts, alerts, and login check.`,
  );
  process.exit(0);
}

const ownerClient = createApiClient(apiUrl, origin);
const signInResponse = await ownerClient.request("/api/auth/sign-in/email", {
  body: {
    email: DEMO_EMAIL,
    password: demoPassword,
  },
});

if (!signInResponse.ok) {
  console.log(
    `\nCould not sign in as ${DEMO_EMAIL} (HTTP ${signInResponse.status}). ` +
      "If the demo user already existed from a prior seed, pass --password <existing-password> to seed API-backed projects, prompts, and alert rules.",
  );
  process.exit(0);
}

async function seedInsightFixtures(client, projectId) {
  const insightsResponse = await client.request(`/api/v1/projects/${projectId}/insights?range=24h`);

  if (!insightsResponse.ok) {
    throw new Error(`Failed to check existing insights: HTTP ${insightsResponse.status}`);
  }

  const categories = new Set((insightsResponse.data?.items ?? []).map((item) => item.category));

  if (categories.has("tool_loop") && categories.has("silent_tool_error")) {
    return 0;
  }

  const keyResponse = await client.request(`/api/v1/projects/${projectId}/keys`, {
    body: { name: "Dev insights seed exporter" },
  });

  if (!keyResponse.ok || !keyResponse.data?.publicKey || !keyResponse.data?.secretKey) {
    throw new Error(`Failed to create insights seed key: HTTP ${keyResponse.status}`);
  }

  const authorization = `Basic ${Buffer.from(`${keyResponse.data.publicKey}:${keyResponse.data.secretKey}`).toString("base64")}`;
  const nowMs = Date.now();
  const toNano = (ms) => String(BigInt(ms) * 1_000_000n);
  const spans = [];

  for (let idx = 0; idx < 3; idx += 1) {
    const traceId = randomBytes(16).toString("hex");
    const rootSpanId = randomBytes(8).toString("hex");
    const startMs = nowMs - (25 + idx * 35) * 60_000;
    const totalMs = 5_800 + idx * 450;

    spans.push({
      traceId,
      spanId: rootSpanId,
      name: "agent.customer-support-agent",
      kind: 1,
      startTimeUnixNano: toNano(startMs),
      endTimeUnixNano: toNano(startMs + totalMs),
      status: { code: 1 },
      attributes: [
        otlpAttr("anvia.trace.name", "Resolve delayed shipment"),
        otlpAttr("langfuse.trace.name", "Resolve delayed shipment"),
        otlpAttr("langfuse.user.id", `user-loop-${idx + 1}`),
        otlpAttr("langfuse.session.id", `insights-loop-session-${idx + 1}`),
        otlpAttr(
          "langfuse.observation.input",
          JSON.stringify({ prompt: "Find international customs delay policy for order #8821" }),
        ),
        otlpAttr(
          "langfuse.observation.output",
          JSON.stringify({ status: "completed", note: "Returned fallback policy summary" }),
        ),
      ],
    });

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const toolStart = startMs + 80 + attempt * 650;
      spans.push({
        traceId,
        spanId: randomBytes(8).toString("hex"),
        parentSpanId: rootSpanId,
        name: "tool.search_knowledge_base",
        kind: 1,
        startTimeUnixNano: toNano(toolStart),
        endTimeUnixNano: toNano(toolStart + 420),
        status: { code: 1 },
        attributes: [
          otlpAttr("anvia.tool.name", "search_knowledge_base"),
          otlpAttr("gen_ai.operation.name", "execute_tool"),
          otlpAttr("gen_ai.tool.name", "search_knowledge_base"),
          otlpAttr("langfuse.observation.type", "tool"),
          otlpAttr(
            "langfuse.observation.input",
            JSON.stringify({ query: "customs hold policy", attempt: attempt + 1 }),
          ),
          otlpAttr("langfuse.observation.output", JSON.stringify({ matches: [], retry: true })),
        ],
      });
    }

    spans.push({
      traceId,
      spanId: randomBytes(8).toString("hex"),
      parentSpanId: rootSpanId,
      name: "gen_ai.gpt-4.1-mini",
      kind: 3,
      startTimeUnixNano: toNano(startMs + 3_500),
      endTimeUnixNano: toNano(startMs + totalMs - 60),
      status: { code: 1 },
      attributes: [
        otlpAttr("anvia.generation.model", "gpt-4.1-mini"),
        otlpAttr("gen_ai.operation.name", "chat"),
        otlpAttr("gen_ai.request.model", "gpt-4.1-mini"),
        otlpAttr("gen_ai.response.model", "gpt-4.1-mini"),
        otlpAttr("gen_ai.usage.input_tokens", 14_200 + idx * 1_100),
        otlpAttr("gen_ai.usage.output_tokens", 540),
        otlpAttr("anvia.usage.total_cost", 0.029),
        otlpAttr("langfuse.observation.type", "generation"),
      ],
    });
  }

  for (let idx = 0; idx < 3; idx += 1) {
    const traceId = randomBytes(16).toString("hex");
    const rootSpanId = randomBytes(8).toString("hex");
    const startMs = nowMs - (15 + idx * 40) * 60_000;
    const totalMs = 2_450 + idx * 280;

    spans.push(
      {
        traceId,
        spanId: rootSpanId,
        name: "agent.customer-support-agent",
        kind: 1,
        startTimeUnixNano: toNano(startMs),
        endTimeUnixNano: toNano(startMs + totalMs),
        status: { code: 1 },
        attributes: [
          otlpAttr("anvia.trace.name", "Check return eligibility"),
          otlpAttr("langfuse.trace.name", "Check return eligibility"),
          otlpAttr("langfuse.user.id", `user-silent-${idx + 1}`),
          otlpAttr("langfuse.session.id", `insights-silent-session-${idx + 1}`),
          otlpAttr(
            "langfuse.observation.input",
            JSON.stringify({ prompt: "Am I eligible for priority return shipping?" }),
          ),
          otlpAttr(
            "langfuse.observation.output",
            JSON.stringify({ status: "completed", answer: "Standard return window applies." }),
          ),
        ],
      },
      {
        traceId,
        spanId: randomBytes(8).toString("hex"),
        parentSpanId: rootSpanId,
        name: "tool.get_customer_context",
        kind: 1,
        startTimeUnixNano: toNano(startMs + 40),
        endTimeUnixNano: toNano(startMs + 710),
        status: { code: 2, message: "CRM profile cache miss after 2 retries" },
        attributes: [
          otlpAttr("anvia.tool.name", "get_customer_context"),
          otlpAttr("gen_ai.operation.name", "execute_tool"),
          otlpAttr("gen_ai.tool.name", "get_customer_context"),
          otlpAttr("langfuse.observation.type", "tool"),
          otlpAttr(
            "langfuse.observation.input",
            JSON.stringify({ customerId: `cust-tier-${idx + 1}` }),
          ),
          otlpAttr(
            "langfuse.observation.output",
            JSON.stringify({ error: "CRM profile cache miss after 2 retries" }),
          ),
        ],
      },
      {
        traceId,
        spanId: randomBytes(8).toString("hex"),
        parentSpanId: rootSpanId,
        name: "gen_ai.claude-sonnet-4",
        kind: 3,
        startTimeUnixNano: toNano(startMs + 750),
        endTimeUnixNano: toNano(startMs + totalMs - 40),
        status: { code: 1 },
        attributes: [
          otlpAttr("anvia.generation.model", "claude-sonnet-4"),
          otlpAttr("gen_ai.operation.name", "chat"),
          otlpAttr("gen_ai.request.model", "claude-sonnet-4"),
          otlpAttr("gen_ai.response.model", "claude-sonnet-4"),
          otlpAttr("gen_ai.usage.input_tokens", 1_450),
          otlpAttr("gen_ai.usage.output_tokens", 320),
          otlpAttr("anvia.usage.total_cost", 0.0085),
          otlpAttr("langfuse.observation.type", "generation"),
        ],
      },
    );
  }

  try {
    const ingest = await client.request("/api/public/otel/v1/traces", {
      authorization,
      body: {
        resourceSpans: [
          {
            resource: {
              attributes: [
                otlpAttr("service.name", "customer-support-agent"),
                otlpAttr("service.version", "1.4.2"),
                otlpAttr("deployment.environment", "production"),
              ],
            },
            scopeSpans: [{ spans }],
          },
        ],
      },
    });

    if (!ingest.ok) {
      throw new Error(`Failed to ingest insights fixtures: HTTP ${ingest.status}`);
    }
  } finally {
    await revokeSeedKey(client, projectId, keyResponse.data?.id);
  }

  return 6;
}

const demoPromptsCreated = await seedPromptsForProject(ownerClient, DEMO_PROJECT_ID, SEED_PROMPTS);
const demoAlertRulesCreated = await seedAlertRulesForProject(
  ownerClient,
  DEMO_PROJECT_ID,
  SEED_ALERT_RULES,
);
const extra = await seedExtraProjects(ownerClient, mergedEnv);
const insightFixturesSeeded = await seedInsightFixtures(ownerClient, DEMO_PROJECT_ID);

console.log("\nDev UI extras ready:");
console.log(`  Verified login:   ${DEMO_EMAIL}`);
console.log(
  `  Extra projects:   ${extra.projectsCreated} created (${extra.totalExtraProjects} total extra, ${extra.telemetryProjectsSeeded} telemetry batches ingested)`,
);
console.log(`  Insight traces:   ${insightFixturesSeeded} seeded`);
console.log(`  Prompts added:    ${demoPromptsCreated + extra.promptsCreated}`);
console.log(`  Alert rules:      ${demoAlertRulesCreated + extra.alertRulesCreated} added`);

if (values.email) {
  const extraEmail = values.email.trim().toLowerCase();
  const extraName = values.name?.trim() || extraEmail.split("@")[0] || "Dev User";
  const extraRole = values.role === "member" ? "member" : "admin";
  const extraPassword = explicitPassword ?? demoPassword;
  const userResult = await ensureExtraUser(apiUrl, origin, ownerClient, {
    email: extraEmail,
    name: extraName,
    role: extraRole,
    password: extraPassword,
  });

  if (userResult.status === "created") {
    console.log(`  Extra user:       ${extraEmail} (${extraRole}) created`);
    console.log(`  Extra password:   ${userResult.password}`);
  } else {
    console.log(`  Extra user:       ${extraEmail} already exists in Acme AI`);
  }
}
