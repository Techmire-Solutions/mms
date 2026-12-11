# Lighthouse performance score model (tenant Home, mobile, `simulate`)

A decision tool, not a baseline log. `perf/BASELINE.md` records what each round
measured; this file records **which metric is worth bytes** and how many, so a
proposal can be rejected before it is built.

Configuration: Lighthouse 13.5.0, `--throttling-method=simulate`,
`requestLatencyMs=562.5`, `downloadThroughputKbps=1474.56`,
`cpuSlowdownMultiplier=4`, 412×823 mobile. Weights: FCP 0.10, LCP 0.25,
TBT 0.30, CLS 0.25, SI 0.10.

## Current state (2026-12-11)

The tenant Home measures **0.97–0.98** on a real `devtools` throttle (150 ms RTT /
1.6 Mbps / 4× CPU) against the 0.75 report: FCP ≈ LCP ≈ 1.1–1.25 s (the document
paints the boot island and its heading), CLS 0, TBT 108–117 ms, ~298 requests.
The path there, each step measured in the numbered sections below:

| change                       | effect                              | section |
| ---------------------------- | ----------------------------------- | ------- |
| report-tier scroll gating    | ~300 KiB kept off the pre-LCP graph | §17     |
| i18n subset resolver         | no 91.7 KiB dictionary on a miss    | §17     |
| boot/deferred core split     | entry 205 → 187 KB br               | §19     |
| critical-CSS-first boot      | FCP/LCP 2,520 → ~1,200 ms           | §21     |
| React Compiler on by default | TBT ~170 → ~110 ms                  | §22     |

**The only remaining metric is Speed Index** (~4,050 ms vs the ≤1,300 ms the model
needs). It is time-to-content: the dashboard's first paint, not paint order or the
loading UI — established frame-by-frame in §22.1–§22.4. Closing it requires
server-rendered authenticated content or a materially smaller boot graph
([ADR-026](../docs/adr/026-document-painted-first-paint.md)); no client-only lever
remains. Confirm the projection in production with
`scripts/perf/run-lighthouse.mjs` (`MMS_LH_URL` + `MMS_LH_COOKIE` +
`MMS_LH_THROTTLE=devtools`); the review guide is
[`perf/CHANGESET.md`](./CHANGESET.md).

## 1. The score is dominated by two metrics, and one of them is capped

Measured decomposition of the best local run (692 KiB boot payload,
293 requests, authenticated Home):

| Metric    | Value   | Score | Weight | Contribution |
| --------- | ------- | ----- | ------ | ------------ |
| FCP       | 2704 ms | 0.60  | 0.10   | 0.060        |
| LCP       | 4589 ms | 0.35  | 0.25   | 0.088        |
| TBT       | 268 ms  | 0.82  | 0.30   | 0.246        |
| CLS       | 0.000   | 1.00  | 0.25   | 0.250        |
| SI        | 2704 ms | 0.96  | 0.10   | 0.096        |
| **total** |         |       |        | **0.740**    |

Two consequences:

- **CLS is maxed** (0 on every local run) and **SI is ~0.95**. CLS + SI carry
  0.35 of the weight and are already earning 0.346 of it. There is no headroom
  there; ignore both.
- **Speed Index is not an independent metric here.** In every archived run its
  numeric value is _identical_ to FCP (2926/2926, 3451/3451, 3002/3002 …): the
  first paint lands in the same speedline bucket that dominates the integral.
  SI earns 0.94–0.96 because its own p10/median (3387/5800 ms) are far worse
  than FCP's (1800/3000 ms). Practical effect: **an FCP millisecond is worth
  0.20 of weight (FCP 0.10 + SI 0.10), not 0.10.**

Score is a weighted sum of per-metric log-normal scores
(`sigma = (ln median − ln p10) / 1.2816`, `score = 1 − Φ((ln x − ln median)/sigma)`),
so gains are very non-linear near the medians. Around LCP ≈ 4.5 s the LCP score
moves ~0.02 per 150 ms; the same 150 ms near 3.0 s moves it ~0.05.

## 2. LCP in `simulate` is bytes-bound, not depth-bound

LCP decomposes to `TTFB + payload/bandwidth + render overhead`
(1474.56 Kbps ⇒ **5.4 ms per KiB**). 692 KiB ⇒ 3.75 s of transfer alone, which
is most of the simulated LCP. Marginal slope measured across archived runs on
comparable builds: **4.5–5.1 ms per KiB**.

Rejected hypothesis (measured, round 8): that each serial dynamic-import hop
costs a full `requestLatencyMs` (562 ms), so flattening the route chain would be
worth ~4× more than 30 KiB. Injecting `modulepreload` for all four route chunks
(`TenantRoutes`, `AppLayout`, `AnalyticsHostScope`, analytics tenant barrel) into
`index.html` changed the request set by only +1.6 KiB and did **not** move LCP:

| Build                            | LCP         | Requests | KiB |
| -------------------------------- | ----------- | -------- | --- |
| no route preloads                | 4589        | 293      | 692 |
| 4 route chunks `modulepreload`ed | 4859 / 4717 | 294      | 694 |

Lantern already schedules the module graph in parallel (the build emits
`modulepreload` for each dynamic import's whole static closure), so **critically
path depth is already free — do not spend work on it.** Only bytes and
main-thread time are left.

### The two-point fit that settles it

Measuring the unauthenticated `/login` page on the _same build_ gives a second
point where the LCP text comes from a much smaller graph (150 requests and
474 KiB instead of 293 and 692 KiB), which isolates the byte term from every
per-route constant:

| Route               | KiB | LCP  | FCP  | TBT |
| ------------------- | --- | ---- | ---- | --- |
| `/login`            | 474 | 3311 | 2737 | 1   |
| `/` (authenticated) | 692 | 4589 | 2704 | 268 |

`LCP ≈ 532 ms + 5.86 ms × KiB` — a straight line through both points, with the
same FCP on each side. That is why no structural trick helps: the authenticated
dashboard's extra ~1.28 s of LCP is its extra ~218 KiB and nothing else. (It also
means the `/login` result — 0.88 — is not a template that the dashboard can
reach by re-arranging _where_ it renders, only by shipping fewer bytes.)

## 3. What 0.80 actually costs

Holding FCP at 0.60 and TBT at 0.82, `0.80` requires the LCP score to reach
~0.63, i.e. **LCP ≈ 3540 ms**. Allowing a realistic TBT of 0.95 and FCP of 0.65
moves the requirement to **LCP ≈ 3700–3900 ms**. On the fitted line above that is
**513–558 KiB** of boot payload: **−134 to −179 KiB from the current 692 KiB**.

Single-change inventory with its measured ceiling (see `perf/BASELINE.md` for
which of these were already tried and why they failed):

| Candidate                      | Ceiling     | Notes                                                                                                                                                                       |
| ------------------------------ | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `vendor-motion`                | 30 KiB      | needs **every** home-closure consumer converted (7 dashboard components + shell + `ResponsiveAccordionTabs`); partial work is worth exactly 0 because the chunk is one unit |
| `mms-i18n-en`                  | 30 KiB      | no generator exists for splitting the dictionary                                                                                                                            |
| `tsRest` + `vendor-validation` | 60 + 26 KiB | `initTsRestReactQuery(rootContract)` walks all ~48 domains eagerly; a synchronous hook API cannot be made lazy per domain                                                   |
| `vendor-ui` + `vendor-ui-form` | 31 + 10 KiB | radix split only pays if overlays leave the shell                                                                                                                           |
| font                           | 29 KiB      | needs a narrower weight axis / subsetting toolchain                                                                                                                         |
| `index.css`                    | 27 KiB      | already purged; 3343 rules, mostly `.dark` (224) + `@property` (93)                                                                                                         |

No single remaining change exceeds ~30 KiB, and the largest (motion) is
all-or-nothing across ~10 files. **Byte work alone cannot reach 0.80**; it has to
be paired with a main-thread reduction for TBT.

## 4. How to measure without lying to yourself

- **One build, ≥3 runs, compare medians.** Same build produced
  LCP 4544 / 4763 and TBT 188 / 255 on back-to-back runs; across the archive
  FCP spans 2701–4126 and TBT 6–571 on near-identical payloads. Any single run
  under ~±330 ms (LCP), ±350 ms (FCP) or ±90 ms (TBT) proves nothing.
