# Lighthouse performance score model (tenant Home, mobile, `simulate`)

A decision tool, not a baseline log. `perf/BASELINE.md` records what each round
measured; this file records **which metric is worth bytes** and how many, so a
proposal can be rejected before it is built.

Configuration: Lighthouse 13.5.0, `--throttling-method=simulate`,
`requestLatencyMs=562.5`, `downloadThroughputKbps=1474.56`,
`cpuSlowdownMultiplier=4`, 412×823 mobile. Weights: FCP 0.10, LCP 0.25,
TBT 0.30, CLS 0.25, SI 0.10.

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
