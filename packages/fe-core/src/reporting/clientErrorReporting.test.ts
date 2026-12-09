import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The Sentry implementation (`clientErrorReportingCore`, ~97 KiB) must only be
 * fetched when a DSN exists to send to.
 *
 * Why this matters, and the two things that make it easy to get wrong:
 *
 *  1. REAL defect this covers: `reportClientError` / `reportClientWarn` are
 *     called from ~55 sites, and each one called `loadCore()` unconditionally, so
 *     the first non-fatal warning pulled the whole chunk even in a build with no
 *     DSN — where the SDK can report nothing.
 *  2. The larger, separate cause of the same download was a static
 *     `export * from "./clientErrorReportingCore.js"` in `reporting/index.ts`,
 *     which loaded it eagerly for every consumer of that barrel. That is covered
 *     by the sibling `reportingBarrel.test.ts`, because it is a module-graph
 *     property and cannot be observed through the facade.
 *
 * `vi.mock` factories are hoisted above the module body, so the spy is created
 * with `vi.hoisted`; a plain `const` would be in the temporal dead zone and the
 * factory would silently record nothing. The specifier must be extensionless to
 * match the source's own `import("./clientErrorReportingCore")`.
 */
const { coreLoaded } = vi.hoisted(() => ({ coreLoaded: vi.fn() }));

vi.mock("./clientErrorReportingCore", () => {
  coreLoaded();
  return {
    initSentry: vi.fn(),
    reportErrorToSentry: vi.fn(),
    reportWarnToSentry: vi.fn(),
  };
});

/**
 * Fresh facade (clears the memoised DSN and corePromise) in PRODUCTION mode.
 *
 * Stubbing `DEV` is essential: `reportClientError` / `reportClientWarn` return
 * early under `import.meta.env.DEV`, which Vitest sets to true, so without this
 * the production code path is never exercised.
 */
async function loadFacadeInProd() {
  vi.resetModules();
  vi.stubEnv("DEV", false);
  vi.stubEnv("PROD", true);
  return import("./clientErrorReporting.js");
}

describe("client error reporting — lazy core loading", () => {
  beforeEach(() => {
    delete (globalThis as { _MMS_SENTRY_DSN?: string })._MMS_SENTRY_DSN;
  });

  afterEach(() => {
    coreLoaded.mockClear();
    vi.unstubAllEnvs();
  });

  it("does not fetch the Sentry core when no DSN is configured", async () => {
    const { initErrorReporting } = await loadFacadeInProd();

    initErrorReporting();

    expect(coreLoaded).not.toHaveBeenCalled();
  });

  it("does not fetch the Sentry core when reporting an error without a DSN", async () => {
    const { reportClientError } = await loadFacadeInProd();

    reportClientError(new Error("boom"));

    expect(coreLoaded).not.toHaveBeenCalled();
  });

  it("does not fetch the Sentry core when reporting a warning without a DSN", async () => {
    const { reportClientWarn } = await loadFacadeInProd();

    reportClientWarn(new Error("quota exceeded"));

    expect(coreLoaded).not.toHaveBeenCalled();
  });

  it("fetches the Sentry core once a DSN is configured", async () => {
    (globalThis as { _MMS_SENTRY_DSN?: string })._MMS_SENTRY_DSN =
      "https://public-key@o0.ingest.sentry.io/project-id";
    const { initErrorReporting } = await loadFacadeInProd();

    initErrorReporting();

    await vi.waitFor(() => expect(coreLoaded).toHaveBeenCalled());
  });

  it("still reports to the console when the core is not loaded", async () => {
    const { reportClientError } = await loadFacadeInProd();
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});

    reportClientError(new Error("still visible"));

    expect(spy).toHaveBeenCalled();
    expect(coreLoaded).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