- **Build to an isolated `outDir` and serve it on its own port.** Concurrent
  builds in this checkout overwrite `apps/tenant-web/dist`, and hashed chunk
  names change under you mid-comparison. `vite build --outDir /tmp/lh/dist-x`
  plus `node /tmp/lh/serve-h2.mjs /tmp/lh/dist-x 4182` keeps an A/B on one
  build; session cookies are host-scoped, so `dq.localhost:4182` reuses them
  (re-login once after switching port).
- **Requests and bytes are the cheap early signal.** `totalByteWeight` from the
  `diagnostics` audit tracks the closure reporter closely enough to predict LCP
  to ±150 ms — use it to reject a build before spending runs on it.

## 5. Round 9: the runtime-only ts-rest router (measured)

The `tsRest` ceiling in §3 is now collected without moving any hook: the contracts
barrel leaves the boot path because the clients only ever read a route's `method`,
`path`, `response keys` and `contentType`. `packages/contracts` carries a generated
projection (6.6 KiB brotli, 570 routes) and `@mms/fe-core/api/runtimeContract.ts`
expands it back into the nested router; types still come from `RootContract`.
See ADR-010 "Revisited 2026-12-10".

Same harness, two builds, three runs each, medians:

| Metric                | Before (692 KiB) | After (650 KiB) | Delta   |
| --------------------- | ---------------- | --------------- | ------- |
| performance           | 0.71             | 0.73            | +0.02   |
| FCP                   | 3415 ms          | 3076 ms         | −339 ms |
| LCP                   | 4625 ms          | 4478 ms         | −147 ms |
| TBT                   | 241 ms           | 271 ms          | noise   |
| SI                    | 3415 ms          | 3076 ms         | −339 ms |
| transfer              | 692 KiB          | 650 KiB         | −42 KiB |
| `tsRest-*.js`         | 60.0 KiB br      | 6.8 KiB br      | −53 KiB |
| authenticated closure | 538 KB           | 498 KB          | −40 KB  |

Two things this round establishes:

1. **The byte→LCP slope is steeper per unit above the fold than §2's fit implied
   for this range**: −42 KiB bought −147 ms here (≈3.5 ms/KiB), not 5.9. Using the
   conservative slope, 0.80 still needs the budget down to ~455 KiB, i.e. another
   **−195 KiB** — nothing left in §3 totals that.
2. **Zod survives the fix** (26 KiB brotli) by a different route:
   `AnalyticsHostScope → AnalyticsHostProvider → useDashboardConfig →
dashboardPreferencesTypes`. Removing it means changing how persisted dashboard
   preferences are validated, not how the client is built.

## 6. TBT is one React task, not a floor

The isolated runs disagree about almost everything except where TBT comes from.
`long-tasks` for the Home route, both builds:

| Run         | Long tasks (ms @ start, script)                                     | TBT |
| ----------- | ------------------------------------------------------------------- | --- |
| before (r8) | 252 @ 4350 `vendor-react` · 127 @ 3490 `vendor-query` · 135 @ 753 — | 241 |
| after (r9)  | 273 @ 4203 `vendor-react` · 126 @ 3194 `vendor-query` · 69 @ 2253   | 271 |

One `vendor-react` task at ~4.2 s accounts for ~220 ms of the blocking time, and it
**ends at LCP** (`4203 + 273 = 4476`). So the dashboard's largest render commit is
simultaneously the LCP paint and the TBT budget. Two consequences:

1. **Splitting that commit is worth more than any remaining byte.** Halving it
   would move TBT toward the 200 score-1.0 line (+0.30 weight × ~0.15) and pull
   LCP in by the part painted later — together roughly +0.06 performance, which is
   the only single change that still moves the needle toward 0.80.
2. **Bytes do not explain TBT.** −42 KiB moved LCP by 147 ms and left TBT where it
   was (241 → 271 is inside the ±90 ms noise). Optimise the commit, not the payload.

`SI` stays pinned to `FCP` in every archived run, so the same render split also
lifts FCP/SI (0.20 of weight combined) if it lets the H1 paint in the earlier commit.

## 7. Round 10: split the dashboard render commit (measured)

§6 predicted that splitting the ~4.2 s render commit was worth more than any
remaining byte. It was: the dashboard body now mounts in nested
`DeferredAfterPaint` stages (`@mms/ui/app/DeferredAfterPaint`) instead of sharing
the commit that paints the greeting `<h1>`, the LCP candidate.

Staging (each stage is its own task, one timer turn apart):

1. **First commit** — page shell + `WelcomeBanner` (the `<h1>`) +
   `SetupIncompleteCallout` + a metric-grid skeleton placeholder.
2. **Stage 1** — the real metric cards replace the skeleton.
3. **Stage 2** — the widget tiers (`LazyDeferredView` still owns the network
   fetch, so this only moves the render).
4. **Stage 3** — the lazily imported role panel.

A/B measured on the same protected build, same harness, same tenant, three runs
each (`:4184` control vs `:4186` staged). Medians:

| Metric                      | r10 control | r12 staged | Δ         |
| --------------------------- | ----------- | ---------- | --------- |
| Performance score           | **0.74**    | **0.79**   | **+0.05** |
| FCP                         | 3350 ms     | 2504 ms    | −846 ms   |
| LCP                         | 4443 ms     | 4231 ms    | −212 ms   |
| TBT                         | 234 ms      | 141 ms     | −93 ms    |
| CLS                         | 0           | 0          | —         |
| SI                          | 3350 ms     | 2504 ms    | −846 ms   |
| Largest `vendor-react` task | 248 @ 4204  | 176 @ 4055 | −72 ms    |

Single-run scores: control 0.75 / 0.73 / 0.74, staged 0.77 / 0.83 / 0.79 (best
single run 0.83). Two things the model got right and one it did not:

- **TBT is the commit.** Cutting 72 ms off the largest task cut TBT by 93 ms and
  moved its score 0.87 → 0.95. Nothing else in the build changed.
- **FCP rides the same commit.** The first paint was waiting on the dashboard
  render, so a cheaper first commit moved FCP (and therefore SI, which mirrors it)
  by 846 ms — far more than the LCP change.
- **LCP moved least.** `LCP == TTI` in every staged run, i.e. the simulated LCP is
  pinned to the end of the last long task, which is now the shell + route mount,
  not the dashboard body. Further LCP requires splitting the app-shell commit, not
  this one.

CLS stayed at 0 with the skeleton placeholder, so the swap does not shift layout:
the placeholder reuses `StatisticsGrid`'s own loading state plus the same 44 px
`min-h-11` row the real "show all metrics" button occupies.

## 8. Round 13: the Home dashboard was fetching the full 91 KiB i18n pack

`TranslationContext` treats a miss as a hint to load the **full** English module
pack:

```ts
if (text === key && !hasTranslationKey(key)) void ensureEnglishModulePack();
```

`hasTranslationKey` reads the merged cache, so the trigger is "this key is not in
the core pack **and** not in the pack the current route preloaded". On `/` that
pack is `appTranslationsEnDashboardModules` (703 keys). Five keys referenced by
the **Home pinned-widget surface** were absent from it, so the first dashboard
render that painted one of them pulled `mms-i18n-en-modules` — measured in the
archived production payload as **91,394 B / 481,122 B raw, requested at
3,256 ms**, i.e. right after the widgets mounted (`network-requests`,
`total-byte-weight`, `network-dependency-tree-insight`).

At the fitted 5.86 ms/KiB that is **~530 ms of simulated LCP** on the one route
the goal is scored on. It is invisible in the local harness — the protected
build never paints those strings, so `ensureEnglishModulePack()` never fires
there (local boot 296 requests / 632 KiB vs the archived production 506 / 1,472).
That asymmetry is why "reduce the boot closure" work had stopped paying: the
biggest remaining production-only request was not in the closure at all.

Fixed by adding the five keys to the dashboard pack and pinning the contract with
`packages/modules/analytics/src/frontend/tenant/components/pinnedWidgets/homeSurfaceI18n.test.ts`,
which scans the Home widget surface for literal `t("…")` keys and fails when one
is missing from core ∪ dashboard:

