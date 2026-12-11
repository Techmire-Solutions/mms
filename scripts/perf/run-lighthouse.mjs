import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");
const perfBaselineDir = path.resolve(repoRoot, "perf/baseline");
const frontendDir = path.resolve(repoRoot, "apps/tenant-web");

fs.mkdirSync(perfBaselineDir, { recursive: true });

function findBrowserBinary() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }

  const localAppData = process.env.LOCALAPPDATA || "";
  const candidates = [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    path.join(localAppData, "Google\\Chrome\\Application\\chrome.exe"),
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    path.join(localAppData, "ms-playwright\\chromium-1248\\chrome-win64\\chrome.exe"),
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ];

  for (const c of candidates) {
    if (c && fs.existsSync(c)) {
      return c;
    }
  }

  return null;
}

/**
 * Chrome flags for a clean measurement. Extensions are the difference between a
 * report that describes the app and one that describes the auditor's browser:
 * the production report this harness replaces carried React DevTools, which adds
 * ~250 KB of scripts and 16.5 ms of main-thread work to every trace.
 */
export const CLEAN_CHROME_FLAGS = [
  "--headless=new",
  "--no-sandbox",
  "--disable-dev-shm-usage",
  "--disable-extensions",
  "--disable-component-extensions-with-background-pages",
  "--disable-background-networking",
].join(" ");

/**
 * Builds the `npx lighthouse …` argv for one run.
 *
 * Exported for `scripts/ci/run-lighthouse-args.test.mjs`: the cookie header goes
 * through a shell (`spawnSync(..., { shell: true })`), so its quoting is a real
 * failure mode worth pinning.
 */
export function lighthouseArgs({ url, outPath, preset, storageReset, extraHeaders }) {
  const args = ["--yes", "lighthouse", url, "--output=json", `--output-path=${outPath}`];
  if (preset) {
    args.push(`--preset=${preset}`);
  } else {
    // `simulate` is Lighthouse's default; `devtools` applies the throttle to the
    // browser for the whole load, which is the only mode that reproduces the
    // production paint ordering on a fast local network (perf/SCORE-MODEL.md §17.1).
    args.push(
      "--form-factor=mobile",
      `--throttling-method=${process.env.MMS_LH_THROTTLE ?? "simulate"}`,
    );
  }
  const extraChromeFlags = process.env.MMS_LH_EXTRA_CHROME_FLAGS ?? "";
  const chromeFlags = `${CLEAN_CHROME_FLAGS} ${extraChromeFlags}`.trim();
  args.push(`--chrome-flags="${chromeFlags}"`);
  // Warm mode measures the repeat visit (service worker + HTTP cache); cold is
  // the first-visit path Lighthouse resets storage for by default.
  if (!storageReset) args.push("--disable-storage-reset");
  // A real tenant Home needs a session; the cookie value is passed verbatim and is
  // never written to the reports.
  if (extraHeaders) {
    // `spawnSync` runs through a shell, which would split the JSON on the space in
    // the cookie header. Single-quote it and escape any embedded quote.
    args.push(`--extra-headers='${extraHeaders.replace(/'/g, "'\\''")}'`);
  }
  args.push("--quiet");
  return args;
}

/** The scored metrics plus the payload counters that predict LCP (`perf/SCORE-MODEL.md` §2). */
function readLighthouseMetrics(reportPath) {
  const report = JSON.parse(fs.readFileSync(reportPath, "utf8"));
  const audit = report.audits;
  const diagnostics = audit.diagnostics?.details?.items?.[0] ?? {};
  return {
    performance: report.categories?.performance?.score ?? null,
    fcp: audit["first-contentful-paint"]?.numericValue ?? null,
    lcp: audit["largest-contentful-paint"]?.numericValue ?? null,
    tbt: audit["total-blocking-time"]?.numericValue ?? null,
    cls: audit["cumulative-layout-shift"]?.numericValue ?? null,
    si: audit["speed-index"]?.numericValue ?? null,
    requests: diagnostics.numRequests ?? null,
    transferKiB: diagnostics.totalByteWeight ? diagnostics.totalByteWeight / 1024 : null,
    lcpElement:
      audit["largest-contentful-paint-element"]?.details?.items?.[0]?.node?.selector ?? null,
  };
}

function medianOf(values) {
  const numbers = values.filter((value) => typeof value === "number").sort((a, b) => a - b);
  if (numbers.length === 0) return null;
  const mid = Math.floor(numbers.length / 2);
  return numbers.length % 2 === 1 ? numbers[mid] : (numbers[mid - 1] + numbers[mid]) / 2;
}

/**
 * Median across runs. `perf/SCORE-MODEL.md` §4: a single run carries ±330 ms of
 * LCP noise, so only medians are comparable.
 */
