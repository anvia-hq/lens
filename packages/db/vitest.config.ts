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
      include: ["src/**/*.ts"],
      exclude: ["src/migrate.ts", "src/seed.ts", "src/seed-runner.ts"],
      thresholds: { branches: 65, functions: 80, lines: 80, statements: 80 },
    },
  },
});