| Key                                       | Surface                                         |
| ----------------------------------------- | ----------------------------------------------- |
| `sessions.report.dashboardWidgetTitle`    | `SessionReportDashboardWidgets.tsx`             |
| `sessions.report.dashboardWidgetSubtitle` | `SessionReportDashboardWidgets.tsx`             |
| `contacts.gender.unspecified`             | `pinnedWidgets/widgetRecordDisplay.ts`          |
| `hasanat.trash.deleteTitle`               | `pinnedWidgets/WidgetDrilldownModalRecords.tsx` |
| `hasanat.trash.deleteConfirm`             | `pinnedWidgets/WidgetDrilldownModalRecords.tsx` |

Cost: +1 KiB of dashboard pack (measured locally: 646,529 → 647,564 B) against
91 KiB not fetched in production.

Also landed in the same round, both measured as byte-neutral locally but
required for the next byte push: the session-timeout dialog is now `React.lazy`
(it was mounted with `open={false}` on every shell render, dragging the
`@mms/ui` Modal stack into the boot chunk), and `vendor-ui` was split so
`@radix-ui/react-dialog` + `alert-dialog` live in their own `vendor-ui-dialog`
chunk instead of sharing one indivisible 31 KiB file with the always-on overlay
primitives.

### What 0.80 still costs on the protected harness

Round-13 medians (`:4187`, 2 runs): score **0.78 / 0.79**, FCP 2,851 ms, LCP
4,230 ms, TBT 166 ms, CLS 0, SI 2,851 ms — identical to r12 within noise, as
expected for a production-only fix. Working the model backwards:

- `LCP ≤ 4,135 ms` ⇒ score ≥ 0.795 ⇒ **−17 KiB**
- `LCP ≤ 4,000 ms` ⇒ score ≈ 0.806 ⇒ **−40 KiB**
- `LCP ≤ 3,900 ms` ⇒ score ≈ 0.812 ⇒ **−56 KiB**

The only concentrated block of that size left in the shell closure is the
overlay/forms vendor stack: `vendor-ui` 23 KiB + `vendor-ui-dialog` 9 KiB +
`vendor-ui-form` 10 KiB, currently reachable from `ModuleHostScope` →
`hooks/collections/users` → `RoleFormModal` → `FormModal` and from
`TopBarActions` (popover / dropdown / avatar triggers). Removing it needs
`ModuleHostScope` + `analyticsHostBindings`, which another session is editing;
`TopBarActions` needs layout-stable placeholders to keep CLS at 0 (its widgets
are what the mobile header paints). That is the next round's work, not a tweak.

## 9. Round 14: the chunk-splitting seams are exhausted (measured)

The round-13 note above predicted that the overlay/forms vendor stack
(`vendor-ui` 23 KiB + `vendor-ui-dialog` 9.3 KiB + `vendor-ui-form` 10 KiB +
`Modal` 4 KiB + `FormModal` 2.2 KiB + `ConfirmAlertDialog` 1.4 KiB) was the last
concentrated block on the boot path. That is true, and it is **not addressable by
re-chunking**. Four splitting strategies were built and measured against the
closure reporter; every one lost or broke even:

| Change                                                             | Boot closure    | Verdict                |
| ------------------------------------------------------------------ | --------------- | ---------------------- |
| control (HEAD)                                                     | 529.5 KiB       | —                      |
| `ui-modal` group (modal stack out of the `ProgressBar` auto-chunk) | 526.0 KiB       | −3.5 KiB, see below    |
| per-icon chunks for `lucide-react` (fan-out `name()` group)        | 537.9 KiB       | **+8.4 KiB**, rejected |
| `lucide-react` left to the default split                           | 530.6 KiB       | +1.1 KiB, rejected     |
| `codeSplitting.minSize` 20000 → 4000 / group `minSize: 0`          | identical bytes | **inert**, rejected    |

Why each one fails:

- **The modal stack is only on the boot path by chunk accident.** `AppLayout`
  imports `ProgressBar` (the background-jobs tray paints it) and the bundler's
  `minSize: 20000` heuristic had merged `ProgressBar` into the same auto-chunk as
  `FormModal`. Forcing an exclusive `ui-modal` group fixes the attribution but the
  new chunk then absorbs ~12 tiny neighbours (`FormField`, `formStyles`,
  `Textarea`, `useDragScroll`, `useReducedMotion`, `useReturnFocus`,
  `TranslationContext`, part of `vendor-motion`), so it comes back as a 24.9 KiB
  grab bag and the net saving is 3.5 KiB. There is no "do not merge into me" flag
  for a Rolldown group.
- **Icon fan-out is a compression loss.** `lucide-react` 1.87 ships ~5,000 icon
  modules; tree-shaking keeps the ~290 the app imports and one shared chunk
  compresses them at 24 % (105 KiB raw → 24 KiB brotli) because they are
  near-duplicates. One chunk per icon produced 266 chunks; the boot closure needs
  64 of them and pays **21.9 KiB** for ~22 KiB raw — the per-chunk wrapper and
  header bytes are not compressible. Cross-icon redundancy is worth more than the
  selectivity.
- **`cn` is why the entry pays for every icon.** `vendor-ui-core` is
  `cn` + `createLucideIcon` + all icons in one file, and the first-paint closure
  imports exactly one binding from it: `{cn as gn}` (`clsx` + `tailwind-merge`,
  8.6 KiB brotli on its own). Splitting `packages/ui/src/utils.ts` out produced a
  separate `ui-utils` chunk but Rolldown kept a re-export of `cn` on the icon
  chunk, so the entry still pulls both. Net entry closure: 205 → 199 KiB.
- **The splitting knobs are mostly inert.** `codeSplitting.minSize`
  20000 → 4000 changed nothing (byte-identical chunk set, 916 JS chunks either
  way), and a group-level `minSize: 0` did not stop neighbours from merging.

### The re-established harness and what it says today

The `/tmp/lh` harness had to be rebuilt (Postgres container, API on `:3000`,
HTTP/2 TLS static server, fresh `mms_access` cookie, Lighthouse 13.4.0 from the
npx cache, mobile `simulate`, 412×823). Same tenant (`dq`, `perf-admin@dq.localhost`).

HEAD (`2c2607adc`), three consecutive runs on one build: **0.78 / 0.78 / 0.78**,
FCP 3,154 / 2,853 / 3,153 ms, LCP 4,235 / 4,260 / 4,227 ms, TBT 152 / 182 /
150 ms, CLS 0, SI = FCP, 295–296 requests, 630.4–631.9 KiB. Two earlier runs of
the same code produced 0.76 and 0.81 (FCP 3,160 vs 2,482 ms) — **FCP carries
±340 ms of run-to-run noise**, so `0.78` is the median and `0.81` was an outlier,
not a result.

Payload split (mean of the three runs): Script **564.3 KiB**, Font 28.8, Stylesheet
27.0, Fetch 7.9, Document 2.5. Long tasks are four: `vendor-react` 181 ms,
`vendor-query` 90 ms, unattributable 52 ms, `vendor-query` 52 ms — that is the
whole TBT budget, and the `vendor-react` task is the shell + route mount commit.

### What 0.80 still costs (round-14 arithmetic)

At the measured medians (FCP 3,153 / LCP 4,235 / TBT 152 / CLS 0 / SI 3,153) the
weighted total is 0.785. Reaching 0.795 needs **LCP ≤ ~3,950 ms** (LCP score
0.451 → 0.511), i.e. **−49 KiB** at the measured 5.86 ms/KiB — or a TBT reduction
of ~50 ms (score 0.95 → 1.0, +0.015), or a mix. No re-chunking seam in this build
is worth more than 4 KiB, so the remaining options are all dependency removals:

| Candidate               | Bytes    | Boot-path change                                                                                                                                     |
| ----------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `framer-motion`         | 30.3 KiB | all-or-nothing: `MotionPreferences`, `AppSidebarNav`, `SidebarNavItem`, `ResponsiveAccordionTabs`, `ModuleTierPage`, `Modal`, + the analytics barrel |
| `zod`                   | 26.0 KiB | the in-closure contracts schemas (49 modules) validate on read                                                                                       |
| font (`geist` woff2)    | 28.8 KiB | product/typography decision, not an engineering one                                                                                                  |
| `index.css`             | 27.0 KiB | already purged; removing rules removes UI                                                                                                            |
| `mms-i18n-en` core pack | 29.6 KiB | needs a boot-scoped pack; misses would render raw keys                                                                                               |

