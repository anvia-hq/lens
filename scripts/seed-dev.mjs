import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseArgs } from "node:util";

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
    const child = spawn("pnpm", args, {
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

    if (cookie !== "") {
      headers.Cookie = cookie;
    }

    const response = await fetch(`${baseUrl}${path}`, {
      method: options.method ?? (options.body === undefined ? "GET" : "POST"),
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: AbortSignal.timeout(10_000),
    });

    const setCookies = response.headers.getSetCookie();

    if (setCookies.length > 0) {
      cookie = setCookies.map((value) => value.split(";")[0]).join("; ");
    }

    const text = await response.text();
    const data = text.length > 0 ? JSON.parse(text) : null;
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

async function seedPrompts(client) {
  const existingResponse = await client.request(`/api/v1/projects/${DEMO_PROJECT_ID}/prompts`);

  if (!existingResponse.ok) {
    throw new Error(`Failed to list prompts: HTTP ${existingResponse.status}`);
  }

  const existingNames = new Set((existingResponse.data?.items ?? []).map((item) => item.name));
  let created = 0;

  for (const spec of SEED_PROMPTS) {
    if (existingNames.has(spec.name)) continue;

    const createResponse = await client.request(`/api/v1/projects/${DEMO_PROJECT_ID}/prompts`, {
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
        `/api/v1/projects/${DEMO_PROJECT_ID}/prompts/${createResponse.data.id}/versions`,
        { body: spec.followUpVersion },
      );

      if (
        versionResponse.ok &&
        spec.followUpLabel !== undefined &&
        versionResponse.data?.version !== undefined
      ) {
        await client.request(
          `/api/v1/projects/${DEMO_PROJECT_ID}/prompts/${createResponse.data.id}/labels`,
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

async function seedAlertRules(client) {
  const existingResponse = await client.request(`/api/v1/projects/${DEMO_PROJECT_ID}/alert-rules`);

  if (!existingResponse.ok) {
    throw new Error(`Failed to list alert rules: HTTP ${existingResponse.status}`);
  }

  const existingNames = new Set((existingResponse.data?.items ?? []).map((item) => item.name));
  let created = 0;

  for (const rule of SEED_ALERT_RULES) {
    if (existingNames.has(rule.name)) continue;

    const createResponse = await client.request(`/api/v1/projects/${DEMO_PROJECT_ID}/alert-rules`, {
      body: rule,
    });

    if (!createResponse.ok) {
      throw new Error(`Failed to create alert rule ${rule.name}: HTTP ${createResponse.status}`);
    }

    created += 1;
  }

  return created;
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
const mergedEnv = { ...dotEnv, ...process.env };

if (mergedEnv.NODE_ENV === "production" && mergedEnv.LENS_ALLOW_SEED !== "1") {
  throw new Error("Refusing to seed in production. Set LENS_ALLOW_SEED=1 to confirm.");
}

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

const apiPort = mergedEnv.API_PORT || "3001";
const apiUrl = values["api-url"] ?? mergedEnv.LENS_API_URL ?? `http://127.0.0.1:${apiPort}`;
const origin =
  values.origin ?? mergedEnv.WEB_ORIGIN ?? mergedEnv.PUBLIC_APP_URL ?? "http://localhost:3000";

if (!(await isApiHealthy(apiUrl))) {
  console.log(
    `\nAPI not reachable at ${apiUrl}; skipped API-backed prompts, alerts, and login check.`,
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
      "If the demo user already existed from a prior seed, pass --password <existing-password> to seed API-backed prompts and alert rules.",
  );
  process.exit(0);
}

const promptsCreated = await seedPrompts(ownerClient);
const alertRulesCreated = await seedAlertRules(ownerClient);

console.log("\nDev UI extras ready:");
console.log(`  Verified login: ${DEMO_EMAIL}`);
console.log(`  Prompts added:  ${promptsCreated}`);
console.log(`  Alert rules:    ${alertRulesCreated} added`);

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
    console.log(`  Extra user:     ${extraEmail} (${extraRole}) created`);
    console.log(`  Extra password: ${userResult.password}`);
  } else {
    console.log(`  Extra user:     ${extraEmail} already exists in Acme AI`);
  }
}
