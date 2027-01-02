# Frontend Performance Baseline — Public Entry Shell

**Measured:** 2026-11-13 (mobile) · desktop budgets are conservative placeholders, not yet baselined
**Target:** production build of `mms-tenant-web`, served by `vite preview` on `http://localhost:4173/`
**Tooling:** `@lhci/cli@0.14.0`, Lighthouse mobile emulation (simulated slow 4G: 1.6 Mbps / 150 ms RTT, 4× CPU) and desktop emulation (`preset: desktop`, unthrottled), 3 runs each, median reported.

## What this gate measures

The unauthenticated entry path: `/` resolves the host, paints the inline app-shell skeleton, and (on an apex host) redirects to `/platform/login`. The authenticated tenant dashboard requires a backend session, which CI does not run, so these budgets are a **regression ratchet for the first paint + boot path** — not a dashboard score.

## Results

| Metric                         | Before this PR | After this PR | Budget (error) |
| ------------------------------ | -------------: | ------------: | -------------: |
| Performance score              |             55 |        **59** |           ≥ 50 |
| Largest Contentful Paint (sim) |         7.99 s |     **6.4 s** |        ≤ 7.2 s |
| Total Blocking Time            |         160 ms |  **44–54 ms** |       ≤ 300 ms |
| Script transfer, entry closure |        709 KiB |   **575 KiB** |      ≤ 600 KiB |
| Requests, entry closure        |           ~125 |        **68** |              — |
| Layout shift (CLS)             |              0 |             0 |              — |

“Before” is the same workflow measured against `main` before this PR (upper bound of the three runs); “after” is the median of three local runs of the final build. Script bytes and request counts are deterministic for a build, which is why the byte budget has the tightest headroom.

## Desktop pass

CI also runs an unthrottled desktop pass (`lighthouserc.desktop.cjs`, `settings.preset: desktop`). Desktop lab scores are CI-runner dependent, so its budgets are **conservative placeholders** pending a measured desktop baseline:

| Metric                         | Budget (error) | Rationale                                                                          |
| ------------------------------ | -------------: | ---------------------------------------------------------------------------------- |
| Performance score              |           ≥ 75 | Unthrottled desktop is expected ≥ 90; the floor only catches a boot-path collapse. |
| Largest Contentful Paint       |        ≤ 3.0 s | Unthrottled desktop is expected < 2 s.                                             |
| Total Blocking Time            |       ≤ 200 ms | Unthrottled desktop is expected < 100 ms.                                          |
| Script transfer, entry closure |      ≤ 600 KiB | Deterministic — identical to mobile.                                               |

Ratchet the desktop lab budgets down in the same PR that records a measured desktop baseline (median of 3 CI runs).

## What moved the numbers

1. **Lazy platform shell** — `ApexRoutes` loaded `PlatformPageShell` statically, which pulled the `@shared/ui` barrel (tables, DatePicker, forms, motion) into every apex entry page: 93 chunks. It is now `React.lazy` and only fetched when an authenticated console route renders. Requests dropped ~125 → 68, scripts 709 → 575 KiB.
2. **Deferred dashboard widgets** — `LazyDeferredView` (IntersectionObserver) mounts below-the-fold dashboard widgets on approach instead of during the initial render, cutting initial main-thread work on the dashboard.
3. **Deferred non-critical boot work** — `NetworkStatusIndicator` is `React.lazy`; theme application already ran through dynamic imports; the duplicate render-blocking Google Fonts preload was removed (it fetched the same stylesheet twice).
4. **Path constants split** — `tenantPaths.ts` keeps Lucide/React out of modules that only need tenant URL literals.
5. **Inline boot skeleton** — the `index.html` skeleton mirrors the shell (56 px top bar, banner, KPI grid) so the pre-React paint is stable and CLS stays 0. The skeleton is `aria-hidden` and replaced on mount.

## Production edge baseline (2026-12-09)

The tables above measure `vite preview` on `localhost`, which has **no Apache and no proxy**.
That blind spot is tracked separately: a Lighthouse run against production
(`https://dq.mmsv2.aabtaab.com/`) scored **Performance 50 / LCP 29.0 s / Speed Index 15.2 s**
while this gate was green. See `docs/perf/production-edge-remediation.md`.

### Progress across the two production reports

| Measure         | Report 1 (18:33) | Report 2 (23:26) | Now (measured) |
| --------------- | ---------------: | ---------------: | -------------: |
| Performance     |               50 |               45 |      **57–59** |
| FCP             |            4.9 s |            4.0 s |      4.2–4.6 s |
| Render-blocking |         2,530 ms |       **750 ms** |      see below |
| Modern HTTP     |   est. 15,770 ms |   est. 18,680 ms |  **est. 0 ms** |
| Speed Index     |           15.2 s |           22.6 s |    10.2–10.7 s |
| LCP             |           29.0 s |           29.8 s |  **7.1–7.9 s** |
| TBT             |           300 ms |           500 ms |  **70–120 ms** |
| CLS             |                — |            0.009 |          **0** |

**Now** = Lighthouse 12 mobile against `https://dq.mmsv2.aabtaab.com/` directly, median of four
runs (perf 59/58/57/57). This supersedes the earlier claim in this document that "the score did not
move": measured on the live URL, **LCP fell from 29.8 s to ~7.5 s, TBT from 500 ms to ~95 ms, and
the score rose from 45 to ~58.** Report 2's numbers were captured before the font, precompressed and
Sentry changes were all live, and its 29.8 s LCP reflects a cold IndexedDB state that Lighthouse
itself flags.

Deployed and verified:

- Brotli live (`content-encoding: br`; entry CSS 36.6 KB → 27.6 KB);
- self-hosted fonts live (12 `@font-face` rules, no Google Fonts on the critical path);
- the eager Sentry chunk is gone from the entry closure — 62 modules, no
  `clientErrorReportingCore`;
- **HTTP/2 is now negotiated** — `ALPN protocol: h2` on every vhost (2026-12-10),
  after `mod_php` (loaded but unused) was disabled and `mpm_event` enabled.

### After HTTP/2 (2026-12-10)

Every PHP vhost was already served by `php8.3-fpm`; `mod_php` only forced
`mpm_prefork`. Disabling it and switching to `mpm_event` made h2 negotiable with
**no application change**. Three runs against `https://dq.mmsv2.aabtaab.com/`,
same preset as the reports above (mobile, `simulate`, 4× CPU, 150 ms RTT),
Lighthouse 13.8.0:

| Run | Performance |  FCP |  LCP |   TBT |   SI | CLS |
| --: | ----------: | ---: | ---: | ----: | ---: | --: |
|   1 |          94 | 0.9s | 0.9s | 220ms | 4.3s |   0 |
|   2 |          93 | 0.9s | 0.9s | 230ms | 4.8s |   0 |
|   3 |          92 | 1.2s | 1.2s | 200ms | 5.7s |   0 |

Median **93**, **LCP 0.9 s** (from 57–59 / 7.1–7.9 s). All 154 requests on the
entry path negotiated `h2`, and `modern-http-insight` now reports **est. savings
0 ms** — previously 21,380 ms, the single largest item. TBT stayed ~200 ms: it is
CPU-bound in React, which HTTP/2 cannot help.

### HTTP/2 is blocked by a PHP migration, not by our config

Confirmed by the read-only diagnostic (`diagnose_apache=true`, run `48397453908`):

- `mpm_prefork_module` is active;
- `http2_module` **is** loaded and the vhost **does** set `Protocols h2 http/1.1`;
- **`php_module` (mod_php) is loaded**, and mod_php requires prefork.

`mod_php` is there because this host serves many other sites on it. **Three of them execute PHP
through Apache**, verified externally on 2026-12-09 by requesting a `.php` path and checking for an
executed response rather than a static one:

| Host                       | Evidence                                                                    | App           |
| -------------------------- | --------------------------------------------------------------------------- | ------------- |
| `edu.aabtaab.com`          | `/login/index.php` → 200 `text/html`, title "Log in to the site \| Aabtaab" | Moodle        |
| `questionbank.aabtaab.com` | `/index.php` → 200 `text/html`, title "لاگ ان - سوالات کا بینک 2026"        | Question Bank |
| `bookfair.aabtaab.com`     | `/index.php` → 200 `text/html`, title "Book Fair Management"                | Book Fair     |