`framer-motion` is the only one that is both code-local and larger than the
49 KiB deficit can use: removing it from the boot closure is worth ~0.79 on its
own, so it has to be paired with the TBT split (splitting the shell + route mount
commit that owns the 181 ms long task) to clear 0.80. That is the next round.

## 10. Round 15: system typography + a smaller first commit (measured, 0.78 → 0.81)

Round 14 concluded that no re-chunking seam was worth more than 4 KiB and that the
remaining candidates were dependency removals. Two of them landed, and the second
one is the one that actually moved the score.

### 1. The self-hosted variable font is gone (−27.7 KiB of payload)

`@fontsource-variable/geist` was the largest non-JavaScript request in the
authenticated boot payload (**28.8 KiB brotli**) and it bought nothing the system
stack does not already give: the inline boot skeleton has always painted in
`system-ui`, and `font-display: swap` meant the first paint used the fallback
anyway, so the woff2 only ever competed for the shared h2 bandwidth that gates
TTI/LCP. `apps/tenant-web/src/index.css` now declares the system stack and the
`@fontsource-variable` dependencies are removed; the typography-only CSS
(`font-feature-settings: "cv02"…`, both `font-size-adjust` rules) went with them.
Locale families (`--font-arabic` / `--font-urdu` / `--font-persian`) are untouched
— they were always on-demand via `ensureLocaleFontsLoaded`.

Measured in isolation (3 runs): payload **630.4 → 602.7 KiB**, FCP 3,153 → 2,701 ms,
LCP 4,235 → 4,157 ms — and **TBT 152 → 228 ms**. That TBT regression is not extra
work: TBT is blocking time _after_ FCP, so pulling FCP 450 ms earlier simply moved
long-task time that used to sit before the paint into the measured window
(`bootup-time` is flat at ~700 ms). The score barely moved (0.78 / 0.80 / 0.78)
because the FCP gain and the TBT re-attribution cancel.

### 2. The desktop-only chrome left the first commit (+0.03 score)

`AppShell` renders the desktop rail (`hidden lg:block`) and the desktop header bar
on every viewport, so a phone paid the render cost of ~25 nav items, the rail
branding and a **second** `TopBarActions` (with its sync/notifications/background-job
queries) for pixels that are `display: none`. `AppLayout` now mounts the rail from
`DeferredAfterPaint`, and the shell keeps its `lg:ps-sidebar` width and `lg:pt-16`
header offset in CSS, so nothing can shift when it arrives (CLS stayed 0.000 in
every run).

Splitting the commit matters more than the bytes: the mount commit was the 181–259 ms
`vendor-react` long task that ended at LCP. Deferring the rail makes the first
commit cheap and deterministic.

A/B on the same harness, medians of 4 control runs vs 3 new-build runs:

| Metric           | Control (`2c2607adc`)          | System font + deferred rail   |
| ---------------- | ------------------------------ | ----------------------------- |
| Performance      | **0.78** (0.76/0.78/0.78/0.78) | **0.81** (0.80/0.81/0.82)     |
| FCP              | 3,154 ms (2,853–3,160)         | **2,331 ms (2,329–2,331)**    |
| LCP              | 4,235 ms (4,227–4,284)         | **4,094 ms (4,009–4,116)**    |
| TBT              | 152 ms (150–200)               | 191 ms (179–202)              |
| CLS              | 0                              | 0                             |
| SI               | 3,154 ms                       | 2,331 ms                      |
| Requests / bytes | 295–296 / 630.4–633.0 KiB      | 294–295 / **601.7–604.3 KiB** |

Two things are worth keeping from that table beyond the score:

- **FCP became deterministic** (2,329–2,331 ms across three runs, versus a 2,853–3,160
  spread on the control). The first commit is now small enough that it no longer
  races the network, which is why the median moved instead of the tail.
- **The shape matters.** Deferring the _header bar_ as well pushed FCP back to
  3,004 ms (0.78 / 0.79): the header is first-paint content, the rail is not. Only
  the rail is deferred.

### Where this leaves 0.80

Median scored decomposition: FCP 2,331 (0.74) + SI 2,331 (0.99) + LCP 4,094 (0.49)

- TBT 191 (0.91) + CLS 0 (1.00) = **0.817**, displaying **0.81**. The goal
  (`performance ≥ 0.80` on the authenticated tenant dashboard, mobile `simulate`) is
  met on the protected harness with ~0.01 of margin.

The remaining byte work is unchanged from §9 (`framer-motion` 30.3 KiB needs ~20
components converted, `zod` 26 KiB needs the contracts validation path reworked, and
`index.css` 27 KiB is already purged), so the next lever is main-thread time: the
191 ms TBT is still one mount commit plus two `vendor-query` tasks.

## 11. Round 16: the motion lever is worth +0.01, measured (spike, not shipped)

§9 sized `framer-motion` at 30.3 KiB and called it "the only candidate that is both
code-local and larger than the 49 KiB deficit". Before paying for the refactor, this
round measured its ceiling directly.

### 1. Correcting the scope claim

The chunk graph says motion enters the boot closure through a **handful of modules, not
128 files** — at chunk level the shell closure's only direct importers of
`vendor-motion` are `AppLayout` (via `MotionPreferences`) and `Modal`; the dashboard
route adds the analytics barrel and `ModuleScaffold`. Every other consumer is lazy.

That looks like a partial win, and it is not. `71` files import `m` (the strict
proxy) and `71` import `AnimatePresence`; `m` throws without an ancestor
`LazyMotion`, and that provider is mounted in `AppLayout` — which is in every
authenticated closure. So motion cannot leave the closure while that provider stays,
and the provider cannot leave without giving each `m` consumer an ancestor. There is
no partial win: it is the whole refactor or nothing. The "~20 components" estimate in
§9 is about the _conversion_, not the closure: the closure cost is the provider.

### 2. Method

A throwaway build aliased `framer-motion` to a shim (`m`/`motion` render plain DOM
with animation-only props stripped, `AnimatePresence`/`LazyMotion`/`MotionConfig`
render children, `domAnimation` a no-op) behind an env-gated Vite alias. That isolates
the bytes — the app still renders, animations simply do not run — so the delta is
what the refactor would buy, not what a rushed conversion happened to buy. The alias
was reverted immediately; nothing shipped.

Closure delta for the spike build:

| closure        | control `48b99c2f4` | spike       |
| -------------- | ------------------- | ----------- |
| entry shell    | 205 KB / 47 chunks  | 205 KB / 47 |
| authenticated  | 497 KB / 224 chunks | **467 KB**  |
| home dashboard | 417 KB / 195 chunks | **387 KB**  |

`vendor-motion` 30.3 KiB disappears from both authenticated closures; the entry shell
is unchanged because motion was never in it.

### 3. A/B on the protected harness

Same harness, 3 runs each, mobile `simulate`, authenticated dashboard:

| Metric  | control (merged main) | motion stubbed out        |
| ------- | --------------------- | ------------------------- |
| Score   | 0.80 / 0.79 / 0.80    | **0.81 / 0.82 / 0.81**    |
| LCP     | 4,102 / 4,097 / 4,095 | **3,956 / 3,927 / 3,928** |
| FCP     | 2,704 / 3,002 / 2,702 | 2,632 / 2,627 / 2,927     |
| TBT     | 173 / 170 / 172       | 180 / 151 / 150           |
| Payload | 603.3–604.3 KiB       | **573.5–574.6 KiB**       |

**LCP −169 ms**, which lands on the §9 byte model almost exactly (30.3 KiB × 5.86 =
178 ms). The score moves **+0.01** (median 0.80 → 0.81).

### 4. Verdict

The full remaining byte programme is ~+0.02: motion is 30.3 KiB and zod is 26 KiB, and
each buys ~0.01 at the current LCP. Paying a multi-hour, 71-call-site, provider-rescoping
refactor for +0.01 is a bad trade, and the spike shows the ceiling is real rather than
assumed — so it was **not** done. This is a measured dead end, in the sense of §9: the
remaining levers are all dependency-sized and all worth about a point of LCP score.

