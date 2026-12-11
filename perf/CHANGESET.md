# Change set: tenant performance (Lighthouse 0.75 → measured 0.97–0.98)

Review guide for the performance work of 2026-12-11. It is **not** part of the running
app; delete it when the change lands.

> The working tree also contains an unrelated, in-progress `sessions` feature
> (`packages/modules/sessions/**`, `packages/contracts/src/schemas/sessions.dto.ts`,
> its tests) that was edited concurrently in this checkout. It is not part of this
> change set and must be reviewed/landed separately.

## Result

All numbers below are measured on the authenticated tenant Home with real
`devtools` throttling (150 ms RTT / 1.6 Mbps / 4× CPU), which reproduces production's
paint ordering; `simulate` was too unstable on the reference workstation to compare
arms (`SCORE-MODEL.md` §17.1).

|                     | report (2026-12-10)     | now                                  |
| ------------------- | ----------------------- | ------------------------------------ |
| performance         | 0.75 (contaminated run) | **0.97–0.98**                        |
| FCP / LCP           | 2,786 / 5,261 ms        | **~1,100–1,250 ms** (LCP = FCP)      |
| TBT                 | 99 ms                   | 108–117 ms                           |
| CLS                 | 0.0095                  | **0**                                |
| Speed Index         | 3,214 ms                | ~4,050 ms on the workstation harness |
| requests / transfer | 453 / 1,158 KiB         | **~298 / ~330–605 KiB**              |

Speed Index is the only remaining gap to 100 (`SCORE-MODEL.md` §20, §22). Its cost is
decomposed there: the dashboard's first content paint, not loading UI.

## What changed

**Paint order**

- `apps/tenant-web/index.html` — real boot heading in the inline skeleton (hidden for
  RTL) and the stylesheet emitted non-blocking.
- `apps/tenant-web/src/lib/deferredStylesheet.ts` + `…Runtime.ts`, `vite.config.ts`,
  `main.tsx` — critical-CSS-first boot; `MMS_CRITICAL_CSS=0` reverts it.
- `apps/tenant-web/src/components/routing/TenantBootFallback.tsx`,
  `packages/fe-core/src/routing/RouteStatusFallback.tsx` — the loading fallback keeps
  the boot heading so the island→app hand-off does not wash out.

**Payload**

- `packages/fe-core/src/i18n/englishSubsetPacks.ts`,
  `translationContextHelpers.ts`, `apps/tenant-web/src/lib/contexts/TranslationContext.tsx`
  — key-prefix → smallest dictionary; a miss fetches the deferred core before the
  91 KiB module dictionary.
- `scripts/i18n/gen-core-split.mjs`, `packages/contracts/src/i18n/appTranslationsEnCore*`
  — boot (845 keys) / deferred (1,434 keys) split of the sync core; `check:i18n`
  fails on drift.
- `packages/modules/analytics/…/DashboardPage.tsx` — the report tier mounts only
  when the widget area is genuinely scrolled into view.
- `apps/tenant-web/vite.config.ts` (React Compiler opt-in via `MMS_REACT_COMPILER=1`),
  `apps/{tenant,platform}-web/src/lib/vendorChunks.ts` — React Compiler on by
  default, separate chunk for the deferred core.

**Ratchet & harness**

- `scripts/check-boot-closure.mjs`, `scripts/report-boot-closure.mjs`,
  `package.json`, `.github/workflows/ci.yml`, `scripts/ci/local-ci.sh` — boot-closure
  budget gate (196 / 505 / 415 KB) plus a structural assertion that the report tier
  never re-enters the Home closure.
- `scripts/perf/run-lighthouse.mjs` — clean profile, medians, closure capture,
  authenticated measurement (`MMS_LH_URL` + `MMS_LH_COOKIE` + `MMS_LH_THROTTLE`).

**Decisions**

- `docs/adr/026-document-painted-first-paint.md`, `docs/adr/027-react-compiler-default-on.md`
  — what was decided, what was measured, what was rejected.

## Verification

- Full suites: contracts 2,506 · tenant-web 1,613 · platform-web 1,225 · fe-core 641 ·
  analytics 264 — all green.
- Run 9's gate matrix: 24/24 non-DB gates pass (`bundle`, `boot-closure`, `pwa`,
  `production-serving-parity`, `i18n`, `code-norms`, `docs`, structure,
  `deploy-artifact`, `secrets`, `gate-test-coverage`, `ratchet-baselines`, …).
- Exact CI Lighthouse gate (3 runs): performance 0.68, LCP 5,878 ms, TBT 0, CLS 0 —
  unchanged before/after.
- Runtime probes (CDP): LCP element is the document-painted heading; the dictionary
  split serves `/settings` and `/students` with **0** module-dictionary fetches and no
  raw keys; the dashboard's scroll gate loads the report tier once on scroll.

## Rejected (measured)

- Inlining the stylesheet — Vite's preload helper re-injects the link (+26 KiB, no
  request saved), `SCORE-MODEL.md` §17.2.
- Skeleton text without the stylesheet work — no measurable change, §18.
- Prerender + hydration — unnecessary once paint order owned LCP; deferred in ADR-026.
- Relaxing the language-pack boot gate — removed the spinner but did not move SI and
  adds RTL-flash risk, §22.4.

## Rollback

| control                | effect                                             |
| ---------------------- | -------------------------------------------------- |
| `MMS_CRITICAL_CSS=0`   | render-blocking stylesheet, pre-change paint order |
| `MMS_REACT_COMPILER=0` | compiler off (build reverts to previous bytes)     |
| `BOOT_CLOSURE_*_KIB`   | temporary budget override (do not commit)          |

## Open decisions

1. A production Lighthouse run with DevTools closed (the helper command is in
   `BASELINE.md` "Measuring the authenticated tenant Home") to confirm the projection
   and re-tune the CI budgets from runner data.
2. Server-rendered authenticated content versus accepting ~0.98: Speed Index (~4,050
   vs ≤1,300) is the only barrier and it is time-to-content (§22.1–§22.5).
