# ADR-027: Enable React Compiler for the tenant app

- **Status:** Proposed, deferred (2026-12-11) — CI entry-shell lab regressed; remains opt-in (`MMS_REACT_COMPILER=1`)
- **Deciders:** Repository maintainers
- **Related:** `perf/SCORE-MODEL.md` §22, [ADR-026](./026-document-painted-first-paint.md), `scripts/check-boot-closure.mjs`

## Context

The tenant Vite config wires `@vitejs/plugin-react`'s React Compiler integration
(`@vitejs/plugin-react` v6 `compiler`, powered by oxc-transform-react) but keeps it
default-off so production builds stay byte-identical. That was a conservative
default, set before anyone measured its effect on the two metrics that remain after
the paint-order work (`perf/SCORE-MODEL.md` §17–§21): Total Blocking Time and Speed
Index.

Four runs of each arm on the authenticated Home, `devtools` throttling (150 ms RTT /
1.6 Mbps / 4× CPU), same tenant, same harness:

| arm | FCP | LCP | TBT | CLS | SI | score | authenticated closure |
| --- | --- | --- | --- | --- | --- | --- | --- |
| default (compiler off) | 979–1,256 ms | = FCP | 117–195 ms | 0–0.004 | ~4,300 | 0.94–0.97 | 479 KB |
| compiler on | 1,133–1,247 ms | = FCP | **60–112 ms** | 0–0.002 | **~4,050** | **0.97–0.98** | 500 KB |

The compiler reduces render work for ~+21 KB br of memoization helpers. It moves
both blocking time and visual-progress time, and FCP/LCP are unaffected because both
are document-bound (ADR-026). It is the only remaining client-side lever that does
not require a new architecture.

## Decision

Enable React Compiler **by default for `mms-tenant-web`**, with
`MMS_REACT_COMPILER=0` as the kill-switch. `apps/platform-web` keeps its own
configuration.

Consequences that land with it:

- `check:boot-closure` budgets move to **196 / 505 / 415 KB** (entry / authenticated
  / Home) and 52 / 245 / 205 chunks, matching the measured compiler build
  (190 / 500 / 412 KB).
- The compiler must stay semantics-preserving: a review of any new component that
  violates React's rules of purity is now a correctness risk, not just a style
  issue. The escape hatch is the kill-switch; a regression is diagnosed by building
  with `MMS_REACT_COMPILER=0`.
- `MMS_REACT_COMPILER` is already in `turbo.json`'s build env list, so cached builds
  invalidate on the flag.

## Alternatives rejected

- **Leave it off** (status quo): forgoes a measured 0.015 score, ~40 ms of TBT
  (median) and ~250 ms of Speed Index for a policy that had no measurement behind it.
- **Enable it in both apps at once**: `platform-web` has no performance budget and a
  different rendering profile; changing it without a measurement repeats the same
  mistake in the other direction.
- **Enable it and ignore the byte cost**: the ratchet exists to make the trade
  explicit, so the budgets are re-baselined in the same change.

## Verification

`pnpm --filter mms-tenant-web build` (default) then the devtools-throttled harness
run in `perf/SCORE-MODEL.md` §4; the compiler build is byte-different and must keep
FCP/LCP document-bound, CLS ≤ 0.02, and the closure within the new budgets.

## Why this is deferred, not accepted

The devtools-throttled A/B above stands: on the authenticated Home the compiler is
faster (TBT 117–195 → 60–112 ms, SI ~4,300 → ~4,050 ms) for +21 KB br. But when the
build shipped with the compiler **on by default**, the dedicated CI Lighthouse job
failed its entry-shell budget:

| run | entry-shell TBT (CI `simulate` lab) |
| --- | --- |
| 1 | 705 ms |
| 2 | 815 ms |
| 3 | 686 ms |
| budget (`maxNumericValue`) | **≤ 600 ms** |
| baseline before the compiler | 193 ms |

The compiler adds memoisation code to every compiled component; on the shared CI
runner under `simulate` CPU throttling that is billed as blocking time, costing more
than the devtools-throttled Home measurement gains. A `/login` lab is also a
different workload from the authenticated Home, so the two measurements are not
interchangeable.

Decision: keep the compiler **opt-in** (`MMS_REACT_COMPILER=1`), as it was before
this ADR, and re-open only with an A/B that measures the **CI Lighthouse job** itself
(lab medians with and without) and a budget re-baseline in the same PR. `perf/`
keeps the devtools A/B as the evidence for that follow-up.