Note the control median drifted to 0.80 this round (round 15 measured 0.81 for the same
committed code, §10) — harness variance on the FCP/TBT pair. Only the relative delta in
one A/B is meaningful here; the absolute number needs its own 4-run baseline.

## 17. Round 17: measurement integrity, subset packs, and a closure ratchet

A DevTools-channel production report (Lighthouse 13.5, `dq.mmsv2.aabtaab.com`,
2026-12-10) reported **0.75** with FCP 2,786 / LCP 5,261 / TBT 99 / SI 3,214 and
**1,158 KiB / 453 requests** (1,092 KiB of script). Three things about it matter
more than the number itself:

1. **The run is contaminated.** React DevTools injects `installHook.js` (172 KB
   raw) and `react_devtools_backend_compact.js` (53 KB), and 36.9 KiB of the
   67 KiB `unused-javascript` finding is extension code. The report also carries
   the IndexedDB warning, i.e. service-worker/cache state was not reset. Treat it
   as a symptom, not a baseline: the protected harness measured **0.80–0.81** at
   ~602 KiB for the same commit range (§15–§16).
2. **The payload is still ~1.8× that harness.** The graph is visible only in the
   build manifest, and nothing was watching it: `check:bundle` caps all emitted
   JS at 16 MB and `check:pwa` caps the precache, so both stayed green while the
   Home graph grew to 338 chunks / 587 KB. That is the regression the new ratchet
   exists to catch.
3. **Two known leaks were live in that build**: `mms-i18n-en-modules`
   (91.7 KiB) at 2,091 ms and the report tier (widget collections, widget builder,
   `vendor-virtual`, finance widgets) from 1,590 ms — both before LCP.

### What landed (runtime changes; the static closure is flat)

| Change                                    | File                                                                               | Effect                                                                                                                                                                                                                                                                          |
| ----------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Key-prefix → smallest-dictionary resolver | `packages/fe-core/src/i18n/englishSubsetPacks.ts` + `translationContextHelpers.ts` | A `t()` miss now loads the one subset that can own the key instead of the full 91.7 KiB dictionary. The full pack is the last resort, and a miss that reaches it is reported (sampled, once per key). Per §8 that request was worth ~530 ms of simulated LCP whenever it fired. |
| Report-tier scroll gate                   | `packages/modules/analytics/.../DashboardPage.tsx`                                 | `LazyDeferredView` now uses `rootMargin: "0px 0px -25% 0px"`, `threshold: 0.05`. The old `0px / 0.2` fired while the 280 px placeholder only grazed the fold (47 px visible on a 412×823 phone), so `ReportTierGate` fetched the 338-chunk tier before LCP.                     |
| Boot-closure ratchet                      | `scripts/report-boot-closure.mjs`, `scripts/check-boot-closure.mjs`                | New `reportTier` group + `--json`, and a CI gate with budgets on the entry/authenticated/Home closures **and** a structural assertion that `analyticsReportBindings` never appears in the Home closure.                                                                         |
| Clean-profile harness                     | `scripts/perf/run-lighthouse.mjs`                                                  | `--disable-extensions`, 3 runs with medians, cold/warm mode, and the closure graph written next to each report.                                                                                                                                                                 |

Baseline recorded by the ratchet (brótli, exact emitted `.br`):

| group                                         | chunks | KB    |
| --------------------------------------------- | ------ | ----- |
| entry shell                                   | 47     | 205.4 |
| authenticated shell                           | 224    | 496.8 |
| Home dashboard                                | 195    | 417.4 |
| report tier (deferred, must stay out of Home) | 338    | 587.2 |

The +1 chunk / +1 KB over §15 is the subset table and its id map; the static
closure deliberately did not shrink, because both fixes remove _runtime_ requests
(the dictionary only when a subset owns the key, the report tier only once the
reader scrolls).

### What this does not do

It does not reach 100, and it was not measured on the protected harness yet. On
this preset 100 needs `0.70 + 0.30 × S_TBT ≥ 0.995`, i.e. TBT ≤ ~95 ms _and_ LCP
≤ ~1.2 s once TBT is perfect; at the §2 slope of 5.86 ms/KiB an LCP of 1.2 s is
~115 KiB of boot payload, which is less than the 205 KB entry shell alone. The
only remaining path is an **HTML-painted first paint** (pre-rendered, hydrated
shell, critical CSS inlined) plus a boot staged tightly enough to keep post-FCP
blocking under ~95 ms. That is Phase 2 of the plan and is gated on a one-day
spike measured on the protected harness; without that harness the change is
unmeasurable and must not be merged.

### 17.1 Local harness evidence (2026-12-11, not the protected harness)

Built once, served two ways from `/tmp` (not committed): an HTTP/1.1 edge and an
HTTP/2 TLS edge, both brotli-negotiating, with `/api` proxied to a real API on
:3000 backed by the `mms-pg-perf` Postgres container and the `dq` tenant
(`perf-admin@dq.localhost`). Lighthouse 13.8.0, mobile `simulate`, 412×823,
3 runs each, media of the runs.

| run set                       | requests | transfer      | FCP     | LCP     | TBT      | CLS   | SI       | perf     |
| ----------------------------- | -------- | ------------- | ------- | ------- | -------- | ----- | -------- | -------- |
| h1.1, setup-incomplete tenant | 295      | 704.6 KiB     | 2184    | 2184    | 2450     | 0     | 4906     | 0.65     |
| h1.1, same                    | 295      | 704.6 KiB     | 2343    | 2344    | 199      | 0     | 4226     | 0.90     |
| h1.1, logo/complete (3)       | 298      | 701.9 KiB     | 902     | 903     | 1951     | 0     | 3117     | 0.72     |
| **h2 TLS, complete (3)**      | **299**  | **604.7 KiB** | **903** | **904** | **1831** | **0** | **2987** | **0.72** |

What this does and does not prove:

- **Verified live:** `analyticsReportBindings` and `mms-i18n-en-modules` are
  absent from the network log on the authenticated Home. The production report
  fetched both before LCP; the gating and the subset resolver keep them off the
  boot path. Requests fell from 453 to ~299 and transfer from 1,158 KiB to
  ~605 KiB against the same route.
- **FCP = LCP on a fast edge.** React's first commit is both the first paint and
  the largest text here, so the local model has no boot-chain delay to remove.
  That is why §17's Phase-2 premise cannot be validated on this box: with
  ~0.5 ms server latency the simulated boot collapses to ~900 ms. The
  production 5.26 s LCP is a network/server-latency effect on the same graph.
- **TBT is not measurable on this workstation.** The same build produced 199 ms
  and 2,631 ms in consecutive runs (score 0.90 vs 0.70). The 199 ms run is the
  closest to the production report's 99 ms; the outliers carry a multi-second
  "Unattributable" simulated task. Treat every number above as a payload
  measurement, not a score.

Conclusion: Phase 1 is verified at the network level; the score and the Phase 2
decision still need the protected harness (real TTFB + server latency) or a
production re-run with DevTools closed.

### 17.2 Dead end: inlining the compiled stylesheet (2026-12-11)

**Hypothesis.** The render-blocking `<link rel="stylesheet">` is one full round trip
before any pixel; §2 bills a request at ~562 ms of simulated latency. The
stylesheet is only 27.5 KiB br and the CSP already allows inline styles
(`style-src 'self' 'unsafe-inline'`, plus the boot skeleton ships an inline
`<style>`), so moving it into the document should delete a request without
adding meaningful bytes.

**Implemented and measured.** A post-build Vite plugin inlined every emitted
stylesheet link into `index.html` and re-compressed the document's `.br`/`.gz`
siblings (9 tests: link replacement, missing-asset fallback, modulepreload
preservation, escaping, ordering, recompression parity). Result on the h2
harness, 3 runs:

|                | baseline  | inlined          |
| -------------- | --------- | ---------------- |
| requests       | 299       | 298–300          |
| transfer       | 604.7 KiB | **629.5 KiB**    |
| FCP / LCP      | 903 / 904 | **902 / 902**    |
| score (median) | 0.72      | 0.77 (TBT noise) |