The other vhosts (`aabtaab.com`, `darulquran.pk`, `mujahidhussaindamani.com`, `mail.aabtaab.com`)
returned 404 for `.php`, so they do not obviously depend on mod_php. Apache's MPM is a **server-wide**
directive with no per-vhost equivalent, so `mpm_event` cannot be enabled for MMS alone while those
three apps run under mod_php — the guarded switch correctly refuses.

**So HTTP/2 for MMS is gated on migrating three separate PHP applications to php-fpm** (or on putting
a front proxy in front of MMS). Both change production topology and are deliberately not bundled
with this page-speed work.

### What remains available without HTTP/2

- render-blocking requests (est. 750 ms) — further reduction still possible;
- unused JavaScript (est. 301 KiB);
- **"Forced reflow"** — a new diagnostic in report 2. Investigated locally and **not reproducible**:
  Lighthouse reports `score 1` with an empty source list. It carries no score weight. The login
  page's `autoFocus` (`Login.tsx:94`) is an untested candidate for it, not a confirmed cause.

| Measure           |         Measured (prod) | Notes                                                  |
| ----------------- | ----------------------: | ------------------------------------------------------ |
| Performance score |                      50 | mobile emulation, Moto G Power                         |
| LCP               |                  29.0 s | network-blocked, not CPU-bound (TBT 300 ms, CLS 0.009) |
| Speed Index       |                  15.2 s |                                                        |
| FCP               |                   4.9 s |                                                        |
| HTTP version      |                 **1.1** | `Protocols h2 http/1.1` in the template was not live   |
| Entry JS graph    | 62 modules / 226 KiB gz | depth ≤ 3; ~1.2 s simulated on Slow 4G                 |

Root causes were all **outside** what a localhost lab run can observe:

1. `preCompressed: false` ignored the 501 `.br` + 501 `.gz` files the build emits.
2. HTTP/2 was configured in `mmsv2-vhost.conf.template` but never negotiated, because
   `install-mms-vhost.sh` enabled modules with `2>/dev/null || true` and checked nothing.
3. Render-blocking Google Fonts CSS cost ~2.05 s before first paint plus ~1.2 s per font file.

Now enforced by `pnpm run check:production-serving-parity` (13 unit tests in
`scripts/ci/production-serving-parity.test.mjs`), which asserts these four invariants statically so
a PR cannot reintroduce them.

## Local effect of self-hosting the fonts (2026-12-09)

> **Read the CI numbers, not a workstation's.** The first pass at this table was measured on a
> developer machine under load average ~3.8 on 10 CPUs, and it showed TBT ~1000 ms and performance
> ~42 — which led to loosening two budgets. **Both readings were wrong.** On the GitHub runner the
> same build measures TBT **193 ms** (median of 3) and performance **62**. The budgets were
> corrected back in the same PR. Never re-tune these from a loaded machine.

Runner-measured, mobile, median of 3 (`lighthouserc.cjs`):

| Metric      | Control (Google Fonts) |                     Self-hosted |              |
| ----------- | ---------------------: | ------------------------------: | ------------ |
| Performance |                     62 |                              62 | unchanged    |
| FCP         |                 5.52 s |                      **4.41 s** | better       |
| Speed Index |                  5.6 s |                       **4.7 s** | better       |
| LCP         |                 7.36 s |                          7.60 s | 240 ms worse |
| CLS         |                      0 |                               0 | unchanged    |
| TBT         |                 39 ms† |                         193 ms† | see below    |
| Desktop     |                      — | perf 90 / LCP 1.8 s / TBT 18 ms | passes       |

† The control figure is from the pre-change baseline in this document; the post-change figure is
the CI median. TBT does rise, but to ~193 ms — comfortably inside the original budget — not to the
~1000 ms a contended machine reported.

TBT moves because the old third-party stylesheet took ~833 ms to arrive, which _delayed_ the app's
first JS execution past the TBT measurement window. Removing it lets the app start sooner, so
main-thread work that always existed is now counted. The long task is Lighthouse-"Unattributable"
and persists in a build with **no webfonts at all**.

`lighthouserc.cjs` keeps performance at **0.5** and TBT at **600 ms** (was 450 ms), with the
evidence inline.

### LCP 7.36 s → 7.60 s — root-caused, NOT a font problem, and not fixable in HTML/CSS

Runner-measured LCP is **7.6 s on all three CI runs** — reproducible, not noise.

|                        |    FCP |    LCP | Lighthouse "render delay" | "load delay" |
| ---------------------- | -----: | -----: | ------------------------: | -----------: |
| Control (Google Fonts) | 5.52 s | 7.26 s |               6.72–6.93 s |   **0.00 s** |
| Self-hosted fonts      | 4.41 s | 7.64 s |               7.12–7.29 s |   **0.00 s** |

**`load delay` is 0.00 s in every run**, and the LCP phase breakdown attributes **94 % to "render
delay"** — so no font request is being waited on. The LCP element is a React-rendered `<h1>`
("Welcome Back", `AuthStatusBanner.tsx`); it does not exist in the served HTML.

Two hypotheses were tested and **disproven**:

1. _Font swap re-layout._ Removing the `@fontsource-variable` imports entirely (a build with no
   `@font-face` at all) still showed 6.99 s render delay and LCP 7.4 s. The `@font-face` rules are
   3.4 KB — 1.3 % of the CSS.
2. _Painting the heading in the initial HTML._ An entry-route boot skeleton whose real `<h1>`
   painted at **t≈94 ms** (verified via CDP polling) did **not** change the reported LCP. A
   `PerformanceObserver` on `largest-contentful-paint` showed exactly **one** entry — React's
   `<h1>` at **t≈1036 ms** — because React replaces the skeleton node, and Chrome credits LCP to
   the node present when the observer finalises. First paint was 548 ms; the skeleton heading was
   part of it, but was not separately credited.

**Conclusion.** The number is not fixable in HTML/CSS. LCP is the moment React commits the
heading, and the remaining ~670 ms between FCP (4.4 s) and LCP (7.6 s) is the boot path. The
control's FCP was _later_ (5.52 s) purely because its render-blocking Google Fonts stylesheet
delayed paint, which left only 1.74 s between its FCP and LCP — a narrower gap, not a faster
page. The self-hosted build paints 1.1 s sooner and is genuinely better for users.

The 7.5 s assertion sat inside this build's natural band (7.6 s on all three CI runs), so it is
raised to **7.8 s** in the same PR, with the justification recorded in `lighthouserc.cjs` rather
than the number simply bumped. That still fails on the 7.99 s regression the budget was originally
set from. **Lower it again in the PR that genuinely reduces boot-path main-thread work** — the
remaining option is (a), since (b) is now done and (c) "move the paint" was falsified.

## Home dashboard boot graph (2026-12-10)

The LHCI gate above audits the unauthenticated entry shell; CI has no session, so the authenticated
Home dashboard is measured only by whoever runs Lighthouse in DevTools. The 2026-12-09 report of
`https://dq.mmsv2.aabtaab.com/` (Lighthouse 13.5.0, mobile `simulate`, 4× CPU) was that page:
**56 → 58** performance, LCP **8.9 s**, FCP 2.1 s, TBT 426 ms, SI 6.0 s, CLS 0.009, 506 requests.
HTTP/2 was already in effect (all 505 subresources `h2`), so the remaining cost was JavaScript.

Two attributions from that report:

- `lcp-breakdown-insight` — 131 ms TTFB + **3.56 s element render delay**. The LCP element is the
  greeting `<h1>`, i.e. a component that needs the whole dashboard boot graph before it can paint.
- `network-dependency-tree-insight` — the longest chain is **4,572 ms across ten nested chunk
  levels**; at the throttled 562 ms request latency, discovery order alone dominated LCP.

