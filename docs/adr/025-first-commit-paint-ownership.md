# ADR-025: First-commit paint ownership for the tenant dashboard

- **Status:** Accepted & Enforced
- **Date:** 2026-12-10
- **Deciders:** Repository maintainers
- **Related:** [ADR-010](./010-single-typed-escape-hatch-tsrest-react-query.md), `perf/SCORE-MODEL.md` §6–§7

## Context

The authenticated tenant dashboard's Lighthouse payload (`dq.mmsv2.aabtaab.com`, mobile
`simulate`, 2026-12-09) scores **0.58** with `LCP 8855 ms` and `TBT 426 ms`. The trace showed a
single `vendor-react` task of ~4.2 s that **ends exactly at LCP**, and `perf/SCORE-MODEL.md` §6
measured the same shape locally: one render commit of 248 ms sat at the LCP boundary and
accounted for most of the blocking time.

A React commit is atomic — everything rendered in one commit is painted together — so the
dashboard's greeting `<h1>` (the LCP element) could not paint until the metric grid and widget
tiers had rendered in the same commit. JSX order does not change that; only a separate task does.

Bytes were already exhausted as a lever: −42 KiB moved LCP by 147 ms and left TBT untouched
(`perf/SCORE-MODEL.md` §5).

## Decision

1. **Above-the-fold content owns the first commit.** The page shell, the greeting/`<h1>`
   (`WelcomeBanner`) and the setup callout render in the commit that paints; nothing else is
   allowed in it.
2. **Heavy sibling subtrees mount in follow-up tasks** through
   `@mms/ui/app/DeferredAfterPaint`, one task per stage: metric grid → widget tiers → role panel.
   Each stage is a separate commit, so no single main-thread task carries the whole dashboard.
3. **`DeferredAfterPaint` is not a loading mechanism.** It guards render cost, not the network:
   the children's chunks stay in the same bundle. `LazyDeferredView` owns fetch deferral and
   keeps it (the widget tiers still fetch only when they approach the viewport).
4. **The placeholder must be layout-identical.** The first commit renders
   `StatisticsGrid`'s own loading skeleton plus the same 44 px row the real "show all metrics"
   button occupies, so the swap cannot register as CLS (measured CLS stays 0).
5. **The contract is tested, not documented only.** `DashboardPage.test.tsx` asserts that the
   metric grid is *absent* from the first commit, that the stages land one tick apart, and that
   no above-the-fold element is wrapped in an `opacity: 0` entrance.

## Measured effect

Same build, same harness, same tenant, three runs each (r10 control on `:4184` vs r12 on
`:4186`), medians: **score 0.74 → 0.79**, FCP 3350 → 2504 ms, LCP 4443 → 4231 ms, TBT 234 →
141 ms, CLS 0, largest `vendor-react` task 248 → 176 ms, SI 3350 → 2504 ms. Staged runs scored
0.77 / 0.83 / 0.79 (best single run 0.83). `LCP == TTI` in every staged run, so the remaining
simulated LCP is pinned to the app-shell commit, not to this one.

## Consequences

- Above-the-fold components must stay animation-free on mount (`opacity: 0` entrances re-hide the
  LCP element) and are expected to live in the first commit.
- A future shared component that grows heavy on the dashboard must be staged behind
  `DeferredAfterPaint` rather than inlined, or the regression returns silently.
- The footer of this work is the app shell: `LCP == TTI` means the next LCP win is splitting the
  `AppLayout` route mount, which is a tenant-web shell change, not a dashboard one.
