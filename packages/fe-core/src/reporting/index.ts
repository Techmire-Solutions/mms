export * from "./clientErrorReporting.js";
export * from "./webVitals.js";

/*
 * `clientErrorReportingCore` is deliberately NOT re-exported here.
 *
 * It is the ~97 KiB Sentry implementation, and `clientErrorReporting.ts` already
 * pulls it in via dynamic `import()` — only when a DSN is configured. A static
 * `export *` made every consumer of this barrel download it eagerly, which is
 * what put it on the login boot path: `main.tsx` imports this barrel for
 * `initWebVitalsReporter`, and the re-export dragged Sentry along. It was the
 * single largest "unused JavaScript" item measured.
 *
 * Its exports (`initSentry`, `reportErrorToSentry`, `reportWarnToSentry`) are an
 * implementation detail of the facade; import them from
 * `@mms/fe-core/reporting/clientErrorReporting` if a direct dependency is ever
 * genuinely needed.
 */
