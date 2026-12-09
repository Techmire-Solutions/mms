import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The `@mms/fe-core/reporting` barrel must not statically re-export the Sentry
 * implementation.
 *
 * This is the regression that actually put ~97 KiB on the login boot path.
 * `main.tsx` dynamically imports this barrel for `initWebVitalsReporter`, and
 * `export * from "./clientErrorReportingCore.js"` dragged Sentry along with it —
 * eagerly, on every load, regardless of whether a DSN is configured. Guarding the
 * facade's `loadCore()` could never fix that, because this path never calls it.
 *
 * It cannot be asserted through the facade (the facade's dynamic import is what
 * *should* happen), so it is asserted against the module source: a static
 * re-export in a barrel is a module-graph property. Measured effect of removing
 * it: total transfer 665 → 559 KiB, "unused JavaScript" 145 → 57 KiB,
 * FCP 4.4 → 4.1 s.
 */
const BARREL = path.resolve(import.meta.dirname, "index.ts");

describe("reporting barrel", () => {
  const source = readFileSync(BARREL, "utf8");

  it("does not statically re-export the Sentry core", () => {
    // Matches `export * from "…clientErrorReportingCore…"` and the named form,
    // with or without the `.js` extension.
    const staticCoreReexport =
      /^\s*export\s+(?:\*|\{[^}]*\})\s*from\s*["'][^"']*clientErrorReportingCore[^"']*["']/m;
    expect(source).not.toMatch(staticCoreReexport);
  });

  it("still exposes the facade and web vitals", () => {
    expect(source).toMatch(/export\s+\*\s+from\s+["']\.\/clientErrorReporting\.js["']/);
    expect(source).toMatch(/export\s+\*\s+from\s+["']\.\/webVitals\.js["']/);
  });
});
