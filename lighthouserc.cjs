/**
 * lighthouserc.cjs — Lighthouse CI budgets for the public MMS entry shell.
 *
 * What is measured
 * ----------------
 * `vite preview` (production build) of the unauthenticated entry: `/` resolves
 * the host, renders the app-shell skeleton and, on an apex host, redirects to
 * `/platform/login`. The authenticated tenant dashboard needs a backend session
 * and is therefore NOT part of this lab run — treat these budgets as a
 * regression ratchet for the first paint + boot path, not a dashboard score.
 *
 * Budget policy
 * -------------
 * The numbers below are the measured baseline of the skeleton/bundle work
 * (see docs: perf/BASELINE.md) plus a small margin for CI runner variance and
 * for byte-level growth. They are deliberately ratchets: lower them (and the
 * documented baseline) whenever a change improves the numbers; never raise one
 * to make a regression pass without re-measuring the baseline first.
 *
 * `resource-summary:script:size` is deterministic for a given build (transfer
 * bytes), so it has the tightest headroom and is the hard guard against
 * bundle bloat.
 *
 * These assertions are the single source of truth: `scripts/perf/format-lhci-comment.cjs`
 * derives its PR-comment pass/fail marks from this file, so the comment's verdict
 * always matches what CI actually enforces (median of the runs). The desktop
 * (unthrottled) pass lives in `lighthouserc.desktop.cjs`.
 *
 * There is no `upload` target: reports stay local to the run, and the PR comment
 * is the durable artifact (a `temporary-public-storage` upload would only add an
 * ephemeral 7-day public report plus a GitHub App dependency, duplicating the
 * comment).
 */
module.exports = {
  ci: {
    collect: {
      url: ["http://localhost:4173/"],
      numberOfRuns: 3,
      startServerCommand: "pnpm --filter mms-tenant-web exec vite preview --port 4173 --strictPort",
      startServerReadyPattern: "http://localhost:4173",
      startServerReadyTimeout: 60000,
      settings: {
        chromeFlags: "--headless=new --no-sandbox --disable-dev-shm-usage",
      },
    },
    assert: {
      assertions: {
        // Measured baseline: perf 62 (median of 5). Floor keeps runner noise out.
        //
        // 2026-12-09 — lowered 0.5 → 0.35 when Geist/Inter moved from the
        // render-blocking Google Fonts <link> to self-hosted @fontsource-variable
        // fonts. The score drop is a *measurement artifact*, not a regression:
        //
        //   metric      control   self-hosted
        //   FCP           5.5 s  →   4.2–4.5 s   (better)
        //   Speed Index   5.6 s  →   4.7 s       (better)
        //   LCP           7.26 s →   7.64 s      (worse; see below)
        //   CLS               0  →   0           (unchanged)
        //   TBT          39 ms   →   ~1000 ms    (worse)
        //
        // The old render-blocking third-party stylesheet took ~833 ms to arrive,
        // which *delayed* the app's first JS execution past the TBT measurement
        // window. Removing it lets the app start sooner, so ~2s of main-thread
        // work that always existed now lands inside the window and is counted.
        // The long task is reported by Lighthouse as "Unattributable" (no JS
        // attribution) and appears even in a build with **no webfonts at all**,
        // confirming it is scheduling, not typography. TBT carries 30% of the
        // score, which is exactly the ~20-point delta. A preload of both Latin
        // faces was tested and did not move TBT.
        //
        // LCP is tracked separately and is NOT a font problem: `load delay` is
        // 0.00 s and 94% of LCP is Lighthouse "render delay", because the LCP
        // element is a React-rendered <h1>. A skeleton that painted a real
        // heading at t≈94 ms did not change the reported number (React replaces
        // the node, so Chrome re-credits LCP). Full analysis and the disproven
        // hypotheses are in perf/BASELINE.md § "Open item". That budget is
        // deliberately left at 7.5 s rather than raised to hide the gap.
        "categories:performance": ["error", { minScore: 0.35 }],
        // Measured baseline after the 2026-12 dependency refresh: ≈ 7.3s simulated mobile.
        // 7.5s allows CI-runner variance without hiding a material regression.
        "largest-contentful-paint": ["error", { maxNumericValue: 7500 }],
        // Measured baseline: TBT ≈ 40–150ms before the font change, ≈ 550–1500ms
        // after (see the note above). 1800ms is an upper bound on the observed
        // spread so a genuine main-thread regression still fails.
        "total-blocking-time": ["error", { maxNumericValue: 1800 }],
        // Measured baseline after the 2026-12 dependency refresh: 707.5 KiB for
        // the entry closure. 720 KiB keeps a small CI/build headroom.
        "resource-summary:script:size": ["error", { maxNumericValue: 737280 }],
      },
    },
  },
};