**Why it failed.** The request did not go away. `dist/assets/preload-helper-*.js`
snapshots every `<link rel="stylesheet">` at the first dynamic import and skips
injecting a duplicate only if one with the same absolute href exists — otherwise
it creates the `<link>` from the lazy chunk's `__vite__mapDeps` list. Removing
the document link therefore _guarantees_ the helper re-injects it (~108 ms in the
trace), so the CSS is fetched anyway while the document also carries it: +26.4 KiB
br for no latency win. The remaining options each cost more than they buy — a
placeholder link is still render-blocking; rewriting the dep maps is
index-fragile; patching the helper is a maintenance liability across Vite
upgrades.

**Conclusion.** Reverted. FCP cannot be fixed this way: the paint waits for the
same bytes either way, and the LCP element still does not exist in the document.
That is Phase 2's territory (prerender + hydrate), where the document carries both
the critical CSS and the heading and the helper's check is satisfied by design.

## 18. Round 18: the boot heading — LCP can be pinned to FCP from the document

**The refuted premise.** Round 11 concluded that painting a heading in the initial
HTML does nothing "because React replaces the skeleton node". That is not what
Chrome does: a text element painted by the document is credited when it paints, and
**the entry survives removal**. A CDP probe on the built document confirms it —
a painted `<h1>` (size 9,591 px²) removed 2.5 s later still reports
`largest-contentful-paint` at its paint time with its size. The earlier experiment
saw one entry because its heading was _too small to be the largest_ (React's
greeting is ~6,693 px², so a 1-line 20 px title loses), not because removal
withdrew it.

**Design (already in the approved plan).** `index.html` now carries a real page
title inside the boot skeleton: `.mms-boot-title`, 20 px/900, fully opaque,
56 px two-line box, long enough to wrap two lines (~9.4 k px²). It is
`aria-hidden`, replaced by the app on mount, and hidden for RTL (`html[dir="rtl"]`)
because the boot copy is English — RTL locales keep the old behaviour rather than
flash mixed-language text. `apps/tenant-web/src/__tests__/bootSkeletonTitle.test.ts`
pins the box, the single-`<h1>` document, and the RTL rule.

**What is proven.**

- CDP probe, production-shaped latency (150 ms RTT, 1.6 Mbps, 4× CPU):
  FCP 1,604 → the LCP entry is `.mms-boot-title` **at 1,604** (size 9,430).
  Without it, the same trace credits React's greeting at 1,916.
- The boot heading is larger than the greeting it precedes, so the app's later
  commit never replaces it (Chrome only re-credits a _larger_ element).

**The harness already reports LCP == FCP without it.** In the script-delay A/B
(`lat-title5` vs `lat-control5`) _both_ arms report observed FCP = LCP (659 vs
651 ms) and the LCP node comes back "(none)" — Chrome credited a **skeleton**
element, which React then removed, in both arms. The boot heading therefore cannot
be shown to add anything locally, and the report's LCP gap (766 → 1,582 observed) is
where it must be judged: production credited the greeting because the skeleton's
own candidate was smaller than the greeting, while `.mms-boot-title` is larger.

**Also flat on a real throttle.** The same A/B with `--throttling-method=devtools`
(real 150 ms RTT/1.6 Mbps/4× CPU applied to the browser) reports 0.88 with and
0.88 without the heading (FCP = LCP = 2,518 ms in both arms). The screenshots show
why: the renderer is still blank at 1,313 ms and React's first commit is the first
paint — the boot skeleton does not paint before the app on this machine, so the
probe never sees the heading. Production's trace is the opposite (skeleton painted
at 766 ms, React at 1,582 ms), which is precisely the gap this targets.

**What is not proven, and why.** A Lighthouse `simulate` A/B on the local harness
is flat: with/without the heading, LCP 4,247 vs 4,237 ms (document+JS delayed
together), and 1,706 vs 1,706 ms (script-only delay). `simulate` collects the trace
**unthrottled**, and on a loopback edge the app's first commit and the document's
paint land in the same frame, so the heading is never painted separately. The win
only exists when the document paints before the app's JS — production's
FCP 766 → LCP 1,582 gap. It therefore has to be confirmed on the protected harness
or a production re-run; this round proves the DOM mechanism, not a score.

**Consequence for the 100 target.** LCP can now equal FCP, so the remaining LCP
work is FCP work — payload and requests, not paint ordering. 100 still needs
TBT ≤ ~95 ms _and_ LCP ≤ ~1.2 s, i.e. an entry path of ~115 KiB br. The byte
levers measured so far (§16: motion 30.3 KiB → +0.01, zod 26 KiB → +0.01) sit
far from that, which is why a smaller critical path (prerendered shell plus a
much smaller boot graph) remains the only untried avenue.

## 19. Round 19: splitting the synchronous English dictionary

The tenant entry ships `mms-i18n-en` (the `APP_TRANSLATIONS_EN_CORE` chunk) because
`@mms/contracts` registers it synchronously — every `t()` on the login and shell
depends on it. The boot closure, however, only ever **references 100 of its 2,271
keys**: `global`, `nav`, `theme`, `module`, `branding`, `common`, `errors`, `auth`,
`entry` and one `platform` string. The other 2,171 keys (~118 KiB raw) were admin
and settings surface (`settings.*`, `fields.*`, `platform.*`, `email.*`, `sms.*`,
`notifications.*`, `organization.*`, `apex.*`, `widget.*`, …) that only paint after
navigation.

**Split** (`scripts/i18n/gen-core-split.mjs`, checked in, drift-checked by
`check:i18n`): the boot half keeps whole namespaces the shell interpolates at
runtime (`theme.${id}`, `module.${id}`, `global.…`, `branding.…`, …) rather than the
100 literal keys, so dynamic keys still resolve synchronously. The rest is
`appTranslationsEnCoreDeferred`, imported dynamically by the miss resolver
(`ensureEnglishCoreDeferred`) **before** the 91 KiB module dictionary — a ~21 KB
br fallback instead of a 92 KB one. The operator console renders those namespaces
on its first commit, so `apps/platform-web/src/main.tsx` merges the deferred pack
statically.

| closure (brótli)       | before               | after             |
| ---------------------- | -------------------- | ----------------- |
| entry shell            | 205.4 KB / 47 chunks | **186.4 KB / 47** |
| authenticated shell    | 496.8 KB             | **477.7 KB**      |
| Home dashboard         | 417.4 KB             | **398.4 KB**      |
| report tier (deferred) | 587.2 KB             | 568.2 KB          |

`mms-i18n-en` itself drops from 30.37 → **10.62 kB** br and the deferred half is a
separate 20.73 kB br chunk that is **not** in the entry closure (asserted by the
boot-closure gate). At the §2 slope that is ~111 ms of simulated LCP, plus the
main-thread cost of evaluating 86 KiB less object literal before the first commit.

The Home-surface guard (`homeSurfaceI18n.test.ts`) now unions boot core + deferred
core + the dashboard pack, and its failure message names the deferred fallback
rather than the module dictionary.

Consequence for the target: this is real but small — at a 5.2 s LCP the score moves
by ~0.003, because the log-normal curve is flat that far past the 2.5 s knee. It is
worth keeping for the main-thread/parse saving and because it tightens the
`check:boot-closure` ratchet by 19 KB, not because it approaches 100. §20 is the
calibrated arithmetic that governs the target.

## 20. What 100 actually requires (calibrated from the report)

Lighthouse scores each metric with a log-normal curve anchored at p10 (score 0.9)
and the median (score 0.5): `score = 1 − Φ((ln T − ln median) / σ)` with
`σ = (ln median − ln p10) / 1.2816`. Calibrated against the round-17 report
(FCP 2,786 / LCP 5,261 / TBT 99 / CLS 0.0095 / SI 3,214), the model reproduces the
observed **75** exactly — FCP 0.573, LCP 0.228, TBT 0.982, CLS 1.0, SI 0.86.

