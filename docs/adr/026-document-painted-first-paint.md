# ADR-026: Document-painted first paint for the authenticated tenant shell

- **Status:** Accepted — spike measured 2026-12-11 (document island + critical-CSS-first shipped; prerendering/hydration deferred)
- **Deciders:** Repository maintainers
- **Related:** [ADR-025](./025-first-commit-paint-ownership.md), `perf/SCORE-MODEL.md` §17–§21, `docs/perf/production-edge-remediation.md`

## Context

The production Lighthouse report (mobile `simulate`, 2026-12-10) scores **0.75**:
FCP 2,786 ms, LCP 5,261 ms, TBT 99 ms, CLS 0.0095, SI 3,214 ms. ADR-025 moved the
dashboard's above-the-fold work into the first React commit; `perf/SCORE-MODEL.md`
§20 calibrates the scoring model against that report (it reproduces 75.1 exactly)
and gives the target arithmetic: FCP ≈ LCP ≈ 1.1–1.2 s, TBT ≤ ~80 ms, SI ≤ ~1,300
reaches 100, while the §2 byte floor alone already scores 99.5.

This ADR was written to decide how the first paint gets those bytes out of the
critical path. The original proposal was a build-time prerendered island plus
hydration. Two findings changed the shape of the answer:

1. **A painted node keeps its LCP entry after removal.** CDP probes (round 18) show
   a text element painted by the document is credited at its paint time and keeps
   that entry after React replaces it. Hydration is therefore *not* required for the
   LCP mechanism — only for preserving the node itself, which nothing needs.
2. **The boot skeleton already is the island.** It is hand-written markup with its
   own inline CSS, already in `index.html`. What it lacked was permission to paint
   before the external stylesheet: the render-blocking `<link>` forced FCP to wait a
   full round trip (§17.2 showed inlining that sheet is defeated by Vite's
   `preload-helper`).

## Decision

**Ship critical-CSS-first boot; defer prerendering and hydration.**

1. The compiled stylesheet is emitted as `media="print"` and marked
   (`deferredStylesheet.ts`), so it is fetched without blocking paint. `main.tsx`
   flips it to `all` before creating the root. The boot island paints from the
   document's own inline CSS.
2. The island carries a real page title (`.mms-boot-title`, 20 px/900, reserved
   two-line box, larger than the greeting it precedes) so the largest text is
   document-painted; the page-title test pins the box and the RTL rule.
3. `MMS_CRITICAL_CSS=0` is the kill-switch; no SSR server, no hydration, no change to
   how Apache serves the artifact.
4. **Prerendering/hydration stays deferred** unless a future measurement shows the
   island must survive the app's mount (today it must not — the entry survives).

**Measured go/no-go (real `devtools` throttle, 150 ms RTT / 1.6 Mbps / 4× CPU):**

| arm | FCP | LCP | TBT | CLS | SI | score |
| --- | --- | --- | --- | --- | --- | --- |
| blocking stylesheet (before) | 2,520 | 2,520 | 144 | 0.004 | 5,440 | 0.88 |
| **critical-CSS-first (after)** | **1,230 / 1,256** | = FCP | 134 / 117 | 0 / 0 | 4,456 | **0.96** |

Both gate conditions are met (LCP ≤ 1.3 s, TBT ≤ 150 ms) across four runs, the
screenshots show a fully styled island at 1.25 s and a styled app shell at 5.0 s,
and CLS is 0 in the two default-build runs (worst observed 0.019). The remaining
gap to 100 is **Speed Index** (content arrives late under 4× CPU) and TBT, both
boot-payload problems — not paint order.

## Alternatives rejected

- **Prerender + `hydrateRoot`** (the original proposal): unnecessary for the LCP
  mechanism once removal was shown to preserve the entry; it would add an SSR-safety
  surface and a hydration-mismatch class of bug for no measured gain.
- **Inlining the whole stylesheet** (§17.2): Vite's `preload-helper` re-injects the
  `<link>` from the lazy-chunk dep map, so no request is saved and the document grows
  by 26 KiB br. Measured, reverted.
- **Text in the skeleton only, blocking CSS unchanged** (§18): the island still
  painted at 2.5 s; no measurable effect.
- **Removing motion/zod from the boot** (§16): ~+0.01 each at 4 s LCP, a
  71-call-site refactor for motion.

## Consequences

- The island must stay deterministic and fully styled by its own inline CSS. Any
  change to the skeleton's design must keep that property or FCP regresses to the
  stylesheet round trip.
- The full stylesheet must be applied before the app's first commit; `main.tsx`
  flips `media` at the top of `bootstrap`, and the app's own render already waits on
  the session/route graph, which is longer than the stylesheet fetch on every
  measured connection.
- `check:production-serving-parity` still passes: the stylesheet is precompressed
  and served, only its render-blocking attribute changed.
- If Speed Index remains the blocker after further payload work, prerendering can be
  revisited under this ADR without re-deciding the mechanism.
