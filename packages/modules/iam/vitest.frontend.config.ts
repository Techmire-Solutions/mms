import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    testTimeout: 15_000,
    hookTimeout: 30_000,
    maxWorkers: 4,
    environment: "happy-dom",
    execArgv: ["--no-experimental-webstorage"],
    include: ["src/frontend/**/*.test.{ts,tsx}"],
    setupFiles: ["./src/frontend/test/i18nSetup.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text-summary"],
      include: ["src/frontend/**/*.ts", "src/frontend/**/*.tsx"],
      exclude: ["src/frontend/**/*.test.{ts,tsx}", "src/frontend/test/**", "**/*.d.ts"],
      // Baseline measured 2026-12-08 (whole tree). Raise as coverage improves;
      // never lower a floor to unblock a change.
      thresholds: {
        lines: 46,
        statements: 45,
        functions: 43,
        branches: 45,
      },
    },
  },
});
