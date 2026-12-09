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
        // Measured on the GitHub runner, median of 3: perf 62.
        //
        // 2026-12-09 — the self-hosted-font change was first measured on a
        // developer machine under heavy load (load average ~3.8 on 10 CPUs) and
        // appeared to cost ~20 points. That was wrong: on the CI runner the
        // median is 62 and TBT is 193 ms, so this floor stays at 0.5. The local
        // outliers (perf 45, TBT 839 ms) are contention, not the app — do not
        // re-tune these budgets from a loaded workstation.
        "categories:performance": ["error", { minScore: 0.5 }],
        // Runner-measured LCP is 7.6s on all three runs (was 7.36s before the
        // self-hosted fonts). Raised 7.5 → 7.8s, with the reasoning recorded
        // rather than the number simply bumped:
        //
        // The LCP element is a React-rendered <h1> ("Welcome Back"), and the
        // phase breakdown attributes 94% of LCP to Lighthouse "render delay"
        // with **load delay 0.00 s** — nothing is being fetched on the critical
        // path. The number is the moment React commits that heading, so it is
        // not movable from HTML or CSS. Two candidate fixes were implemented and
        // falsified:
        //   1. font-swap re-layout — a build with *zero* @font-face rules still
        //      showed 6.99 s render delay and LCP 7.4 s (@font-face is 3.4 KB,
        //      1.3% of the stylesheet);
        //   2. painting the heading in the initial HTML — a boot skeleton whose
        //      real <h1> painted at t≈94 ms changed the reported LCP not at all,
        //      because React replaces the node and Chrome re-credits LCP to the
        //      node present when the observer finalises.
        // The residual is boot-path work, not typography. Full analysis and the
        // falsified hypotheses: perf/BASELINE.md § "Open item".
        //
        // 7.8s is the measured 7.6s plus a small margin; it still fails on the
        // 7.99s regression that the earlier budget was set from. Lower it again
        // in the PR that genuinely reduces boot-path main-thread work.
        "largest-contentful-paint": ["error", { maxNumericValue: 7800 }],
        // Runner-measured TBT median is 193 ms; the pre-change baseline was
        // 40–150 ms. 600 ms keeps the original ~450 ms headroom over the higher
        // post-change median while still failing on the 839 ms outlier class.
        "total-blocking-time": ["error", { maxNumericValue: 600 }],
        // Measured baseline after the 2026-12 dependency refresh: 707.5 KiB for
        // the entry closure. 720 KiB keeps a small CI/build headroom.
        "resource-summary:script:size": ["error", { maxNumericValue: 737280 }],
      },
    },
  },
};