function buildMedianSummary(runs) {
  const fields = ["performance", "fcp", "lcp", "tbt", "cls", "si", "requests", "transferKiB"];
  const median = {};
  for (const field of fields) median[field] = medianOf(runs.map((run) => run.metrics[field]));
  return {
    generatedAt: new Date().toISOString(),
    runs: runs.map((run) => run.metrics),
    median,
  };
}

function printMetricsTable(title, metrics) {
  if (!metrics) return;
  const rounded = (value, digits = 0) =>
    typeof value === "number" ? value.toFixed(digits) : String(value ?? "—");
  console.log(`\n${title}`);
  console.log(`  performance : ${rounded(metrics.performance, 3)}`);
  console.log(`  FCP         : ${rounded(metrics.fcp)} ms`);
  console.log(`  LCP         : ${rounded(metrics.lcp)} ms`);
  console.log(`  TBT         : ${rounded(metrics.tbt)} ms`);
  console.log(`  CLS         : ${rounded(metrics.cls, 4)}`);
  console.log(`  SI          : ${rounded(metrics.si)} ms`);
  console.log(`  requests    : ${rounded(metrics.requests)}`);
  console.log(`  transfer    : ${rounded(metrics.transferKiB, 1)} KiB`);
  console.log("");
}

async function waitForServer(url, timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.status === 200) {
        return;
      }
    } catch {
      // Wait for server to come up
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function main() {
  // Measuring a real deployment (for example the tenant Home behind a session)
  // cannot use the local preview: pass the URL and the session cookie.
  //
  //   MMS_LH_URL="https://dq.example.com/" MMS_LH_COOKIE="mms_access=…; csrf_token=…" \
  //     node scripts/perf/run-lighthouse.mjs
  //
  // With a URL set the build and the preview server are skipped (the local `dist`
  // would not describe the remote artifact), and the cookie is never persisted.
  const externalUrl = process.env.MMS_LH_URL?.trim() || null;
  const sessionCookie = process.env.MMS_LH_COOKIE?.trim();
  const extraHeaders = sessionCookie ? JSON.stringify({ Cookie: sessionCookie }) : undefined;
  const skipBuild = process.env.MMS_LH_SKIP_BUILD === "1" || Boolean(externalUrl);
  console.log(
    `=== Step 1: ${skipBuild ? (externalUrl ? `External target ${externalUrl} — no local build` : "Skipping build (MMS_LH_SKIP_BUILD=1)") : "Building web app for production (ANALYZE=1)"} ===`,
  );
  const buildEnv = {
    ...process.env,
    ANALYZE: "1",
  };

  if (!skipBuild) {
    const buildResult = spawnSync("pnpm", ["--filter", "mms-tenant-web", "build"], {
      cwd: repoRoot,
      env: buildEnv,
      stdio: "inherit",
      shell: true,
    });

    if (buildResult.status !== 0) {
      console.error("Build failed with code", buildResult.status);
      process.exit(buildResult.status || 1);
    }
  }

  // Record the boot graph next to the reports: bytes and chunk count explain the
  // LCP delta (perf/SCORE-MODEL.md §2), and the JSON is the ratchet input
  // (`scripts/check-boot-closure.mjs` reads the same reporter). Skipped for an
  // external target: the local dist does not describe the remote artifact.
  const closureResult =
    !externalUrl &&
    spawnSync("node", [path.resolve(__dirname, "../report-boot-closure.mjs"), "--json"], {
      cwd: repoRoot,
      stdio: ["ignore", "pipe", "inherit"],
      shell: false,
    });
  if (closureResult.status === 0) {
    fs.writeFileSync(
      path.resolve(perfBaselineDir, "boot-closure.json"),
      closureResult.stdout.toString(),
    );
    console.log(`Saved boot closure to ${path.resolve(perfBaselineDir, "boot-closure.json")}`);
  } else {
    console.warn("Boot-closure reporter failed; continuing without it.");
  }

  // Copy bundle visualizer report to perf/baseline/bundle.html if generated
  const distStatsHtml = path.resolve(frontendDir, "dist/stats.html");
  const targetBundleHtml = path.resolve(perfBaselineDir, "bundle.html");
  if (fs.existsSync(distStatsHtml)) {
    fs.copyFileSync(distStatsHtml, targetBundleHtml);
    console.log(`Copied bundle visualizer report to ${targetBundleHtml}`);
  } else {
    console.warn(`Warning: stats.html not found at ${distStatsHtml}`);
  }

  const port = 4173;
  const previewUrl = `http://localhost:${port}/`;
  const targetUrl = externalUrl ?? previewUrl;
  let previewProcess = null;

  if (!externalUrl) {
    console.log("=== Step 2: Serving web app with vite preview ===");
    previewProcess = spawn(
      "pnpm",
      [
        "--filter",
        "mms-tenant-web",
        "exec",
        "vite",
        "preview",
        "--port",
        String(port),
        "--strictPort",
      ],
      {
        cwd: repoRoot,
        stdio: ["ignore", "pipe", "pipe"],
        shell: true,
      },
    );

    previewProcess.stdout?.on("data", (d) => {
      // console.log(`[preview] ${d.toString()}`);
    });
    previewProcess.stderr?.on("data", (d) => {
      // console.error(`[preview-err] ${d.toString()}`);
    });
  }

  try {
    if (!externalUrl) {
      await waitForServer(previewUrl, 30000);
      console.log(`Preview server ready at ${previewUrl}`);
    } else {
      console.log(`=== Step 2: Measuring ${targetUrl} (no local server) ===`);
      if (!sessionCookie) {
        console.warn(
          "No MMS_LH_COOKIE set: an authenticated route will measure the login redirect.",
        );
      }
    }

    const browserPath = findBrowserBinary();
    if (browserPath) {
      console.log(`Using browser binary: ${browserPath}`);
    } else {
      console.warn(
        "No browser binary explicitly found. Lighthouse will attempt default discovery.",
      );
    }

    const lhEnv = {
      ...process.env,
      ...(browserPath ? { CHROME_PATH: browserPath } : {}),
    };

    console.log("=== Step 3: Running Lighthouse (Mobile) in clean profile ===");
    // Clean profile: the pasted production report that motivated this harness
    // change carried React DevTools (`installHook.js` 172 KB raw, 16.5 ms main
    // thread) and an IndexedDB warning. Extensions are loaded into the Lighthouse
    // browser by default; `--disable-extensions` removes them from the trace, so
    // the number reflects the app. Storage reset stays ON for a cold run.
    const mobileRuns = Number.parseInt(process.env.MMS_LH_RUNS ?? "3", 10);
    const warm = process.env.MMS_LH_WARM === "1";
    const runs = [];

    for (let index = 1; index <= mobileRuns; index += 1) {
      const reportPath = path.resolve(perfBaselineDir, `mobile.run-${index}.json`);
      console.log(`--- mobile run ${index}/${mobileRuns}${warm ? " (warm)" : " (cold)"} ---`);
      const result = spawnSync(
        "npx",
        lighthouseArgs({
          url: targetUrl,
          outPath: reportPath,
          storageReset: !warm,
          extraHeaders,
        }),
        { cwd: repoRoot, env: lhEnv, stdio: "inherit", shell: true },
      );
      if (result.status !== 0) {
        console.error(`Lighthouse mobile run ${index} failed with code`, result.status);
        continue;
      }
      runs.push({ index, reportPath, metrics: readLighthouseMetrics(reportPath) });
    }

    if (runs.length > 0) {
      const summary = buildMedianSummary(runs);
      const summaryPath = path.resolve(perfBaselineDir, "mobile.summary.json");
      fs.writeFileSync(summaryPath, JSON.stringify(summary, null, 2));
      // Keep the historical single-report path working for anything that reads it.
      fs.copyFileSync(runs[0].reportPath, path.resolve(perfBaselineDir, "mobile.report.json"));
      printMetricsTable(
        `Mobile median (${runs.length} run${runs.length === 1 ? "" : "s"}, ${warm ? "warm" : "cold"})`,
        summary.median,
      );
      console.log(`Saved mobile summary to ${summaryPath}`);
    } else {
      console.error("No successful Lighthouse mobile runs; nothing to summarise.");
    }

    console.log("=== Step 4: Running Lighthouse (Desktop) in clean profile ===");
    const desktopReportPath = path.resolve(perfBaselineDir, "desktop.report.json");
    const desktopResult = spawnSync(
      "npx",
      lighthouseArgs({
        url: targetUrl,
        outPath: desktopReportPath,
        preset: "desktop",
        storageReset: true,
        extraHeaders,
      }),
      { cwd: repoRoot, env: lhEnv, stdio: "inherit", shell: true },
    );
    if (desktopResult.status !== 0) {
      console.error("Lighthouse desktop run failed with code", desktopResult.status);
    } else {
      console.log(`Saved desktop report to ${desktopReportPath}`);
    }

    console.log("=== Lighthouse runs complete ===");
  } finally {
    // Never `return` from here: a return in `finally` would swallow a failure.
    if (previewProcess) {
      console.log("Stopping preview server...");
      if (process.platform === "win32" && previewProcess.pid) {
        spawnSync("taskkill", ["/pid", String(previewProcess.pid), "/f", "/t"]);
      } else {
        previewProcess.kill("SIGTERM");
      }
    } else {
      console.log("External target — nothing to stop.");
    }
  }
}

const invokedDirectly =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (invokedDirectly) {
  main().catch((err) => {
    console.error("Error running perf:lh:", err);
    process.exit(1);
  });
}