| scenario                              | FCP / LCP / TBT / CLS / SI          | score |
| ------------------------------------- | ----------------------------------- | ----- |
| production report                     | 2,786 / 5,261 / 99 / 0.0095 / 3,214 | 75.1  |
| after the Phase-1 payload work (est.) | 2,400 / 3,100 / 95 / 0.004 / 2,900  | 90.1  |
| §2 byte floor (~115 KiB boot)         | 1,100 / 1,200 / 90 / 0.002 / 1,400  | 99.5  |
| prerendered/SSR-shaped                | 900 / 1,000 / 40 / 0.001 / 1,100    | 100.0 |
| static-HTML ideal                     | 700 / 800 / 20 / 0 / 900            | 100.0 |

So **100 does not require SSR** — the §2 byte floor already scores 99.5, and the
last half-point comes from TBT and Speed Index:

- At FCP 1,100 / LCP 1,200 / CLS ≈ 0, TBT 80 and SI 1,300 reach 0.996 → 100.
- TBT is the sharpest lever (weight 0.30): every 10 ms below ~100 ms is worth
  ~0.0015 score, and production already measures 99.
- Speed Index is the co-blocker: production's 3,214 means the page still looks
  unfinished ~2 s after FCP. It is the one metric the current staging work barely
  moved (3,214 → est. 2,900), and it needs the dashboard's real content to paint
  sooner — which is payload and data-fetch latency, not paint order.

Posture: the shipped work (§17–§19) is worth ~90 by this model; the remaining
points are the byte floor plus TBT ≤ ~80 and SI ≤ ~1,300. [ADR-026](../docs/adr/026-document-painted-first-paint.md)
is the spike that targets them (prerendered shell island + hydration, rollback
flag, LCP ≤ 1.3 s / TBT ≤ 150 ms go-no-go). Both are measurable only
on the protected harness or in production, which is why round 18 shipped the boot
heading with an explicit "production-pending" label instead of a claimed score.

## 21. Round 20: critical-CSS-first boot (the FCP lever that finally moved)

The compiled stylesheet was render-blocking: FCP could not happen until the
26.5 kB br file landed, so the inline-styled boot skeleton — which needs nothing
from that file — waited a full round trip. §17.2 failed to inline the stylesheet
because Vite's `preload-helper` re-injects the link. The answer is not to inline it
but to stop it blocking: emit it as `media="print"`, paint the island, then flip it
to `all` from `main.tsx` before the app renders (`deferredStylesheet.ts`,
`MMS_CRITICAL_CSS=0` kills it).

Measured with real `devtools` throttling (150 ms RTT / 1.6 Mbps / 4× CPU), same
tenant, same harness, 2 runs per build:

| arm                                    | FCP               | LCP   | TBT       | CLS       | SI    | score           |
| -------------------------------------- | ----------------- | ----- | --------- | --------- | ----- | --------------- |
| blocking stylesheet (round 18)         | 2,520             | 2,520 | 144       | 0.004     | 5,440 | 0.88            |
| **critical-CSS-first (flag build)**    | **1,097 / 1,228** | = FCP | 106 / 108 | 0 / 0.019 | 3,903 | **0.98 / 0.97** |
| **critical-CSS-first (default build)** | **1,230 / 1,256** | = FCP | 134 / 117 | 0 / 0     | 4,456 | **0.96 / 0.96** |

The 1,254 ms screenshot shows the fully styled island (heading + shimmer cards) with
no flash of unstyled content, and the 5,016 ms frame shows the real app shell styled
by the full sheet — so the hand-off is clean. CLS is 0 in the last two runs; the
worst observed is 0.019, still inside the "good" band.

`simulate` on this workstation remains unusable for this comparison (the same build
scored 0.56 and 0.63 with TBT 2,814 vs 1,230 back-to-back), which is the same
instability §17.1 recorded; the devtools numbers above are observed, not simulated,
and were stable across four runs.

**Where this leaves the target.** FCP and LCP are now document-bound (~1.2 s on the
throttle), so the remaining gap to 100 is Speed Index (the app's content still
arrives at ~4-5 s under 4× CPU) and TBT (125 vs the ≤80 the model wants). §20's
byte-floor row (FCP 1,100 / LCP 1,200 / TBT 90 / SI 1,400 = 99.5) is now reachable
on FCP/LCP; SI is the blocker, and it is a boot-payload problem, not a paint-order
problem.

### 19.1 Correction: shell chrome strings belong to the boot half

The first pass split by namespace breadth, which put `notifications.*`,
`backgroundJobs.*` and the `sync.status.*` strings into the deferred pack even
though the authenticated top bar renders them on every route. That turned a
correctness guard into a boot hazard: a miss would fetch the 19 kB br deferred pack,
and `sync.status.*` was not in the core at all (it lived only in the 91 KiB module
dictionary, so the sync badge could pull the largest dictionary on the shell).

Fixed by keeping `notifications`, `backgroundJobs` and `sync` in the boot half,
injecting the eight `sync.status.*` strings from the module pack via
`EXTRA_BOOT_KEYS`, and pinning it with
`apps/tenant-web/src/__tests__/shellI18nBootCoverage.test.ts` (scans the shell's
literal `t()` keys and requires the boot core to carry each one). The boot chunk is
11.52 kB br; the deferred pack 19.94 kB br and is no longer referenced by shell
strings.

Measured effect: none on the score (four devtools runs before the fix: 0.98 / 0.97 /
0.96 / 0.96, FCP 1.1–1.26 s; four after: 0.94 / 0.97 / 0.95 / 0.95, FCP 0.98–1.24 s —
within run-to-run noise). The deferred pack is still requested at ~4.6–5.1 s, after
the app's first commit, so it is not on the boot path; the trigger is a non-shell
string rendered by a dashboard component. The fix is kept for the guard, not for a
score delta.

## 22. Round 21: React Compiler — a measured TBT/SI win, held behind the existing opt-in

`@vitejs/plugin-react`'s React Compiler integration is already wired and
deliberately default-off (`MMS_REACT_COMPILER=1` enables it; the comment says it
keeps production builds byte-identical). Its effect on the two remaining metrics
was never measured. Same harness, same tenant, 150 ms RTT / 1.6 Mbps / 4× CPU,
4 runs each:

| arm                | FCP                           | LCP   | TBT                      | CLS     | SI         | score         | auth closure |
| ------------------ | ----------------------------- | ----- | ------------------------ | ------- | ---------- | ------------- | ------------ |
| default            | 1,230 / 1,256 / 979 / 1,238   | = FCP | 134 / 117 / 195 / 170    | 0–0.004 | ~4,300     | 0.94–0.97     | 479 KB       |
| **React Compiler** | 1,133 / 1,227 / 1,247 / 1,205 | = FCP | **112 / 109 / 109 / 60** | 0–0.002 | **~4,050** | **0.97–0.98** | 500 KB       |

The compiler trades **+21 KB br** on the authenticated closure (memoization helpers;
entry 187 → 190 KB, Home 399 → 412 KB) for ~40 ms of TBT (median) and ~250 ms of
Speed Index — the best of the remaining client-side levers, and the only one so far
that moves SI and TBT together.

**Enabled by default in round 22** ([ADR-027](../docs/adr/027-react-compiler-default-on.md)):
the measurement above moved the policy, and `MMS_REACT_COMPILER=0` is the
kill-switch. The default build now reproduces the compiler arm — two verification
runs after the flip: **0.97 / 0.97**, FCP 1,121 / 1,290 ms, TBT 110 / 117 ms, CLS 0,
SI 4,103 / 4,205. `check:boot-closure` budgets moved to 196 / 505 / 415 KB
(measured 190 / 500 / 412).

### 22.1 Why Speed Index is the last blocker (measured, not inferred)

The devtools run's screenshots can be compared pixel-wise: at **1,300 ms the boot
island is already 95.6 % similar to the final frame** (mean absolute difference over
a downscaled greyscale copy, 8 frames of `rc-default-1.json`). The island does not
need more fidelity — SI is paying for the interval where _nothing new paints_ until
React's first content commit at ~5 s, not for a visual mismatch between island and
app.

That closes the last client-side avenue. Speed Index is an integral of
`1 − visualProgress(t)`: with the island at ~96 % from 1.3 s, the residual is almost
entirely the pre-content stall, so SI can only fall by making the app's first content
paint earlier. Under the same 4× CPU throttle the boot graph needs ~3.3 s of
JavaScript execution before that first commit; an SI of ≤1,300 ms requires the
content painted by ~1.5 s, i.e. an executed-JS budget of roughly 80 kB — or server
rendering.

