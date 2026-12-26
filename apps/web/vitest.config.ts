import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "happy-dom",
    css: { include: [/globals\.css/] },
    coverage: {
      provider: "v8",

      include: [
        "src/utils/format.ts",
        "src/modules/projects/utils.ts",
        "src/modules/observability/utils.ts",
        "src/modules/observability/utils/{session,trace-detail}.ts",
      ],
      thresholds: { branches: 65, functions: 75, lines: 80, statements: 75 },
    },
  },
});