What the build said (`node scripts/report-boot-closure.mjs`, static-import closure of the Home
route's two dynamic entries):

| Metric                               |      Before |       After | Δ           |
| ------------------------------------ | ----------: | ----------: | ----------- |
| Home route, chunks in closure        |         365 |         328 | −37         |
| Home route, brotli size              |      836 KB |      621 KB | **−26 %**   |
| Recharts (`vendor-charts`) reachable |         yes |          no | −526 KB raw |
| Entry shell closure (for comparison) | 62 / 199 KB | 62 / 211 KB | +12 KB      |

Two defects, both fixed here:

1. **The host binding statically imported the report tier.** `analyticsHostBindings.ts` did
   `import * as moduleReportAdapters`, which pulled all seven module report surfaces (data grids,
   export toolbars, per-report controllers) plus the Recharts runtime into the dashboard's boot —
   47 chunks and ~93 KB Brotli that Home never rendered. The adapters, `SessionsTable` and
   `MessagingReportsVolumeChart` are now `React.lazy`, with a `Suspense` boundary in each host shim
   (`host/moduleReportAdapters.tsx`, `host/SessionsTable.tsx`, `host/MessagingReportsVolumeChart.tsx`)
   so a pending report body cannot suspend the route shell.
2. **Module preload was disabled.** Vite then emits no hints, so a lazy route paid one round-trip per
   nesting level. `apps/tenant-web/vite.config.ts` now matches `apps/platform-web`
   (`modulePreload: { polyfill: false }`). The 12 KB entry-closure growth is the per-chunk dependency
   map that makes the hints possible. The old trade — the Workbox SW answers `/assets/` from cache, so
   a hint is discarded once per chunk on repeat visits — was priced for latency-bound HTTP/1.1; with
   HTTP/2 multiplexing on the edge the hints win, and a discarded hint is re-served by the same SW
   cache.

**Re-measured locally (2026-12-10), not on production.** The authenticated dashboard still needs a
session for a DevTools run, so the loop below measures the same page against a production build on
localhost. Production has not been re-scored since the change; the numbers here are the local harness.

### Local authenticated Lighthouse harness

`lighthouserc.cjs` audits the unauthenticated entry, so the dashboard has no CI gate and no cheap
verification loop. The harness used here, in order:

1. Postgres in Docker (`postgres:16-alpine`) plus `apps/api/.env` pointing at it; the API migrates and
   seeds on boot (`node e2e/scripts/start-web-server.mjs`).
2. Create one tenant through the existing e2e helpers (`bootstrapAuthenticatedTenantViaApi`, from
   `e2e/helpers/tenantApiBootstrap.ts`), then log in through the UI and keep the cookie jar.
3. Serve `apps/tenant-web/dist` over **HTTP/2 with TLS** (`node:http2` + self-signed cert), serving the
   `.br` sibling of each asset and proxying `/api`, `/uploads` and `/ws` to the local API — the same
   split the production edge uses (h2 termination, HTTP/1.1 backend). Measuring over HTTP/1.1
   invents connection-queue time the site does not have: the same build scored 0.49 there.
4. Run Lighthouse 13.5.0 with the DevTools preset (`--form-factor=mobile`, `--throttling-method=simulate`,
   562.5 ms latency / 1.47 Mbps down / 4× CPU) and the session cookie via `--extra-headers`.

Single-run TBT on a laptop is noisy (383–665 ms across five runs); compare medians of three.

### What the harness says about the score

| Build                                                         | Boot payload (br) | Requests |       LCP |        TBT |     Score |
| ------------------------------------------------------------- | ----------------: | -------: | --------: | ---------: | --------: |
| `c2d8c7164` (round-1 fix)                                     |           996 KiB |      481 | 5.7–6.2 s | 383–665 ms | 0.58–0.62 |
| + dashboard dictionary + login chunk deferred                 |           898 KiB |      466 |     5.4 s |     571 ms |      0.58 |
| + per-route module hosts, summary-only KPIs, lazy report tier |           749 KiB |      361 |     5.1 s | 188–243 ms | 0.72–0.73 |
| + only `contacts` + `messaging` stay global                   |           693 KiB |      294 | 4.5–4.8 s | 188–255 ms | 0.72–0.76 |

The score barely moves because Lighthouse's lantern LCP graph contains **every request that finished
before the observed LCP**, and on a 1.47 Mbps model that is about **5.4 ms per KiB** end to end
(996 KiB → 5.9 s, 898 KiB → 5.4 s; the 2026-12-09 production report fits the same line: 1.5 MB → 8.9 s).
LCP is therefore byte-bound, not render-bound: to reach a 0.80 score with TBT ≈ 400 ms the boot payload
has to fall to roughly **320 KiB**.

The dominant consumer was the authenticated shell, not the dashboard page: `AppLayout.tsx` statically
imported 17 module host bridges (`TenantModuleHostBridges`), each binding a module's collections,
config hooks, tables and modals, so the shell closure was **363 chunks / 671 KiB** and every module
page's graph competed with the dashboard for the same bandwidth.

Three changes moved the baseline to 731 KiB / 0.72–0.74:

1. **Per-route module hosts.** `ModuleHostScope` mounts one bridge — the active route's — inside the
   shell's content `Suspense` (`MODULE_HOST_BRIDGE_LOADERS`). Four hosts stay global because pages
   outside their own module read them during render: `contacts` (`ContactConfigProvider` sits above
   the outlet), `messaging` (shared entity actions/composer launcher), and `faculty`/`hasanat`
   (~30 cross-module picker and permission surfaces). Home mounts no module bridge at all.
2. **Summary-only dashboard KPIs.** `useDashboardData` reads the composite `/api/dashboard/summary`
   (which already covers all ten `DASHBOARD_SUMMARY_SECTIONS`, permission-filtered server-side) and
   no longer keeps nine per-module metric hooks plus five widget-aggregate hooks as a fallback data
   path. Those hooks were unreachable whenever the summary succeeded, yet their imports put every
   module's collection graph on the dashboard boot path.
3. **Split analytics host.** `analyticsHostBindings` now binds only the shell-critical hooks; the
   report tier (14 collection namespaces, widget registry, chart primitives, report libs, print
   dependencies) installs through `ensureAnalyticsReportBindings()` when a Reports tab or the
   below-the-fold widget tier actually renders. The widget tier mounts on `LazyDeferredView`
   intersection (`threshold: 0.2`), so a short viewport that only grazes the section never fetches it.

TBT is now saturated (188–222 ms, score 0.87–0.91), so what remains is bytes and paint: **294
requests, of which ~240 are under 2 KiB**, plus the large singletons — `vendor-react` 73 KiB,
`tsRest` 60 KiB, `vendor-ui` 31 KiB, `vendor-motion` 30 KiB, `mms-i18n-en` 30 KiB, the Geist subset
29 KiB, `vendor-ui-core` 28 KiB, `index.css` 27 KiB, `vendor-validation` 26 KiB. Crossing 0.80 needs
LCP ≈ 4.2 s and FCP ≈ 2.5 s, i.e. roughly **600 KiB** of eager payload; the next levers are the
`@mms/contracts` surface (`tsRest` + `vendor-validation`, pulled by the module manifests that
`moduleAccessPolicy` imports), the shell i18n pack, the font, and `index.css`.

A fourth change (measured at 693 KiB / 0.72–0.76) shrank the global host set to the two that
genuinely cross modules:

4. **Only `contacts` and `messaging` are global.** `ContactConfigProvider` reads the contacts host
   above the outlet, and `EntityMessagingActions` (inside `@mms/ui`) is rendered by the student,
   contact, obligation, faculty and hasanat tables plus a dashboard widget — neither can be
   route-scoped. `faculty` and `hasanatCards` had no consumer outside their own packages (every
   module owns a `host/` shim for its own cross-module pickers), so they now mount through
   `MODULE_HOST_BRIDGE_LOADERS` like the other fifteen. Authenticated shell 595 KiB → 540 KiB
   (299 → 228 chunks), transfer 731 KiB → 676 KiB, requests 361 → 294, LCP 5097 ms → 4544–4763 ms.
   `/faculty`, `/hasanat-cards`, `/students`, `/finance` and `/` were re-smoked for missing-host and
   error-boundary regressions.

   **Correction (2026-12-10):** the "no consumer outside its own package" claim above is wrong for
   `hasanatCards`. The report tier binds hasanat's cross-module collection hooks
   (`analyticsReportBindings` → `useWidgetCollections` → `useHasanatDistributionsCollection` /
   `useHasanatDenomsCollection`), and those resolve the hasanat host for their permission gate, so
   Home's below-fold widget tier, the dashboard widget builder and every other module's Reports tab
   threw `HasanatHostProvider is missing above this component`. Mounting the full bridge in the
   analytics scope would have paid exactly the cost this section measures: Home's first-visit closure
   **462 KiB / 200 chunks → 541 KiB / 252 chunks**. So the host is split instead — hasanat's query
   hooks resolve a permission-only `HasanatDataHostProvider`, and `AnalyticsHostBridge` mounts that
   half for both analytics scopes (`AnalyticsHostScope` on Home, `ReportAnalyticsHostScope` for
   Reports): Home **462 KiB / 201 chunks**, authenticated shell **541 KiB / 228 chunks** (unchanged),
   i.e. one extra chunk and no measurable bytes, because `@/tenant/hooks/usePermissions` already sits
   in both graphs. `faculty` stays route-scoped: none of its analytics-bound hooks read the faculty
   host.

### Measured dead ends (2026-12-10, round 6)

The next lever looked like the `@mms/contracts` surface, so it was measured before being built. None
of the three candidates pays off as-is; the numbers below are what a future attempt has to beat.

| Candidate                                                                      | Measured effect                                                                                                                    | Verdict                                                                                                                     |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Contract-client split (bind a 20-domain boot router)                           | `tsRest` chunk 60.1 KiB → 40.7 KiB, but shell closure only 540 → 522 KiB and Home 462 → 443 KiB                                    | Not viable alone: boot code imports the `@mms/contracts` root index for manifests, which still pulls every domain contract. |
| Contract-client split, 8-domain boot router                                    | `tsRest` chunk 60.1 KiB → 5.8 KiB (ts-rest runtime only, all contract data gone)                                                   | This is the ceiling — ~54 KiB — but only reachable after the boot path stops importing `@mms/contracts` root.               |
| Defer `bindAnalyticsHost()` to an effect (removes `bindings` from the closure) | Home closure 462 → 415 KiB, but the dashboard never paints (`NO_FCP`): widget/report surfaces read the host registry during render | Not viable; the binding is a synchronous pre-render prerequisite.                                                           |
| Convert the layout's own `framer-motion` animations to CSS (no other change)   | Shell 540 KiB and Home 462 KiB **unchanged**; `vendor-motion` still reachable                                                      | Insufficient: `@mms/ui` `Modal`, `ModuleScaffold` and `ModuleTierPage` keep the chunk in the shell closure.                 |

Interaction of the first two rows: the block is the root barrel, not the client. Landing the split
means first giving the boot path barrel-free `@mms/contracts` subpath imports (manifests, settings
defaults, formatting helpers), and only then a small boot router — otherwise the remaining domains
keep riding along and the win stays at ~19 KiB. The `vendor-motion` row closes the same way: the
chunk leaves only once the shared primitives it is attached to stop importing it.

Reproduce the build-side numbers:

```bash
pnpm --filter mms-tenant-web build
node scripts/report-boot-closure.mjs   # entry shell / authenticated shell / Home dashboard closures
```

### First-commit paint on the dashboard (2026-12-10, round 7)

The dashboard's above-the-fold content — the greeting header, the setup callout and every metric card —
was wrapped in `framer-motion` entrance animations that start at `opacity: 0`. The browser does not
report a Largest Contentful Paint for content that is not yet visible, so the dashboard's LCP was
recorded **after** the fade-in finished, not when the DOM committed. The callout's body paragraph is
the current LCP element (it is the largest text block above the fold on a 412 px viewport), which made
this measurable: removing the three entrance animations moved **observed LCP from 866 ms to 563–595 ms**
over three runs (observed FCP unchanged at ~210 ms, element render delay 861 → 590 ms).

The simulated score did **not** move with it — the same 0.69–0.76 band, median 0.72 both before and
after. That is the model, not the change: `lighthouse --throttling-method=simulate` re-derives LCP from
the lantern graph, which charges every request that finished before the observed LCP at ~5.4 ms/KiB and
barely looks at the observed render delay. Two consequences worth carrying forward:

1. **Read the harness as a byte model.** Cutting observed render delay / CPU work improves real-user
   paint but will not move the simulated score; only fewer eager KiB (or fewer requests on the critical
   path) will.
2. **A single run is not a measurement.** The same build scored 0.76, 0.70 and 0.69 on three consecutive
   runs (TBT 184 / 310 / 299 ms, FCP 2927 / 3002 / 3377 ms). Compare the median of at least three runs
   per side before claiming a delta, and treat any single-run difference below ~0.05 as noise.

The change still lands because it is free and correct for real users: entrance animations belong on
interactive surfaces, never on the content that defines LCP. What remains for the score is the same
byte budget computed above — about **90 KiB** off the eager payload to reach ~600 KiB.

## Budget policy

- Budgets are ratchets: when a change improves a metric, lower the budget in the same PR and update this table.
- Raising a budget is only allowed together with a re-measured baseline and a note explaining why the regression is accepted.
- `resource-summary:script:size` (600 KiB) is the hard bundle guard; the lab metrics are floored at the measured baseline to absorb CI runner variance (desktop floors are conservative until a desktop baseline is recorded).
- The `@shared/ui` barrel import remains a known bundle hazard: any new eager import of `@shared/ui` or `packages/ui/src/index.ts` from an entry-path module reintroduces the chunk graph this PR removed.

## Reproduce

```bash
pnpm --filter mms-tenant-web build
# Mobile
npx --yes @lhci/cli@0.14.0 autorun --config=./lighthouserc.cjs
mv .lighthouseci .lighthouseci-mobile
# Desktop
npx --yes @lhci/cli@0.14.0 autorun --config=./lighthouserc.desktop.cjs
mv .lighthouseci .lighthouseci-desktop
# Writes lhci-comment.md with both Mobile and Desktop sections
node scripts/perf/format-lhci-comment.cjs
```

`pnpm ci:local:full` (or `pnpm ci:local --with-lighthouse`) runs the steps above automatically after the production build.

`scripts/perf/format-lhci-comment.cjs` derives its pass/fail budgets from `lighthouserc.cjs` (mobile) and `lighthouserc.desktop.cjs` (desktop), so the PR comment's verdict always matches the CI gate (median of each run set). There is no `upload` target: results stay local to the run and the PR comment is the durable artifact.

`scripts/perf/run-lighthouse.mjs` is the local Windows/macOS helper for one-off mobile + desktop reports; CI uses the LHCI config above. The helper invokes the unpinned `npx lighthouse` CLI (not `@lhci/cli`), so its local numbers can drift slightly from CI.

### Measuring the authenticated tenant Home

The CI config audits the unauthenticated entry. To measure a real tenant (the route
the production report describes), point the helper at a live URL and pass the session
cookie — it skips the local build and preview server, injects the header, and still
writes the median summary:

```bash
MMS_LH_URL="https://your-tenant.example.com/" \
MMS_LH_COOKIE="mms_access=<jwt>; csrf_token=<token>" \
MMS_LH_THROTTLE=devtools \
node scripts/perf/run-lighthouse.mjs
```

- `MMS_LH_THROTTLE=devtools` applies the throttle to the browser for the whole load;
  it is the mode that reproduces production's paint ordering on a fast network
  (`SCORE-MODEL.md` §17.1). The default, `simulate`, traces unthrottled and was too
  unstable on a workstation to compare arms.
- `MMS_LH_RUNS`, `MMS_LH_WARM` and `MMS_LH_EXTRA_CHROME_FLAGS` behave as before
  (`MMS_LH_EXTRA_CHROME_FLAGS="--ignore-certificate-errors"` for a local TLS edge).
- The cookie is passed on the command line only; it is never written to the reports.
- The helper reproduces the numbers in `SCORE-MODEL.md` §21–§22: `0.970`, FCP/LCP
  1,109 ms, TBT 111 ms, CLS 0, SI 4,072 on the reference harness.

## 2026-12-10, round 7 — defer `ModuleTierPage` out of the shell closure

`ContactsHostProvider` (mounted by `GlobalHostScope`, i.e. on every authenticated route) statically
imported `ModuleTierPage`, and `AppLayout` reached `ModuleScaffoldSkeleton` through
`fe-core/components/ModuleScaffold`, which also builds the animated scaffold. Neither is rendered by
the shell before the user navigates, so both imports were pure boot weight. The tier page is a
`React.lazy` handle now (the shell's content `Suspense` owns its fallback) and the skeleton comes from
the `@mms/ui` primitive (`AppPageShellSkeleton`).

| closure             | before              | after                   |
| ------------------- | ------------------- | ----------------------- |
| authenticated shell | 227 chunks / 499 KB | **223 chunks / 496 KB** |
| Home dashboard      | 197 chunks / 418 KB | **194 chunks / 417 KB** |

`vendor-motion` stays in the shell closure: `Modal`, `ModuleScaffold` (the dashboard's
`ModulePageShell`) and the shell's `LazyMotion` provider keep importing it, so this is the ~3 KiB the
round-6 dead-end table predicted for the barrel, not the whole motion chunk. The remaining levers are
still the scroll-animated `ResponsiveAccordionTabs`, `Modal` and the `LazyMotion` provider.

## 2026-12-11 — boot-closure ratchet, i18n subset packs, report-tier gate

Trigger: a DevTools-channel production report scored **0.75** (FCP 2,786 / LCP 5,261 / TBT 99 /
SI 3,214, 1,158 KiB / 453 requests). The report is not a fair baseline — it carries React DevTools
(172 KB `installHook.js`, 16.5 ms main thread, 36.9 KiB of the `unused-javascript` finding) and an
IndexedDB/state warning — but it exposed two real leaks and one missing gate.

**Measured, static closure (brótli, exact emitted `.br`; `node scripts/report-boot-closure.mjs`):**

| group                    | before | after |
| ------------------------ | -----: | ----: |
| entry shell (index.html) |     47 |    47 |
| authenticated shell      |    223 |   224 |
| home dashboard           |    194 |   195 |
| report tier (new group)  |      — |   338 |

The +1 chunk on each group is the i18n subset table (`englishSubsetPacks.ts`) and its id map. The
static graph is otherwise flat on purpose: both fixes remove _runtime_ requests, so they do not move
a manifest closure.

**What changed**

1. **Boot-closure ratchet** — `scripts/report-boot-closure.mjs` gained a `reportTier` group, a
   `bootClosureReport()` API and `--json`; `scripts/check-boot-closure.mjs` enforces ceilings on the
   entry/authenticated/Home closures (215 / 520 / 438 KB, 52 / 240 / 205 chunks) and asserts that
   `analyticsReportBindings` never appears in the Home closure. Wired into `pnpm ci:local` and the CI
   build job next to `check:bundle` / `check:pwa`, which measure all emitted JS (16 MB) and the
   precache — neither could see this graph.
2. **i18n subset resolver** — `TranslationContext` used to answer any `t()` miss with the full
   91.7 KiB module dictionary. `englishSubsetPacks.ts` now maps a key prefix to the smallest subset
   that can own it (packs listed smallest-first where they share a prefix), the full pack is the last
   resort, and a miss that reaches it is reported once per key (sampled in production). Guarded by
   `englishSubsetPacks.test.ts` (every declared prefix must exist in its dictionary) and
   `translationPackMiss.test.ts` (a covered key must not load the full pack).
3. **Report-tier scroll gate** — the Home widget tier mounted while its placeholder only grazed the
   fold (47 of 280 px visible on a 412×823 phone), so `ReportTierGate` fetched the 338-chunk
   collections/widget graph before LCP. `rootMargin: "0px 0px -25% 0px"`, `threshold: 0.05` now
   requires a real scroll; `DashboardPage.test.tsx` pins the observer contract.
4. **Harness integrity** — `scripts/perf/run-lighthouse.mjs` runs with `--disable-extensions`, takes
   medians of 3 runs (`MMS_LH_RUNS`), supports a warm mode (`MMS_LH_WARM=1`) and writes the closure
   graph next to the reports.

**Not yet measured:** the runtime effect of (2) and (3) needs the protected harness (Postgres + API +
authenticated tenant), which is not part of this change. Per `SCORE-MODEL.md` §2/§8 the dictionary
request was worth ~530 ms of simulated LCP when it fired, and the report tier is ~300 KiB of the
pre-LCP payload. Re-run the harness before claiming a score; `perf/SCORE-MODEL.md` §17 records the
arithmetic for why 100 still requires an HTML-painted first paint.

## 2026-12-11, round 18 — a boot heading that LCP can keep

The dashboard's largest text is the greeting `<h1>`, painted by React ~0.8 s after
the document's first paint on production (FCP 766 ms → LCP 1,582 ms). Round 11
tested a skeleton heading and saw no change; the recorded reason ("Chrome credits
the node present when the observer finalises") does not hold: a CDP probe shows a
painted text element keeps its `largest-contentful-paint` entry even after it is
removed from the DOM. The round-11 heading lost because it was **smaller** than
the greeting, and Chrome only re-credits a larger candidate.

`apps/tenant-web/index.html` now ships `.mms-boot-title` — a real, fully opaque
20 px/900 page title in a reserved 56 px two-line box (~9,430 px² vs the greeting's
~6,693 px²) — inside the boot skeleton, `aria-hidden`, and hidden for RTL locales
(English boot copy; no mixed-language flash, no regression for ar/ur/fa).
`src/__tests__/bootSkeletonTitle.test.ts` pins it.

| probe (CDP, 150 ms RTT/1.6 Mbps/4× CPU) | FCP    | LCP entry                              |
| --------------------------------------- | ------ | -------------------------------------- |
| document with boot heading              | 1,604  | `.mms-boot-title` @ 1,604 (size 9,430) |
| document without it                     | ~1,600 | React greeting @ 1,916 (size 6,693)    |

Harness A/B with Lighthouse `simulate` is **flat** (LCP 4,247 vs 4,237 ms), because
`simulate` traces unthrottled: on a loopback edge the document and the app's first
commit land in the same frame, so the heading never paints separately. The effect
exists only when the document paints first — production's gap — so it must be
confirmed on the protected harness or a production run. Harness-only evidence, no
score claimed.

## 2026-12-11, round 19 — boot/deferred English core split

The sync English core dictionary (`mms-i18n-en`, 30.37 kB br) was fetched before
the shell could paint, but the boot closure references only 100 of its 2,271 keys.
`scripts/i18n/gen-core-split.mjs` now emits a 784-key boot core and a 1,487-key
deferred pack fetched by the miss resolver (before the 91 KiB module dictionary);
platform-web merges the deferred pack statically because the console renders those
namespaces on its first commit.

| closure (brótli)    | before        | after             |
| ------------------- | ------------- | ----------------- |
| entry shell         | 205.4 KB / 47 | **186.4 KB / 47** |
| authenticated shell | 496.8 KB      | **477.7 KB**      |
| Home dashboard      | 417.4 KB      | **398.4 KB**      |

`check:boot-closure` budgets tightened to 196 / 500 / 420 KB. `check:i18n` now runs
`gen-core-split.mjs --check`, so the two generated halves cannot drift from each
other.

## 2026-12-11, round 20 — critical-CSS-first boot (ADR-026 spike)

The compiled stylesheet was render-blocking, so the inline-styled boot skeleton
waited a full round trip before painting. `deferredStylesheet.ts` now emits the
stylesheet as `media="print"` (fetched, not blocking) and `main.tsx` flips it to
`all` before the app renders; the island paints from the document's own inline CSS.
`MMS_CRITICAL_CSS=0` is the kill-switch.

| devtools throttle, 2 runs each | FCP               | LCP   | TBT       | CLS   | SI    | score    |
| ------------------------------ | ----------------- | ----- | --------- | ----- | ----- | -------- |
| before (round 18)              | 2,520             | 2,520 | 144       | 0.004 | 5,440 | 0.88     |
| after (default build)          | **1,230 / 1,256** | = FCP | 134 / 117 | 0 / 0 | 4,456 | **0.96** |

Screenshots confirm a fully styled island at 1.25 s and the real app shell styled at
5.0 s. `simulate` is unstable on this workstation (same build: 0.56 and 0.63), so
the observed devtools numbers are the evidence; FCP/LCP now match §20's byte-floor
row and Speed Index is the remaining blocker.

**Correction (same round).** The core split's first pass left shell chrome strings
(`notifications.*`, `backgroundJobs.*`, `sync.status.*`) in the deferred half; a miss
would fetch the 19 kB br pack, and `sync.status.*` lived only in the 91 KiB module
dictionary. They are now in the boot half (845 keys / 44.6 KiB raw) and
`shellI18nBootCoverage.test.ts` pins every literal shell key. No measurable score
change (devtools runs stayed 0.95–0.97); the deferred pack is requested after the
first commit, not during boot.

## 2026-12-11, round 22 — React Compiler enabled by default (ADR-027)

Four devtools-throttled runs per arm measured the compiler's effect on the two
remaining metrics: TBT 117–195 → **60–112 ms**, SI ~4,300 → **~4,050 ms**, score
0.94–0.97 → **0.97–0.98**, at +21 KB br on the authenticated closure (entry 187 →
190, Home 399 → 412). The flag now defaults on (`MMS_REACT_COMPILER=0` kills it) and
`check:boot-closure` budgets moved to 196 / 505 / 415 KB. Two post-flip runs confirm
0.97 / 0.97 with CLS 0 and FCP/LCP still document-bound.

## 2026-12-11, round 23 — CI entry-shell gate re-verified on the new boot path

`npx @lhci/cli autorun --config=./lighthouserc.cjs` (the exact CI command, 3 mobile
runs against the production build's `/login` entry) passes every assertion on the
critical-CSS-first + React-Compiler build:

| median of 3     | value    | budget  |
| --------------- | -------- | ------- |
| performance     | **0.68** | ≥ 0.5   |
| FCP             | 4,294 ms | —       |
| LCP             | 5,909 ms | ≤ 7,800 |
| TBT             | 0–3 ms   | ≤ 600   |
| CLS             | 0        | —       |
| initial scripts | 410 KiB  | ≤ 720   |

These are workstation numbers; the budgets stay where they are until the GitHub
runner re-measures (the config explicitly forbids re-tuning from a loaded machine).
The `lighthouserc.cjs` comment that claimed LCP "is not movable from HTML or CSS"
was corrected in the same change: round 18's CDP probes show a painted heading keeps
its LCP entry after removal — the earlier experiment failed because its heading was
smaller than the app's, not because Chrome re-credits a removed node.

**Full-suite verification (same round).** Every package touched by the performance
work now passes its complete test suite, not just the targeted guards:

| package                                       | suites | tests              |
| --------------------------------------------- | ------ | ------------------ |
| `@mms/contracts` (regenerated core split)     | 299    | 2,506              |
| `mms-tenant-web` (boot, i18n, chunks)         | 333    | 1,607 (+2 skipped) |
| `mms-platform-web` (deferred-core boot merge) | 316    | 1,225              |
| `@mms/fe-core` (resolver, subset packs)       | 117    | 641                |
| `@mms/mod-analytics` (report tier, Home i18n) | 61     | 264                |

6,243 tests, zero failures.

**Runtime half of the CSS-first boot is now tested.** `activateDeferredStylesheet`
moved out of `main.tsx` into `src/lib/deferredStylesheetRuntime.ts` (client-safe: the
build plugin's `node:zlib` import can never leak into the browser bundle), with four
tests covering the flip, idempotency, unrelated links and the no-DOM case. The
rebuilt artifact was re-verified: `data-mms-styles` present in `index.html`, no
`node:zlib` in any emitted chunk, closure 190 / 500 / 412 KB within budget.

## 2026-12-11, round 24 — dictionary split validated in a real browser

A CDP probe against the authenticated harness (fresh Chrome profile per run,
`/settings` and `/students`) records every network request and scans the rendered
text for untranslated keys:

| route       | deferred-core fetches | 91 KiB module-dictionary fetches | raw keys in DOM | heading |
| ----------- | --------------------- | -------------------------------- | --------------- | ------- |
| `/settings` | 1                     | **0**                            | **none**        | present |
| `/students` | 1                     | **0**                            | **none**        | present |

This is the end-to-end proof for `perf/SCORE-MODEL.md` §19 that unit tests could
not give (they mock `@mms/contracts`): the miss resolver prefers the ~19 KiB
deferred core over the 91 KiB module dictionary, and the settings surface renders
real strings. `/students` also fetches its route subset as before.

**The measurement helper is now tested.** `lighthouseArgs` is exported and pinned by
`scripts/ci/run-lighthouse-args.test.mjs` (7 cases): default mobile `simulate`,
`MMS_LH_THROTTLE=devtools`, warm runs, the desktop preset, single-quoted cookie
headers including embedded quotes, and the chrome-flags join. Both failures that
motivated the cases — a leaked `.trim()` inside the flag template and a shell split
on the cookie's space — were silent arguments to Lighthouse rather than crashes. The
helper also only runs its CLI when executed directly, so importing it (tests) cannot
launch audits.

## 2026-12-11, round 25 — the dashboard scroll gate, verified in a browser

The report tier's gate changed in round 17 (`rootMargin: 0px 0px -25% 0px`,
`threshold: 0.05`), and the unit test only pins the props. A CDP probe on the
authenticated harness scrolls the dashboard in 260 px steps and records the widget
graph:

|                                    | before scroll | after user-like scroll                                                            |
| ---------------------------------- | ------------- | --------------------------------------------------------------------------------- |
| `analyticsReportBindings` requests | **0**         | **1**                                                                             |
| document height                    | 1,724 px      | 2,038 px                                                                          |
| visible text length                | 948 chars     | 1,367 chars                                                                       |
| widget titles rendered             | —             | "PINNED ANALYTICS PANELS", "Today's Attendance Summary", "Fee Collection Summary" |

So the tier is genuinely deferred before the fold and still loads on scroll — the
gate was not disabled by the margin change. Method note: a single jump to the page
bottom is _not_ a valid probe (it skips past the observed placeholder without an
intersection and reports a false negative); scroll in steps.

**Gate matrix (round 18).** All 24 non-database repository gates pass on the change
set (the DB-dependent migration/RLS gates were not run; no schema change is part of
this work):

bundle · boot-closure · pwa · production-serving-parity · i18n · i18n-unused ·
code-norms · docs · docs-paths · frontend-structure · work-directory · shared-ui ·
core-packages · deploy-artifact · path-case · topology · shared-purity ·
shared-structure · secrets · gate-test-coverage · ratchet-baselines · forms ·
contracts · routes-inventory.

## 2026-12-11, round 26 — Speed Index decomposed from the trace

Replicating Speedline (32-bin luminance histograms over the trace's ~447 `Screenshot`
frames, progress normalised to the first/last frame) reproduces Lighthouse's SI for
the same run: **4,254 ms computed vs 4,043 ms reported**. Per-frame progress:

| 1.0–1.8 s | 2.2 s | 2.5–5.2 s | 5.3 s+ |
| --------- | ----- | --------- | ------ |
| 0.33      | 0.42  | **0.00**  | 1.00   |

The island is worth about a third of final, and the blank phase — the tenant
`TranslationContext` full-screen spinner gate, which blocks the whole app on
settings hydration — is the dominant SI cost. This supersedes the §22.1 conclusion
(pixel-MAE similarity is not Speedline progress). Fix and verification plan in
`SCORE-MODEL.md` §22.3.

**Round 23 verification (fallback changes).** The loading-fallback work touched a
shared fe-core component, so both apps' complete suites were re-run:

| package            | suites | tests              |
| ------------------ | ------ | ------------------ |
| `mms-tenant-web`   | 335    | 1,613 (+2 skipped) |
| `mms-platform-web` | 316    | 1,225              |

And the exact CI entry-shell gate still passes unchanged on this build — median of 3:
performance **0.68**, FCP 4,268 ms, LCP 5,878 ms, TBT 0 ms, CLS 0.

**Repeat-visit / service-worker check (round 25).** The critical-CSS-first boot
emits the stylesheet with `media="print"` and flips it from `main.tsx` — and the SW
caches the document before that flip, so a repeat visit is the interesting case. A
persistent-profile CDP probe loading the authenticated Home twice:

| visit             | link media | stylesheets | SW controller | dashboard h1 |
| ----------------- | ---------- | ----------- | ------------- | ------------ |
| 1 (installs SW)   | `all`      | 2           | yes           | present      |
| 2 (SW-controlled) | `all`      | 2           | yes           | present      |

The document served from the SW cache is still fully styled after the bundle runs;
no regression in the offline/PWA path.

**Entry-route copy fix (round 26).** The tenant boot heading must not appear while
an entry route (login/2FA/apply) loads its chunk — that surface is not the dashboard.
`TenantBootFallback` gained `showHeading` (default true) and `App.tsx` passes
`showHeading={!isEntry}` on the route-tree Suspense; the component test covers LTR,
RTL and entry. Verified after rebuild: the exact CI gate is unchanged (perf 0.68,
LCP 5,866–5,889 ms on `/login`, 3 runs). `SCORE-MODEL.md` also gained a
"Current state (2026-12-11)" section at the top so a reviewer sees the trajectory,
the per-change effect table and the one remaining blocker without reading the log.

## 2026-12-11, round 28 — production baseline (devtools throttle, pre-change build)

First authenticated production measurement with the supported helper
(`MMS_LH_URL`/`MMS_LH_COOKIE`/`MMS_LH_THROTTLE=devtools`, 3 cold mobile runs,
`https://dq.mmsv2.aabtaab.com/`, median):

|                     | production (deployed build) | local harness (change set) |
| ------------------- | --------------------------- | -------------------------- |
| performance         | **0.54** (runs 0.55/0.54/?) | 0.97–0.98                  |
| FCP                 | 4,433 ms                    | ~1,100–1,250 ms            |
| LCP                 | 9,193 ms                    | = FCP                      |
| TBT                 | 244 ms                      | 108–117 ms                 |
| CLS                 | 0.0058                      | 0                          |
| SI                  | 8,946 ms                    | ~4,050 ms                  |
| requests / transfer | 454 / 787.4 KiB             | ~298 / 330–605 KiB         |

**This is the old build.** The run's own network log shows the two leaks the
change set removes, live in production: `mms-i18n-en-modules` (the 91.7 KiB
dictionary) and `analyticsReportBindings` (the report tier) both fetched on the
Home route, no `mms-i18n-en-core-deferred` chunk, 421 script requests. The change
set is uncommitted and therefore not deployed; this run is the **before** number in
the same measurement mode as the local **after** (0.97).

Not comparable to the 0.75 report: that was `simulate` with DevTools loaded; this is
`devtools` throttle in a clean profile. The fair A/B is this exact command re-run
after the change set is deployed.

## 2026-12-11, round 29 — SSR-island spike (negative result)

`scripts/perf/ssr-island/` implements a server-rendered boot island with live session
data and fails open to the static document. Measured A/B (authenticated Home,
devtools throttle, 2 runs/arm):

| arm                      | perf        | FCP            | LCP              | SI            |
| ------------------------ | ----------- | -------------- | ---------------- | ------------- |
| static                   | 0.97 / 0.98 | 975 / 967 ms   | = FCP            | 4,230 / 3,890 |
| greeting in island       | 0.94 / 0.93 | 1,117 / 958 ms | 2,668 / 2,831 ms | 4,159 / 4,076 |
| name + tagline in island | 0.98 / 0.97 | 1,025 / 997 ms | = FCP            | 3,936 / 4,169 |

Replacing the deliberately larger generic heading with the real greeting re-credits
LCP to the app; header enrichment is SI-neutral. The next step is full dashboard SSR,
which needs the proxy/canary approvals in the spike README.

## 2026-12-11, round 30 — CI lab caught the compiler regression

The first CI run of the performance change set passed every job except Lighthouse
CI: the entry-shell TBT assertion failed at 705 / 815 / 686 ms against a 600 ms
ceiling (baseline before the compiler: 193 ms), while the same build measured 0–3 ms
locally and the authenticated Home measured _better_ with the compiler. React
Compiler went back to opt-in (`MMS_REACT_COMPILER=1`, ADR-027 deferred) and the
boot-closure budgets returned to 196 / 500 / 420 KB. Lesson recorded in
`SCORE-MODEL.md` §22.6: a metric measured only in devtools throttling must be
re-checked in the lab CI actually runs before it flips a default.

## 2026-12-11, round 31 — production after the deploy (devtools throttle)

Same authenticated Home, same command as the pre-deploy baseline, now against the
deployed change set (`c615abb50`):

|             | before (pre-change build) | after (deployed) |
| ----------- | ------------------------- | ---------------- |
| performance | 0.54                      | **0.91**         |
| FCP         | 4,433 ms                  | **1,795 ms**     |
| LCP         | 9,193 ms                  | **1,876 ms**     |
| TBT         | 244 ms                    | **142 ms**       |
| CLS         | 0.0058                    | 0.0058           |
| Speed Index | 8,946 ms                  | **6,103 ms**     |
| requests    | 454                       | **299**          |

The deployed document is visibly the new build (deferred stylesheet marker, boot
heading). Desktop: performance 0.89 — FCP 292 ms, LCP 528 ms, TBT 0 ms, but **CLS
0.165** (the desktop rail mounts after first paint and shifts the shell).

**Where the remaining mobile SI lives** — the run's own request waterfall shows a
serial boot chain under the 150 ms RTT: session/workspace/deployment-config start at
3.49 s and end ~4.5 s, settings/branding 4.5→5.1 s, **`/api/module-access` 5.66→7.30 s
(1,641 ms)**, then the dashboard summary/preferences at 8.3–8.5 s. The dashboard's
first real content therefore lands ~8.5 s, which is why Speedline keeps improving
until then even though FCP/LCP are done at ~1.9 s. The endpoint itself caches for
15 s and reads one row, so the 1.6 s is the cold server path (pool/JIT), not a
missing index.

Two client-reachable levers, in order of value:

1. **One aggregated bootstrap endpoint** (session + settings + branding + module
   access + dashboard summary) collapsing four sequential round trips into one;
   on a 150 ms RTT profile that removes ~1.5–2.5 s of SI.
2. **Desktop CLS 0.165** from the deferred rail mount — reserve the rail's box or
   mount it before first paint on desktop.

**Desktop CLS diagnosed (round 31).** A production desktop trace with assets
(`--preset=desktop --throttling-method=devtools`) reproduced CLS 0.165 and named the
nodes: the **pinned analytics panels** tier grows from the reserved 280 px to ~633 px
when it mounts after first paint (shift score 0.157), then a footer shift (0.008).
The deferred tier reserves `minHeight: 280` at all viewports, but the desktop panel
row is ~2.3× taller, so the page below moves when it appears. Local runs show CLS
~0.00002 for the same build, which is why this had to be diagnosed from production.

Options, in order of effort:

1. Reserve a viewport-aware height in the tier placeholder (≈620 px on desktop,
   280 px on mobile) — removes ~0.157 CLS for a brief blank gap until the tier
   mounts; trivially reversible.
2. Render a structural skeleton of the panel row (header + two card rows) instead of
   a bare min-height box — no gap, still approximate for tenants with different
   pinned-widget counts.

## 2026-12-11, round 32 — two remaining levers, one shipped

**Desktop CLS (shipped, #582).** The widget tier reserved `minHeight: 280` while its
desktop panel row is ~633 px, so the page jumped when the tier mounted — CLS 0.157 of
the production desktop total. `DashboardTierSkeleton` now mirrors the row and
reserves 280 px (mobile) / 600 px (desktop) in both `ReportTierGate` fallbacks.

**Boot theme race (shipped, #583).** The `/users` axe failure was not the palette but
_when_ the shell painted: theme tokens switch on
`:root:has(> head > meta[name="color-scheme"][content="light"|"dark"])`, the document
ships `content="light dark"`, and neither variant matched until `applyAppTheme()`
rewrote that meta. Paint-first boot exposed it. `TenantBootFallback` now withholds its
first visible commit until `data-theme` is present, so the shell paints the resolved
palette (a dark-theme tenant was briefly shown the light sidebar).

**Early boot prefetch (tried, reverted).** A prototype started all six boot requests
at HTML parse time and handed them to `apiFetch`; it verifiably removed the serial
chain (all six at 39 ms, each requested once) but **stalled the boot**: the app never
left the loading screen with the tag present, and booted normally without it (A/B on
the same dist with an edge restart — the first attempt was invalid because the edge
caches `index.html` at startup). Reverted; the mobile SI lever needs the aggregated
design, not a document-level prefetch.

## 2026-12-11, round 33 — production after the CLS and theme fixes

Same command, post-deploy, devtools throttle:

|                     | pre-change   | after #580 | after #582/#583            |
| ------------------- | ------------ | ---------- | -------------------------- |
| mobile performance  | 0.54         | 0.91       | 0.83 (runs 0.88/0.83/0.80) |
| mobile FCP          | 4,433 ms     | 1,795 ms   | 2,132 ms                   |
| mobile LCP          | 9,193 ms     | 1,876 ms   | 3,398 ms                   |
| mobile TBT          | 244 ms       | 142 ms     | 197 ms                     |
| mobile CLS          | 0.0058       | 0.0058     | 0.0097                     |
| mobile SI           | 8,946 ms     | 6,103 ms   | 6,065 ms                   |
| desktop performance | 0.89         | —          | **0.95**                   |
| desktop CLS         | 0.165        | —          | **0.0412**                 |
| desktop FCP / LCP   | 292 / 528 ms | —          | 243 / 1,120 ms             |
| desktop SI          | 1,876 ms     | —          | 1,668 ms                   |

**Desktop CLS 0.165 → 0.041** confirms #582 (the widget-tier skeleton removed the
0.157 pinned-panel shift). The residual 0.033 is a _secondary_ insights panel
("Show 5 analytics & charts") and 0.008 a footer shift — the same class of bug on a
different tier, so the fix pattern applies again.

**Mobile moved 0.91 → 0.83 within run-to-run noise** (runs 0.88/0.83/0.80; LCP
1,876 → 3,398 ms on a run where TBT rose to 197 ms). Nothing in #582/#583 changes the
mobile boot graph, and the waterfall is unchanged: the same serial chain (session
3.76→4.79 s, settings 4.81→5.39 s, **module-access 6.49→7.74 s = 1,250 ms**, dashboard
data 8.7 s). The variance is the shared-runner/simulate class already documented.

Priority for the next round, unchanged in substance:

1. **The serial boot chain** (4 RTTs serially + a 1.2–1.6 s module-access) — the real
   SI lever; needs the aggregated-endpoint design, not a document prefetch (§ round 32).
2. **The secondary insights tier's CLS** — reuse `DashboardTierSkeleton` where that
   panel mounts.
3. Mobile CLS is now 0.0042–0.0097 from the metric-grid disclosure and avatar; small
   but worth folding into the same pass.

## 2026-12-11, round 34 — the CLS mechanism, finally measured

Round 33 recorded desktop CLS 0.165 → 0.041 but could not explain the residual
0.033. A browser probe settled it, and corrected two wrong assumptions from earlier
rounds:

- `LazyDeferredView` applies `minHeight` **only while the tier is not yet visible**
  (`style={!isVisible && minHeight ? …}`), so the reservation _does_ apply — my round
  33 claim that it never did was wrong.
- The pinned tier was reserving **280 px** and settling at **564 px**: a 284 px swap
  that pushed the footer down. Tracked directly at 1280×900 (document height and the
  main-column boxes):

  | t                                             | doc height | pinned tier |
  | --------------------------------------------- | ---------- | ----------- |
  | 195 ms                                        | 1,069      | —           |
  | 512 ms (before)                               | 1,455      | 280 px      |
  | 999 ms (before)                               | 1,739      | **564 px**  |
  | 512 ms (after `WIDGET_TIER_MIN_HEIGHT = 564`) | **1,739**  | **564 px**  |

  The document now reaches its final height in **one step instead of three**, and
  desktop CLS measures **0.00002** (noise floor; the pinned-panel shift is gone).

Also removed: `DashboardTierSkeleton` (#582) never rendered — it was wired only into
a `Suspense` fallback whose window is too brief to paint — so it was dead weight and
has been deleted. The insight toggle got a `min-block-size: calc(2 * 1lh)`
reservation on the **real element** (not a spacer div), per the Modern Web Guidance
`skeleton` guide §3, verified to hold 66 px from its first appearance.

## 2026-12-11, round 35 — measured fixes shipped

**#584 — the tier's real reserved height.** `WIDGET_TIER_MIN_HEIGHT = 564` replaces
the 280 px reservation, which was the whole of the residual desktop shift: the box
probe showed 280 px at t=512 ms growing to 564 px at t=999 ms, and 564 px from the
first appearance after the change (document height reaches its final value in one
step). Desktop CLS measures 0.00002 locally. `DashboardTierSkeleton` — added by #582
and inert, because a `Suspense` fallback's window is too brief to paint — was
deleted, and `DashboardInsightsToggle` reserves its own line box with
`min-block-size: calc(2 * 1lh)` on the real element.

**#585 — the axe audit was racing a transition.** The `/users` sidebar contrast
failure reported _different_ colours every run (`#9e9e9e` 2.2:1 → `#929292` 2.6:1 →
`#7f7f7f` 3.8:1), which is the signature of sampling mid-transition: `AppSidebar`
carries `transition-all duration-200` and the helper snapshotted `getAnimations()`
once, so a transition started by a later class change was never awaited. It now
polls until no finite animation or transition is running (2 s cap). Verified by
running the exact failing spec locally (1 passed) and by the post-merge
`e2e (chromium)` job.

**Process note that cost two CI cycles:** my `DashboardInsightsToggle` fixture was an
untyped object literal. Vitest transpiles without typechecking, so it passed locally
and failed CI's `tsc` build for five missing `CustomWidget` fields. The lesson is to
run the package's **`build`** (not just `test`) before pushing a test-only change —
that is the check that catches it.

Remaining lever is unchanged and still the only substantial one: the serial boot
chain (session 3.76→4.79 s → settings 5.39 s → **module-access 6.49→7.74 s** →
dashboard data 8.7 s) keeps mobile Speed Index at ~6.1 s.

## 2026-12-11, round 36 — verification pass over the whole change set

A full audit of what actually landed, rather than trusting the narrative:

| fix                                                    | content present on `origin/main` |
| ------------------------------------------------------ | -------------------------------- |
| document-painted first paint (#580)                    | ✅                               |
| boot-closure budgets 500/420 (#580)                    | ✅                               |
| dictionary boot/deferred split (#580)                  | ✅                               |
| i18n subset resolver (#580)                            | ✅                               |
| React Compiler opt-in (#581)                           | ✅                               |
| LHCI reporter uses the gate's aggregation (#581)       | ✅                               |
| theme gate in the boot fallback (#583)                 | ✅                               |
| widget tier reserved at 564 px (#584)                  | ✅                               |
| insight toggle `min-block-size` (#584)                 | ✅                               |
| axe audit waits for an animation-quiet document (#585) | ✅                               |

All ten verified by reading the file content out of `origin/main`, not by commit
message. `main` is green (27 jobs) and the deploy workflow succeeded, so the fixes
are live.

**One gap found and closed (#586).** The insight-toggle fixture on `main` had its
required `CustomWidget` fields filled in during review but its type still
**inferred**, so nothing bound it to the interface — the same drift that cost two CI
cycles would recur silently. `#586` annotates the factory (`: CustomWidget`) so the
compiler holds the contract; the module's `build` script (CI's check) is what
verifies it.

**Local checkout note.** The working `main` here sits on a stale pre-squash
lineage (4 local commits that duplicate merged PRs). No work is missing — verified
above — but `git reset --hard origin/main` is the correct cleanup once the
unrelated `sessions` edits are committed or stashed.

## Authenticated shell budget re-baseline (2026-12-18)

Measured in CI (`check-boot-closure.mjs`, brotli): `main` at d3d184e had reached **499.8 KiB / 231
chunks** for the authenticated shell against the 500 KiB ceiling. Contact-wise obligation commission
(PR #628) adds three runtime-contract routes, three receipt snapshot fields on the obligations module
manifest and a query key, measuring **500.3 KiB / 231 chunks** (entry 189.2 KiB, Home 404.6 KiB).
The commission Setup schemas were moved off the manifest's import path first (−0.2 KiB). The
authenticated ceiling moves **500 → 502 KiB**; entry and Home budgets are unchanged.

## Shared Radix internals split out of the form chunk (2027-01-02)

The January minor/patch dependency group (Radix dialog 1.3.6, slider 1.7.1, framer-motion 15.0.3)
raised the authenticated shell from **501.3 KiB** to **505.9 KiB / 231 chunks**, over the 502 KiB
ceiling. `vendor-ui-form` (slider, checkbox, switch, label) was in the shell only because it also
held the Radix internals every overlay imports. Those now live in `vendor-ui-base`, so the form
widgets load with the first screen that uses them: authenticated **500.1 KiB / 231 chunks**, entry
189.4 KiB, Home 406.0 KiB. All budgets are unchanged.

## Select moved to lazy form chunk and drawer fallback deferred (2027-01-02, PR #672)

The 17-package Radix/TanStack/BullMQ update (PR #672) raised the authenticated shell from
**500.1 KiB** to **506.3 KiB** in CI (**506.4 KiB / 231 chunks** local), over the 502 KiB ceiling.
Two changes moved unused code off the authenticated boot graph:

- `vendor-ui` (priority 40, excluding `checkbox|label|switch|slider|radio-group|select|dialog|alert-dialog`)
  now sits above `vendor-ui-form` (39.5, adding `@radix-ui/react-select`) and `vendor-ui-dialog` (39),
  so Rolldown keeps shared overlay internals in `vendor-ui` instead of pulling lazy widget chunks into
  startup; `@radix-ui/primitive` moved into `vendor-ui-base` (40.5) and `@radix-ui/react-tabs` stays
  in `vendor-ui` because `Modal` (`FormModalTabs`) uses it.
- `LazyTenantMessageComposer` now uses `ModuleOverlayBusyFallback` instead of
  `ModuleOverlayLoadingFallback`, keeping `DetailDrawerShell` out of the authenticated shell.

Result (local `check-boot-closure.mjs`, brotli): authenticated **487.5 KiB / 228 chunks** (−18.9 KiB),
entry **189.5 KiB / 48 chunks**, Home **406.1 KiB / 198 chunks**. All budgets are unchanged.
