import { afterEach, describe, expect, it, vi } from "vitest";
import { loadConfig } from "../src/index";

describe("loadConfig", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });
  it("provides development defaults", () => {
    const config = loadConfig({});
    expect(config.API_PORT).toBe(3001);
    expect(config.PASSWORD_LOGIN_ENABLED).toBe(true);
    expect(config.OIDC_TOKEN_ENDPOINT_AUTH).toBe("auto");
    expect(config.OIDC_REQUIRE_VERIFIED_EMAIL).toBe(false);
    expect(config.OIDC_SCOPES).toEqual(["openid", "profile", "email"]);
    expect(config.OTLP_MAX_BODY_BYTES).toBe(10 * 1024 * 1024);
    expect(config.MCP_RATE_LIMIT_PER_MINUTE).toBe(120);
    expect(config.POSTGRES_MAX_CONNECTIONS).toBe(10);
    expect(config.CLICKHOUSE_MAX_THREADS).toBe(0);
    expect(config.INGESTION_QUEUE_MAX_WAITING).toBe(0);
    expect(config.WORKER_INGEST_CONCURRENCY).toBe(8);
    expect(config.MATERIALIZE_DELAY_MS).toBe(1_500);
  });

  it("parses an OIDC provider and normalizes list values", () => {
    const config = loadConfig({
      OIDC_ENABLED: "true",
      OIDC_DISCOVERY_URL: "https://id.example.com/.well-known/openid-configuration",
      OIDC_CLIENT_ID: "lens",
      OIDC_CLIENT_SECRET: "secret",
      OIDC_SCOPES: "openid, profile Custom.Read",
      OIDC_AUTO_PROVISION: "true",
      OIDC_ALLOWED_DOMAINS: "Example.COM, subsidiary.example.com",
      OIDC_REQUIRE_ISSUER_VALIDATION: "true",
      OIDC_TOKEN_ENDPOINT_AUTH: "post",
      OIDC_REQUIRE_VERIFIED_EMAIL: "true",
      PASSWORD_LOGIN_ENABLED: "false",
    });

    expect(config).toMatchObject({
      OIDC_ENABLED: true,
      OIDC_PROVIDER_ID: "oidc",
      OIDC_SCOPES: ["openid", "profile", "Custom.Read"],
      OIDC_ALLOWED_DOMAINS: ["example.com", "subsidiary.example.com"],
      OIDC_AUTO_PROVISION: true,
      OIDC_REQUIRE_ISSUER_VALIDATION: true,
      OIDC_TOKEN_ENDPOINT_AUTH: "post",
      OIDC_REQUIRE_VERIFIED_EMAIL: true,
    });
  });

  it.each([
    [{ OIDC_ENABLED: "true" }, "OIDC_DISCOVERY_URL"],
    [
      {
        OIDC_ENABLED: "true",
        OIDC_DISCOVERY_URL: "https://id.example.com/.well-known/openid-configuration",
        OIDC_CLIENT_ID: "lens",
        OIDC_CLIENT_SECRET: "secret",
        OIDC_SCOPES: "profile email",
      },
      "OIDC_SCOPES",
    ],
    [
      {
        OIDC_ENABLED: "true",
        OIDC_DISCOVERY_URL: "https://id.example.com/.well-known/openid-configuration",
        OIDC_CLIENT_ID: "lens",
        OIDC_CLIENT_SECRET: "secret",
        OIDC_AUTO_PROVISION: "true",
      },
      "OIDC_ALLOWED_DOMAINS",
    ],
    [{ PASSWORD_LOGIN_ENABLED: "false" }, "PASSWORD_LOGIN_ENABLED"],
  ])("rejects incomplete or unsafe OIDC configuration %s", (source, field) => {
    expect(() => loadConfig(source)).toThrow(
      new RegExp(`Invalid Anvia Lens configuration.*${field}`, "s"),
    );
  });

  it("coerces supported numeric and boolean values", () => {
    const config = loadConfig({
      API_PORT: "4100",
      SMTP_HOST: "smtp.example.com",
      SMTP_PORT: "2465",
      SMTP_SECURE: "true",
      SMTP_USER: "lens",
      SMTP_PASSWORD: "secret",
      OTLP_MAX_BODY_BYTES: "2048",
      MCP_RATE_LIMIT_PER_MINUTE: "90",
      POSTGRES_MAX_CONNECTIONS: "4",
      CLICKHOUSE_MAX_THREADS: "2",
      CLICKHOUSE_MAX_MEMORY_USAGE_BYTES: "536870912",
      INGESTION_QUEUE_MAX_WAITING: "500",
      WORKER_INGEST_CONCURRENCY: "2",
      MATERIALIZE_DELAY_MS: "3000",
      QUEUE_RETAIN_COMPLETED_AGE_SECONDS: "300",
      QUEUE_RETAIN_COMPLETED_COUNT: "1000",
      QUEUE_RETAIN_FAILED_AGE_SECONDS: "86400",
    });
    expect(config).toMatchObject({
      API_PORT: 4100,
      SMTP_PORT: 2465,
      SMTP_SECURE: true,
      SMTP_USER: "lens",
      SMTP_PASSWORD: "secret",
      OTLP_MAX_BODY_BYTES: 2048,
      MCP_RATE_LIMIT_PER_MINUTE: 90,
      POSTGRES_MAX_CONNECTIONS: 4,
      CLICKHOUSE_MAX_THREADS: 2,
      CLICKHOUSE_MAX_MEMORY_USAGE_BYTES: 536_870_912,
      INGESTION_QUEUE_MAX_WAITING: 500,
      WORKER_INGEST_CONCURRENCY: 2,
      MATERIALIZE_DELAY_MS: 3_000,
      QUEUE_RETAIN_COMPLETED_AGE_SECONDS: 300,
      QUEUE_RETAIN_COMPLETED_COUNT: 1_000,
      QUEUE_RETAIN_FAILED_AGE_SECONDS: 86_400,
    });
  });

  it.each([
    [{ API_PORT: "0" }, "API_PORT"],
    [{ PUBLIC_APP_URL: "not-a-url" }, "PUBLIC_APP_URL"],
    [{ BETTER_AUTH_SECRET: "short" }, "BETTER_AUTH_SECRET"],
    [{ INGESTION_KEY_PEPPER: "short" }, "INGESTION_KEY_PEPPER"],
    [{ MCP_RATE_LIMIT_PER_MINUTE: "0" }, "MCP_RATE_LIMIT_PER_MINUTE"],
    [{ POSTGRES_MAX_CONNECTIONS: "0" }, "POSTGRES_MAX_CONNECTIONS"],
    [{ CLICKHOUSE_MAX_THREADS: "-1" }, "CLICKHOUSE_MAX_THREADS"],
    [{ WORKER_INGEST_CONCURRENCY: "0" }, "WORKER_INGEST_CONCURRENCY"],
    [{ QUEUE_RETAIN_FAILED_COUNT: "0" }, "QUEUE_RETAIN_FAILED_COUNT"],
    [{ QUEUE_RETAIN_COMPLETED_AGE_SECONDS: "0" }, "QUEUE_RETAIN_COMPLETED_AGE_SECONDS"],
    [{ SMTP_SECURE: "yes" }, "SMTP_SECURE"],
    [{ SMTP_USER: "lens" }, "SMTP_PASSWORD"],
    [{ LOG_LEVEL: "verbose" }, "LOG_LEVEL"],
    [{ OIDC_TOKEN_ENDPOINT_AUTH: "digest" }, "OIDC_TOKEN_ENDPOINT_AUTH"],
  ])("reports invalid configuration for %s", (source, field) => {
    expect(() => loadConfig(source)).toThrow(
      new RegExp(`Invalid Anvia Lens configuration.*${field}`, "s"),
    );
  });

  it("accepts the development default secrets outside production", () => {
    expect(loadConfig({}).NODE_ENV).toBe("development");
    expect(loadConfig({ NODE_ENV: "test" }).NODE_ENV).toBe("test");
  });

  it.each([
    [
      {
        NODE_ENV: "production",
        INGESTION_KEY_PEPPER: "a-production-safe-pepper",
        LENS_ALERT_SECRET_KEY: "v1:dGVzdDphbGVydC1zZWNyZXQta2V5LTEyMzQ1Njc4OTA=",
      },
      "BETTER_AUTH_SECRET",
    ],
    [
      {
        NODE_ENV: "production",
        BETTER_AUTH_SECRET: "a-production-safe-better-auth-secret-0123456789",
        LENS_ALERT_SECRET_KEY: "v1:dGVzdDphbGVydC1zZWNyZXQta2V5LTEyMzQ1Njc4OTA=",
      },
      "INGESTION_KEY_PEPPER",
    ],
    [
      {
        NODE_ENV: "production",
        BETTER_AUTH_SECRET: "a-production-safe-better-auth-secret-0123456789",
        INGESTION_KEY_PEPPER: "a-production-safe-pepper",
      },
      "LENS_ALERT_SECRET_KEY",
    ],
  ])("rejects development default secrets in production for %s", (source, field) => {
    expect(() => loadConfig(source)).toThrow(
      new RegExp(`Invalid Anvia Lens configuration.*${field}`, "s"),
    );
  });

  it("accepts non-default secrets in production", () => {
    const config = loadConfig({
      NODE_ENV: "production",
      BETTER_AUTH_SECRET: "a-production-safe-better-auth-secret-0123456789",
      INGESTION_KEY_PEPPER: "a-production-safe-pepper",
      LENS_ALERT_SECRET_KEY: "v1:dGVzdDphbGVydC1zZWNyZXQta2V5LTEyMzQ1Njc4OTA=",
    });
    expect(config.NODE_ENV).toBe("production");
    expect(config.LENS_ALERT_SECRET_KEY).toBe("v1:dGVzdDphbGVydC1zZWNyZXQta2V5LTEyMzQ1Njc4OTA=");
  });

  it("leaves the alert secret key unset outside production", () => {
    expect(loadConfig({}).LENS_ALERT_SECRET_KEY).toBeUndefined();
  });

  it("does not cache explicitly supplied environments", () => {
    expect(loadConfig({ API_PORT: "3002" }).API_PORT).toBe(3002);
    expect(loadConfig({ API_PORT: "3003" }).API_PORT).toBe(3003);
  });

  it("caches the parsed process environment", async () => {
    vi.stubEnv("API_PORT", "4111");
    vi.resetModules();
    const module = await import("../src/index.js");
    const first = module.loadConfig();
    vi.stubEnv("API_PORT", "4222");
    const second = module.loadConfig();
    expect(first.API_PORT).toBe(4111);
    expect(second).toBe(first);
  });

  it("treats empty strings as unset for optional defaulted variables", () => {
    const config = loadConfig({
      API_PORT: "",
      MATERIALIZE_DELAY_MS: "",
      SMTP_PORT: "   ",
      SMTP_FROM: "",
      PASSWORD_LOGIN_ENABLED: "",
      OIDC_ENABLED: "",
      OIDC_PROVIDER_ID: "",
      OIDC_DISPLAY_NAME: "   ",
      OIDC_SCOPES: "",
      OIDC_TOKEN_ENDPOINT_AUTH: "",
      LOG_LEVEL: "",
    });
    expect(config.API_PORT).toBe(3001);
    expect(config.MATERIALIZE_DELAY_MS).toBe(1_500);
    expect(config.SMTP_PORT).toBe(587);
    expect(config.SMTP_FROM).toBe("Anvia Lens <lens@localhost>");
    expect(config.PASSWORD_LOGIN_ENABLED).toBe(true);
    expect(config.OIDC_ENABLED).toBe(false);
    expect(config.OIDC_PROVIDER_ID).toBe("oidc");
    expect(config.OIDC_DISPLAY_NAME).toBe("Company SSO");
    expect(config.OIDC_SCOPES).toEqual(["openid", "profile", "email"]);
    expect(config.OIDC_TOKEN_ENDPOINT_AUTH).toBe("auto");
    expect(config.LOG_LEVEL).toBe("info");
  });

  it.each([
    [{ API_PORT: "65536" }, "API_PORT"],
    [{ SMTP_PORT: "70000" }, "SMTP_PORT"],
    [{ PUBLIC_APP_URL: "javascript:alert(1)" }, "PUBLIC_APP_URL"],
    [{ WEB_ORIGIN: "file:///etc/passwd" }, "WEB_ORIGIN"],
    [{ REDIS_URL: "http://localhost:6379" }, "REDIS_URL"],
    [{ POSTGRES_URL: "http://localhost:5432/lens" }, "POSTGRES_URL"],
    [{ BETTER_AUTH_SECRET: " ".repeat(40) }, "BETTER_AUTH_SECRET"],
    [{ INGESTION_KEY_PEPPER: " ".repeat(20) }, "INGESTION_KEY_PEPPER"],
  ])("rejects invalid ports, URL schemes, or whitespace secrets: %s", (source, field) => {
    expect(() => loadConfig(source)).toThrow(
      new RegExp(`Invalid Anvia Lens configuration.*${field}`, "s"),
    );
  });
});
