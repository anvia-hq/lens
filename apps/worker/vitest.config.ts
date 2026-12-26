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
      include: ["src/{alerts,outbox-dispatcher,processors}.ts"],
      thresholds: { branches: 85, functions: 90, lines: 90, statements: 90 },
    },
  },
});
