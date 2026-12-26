import { defineConfig } from "vitest/config";

const exclude = ["**/node_modules/**", "**/.git/**"];

if (process.env.LENS_INTEGRATION !== "1") {
  exclude.push("test/integration/**");
}

export default defineConfig({
  test: {
    exclude,
    coverage: {
      provider: "v8",

      include: [
        "src/middleware/access.ts",
        "src/modules/ingestion/{body,pipeline}.ts",
        "src/modules/quality-gates/evaluate.ts",
        "src/modules/{evaluation-runs,sessions,traces,users}/schema.ts",
        "src/utils/{pg-errors,security}.ts",
      ],
      thresholds: { branches: 70, functions: 90, lines: 85, statements: 80 },
    },
  },
});
