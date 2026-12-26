import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

const PLUGIN = resolve(import.meta.dirname, "../plugin.mjs");

const OXLINT = join(
  dirname(createRequire(import.meta.url).resolve("oxlint/package.json")),
  "bin/oxlint",
);

const ruleEntry = (options) => {
  if (options === undefined) return "error";

  if (Array.isArray(options)) return ["error", ...options];

  return ["error", options];
};

const run = (ruleName, code, filename, fix, options) => {
  const dir = mkdtempSync(join(tmpdir(), "zstack-oxlint-"));

  try {
    writeFileSync(
      join(dir, ".oxlintrc.json"),
      JSON.stringify({
        categories: { correctness: "off" },
        jsPlugins: [PLUGIN],
        rules: { [`zstack/${ruleName}`]: ruleEntry(options) },
      }),
    );
    const file = join(dir, filename);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, code);

    const args = ["-c", ".oxlintrc.json", "--format", "json"];

    if (fix) args.push("--fix");

    const result = spawnSync(process.execPath, [OXLINT, ...args, filename], {
      cwd: dir,
      encoding: "utf8",
    });
    const parsed = JSON.parse(result.stdout);

    return {
      messages: parsed.diagnostics.map((diagnostic) => diagnostic.message),
      output: readFileSync(join(dir, filename), "utf8"),
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

export const lint = (ruleName, code, filename = "fixture.ts", options = undefined) =>
  run(ruleName, code, filename, false, options).messages;

export const lintFix = (ruleName, code, filename = "fixture.ts", options = undefined) =>
  run(ruleName, code, filename, true, options).output;