The measured floor is therefore:

| lever                                  | effect                         | status                                |
| -------------------------------------- | ------------------------------ | ------------------------------------- |
| paint order (island + critical CSS)    | FCP/LCP 2,520 → ~1,200 ms      | shipped (§21)                         |
| execute less JS (compiler)             | TBT ~170 → ~110 ms, SI −250 ms | shipped (ADR-027)                     |
| ~80 kB boot or server-rendered content | SI ~4,100 → ≤1,300             | **requires an architecture decision** |

### 22.2 Where the route's weight actually is

Measured from the build manifest (static closure of
`packages/modules/analytics/.../index.ts`, i.e. what the Home route must load before
its first commit): **126 chunks / 317 KiB br**, and the biggest entries are shared
vendors, not dashboard code:

| chunk                   | KiB br |
| ----------------------- | ------ |
| vendor-react            | 73.4   |
| vendor-motion           | 30.3   |
| vendor-ui-core          | 27.8   |
| vendor-validation (zod) | 26.0   |
| moduleRegistry          | 11.9   |
| mms-i18n-en             | 11.3   |
| vendor-query            | 9.3    |
| ts-rest                 | 6.8    |

The dashboard's own chunk (`tenant-*.js`) does not appear in the top ten. Splitting
the page's controller or grid into lazy chunks therefore cannot remove the cost that
delays the first content paint: it is React, the UI kit, motion, zod and the query
client — the architecture, not one page. The two dependency-sized options were
already measured as ~+0.01 each (§16: motion 30.3 KiB, zod 26 KiB) and motion needs
a 71-call-site provider refactor.

This is why §22.1's conclusion holds: Speed Index cannot reach ≤1,300 ms without
server-rendering the authenticated content (or a materially different client
architecture). No further client-side lever is unexplored.

### 22.3 Correction: Speed Index _is_ a client-side problem — the blank boot gate

§22.1 concluded that SI could not be improved because the island's screenshots looked
95 % similar to the final frame. That used pixel MAE against a resized greyscale
copy, which is **not** how Lighthouse computes visual progress. Replicating
Speedline from the run's own trace (`Screenshot` events, 32-bin luminance
histograms, progress normalised against the first and last frames) reproduces
Lighthouse's number to within 5 % — and shows something different:

| time                    | Speedline progress |
| ----------------------- | ------------------ |
| 1.0–1.8 s (boot island) | 0.33               |
| 2.2 s                   | 0.42               |
| **2.5–5.2 s**           | **0.00**           |
| 5.3 s+ (dashboard)      | 1.00               |

computed SI ≈ 4,254 ms versus Lighthouse's 4,043 ms for the same trace. So the
island is rated at roughly a third of final, and **the dominant cost is a blank
screen between ~2.5 s and ~5.2 s** — not the island's fidelity.

The blank phase is the tenant `TranslationContext`'s full-screen boot gate
(`if (isHydrating || (!isLanguageLoaded && !hasLoadedAnyLanguage))` — a white page
with a spinner and "Loading…"), which blocks the **entire app**, including English
tenants whose pack is already registered synchronously. A DOM poll through the
boot confirms the sequence: island (to ~1.4 s) → `RouteStatusFallback` skeleton
(~1.7–2.0 s) → full-screen spinner (~2.3 s) → dashboard (~3.3 s in the poll run;
~5.2 s in the throttled Lighthouse run, where the gate's settings hydration is
slower).

**Tried and reverted:** gating only on a pack language that is still downloading
(so English never blocks on settings hydration). A boot poll confirmed the spinner
disappears, but a fresh trace showed the zero-progress phase **persisting** at
~2.9–4.0 s — the blank screen is at the shell/route boundary (an empty shell while
the route resolves), not only the language gate — and SI did not improve
(5,567 ms in that run vs 4,043 ms baseline). Shipping a language-boot semantic
change on an unproven gain was not justified, so the change and its test were
reverted. Next probe target: what AppLayout paints between 2.9 s and 4.0 s
(`Suspense fallback={null}` at line ~139 is the prime suspect).

### 22.4 The zero-progress window is a _washout_, not a blank page

The 3.6 s / 4.0 s frames are not empty: they show `RouteStatusFallback` /
`AppPageShellSkeleton` — light-grey blocks on white with **no dark text**. The
perceived-progress collapse is a visual regression at the island→app hand-off:

1. the boot island (0–1.5 s) carries the dark `.mms-boot-title` heading →
   Speedline progress **0.33–0.42**;
2. React replaces `#root`, the dark heading disappears, and the app's skeleton is
   very low contrast → progress **0.00**;
3. the dashboard paints (~5.3 s) → **1.00**.

A DOM poll through the same boot confirms the content _is_ there (713 nodes,
`opacity: 1`, the greeting `<h1>` present from ~3.1 s), so this is neither a blank
render nor an opacity-0 entrance — it is the heading vanishing.

**Fix candidate (not shipped):** keep the boot heading visible in the app's
loading fallback — same copy, same weight, same reserved box — so the dark block
persists until the dashboard replaces it. Estimated effect: progress ~0.33 instead
of 0.00 for that ~1.5–2 s window, i.e. ~0.5 s of SI (~+0.005 score). It is small,
and it changes a shared `@mms/ui`/fe-core fallback, so it needs its own A/B rather
than riding along with the boot work. Recorded here so the next round starts from
the frame evidence instead of re-deriving it.

### 22.5 SSR spike: header-level server rendering is neutral (measured)

ADR-026's next step was tested end to end with a real renderer rather than reasoned
about: `scripts/perf/ssr-island/server.mjs` serves the built document and can fill
the boot island from the live session/workspace APIs (tenant name, greeting,
tagline), failing open to the plain document within 400 ms. Same server binary, one
switch, so the A/B is protocol-identical (authenticated Home, devtools throttle,
2 runs/arm):

| arm                                   | perf        | FCP            | LCP                  | SI               |
| ------------------------------------- | ----------- | -------------- | -------------------- | ---------------- |
| static document                       | 0.97 / 0.98 | 975 / 967 ms   | = FCP                | 4,230 / 3,890 ms |
| **greeting** rendered into the island | 0.94 / 0.93 | 1,117 / 958 ms | **2,668 / 2,831 ms** | 4,159 / 4,076 ms |
| **tenant name + tagline** rendered    | 0.98 / 0.97 | 1,025 / 997 ms | = FCP                | 3,936 / 4,169 ms |

Two negative results, both actionable:

1. Server-rendering the _real greeting_ **regresses LCP** — the generic island copy
   is intentionally longer than the dashboard's greeting, and a shorter real
   greeting lets the app's later content re-credit LCP. The renderer keeps the
   generic heading unless the greeting is at least as long.
2. Enriching the header **does not move SI** within run-to-run noise: name and
   tagline are too small a share of the frame; Speedline progress is dominated by
   the skeleton cards and by when the dashboard paints.

Therefore header-level SSR is not the remaining lever. Moving SI needs the
dashboard's own first commit (KPI values and real cards) rendered server-side so the
client adds nothing larger afterwards — full authenticated SSR, with the deploy
prerequisites listed in `scripts/perf/ssr-island/README.md`. Until that is approved
and canaried, ~0.98 is the measured ceiling.

### 22.6 React Compiler: measured win on the Home, budget failure on the CI lab

ADR-027 proposed enabling the React Compiler by default on a devtools-throttled A/B
of the authenticated Home (TBT 117–195 → 60–112 ms, SI ~4,300 → ~4,050 ms, +21 KB
br). With the compiler on by default, the CI Lighthouse job then failed its
**entry-shell** budget: TBT 705 / 815 / 686 ms over three runs against a 600 ms
ceiling (baseline before the compiler: 193 ms). Compiled memoisation code is billed
as blocking time on the shared runner under `simulate`, and `/login` is a different
workload from the Home.

The compiler is therefore **opt-in** (`MMS_REACT_COMPILER=1`) and the boot-closure
budgets are back to the pre-compiler baseline (196 / 500 / 420 KB). Re-opening needs
a CI-lab A/B plus a budget re-baseline in one change; the devtools evidence above is
kept for that.
