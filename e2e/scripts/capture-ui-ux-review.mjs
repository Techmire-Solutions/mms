#!/usr/bin/env node
/**
 * Rendered UI/UX review harness.
 *
 * One-off review tooling, deliberately NOT wired into CI. It provisions a synthetic
 * tenant, seeds deterministic demo data, and captures the screenshot/measurement corpus
 * referenced by `docs/ui-ux-review-<date>/README.md`.
 *
 * The corpus directory is derived from `UIUX_REVIEW_RUN` (default `2026-10-30`, the
 * original review). Set it to a new date to keep a later review from overwriting the
 * previous evidence, e.g. `UIUX_REVIEW_RUN=2026-10-31`.
 *
 * Safety:
 *  - refuses to run unless BASE_URL is localhost/127.0.0.1 and E2E_TARGET !== production;
 *  - only writes to `.logs/ui-ux-review-<run>/` and a dedicated `uiuxreview*` tenant;
 *  - never touches an existing tenant's rows (language is changed only on the review tenant).
 *
 * Usage:
 *   UIUX_REVIEW_RUN=2026-10-31 node scripts/capture-ui-ux-review.mjs --provision
 *   UIUX_REVIEW_RUN=2026-10-31 node scripts/capture-ui-ux-review.mjs --capture-core
 *   UIUX_REVIEW_RUN=2026-10-31 node scripts/capture-ui-ux-review.mjs --verify
 */
import { AxeBuilder } from "@axe-core/playwright";
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const e2eDir = path.resolve(__dirname, "..");
const repoRoot = path.resolve(e2eDir, "..");
const backendDir = path.join(repoRoot, "apps/api");
const REVIEW_RUN = process.env.UIUX_REVIEW_RUN ?? "2026-10-30";
const outDir = path.join(repoRoot, `.logs/ui-ux-review-${REVIEW_RUN}`);
const screensDir = path.join(outDir, "screens");
const statePath = path.join(outDir, "review-tenant.json");

const BASE_URL = process.env.BASE_URL ?? "http://localhost:5173";
/** Operator console is a separate Vite app; it is not served by the tenant dev server. */
const PLATFORM_BASE_URL = process.env.PLATFORM_BASE_URL ?? "http://localhost:5174";
const PLATFORM_PASSWORD = "Pa$$w0rd123";
const TENANT_TEMP_PASSWORD = "Madrasa@1234";
const TENANT_PASSWORD = "Madrasa@5678";
const MODULES = [
  "dashboard",
  "contacts",
  "messaging",
  "tasks",
  "students",
  "faculty",
  "sessions",
  "attendance",
  "enrollment",
  "hasanat",
  "workshops",
  "examination",
  "questionBank",
  "finance",
  "accounting",
  "obligations",
  "users",
];

function assertLocal() {
  const host = new URL(BASE_URL).hostname;
  const local = host === "localhost" || host === "127.0.0.1" || host.endsWith(".localhost");
  if (!local || process.env.E2E_TARGET === "production" || process.env.NODE_ENV === "production") {
    throw new Error(`Refusing to run the review harness against non-local target: ${BASE_URL}`);
  }
}

function ensureDirs() {
  mkdirSync(screensDir, { recursive: true });
}

function readBackendDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const envFile = readFileSync(path.join(backendDir, ".env"), "utf8");
  const match = envFile.match(/^DATABASE_URL=(.*)$/m);
  if (!match?.[1]) throw new Error("DATABASE_URL not found in apps/api/.env");
  return match[1].trim().replace(/^["']|["']$/g, "");
}

/** Run a tiny CommonJS script with `pg` resolved from the backend workspace. */
function runDbScript(source, extraEnv = {}) {
  const tmpBase = path.join(backendDir, ".tmp-e2e");
  mkdirSync(tmpBase, { recursive: true });
  const tmpDir = path.join(tmpBase, `uiux-${Date.now()}`);
  mkdirSync(tmpDir, { recursive: true });
  const scriptPath = path.join(tmpDir, "run.cjs");
  writeFileSync(scriptPath, source, "utf8");
  try {
    return execFileSync(process.execPath, [scriptPath], {
      cwd: backendDir,
      encoding: "utf8",
      timeout: 60_000,
      env: {
        ...process.env,
        DATABASE_URL: readBackendDatabaseUrl(),
        NODE_PATH: path.join(backendDir, "node_modules"),
        ...extraEnv,
      },
    });
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
}

/** Mirrors e2e/helpers/platformAdminSeeder.ts without importing TS from Node. */
function ensurePlatformAdmin(email, password) {
  const script = [
    'const { Pool } = require("pg");',
    'const { scrypt, randomBytes } = require("node:crypto");',
    'const { promisify } = require("node:util");',
    "const scryptAsync = promisify(scrypt);",
    "(async () => {",
    "  const pool = new Pool({ connectionString: process.env.DATABASE_URL });",
    "  const email = process.env.E2E_SEED_EMAIL.toLowerCase();",
    '  const salt = randomBytes(16).toString("hex");',
    "  const key = await scryptAsync(process.env.E2E_SEED_PASSWORD, salt, 64);",
    '  const passwordHash = `${salt}:${key.toString("hex")}`;',
    '  const existing = await pool.query("SELECT id FROM platform_users WHERE email = $1", [email]);',
    "  let userId;",
    "  if (existing.rows.length > 0) {",
    "    userId = existing.rows[0].id;",
    '    await pool.query("UPDATE platform_users SET password_hash = $1, disabled_at = NULL, session_version = session_version + 1, updated_at = now() WHERE id = $2", [passwordHash, userId]);',
    "  } else {",
    '    userId = randomBytes(8).toString("hex");',
    "    await pool.query(\"INSERT INTO platform_users (id, email, name, password_hash, email_verified_at, role, session_version) VALUES ($1, $2, $3, $4, now(), 'admin', 0)\", [userId, email, 'Platform UIUX Review Admin', passwordHash]);",
    "  }",
    "  for (const perm of ['workspaces','onboard','settings','admins','system']) {",
    '    await pool.query("INSERT INTO platform_user_permissions (platform_user_id, permission_key, is_granted) VALUES ($1, $2, true) ON CONFLICT DO NOTHING", [userId, perm]);',
    "  }",
    "  await pool.end();",
    "})().catch((err) => { console.error(err); process.exit(1); });",
  ].join("\n");
  runDbScript(script, { E2E_SEED_EMAIL: email, E2E_SEED_PASSWORD: password });
}

function seed(subdomain) {
  const scripts = [
    "src/scripts/seed-20-contacts.ts",
    "src/scripts/seed-20-students.ts",
    "src/scripts/seed-20-sessions.ts",
    "src/scripts/seed-faculty-setup.ts",
    "src/scripts/seed-20-faculty.ts",
    "src/scripts/seed-20-invoices.ts",
  ];
  for (const script of scripts) {
    console.log(`[seed] ${script}`);
    execFileSync("pnpm", ["exec", "tsx", script, subdomain], {
      cwd: backendDir,
      stdio: "inherit",
      timeout: 180_000,
    });
  }
}

async function postJson(page, origin, targetPath, body, method = "POST") {
  if (!page.url().startsWith(origin)) {
    await page.goto(`${origin}/site.webmanifest`);
  }
  const result = await page.evaluate(
    async ({ target, payload, requestMethod }) => {
      const csrf = document.cookie.match(/(?:^|;\s*)csrf_token=([^;]*)/)?.[1];
      const res = await fetch(target, {
        method: requestMethod,
        credentials: "include",
        headers: {
          ...(payload === undefined ? {} : { "Content-Type": "application/json" }),
          ...(csrf ? { "X-CSRF-Token": decodeURIComponent(csrf) } : {}),
        },
        body: payload === undefined ? undefined : JSON.stringify(payload),
      });
      return { status: res.status, text: res.ok ? "" : await res.text() };
    },
    { target: targetPath, payload: body, requestMethod: method },
  );
  if (result.status >= 300) {
    throw new Error(`${method} ${origin}${targetPath} -> ${result.status}: ${result.text}`);
  }
}

async function provision() {
  assertLocal();
  ensureDirs();
  const stamp = Date.now().toString().slice(-10);
  const subdomain = `uiuxreview${stamp}`;
  const tenantOrigin = `http://${subdomain}.localhost:${new URL(BASE_URL).port || "5173"}`;
  const platformEmail = `platform-uiux-${stamp}@test.com`;
  const adminEmail = `admin@${subdomain}.com`;

  console.log(`[provision] tenant ${subdomain} (${tenantOrigin})`);
  ensurePlatformAdmin(platformEmail, PLATFORM_PASSWORD);

  const browser = await chromium.launch();
  const page = await browser.newPage();
  try {
    await postJson(page, BASE_URL, "/api/platform/auth/login", {
      email: platformEmail,
      password: PLATFORM_PASSWORD,
    });
    await postJson(page, BASE_URL, "/api/auth/onboard", {
      madrasaName: "Al-Noor Model Madrasa",
      tagline: "Nurturing Knowledge & Character",
      adminName: "Ayesha Rahman",
      adminGender: "female",
      adminPasswordMode: "temporary",
      email: adminEmail,
      password: TENANT_TEMP_PASSWORD,
      currentPassword: PLATFORM_PASSWORD,
      subdomain,
      modules: MODULES,
      industryType: "madrasa",
      country: "United Kingdom",
      addressLine1: "42 Cedar Grove",
      city: "London",
      postalCode: "E1 6AN",
    });
    await postJson(page, tenantOrigin, "/api/auth/login", {
      email: adminEmail,
      password: TENANT_TEMP_PASSWORD,
    });
    await postJson(page, tenantOrigin, "/api/auth/change-password", {
      currentPassword: TENANT_TEMP_PASSWORD,
      newPassword: TENANT_PASSWORD,
    });
  } finally {
    await browser.close();
  }

  seed(subdomain);

  const state = {
    createdAt: new Date().toISOString(),
    baseUrl: BASE_URL,
    subdomain,
    tenantOrigin,
    adminEmail,
    adminPassword: TENANT_PASSWORD,
    platformEmail,
    platformPassword: PLATFORM_PASSWORD,
  };
  writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`, "utf8");
  console.log(`[provision] wrote ${statePath}`);
}

const tenantStoragePath = path.join(outDir, "tenant-storage.json");
const platformStoragePath = path.join(outDir, "platform-storage.json");
const manifestPath = path.join(outDir, "manifest.json");
const ACK = "\u2713";
/**
 * The layout-shift observer can keep accumulating across same-context navigations
 * (Playwright reuses one page for a whole locale plan). Recording the delta since
 * the previous capture keeps `cls` per-surface instead of reporting the running
 * total as if it were one page load. A real document reload resets the counter, in
 * which case the raw value is already per-page.
 */
const clsCursor = new WeakMap();

const CORE_SURFACES = [
  { name: "dashboard", path: "/", fullPage: true, axe: true },
  { name: "contacts", path: "/contacts", fullPage: false, axe: true },
  { name: "students", path: "/students", fullPage: false, axe: true },
  { name: "finance", path: "/finance", fullPage: false, axe: true },
  { name: "settings", path: "/settings", fullPage: true, axe: true },
];

const BREADTH_SURFACES = [
  "faculty",
  "enrollments",
  "sessions",
  "attendance",
  "hasanat-cards",
  "examinations",
  "question-bank",
  "workshops",
  "accounting",
  "obligations",
  "tasks",
  "messaging",
  "users",
  "profile",
  "notifications",
].map((slug) => ({
  name: slug,
  path: `/${slug}`,
  fullPage: false,
  axe: false,
}));

const PLATFORM_SURFACES = [
  "dashboard",
  "workspaces",
  "reports",
  "consolidation",
  "users",
  "settings",
  "activity-logs",
  "system",
  "design-system",
].map((slug) => ({
  name: `platform-${slug}`,
  path: `/platform/${slug}`,
  fullPage: false,
  axe: false,
  platform: true,
}));

/** 2026-11-04 focused review: the five tenant modules. */
const FIVE_MODULE_WORK = [
  { name: "dashboard", path: "/", fullPage: true },
  { name: "contacts", path: "/contacts", fullPage: false },
  { name: "students", path: "/students", fullPage: false },
  { name: "faculty", path: "/faculty", fullPage: false },
  { name: "tasks", path: "/tasks", fullPage: false },
];

const FIVE_MODULE_CONTEXTS = [
  { label: "1440-light", viewport: { width: 1440, height: 900 }, theme: "light" },
  {
    label: "1440-dark",
    viewport: { width: 1440, height: 900 },
    theme: "dark",
    modules: ["dashboard", "contacts", "faculty"],
  },
  { label: "1024-light", viewport: { width: 1024, height: 768 }, theme: "light" },
  { label: "768-light", viewport: { width: 768, height: 1024 }, theme: "light" },
  { label: "375-light", viewport: { width: 375, height: 812 }, theme: "light" },
  {
    label: "375-dark",
    viewport: { width: 375, height: 812 },
    theme: "dark",
    modules: ["dashboard", "contacts", "faculty"],
  },
];

const FIVE_MODULE_LOCALES = [
  { locale: "ar", label: "1440-light", viewport: { width: 1440, height: 900 } },
  { locale: "ur", label: "375-light", viewport: { width: 375, height: 812 } },
  { locale: "fa", label: "1024-light", viewport: { width: 1024, height: 768 } },
];

function loadState() {
  return JSON.parse(readFileSync(statePath, "utf8"));
}

function manifest() {
  if (!existsSync(manifestPath)) return [];
  return JSON.parse(readFileSync(manifestPath, "utf8"));
}

function record(entry) {
  const entries = manifest();
  entries.push(entry);
  writeFileSync(manifestPath, `${JSON.stringify(entries, null, 2)}\n`, "utf8");
}

async function newContext(browser, options = {}) {
  const context = await browser.newContext({
    viewport: options.viewport ?? { width: 1440, height: 900 },
    colorScheme: options.theme ?? "light",
    reducedMotion: "reduce",
    locale: options.locale === "ar" ? "ar-SA" : options.locale === "ur" ? "ur-PK" : "en-GB",
    storageState: options.storageState,
  });
  await context.addInitScript(() => {
    window.__uiux = { lcp: 0, cls: 0, longTasks: [] };
    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          window.__uiux.lcp = Math.max(window.__uiux.lcp, entry.startTime);
        }
      }).observe({ type: "largest-contentful-paint", buffered: true });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (!entry.hadRecentInput) window.__uiux.cls += entry.value;
        }
      }).observe({ type: "layout-shift", buffered: true });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          window.__uiux.longTasks.push(Math.round(entry.duration));
        }
      }).observe({ type: "longtask", buffered: true });
    } catch {
      /* PerformanceObserver unavailable — measurements stay at defaults. */
    }
  });
  return context;
}

async function settle(page, { main = true } = {}) {
  await page.waitForLoadState("domcontentloaded").catch(() => undefined);
  if (main) {
    await page
      .locator("#main-content")
      .first()
      .waitFor({ state: "visible", timeout: 25_000 })
      .catch(() => undefined);
  }
  await page
    .waitForFunction(() => document.fonts && document.fonts.status === "loaded", null, {
      timeout: 10_000,
    })
    .catch(() => undefined);
  await page
    .waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 15_000 })
    .catch(() => undefined);
  await page.evaluate(() => {
    document.querySelectorAll(".tsqd-open-btn-container").forEach((node) => node.remove());
  });
  await page.waitForLoadState("networkidle").catch(() => undefined);
  await page.waitForTimeout(350);
}

async function completeInstitutionSetup(page) {
  const defaults = [
    ["#setup-madrasaName", "Al-Noor Model Madrasa"],
    ["#setup-tagline", "Nurturing Knowledge & Character"],
    ["#setup-email", "admin@alnoor.example"],
    ["#setup-phone", "+44 7700 900123"],
    ["#setup-website", "https://alnoor.example"],
    ["#setup-addressLine1", "42 Cedar Grove"],
    ["#setup-city", "London"],
    ["#setup-region", "Greater London"],
    ["#setup-postalCode", "E1 6AN"],
    ["#setup-country", "United Kingdom"],
  ];
  for (const [selector, value] of defaults) {
    const input = page.locator(selector);
    if (await input.isVisible({ timeout: 1_000 }).catch(() => false)) {
      if (!(await input.inputValue())) await input.fill(value);
    }
  }
  const save = page.getByRole("button", { name: /Save.*(Dashboard|Profile)|Save|Complete/i });
  await save.first().click();
  await page
    .locator("#main-content")
    .first()
    .waitFor({ state: "visible", timeout: 30_000 })
    .catch(() => undefined);
  await page.waitForTimeout(1_200);
}

async function loginTenantPage(page, state) {
  await page.goto(`${state.tenantOrigin}/login`, { waitUntil: "domcontentloaded" });
  // `/login` itself renders a #main-content landmark, so it is not a reliable
  // "already signed in" signal. Wait for the email field; if the GuestRoute
  // redirects an existing session away, the field never appears.
  const email = page.locator('input[name="email"]');
  const entered = await email
    .waitFor({ state: "visible", timeout: 60_000 })
    .then(() => true)
    .catch(() => false);
  if (!entered) {
    await page.locator("#main-content").first().waitFor({ state: "visible", timeout: 10_000 });
    return false;
  }
  await page.fill('input[name="email"]', state.adminEmail);
  await page.fill('input[name="password"]', state.adminPassword);
  await page.click('button[type="submit"]');
  await page
    .locator("#main-content")
    .or(page.getByRole("heading", { name: /Complete Institution/i }))
    .first()
    .waitFor({ state: "visible", timeout: 60_000 });
  return page
    .getByRole("heading", { name: /Complete Institution/i })
    .isVisible()
    .catch(() => false);
}

async function loginPlatformPage(page, state) {
  await page.goto(`${PLATFORM_BASE_URL}/platform/login`, { waitUntil: "domcontentloaded" });
  await page.locator("#platform-email").or(page.locator("#platform-setup-email")).first().waitFor({
    state: "visible",
    timeout: 30_000,
  });
  if (
    await page
      .locator("#platform-setup-email")
      .isVisible()
      .catch(() => false)
  ) {
    throw new Error("Platform first-run setup is active; run --provision to seed the admin first.");
  }
  await page.fill("#platform-email", state.platformEmail);
  await page.fill("#platform-password", state.platformPassword);
  await page.click('button[type="submit"]');
  await page
    .getByRole("heading", { name: /Dashboard|Welcome back|Workspaces|Madrasas/i })
    .or(page.locator('a[href="/platform/workspaces"]'))
    .first()
    .waitFor({ state: "visible", timeout: 30_000 });
  await page.waitForTimeout(800);
}

async function collectMetrics(page) {
  return page.evaluate(() => {
    const main = document.querySelector("#main-content") ?? document.body;
    const vw = document.documentElement.clientWidth;
    const truncations = [];
    for (const node of main.querySelectorAll("h1,h2,h3,p,span,td,th,a,button,label")) {
      const el = node;
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") continue;
      if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0) {
        const text = (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 80);
        if (!text || el.getAttribute("title") || el.closest("[title]")) continue;
        if (truncations.length < 8) {
          truncations.push({
            text,
            tag: el.tagName,
            width: el.clientWidth,
            scroll: el.scrollWidth,
          });
        }
      }
    }
    const sizes = {};
    for (const el of main.querySelectorAll("body *")) {
      const style = getComputedStyle(el);
      if (style.display === "none" || !el.textContent?.trim()) continue;
      const size = style.fontSize;
      sizes[size] = (sizes[size] ?? 0) + 1;
    }
    const smallTargets = [];
    for (const el of main.querySelectorAll("button,a,[role=button],input,select,textarea")) {
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden" || rect.width === 0) continue;
      if (rect.width < 24 || rect.height < 24) {
        if (smallTargets.length < 8) {
          smallTargets.push({
            tag: el.tagName,
            w: Math.round(rect.width),
            h: Math.round(rect.height),
            label:
              (el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40) || null,
          });
        }
      }
    }
    const perf = window.__uiux ?? { lcp: 0, cls: 0, longTasks: [] };
    return {
      url: location.href,
      viewportWidth: vw,
      overflow: document.documentElement.scrollWidth - vw,
      title: document.title,
      h1: document.querySelector("h1")?.textContent?.trim() ?? null,
      truncations,
      fontSizes: sizes,
      smallTargets,
      lcp: Math.round(perf.lcp),
      cls: Number(perf.cls.toFixed(4)),
      longTasks: perf.longTasks.slice(-20),
      dir: document.documentElement.dir,
      lang: document.documentElement.lang,
      dark: document.documentElement.classList.contains("dark"),
    };
  });
}

async function axeSummary(page) {
  try {
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    return results.violations
      .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
      .map((violation) => ({
        id: violation.id,
        impact: violation.impact,
        nodes: violation.nodes.length,
        target: violation.nodes[0]?.target?.join(" >> ") ?? null,
      }));
  } catch (error) {
    return [{ id: "axe-error", impact: "serious", nodes: 1, target: String(error).slice(0, 200) }];
  }
}

async function capture(page, surface, contextLabel, options = {}) {
  const name = `${surface.name}-${contextLabel}`;
  const file = `${name}.png`;
  await page
    .locator("h1")
    .first()
    .waitFor({ state: "visible", timeout: 25_000 })
    .catch(() => undefined);
  // Dev-only TanStack Query devtools launcher — never part of the product.
  await page
    .addStyleTag({ content: ".tsqd-open-btn-container{display:none!important}" })
    .catch(() => undefined);
  await page.waitForTimeout(250);
  await page.screenshot({
    path: path.join(screensDir, file),
    fullPage: Boolean(surface.fullPage),
  });
  const metrics = await collectMetrics(page);
  const rawCls = metrics.cls;
  const timeOrigin = await page.evaluate(() => performance.timeOrigin).catch(() => 0);
  const previous = clsCursor.get(page);
  // A real document load resets the observer; a same-document navigation keeps
  // accumulating. `timeOrigin` distinguishes the two so the reported number is
  // always the shift produced by this surface, never the running session total.
  const cls =
    !previous || previous.timeOrigin !== timeOrigin
      ? rawCls
      : rawCls >= previous.cls
        ? rawCls - previous.cls
        : rawCls;
  clsCursor.set(page, { cls: rawCls, timeOrigin });
  const axe = options.axe ? await axeSummary(page) : [];
  const entry = {
    name,
    file,
    label: surface.name,
    context: contextLabel,
    path: surface.path,
    capturedAt: new Date().toISOString(),
    ...metrics,
    cls: Number(cls.toFixed(4)),
    axe,
  };
  record(entry);
  console.log(
    `[shot] ${ACK} ${file}  overflow=${metrics.overflow} lcp=${metrics.lcp} cls=${metrics.cls} axe=${axe.length}`,
  );
  return entry;
}

async function prepareSessions(browser, state) {
  // 1. Tenant session: capture the first-run institution setup before completing it.
  const setupContext = await newContext(browser, {
    viewport: { width: 1440, height: 900 },
  });
  const setupPage = await setupContext.newPage();
  const needsSetup = await loginTenantPage(setupPage, state);
  // An already-authenticated browser lands directly on the setup screen, so
  // `loginTenantPage` returns false; detect the screen itself rather than the login.
  const onSetupPage = await setupPage
    .getByRole("heading", { name: /Complete Institution/i })
    .isVisible()
    .catch(() => false);
  if (needsSetup || onSetupPage) {
    await settle(setupPage, { main: false });
    await capture(
      setupPage,
      { name: "institution-setup", path: "/institution-setup", fullPage: true },
      "1440-light-en",
      { axe: true },
    );
    await setupPage.setViewportSize({ width: 375, height: 812 });
    await settle(setupPage, { main: false });
    await capture(
      setupPage,
      { name: "institution-setup", path: "/institution-setup", fullPage: true },
      "375-light-en",
      { axe: false },
    );
    await setupPage.setViewportSize({ width: 1440, height: 900 });
    await completeInstitutionSetup(setupPage);
  }
  await settle(setupPage);
  await setupContext.storageState({ path: tenantStoragePath });
  await setupContext.close();

  // 2. Platform session.
  const platformContext = await newContext(browser, { viewport: { width: 1440, height: 900 } });
  const platformPage = await platformContext.newPage();
  await loginPlatformPage(platformPage, state);
  await platformContext.storageState({ path: platformStoragePath });
  await platformContext.close();
}

async function captureCore(browser, state, locale = "en") {
  const contexts = [
    { label: "1440-light", viewport: { width: 1440, height: 900 }, theme: "light" },
    { label: "1440-dark", viewport: { width: 1440, height: 900 }, theme: "dark" },
    { label: "375-light", viewport: { width: 375, height: 812 }, theme: "light" },
    { label: "375-dark", viewport: { width: 375, height: 812 }, theme: "dark" },
  ];
  const storageState = tenantStoragePath;
  for (const ctx of contexts) {
    const context = await newContext(browser, { ...ctx, storageState, locale });
    const page = await context.newPage();
    for (const surface of CORE_SURFACES) {
      await page.goto(`${state.tenantOrigin}${surface.path}`, { waitUntil: "domcontentloaded" });
      await settle(page);
      if (locale !== "en") {
        await page
          .waitForFunction((expected) => document.documentElement.lang === expected, locale, {
            timeout: 10_000,
          })
          .catch(() => undefined);
      }
      await capture(page, surface, `${ctx.label}-${locale}`, { axe: surface.axe });
    }
    await context.close();
  }
}

async function captureBreadth(browser, state) {
  const contexts = [
    { label: "1440-light", viewport: { width: 1440, height: 900 }, theme: "light" },
    { label: "375-light", viewport: { width: 375, height: 812 }, theme: "light" },
  ];
  for (const ctx of contexts) {
    const context = await newContext(browser, {
      ...ctx,
      storageState: tenantStoragePath,
      locale: "en",
    });
    const page = await context.newPage();
    for (const surface of BREADTH_SURFACES) {
      await page.goto(`${state.tenantOrigin}${surface.path}`, { waitUntil: "domcontentloaded" });
      await settle(page);
      await capture(page, surface, ctx.label, { axe: false });
    }
    await context.close();
  }
}

async function capturePlatform(browser, state) {
  const contexts = [
    { label: "1440-light", viewport: { width: 1440, height: 900 }, theme: "light" },
    { label: "1440-dark", viewport: { width: 1440, height: 900 }, theme: "dark" },
    { label: "375-light", viewport: { width: 375, height: 812 }, theme: "light" },
  ];
  for (const ctx of contexts) {
    const context = await newContext(browser, {
      ...ctx,
      storageState: platformStoragePath,
      locale: "en",
    });
    const page = await context.newPage();
    for (const surface of PLATFORM_SURFACES) {
      await page.goto(`${PLATFORM_BASE_URL}${surface.path}`, { waitUntil: "domcontentloaded" });
      await settle(page, { main: false });
      await capture(page, surface, ctx.label, { axe: true });
    }
    await context.close();
  }
}

async function captureEntry(browser, state) {
  // Apex entry and tenant login are unauthenticated by design.
  for (const ctx of [
    { label: "1440-light", viewport: { width: 1440, height: 900 }, theme: "light" },
    { label: "1440-dark", viewport: { width: 1440, height: 900 }, theme: "dark" },
    { label: "375-light", viewport: { width: 375, height: 812 }, theme: "light" },
  ]) {
    const context = await newContext(browser, ctx);
    const page = await context.newPage();
    for (const surface of [
      { name: "apex-entry", path: "/" },
      { name: "platform-login", path: "/platform/login" },
      { name: "tenant-login", path: `/login`, tenant: true },
      { name: "tenant-not-found", path: "/tenant-not-found?subdomain=missing-review" },
    ]) {
      const origin = surface.tenant
        ? state.tenantOrigin
        : surface.name === "platform-login"
          ? PLATFORM_BASE_URL
          : state.baseUrl;
      await page.goto(`${origin}${surface.path}`, { waitUntil: "domcontentloaded" });
      await settle(page, { main: false });
      await capture(page, surface, `${ctx.label}-en`, { axe: true });
    }
    await context.close();
  }
}

function localeSettings(language) {
  return {
    language,
    timezone: "Asia/Karachi",
    dateFormat: "DD/MM/YYYY",
    emailNotifications: true,
    smsNotifications: false,
    whatsAppNotifications: false,
    twoFactor: false,
    sessionTimeout: "60",
    passwordPolicy: "strong",
    theme: "system",
    enabledModules: Object.fromEntries(MODULES.map((id) => [id, true])),
    llmProvider: "none",
    llmApiKey: "",
    llmConfigs: [],
  };
}

async function captureLocales(browser, state) {
  const plan = [
    { locale: "ar", label: "1440-light", viewport: { width: 1440, height: 900 }, theme: "light" },
    { locale: "ur", label: "375-light", viewport: { width: 375, height: 812 }, theme: "light" },
    { locale: "fa", label: "1024-light", viewport: { width: 1024, height: 768 }, theme: "light" },
  ];
  // One context for every locale. Language hydrates from the server-side
  // `global_settings` object on boot (2026-10-30 finding: language must survive a
  // new device), so the tenant is switched through the same persistence path the
  // Settings UI uses. Replaying the same storage state across three contexts also
  // races refresh-token rotation and 401s mid-run, so the session is refreshed in
  // place instead.
  const context = await newContext(browser, {
    viewport: plan[0].viewport,
    theme: "light",
    storageState: tenantStoragePath,
    locale: plan[0].locale,
  });
  const page = await context.newPage();
  const persistLocale = async (locale) => {
    try {
      await postJson(
        page,
        state.tenantOrigin,
        "/api/db/objects/global_settings",
        localeSettings(locale),
      );
    } catch (error) {
      if (!String(error).includes("401")) throw error;
      // The access token can lapse during a long capture run; sign in again and
      // retry once rather than abandoning the remaining locales.
      await loginTenantPage(page, state);
      await postJson(
        page,
        state.tenantOrigin,
        "/api/db/objects/global_settings",
        localeSettings(locale),
      );
    }
  };

  for (const item of plan) {
    await page.setViewportSize(item.viewport);
    await persistLocale(item.locale);
    for (const surface of CORE_SURFACES) {
      await page.goto(`${state.tenantOrigin}${surface.path}`, { waitUntil: "domcontentloaded" });
      await settle(page);
      await page
        .waitForFunction((expected) => document.documentElement.lang === expected, item.locale, {
          timeout: 12_000,
        })
        .catch(() => undefined);
      // The language pack is fetched asynchronously; html[lang] is set before it
      // lands, so wait for a known localized nav label before judging the screen.
      await page
        .waitForFunction(
          (label) => document.body.innerText.includes(label),
          { ar: "لوحة التحكم", ur: "ڈیش بورڈ", fa: "داشبورد" }[item.locale],
          { timeout: 20_000 },
        )
        .catch(() => undefined);
      await capture(page, surface, `${item.label}-${item.locale}`, {
        axe: surface.axe,
      });
    }
  }

  // Leave the review tenant in its original English state so later capture modes
  // are not silently localized.
  await persistLocale("en");
  await context.close();
}

/**
 * Contacts-only rendered review (2026-12-09).
 *
 * Walks every Contacts UI surface — Work directory (table/cards/filters/columns/
 * trash/bulk), the detail drawer and each of its tabs, the form and each of its
 * tabs, duplicates, both import dialogs, Setup/Reports tiers, the KPI failure
 * state — at 1440/375, light/dark and ar/ur RTL, with axe and DOM measurements
 * (overflow, clipped text, sub-24px targets) recorded per shot.
 *
 * Every interactive step is best-effort: a moved selector is recorded in
 * `contacts-review-skipped` instead of aborting the corpus.
 */
async function captureContacts(browser, state) {
  // Contacts mode is self-contained: it does not need the platform console session
  // that `--session` prepares. Always sign in once so a stale/expired stored
  // session cannot turn the whole corpus into skeleton screenshots.
  const bootstrap = await newContext(browser, { viewport: { width: 1440, height: 900 } });
  const bootstrapPage = await bootstrap.newPage();
  try {
    await loginTenantPage(bootstrapPage, state);
    await settle(bootstrapPage);
    await bootstrap.storageState({ path: tenantStoragePath });
  } finally {
    await bootstrap.close();
  }

  const skipped = [];
  const step = async (name, action) => {
    try {
      return await action();
    } catch (error) {
      skipped.push({ name, error: String(error).slice(0, 220) });
      console.warn(`[skip] ${name}: ${String(error).slice(0, 140)}`);
      return null;
    }
  };
  const shot = async (page, name, label, options = {}) => {
    // A cold Vite transform can leave the shell on its skeleton past `settle()`;
    // a screenshot of placeholders is not a review of the surface.
    await page
      .waitForFunction(
        () =>
          !document.querySelector('[aria-busy="true"]') &&
          !document.querySelector("#main-content .animate-pulse"),
        null,
        { timeout: 20_000 },
      )
      .catch(() => undefined);
    await page.waitForTimeout(350);
    await capture(page, { name, path: new URL(page.url()).pathname, fullPage: false }, label, {
      axe: options.axe ?? true,
    });
  };
  const firstDialog = (page) => page.locator('[role="dialog"], [role="alertdialog"]').first();
  const waitDialog = (page) => firstDialog(page).waitFor({ state: "visible", timeout: 8_000 });
  const escapeAll = async (page) => {
    for (let index = 0; index < 3; index += 1) {
      await page.keyboard.press("Escape").catch(() => undefined);
      await page.waitForTimeout(200);
    }
  };
  const openWork = async (page) => {
    const tab = page.getByRole("tab", { name: /^Contacts$/ });
    if (
      await tab
        .first()
        .isVisible()
        .catch(() => false)
    ) {
      await tab
        .first()
        .click({ timeout: 6_000 })
        .catch(() => undefined);
      await page.waitForTimeout(600);
    }
    // The Work toolbar is the surface's readiness signal: it only renders once the
    // directory shell and its filter model are mounted (cold Vite starts late).
    await page
      .locator('#main-content input[type="search"]')
      .first()
      .waitFor({ state: "visible", timeout: 25_000 })
      .catch(() => undefined);
    await page.waitForTimeout(300);
  };
  const openFirstContact = async (page) => {
    const row = page.locator("table:visible tbody tr").first();
    await row.waitFor({ state: "visible", timeout: 8_000 });
    // Click the row itself: its first <button> is the row's selection checkbox.
    await row.click({ timeout: 8_000 });
    await waitDialog(page);
  };
  const persistLocale = async (page, locale) => {
    await postJson(
      page,
      state.tenantOrigin,
      "/api/db/objects/global_settings",
      localeSettings(locale),
    );
    await page.waitForTimeout(800);
  };

  const desktop = await newContext(browser, {
    viewport: { width: 1440, height: 900 },
    storageState: tenantStoragePath,
  });
  const page = await desktop.newPage();

  await page.goto(`${state.tenantOrigin}/contacts`, { waitUntil: "domcontentloaded" });
  await settle(page);
  await openWork(page);
  await shot(page, "contacts-work-table", "1440-light-en");

  await step("contacts-work-cards", async () => {
    await page.getByRole("button", { name: "Cards view" }).first().click({ timeout: 6_000 });
    await page.waitForTimeout(700);
    await shot(page, "contacts-work-cards", "1440-light-en");
    await page.getByRole("button", { name: "Table view" }).first().click({ timeout: 6_000 });
    await page.waitForTimeout(500);
  });

  await step("contacts-filters-menu", async () => {
    await page
      .getByRole("button", { name: /^Filters$/ })
      .first()
      .click({ timeout: 6_000 });
    await page.waitForTimeout(500);
    await shot(page, "contacts-filters-menu", "1440-light-en");
    await escapeAll(page);
  });

  await step("contacts-columns-dialog", async () => {
    await page
      .getByRole("button", { name: /Columns/ })
      .first()
      .click({ timeout: 6_000 });
    await waitDialog(page);
    await shot(page, "contacts-columns-dialog", "1440-light-en");
    await escapeAll(page);
  });

  await step("contacts-trash", async () => {
    await page
      .getByRole("button", { name: /Show Deleted/i })
      .first()
      .click({ timeout: 6_000 });
    await page.waitForTimeout(900);
    await shot(page, "contacts-trash", "1440-light-en");
  });

  await step("contacts-bulk-bar", async () => {
    await page.goto(`${state.tenantOrigin}/contacts`, { waitUntil: "domcontentloaded" });
    await settle(page);
    await openWork(page);
    const selectAll = page
      .getByRole("checkbox", { name: /Select All/i })
      .or(page.getByRole("button", { name: /Select All/i }))
      .first();
    await selectAll.click({ timeout: 8_000 });
    await page.waitForTimeout(500);
    await shot(page, "contacts-bulk-bar", "1440-light-en");
    await escapeAll(page);
  });

  await step("contacts-detail-drawer", async () => {
    await page.goto(`${state.tenantOrigin}/contacts`, { waitUntil: "domcontentloaded" });
    await settle(page);
    await openWork(page);
    await openFirstContact(page);
    await shot(page, "contacts-detail-overview", "1440-light-en");
    const tabs = page.locator('[role="dialog"] [role="tab"]');
    const tabCount = await tabs.count();
    for (let index = 0; index < tabCount; index += 1) {
      const tab = tabs.nth(index);
      const label = ((await tab.textContent()) ?? "").trim().replace(/\s+/g, " ");
      if (!label) continue;
      await tab.click({ timeout: 6_000 });
      await page.waitForTimeout(350);
      await shot(page, `contacts-detail-tab-${index}`, "1440-light-en", { axe: false });
    }
    await escapeAll(page);
  });

  await step("contacts-form", async () => {
    await page
      .getByRole("button", { name: /^Add Contact$/ })
      .first()
      .click({ timeout: 8_000 });
    await waitDialog(page);
    await shot(page, "contacts-form-basic", "1440-light-en");
    const tabs = page.locator('[role="dialog"] [role="tab"]');
    const tabCount = await tabs.count();
    for (let index = 0; index < tabCount; index += 1) {
      const tab = tabs.nth(index);
      const label = ((await tab.textContent()) ?? "").trim().replace(/\s+/g, " ");
      if (!label) continue;
      await tab.click({ timeout: 6_000 });
      await page.waitForTimeout(300);
      await shot(page, `contacts-form-tab-${index}`, "1440-light-en", { axe: false });
    }
    await escapeAll(page);
  });

  await step("contacts-duplicates", async () => {
    await page
      .getByRole("button", { name: /^Duplicates$/ })
      .first()
      .click({ timeout: 8_000 });
    await page.waitForTimeout(1_200);
    await shot(page, "contacts-duplicates", "1440-light-en");
    await escapeAll(page);
  });

  await step("contacts-import-menu", async () => {
    await page
      .getByRole("button", { name: /^Import$/ })
      .first()
      .click({ timeout: 8_000 });
    await page.waitForTimeout(500);
    await shot(page, "contacts-import-menu", "1440-light-en");
  });

  await step("contacts-import-vcf", async () => {
    await page.getByRole("menuitem", { name: /vCard/i }).first().click({ timeout: 6_000 });
    await waitDialog(page);
    await shot(page, "contacts-import-vcf", "1440-light-en");
    await escapeAll(page);
  });

  await step("contacts-import-csv", async () => {
    await page
      .getByRole("button", { name: /^Import$/ })
      .first()
      .click({ timeout: 8_000 });
    await page.getByRole("menuitem", { name: /CSV/i }).first().click({ timeout: 6_000 });
    await waitDialog(page);
    await shot(page, "contacts-import-csv", "1440-light-en");
    await escapeAll(page);
  });

  await step("contacts-setup-tier", async () => {
    await page
      .getByRole("tab", { name: /^Setup$/ })
      .first()
      .click({ timeout: 6_000 });
    await page.waitForTimeout(1_000);
    await shot(page, "contacts-setup-preferences", "1440-light-en");
    const syncTab = page.getByRole("tab", { name: /^Sync/i }).first();
    if (await syncTab.isVisible().catch(() => false)) {
      await syncTab.click({ timeout: 6_000 });
      await page.waitForTimeout(1_000);
      await shot(page, "contacts-setup-sync", "1440-light-en");
    }
  });

  await step("contacts-reports-tier", async () => {
    await page
      .getByRole("tab", { name: /^Reports$/ })
      .first()
      .click({ timeout: 6_000 });
    await page.waitForTimeout(1_200);
    await shot(page, "contacts-reports", "1440-light-en");
  });

  // F2 evidence: a failed metrics query must show unknown counts + retry, not a
  // believable "0 contacts".
  await step("contacts-metrics-error", async () => {
    await page.route("**/api/contacts/metrics**", (route) =>
      route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ type: "server_error", message: "Review-injected failure" }),
      }),
    );
    await page.goto(`${state.tenantOrigin}/contacts`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1_800);
    await shot(page, "contacts-metrics-error", "1440-light-en");
    await page.unroute("**/api/contacts/metrics**");
  });

  await step("contacts-dark", async () => {
    const dark = await newContext(browser, {
      viewport: { width: 1440, height: 900 },
      theme: "dark",
      storageState: tenantStoragePath,
    });
    const darkPage = await dark.newPage();
    try {
      await darkPage.goto(`${state.tenantOrigin}/contacts`, { waitUntil: "domcontentloaded" });
      await settle(darkPage);
      await openWork(darkPage);
      await shot(darkPage, "contacts-work-dark", "1440-dark-en");
      await openFirstContact(darkPage);
      await shot(darkPage, "contacts-drawer-dark", "1440-dark-en");
      await escapeAll(darkPage);
    } finally {
      await dark.close();
    }
  });

  await step("contacts-mobile", async () => {
    const mobile = await newContext(browser, {
      viewport: { width: 375, height: 812 },
      storageState: tenantStoragePath,
    });
    const mobilePage = await mobile.newPage();
    try {
      await mobilePage.goto(`${state.tenantOrigin}/contacts`, { waitUntil: "domcontentloaded" });
      await settle(mobilePage);
      await openWork(mobilePage);
      await shot(mobilePage, "contacts-work-mobile-cards", "375-light-en");
      await mobilePage
        .getByRole("button", { name: /^Filters$/ })
        .first()
        .click({ timeout: 6_000 });
      await mobilePage.waitForTimeout(500);
      await shot(mobilePage, "contacts-filters-mobile", "375-light-en");
      await escapeAll(mobilePage);
      // Card directories open the drawer from the card's "view profile" control.
      const viewButton = mobilePage.getByRole("button", { name: /View profile/i }).first();
      if (await viewButton.isVisible().catch(() => false)) {
        await viewButton.click({ timeout: 6_000 });
        await mobilePage.waitForTimeout(800);
        await shot(mobilePage, "contacts-drawer-mobile", "375-light-en");
        await escapeAll(mobilePage);
      }
    } finally {
      await mobile.close();
    }
  });

  // RTL: language is persisted server-side (same path the Settings UI uses), so
  // the captures are real ar/ur sessions, not an attribute flip.
  await step("contacts-rtl", async () => {
    await persistLocale(page, "ar");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${state.tenantOrigin}/contacts`, { waitUntil: "domcontentloaded" });
    await settle(page);
    await page
      .waitForFunction(() => document.documentElement.lang === "ar", null, { timeout: 15_000 })
      .catch(() => undefined);
    await page.waitForTimeout(1_200);
    await openWork(page);
    await shot(page, "contacts-work-rtl-ar", "1440-light-ar");
    await openFirstContact(page);
    await shot(page, "contacts-drawer-rtl-ar", "1440-light-ar");
    await escapeAll(page);

    await persistLocale(page, "ur");
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`${state.tenantOrigin}/contacts`, { waitUntil: "domcontentloaded" });
    await settle(page);
    await page.waitForTimeout(1_500);
    await openWork(page);
    await shot(page, "contacts-work-rtl-ur", "375-light-ur");
  });

  await step("contacts-reset-locale", async () => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await persistLocale(page, "en");
  });

  // Tablet / compact desktop: the directory must stay usable between 768 and 1024.
  for (const vp of [
    { label: "1024", width: 1024, height: 768 },
    { label: "768", width: 768, height: 1024 },
  ]) {
    await step(`contacts-viewport-${vp.label}`, async () => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto(`${state.tenantOrigin}/contacts`, { waitUntil: "domcontentloaded" });
      await settle(page);
      await openWork(page);
      await shot(page, `contacts-work-${vp.label}`, `${vp.label}-light-en`);
    });
  }

  await desktop.close();

  record({
    name: "contacts-review-captures",
    label: "contacts",
    type: "summary",
    skipped,
  });
  console.log(
    `[contacts] ${skipped.length === 0 ? "all steps captured" : `${skipped.length} step(s) skipped`}`,
  );
}

async function captureStates(browser, state) {
  const desktop = await newContext(browser, {
    viewport: { width: 1440, height: 900 },
    storageState: tenantStoragePath,
  });
  const page = await desktop.newPage();
  const shot = async (name, label, options = {}) => {
    await page.waitForTimeout(500);
    await capture(page, { name, path: new URL(page.url()).pathname, fullPage: false }, label, {
      axe: options.axe ?? true,
    });
  };
  const closeOverlay = async () => {
    await page.keyboard.press("Escape").catch(() => undefined);
    await page.waitForTimeout(400);
  };

  await page.goto(`${state.tenantOrigin}/contacts`, { waitUntil: "domcontentloaded" });
  await settle(page);
  await page
    .getByRole("tab", { name: "Contacts", exact: true })
    .click()
    .catch(() => undefined);
  await page.waitForTimeout(800);
  await page.getByRole("button", { name: "Amina Bukhari", exact: true }).click();
  await page.locator('[role="dialog"]').first().waitFor({ state: "visible", timeout: 8_000 });
  await shot("contacts-detail-drawer", "1440-light-en");
  await closeOverlay();

  await page
    .getByRole("button", { name: /Columns/ })
    .first()
    .click();
  await page.locator('[role="dialog"]').first().waitFor({ state: "visible", timeout: 8_000 });
  await shot("contacts-columns-dialog", "1440-light-en");
  await closeOverlay();

  await page.getByRole("tab", { name: /Reports/i }).click();
  await page.waitForTimeout(1_200);
  await shot("contacts-reports-tier", "1440-light-en", { axe: false });
  await page.getByRole("tab", { name: /Setup/i }).click();
  await page.waitForTimeout(1_200);
  await shot("contacts-setup-tier", "1440-light-en", { axe: false });

  await page.goto(`${state.tenantOrigin}/contacts`, { waitUntil: "domcontentloaded" });
  await settle(page);
  await page
    .getByRole("tab", { name: "Contacts", exact: true })
    .click()
    .catch(() => undefined);
  await page.waitForTimeout(800);
  await page
    .getByRole("button", { name: /Show Deleted|Deleted/i })
    .first()
    .click();
  await page.waitForTimeout(1_200);
  await shot("contacts-trash-empty", "1440-light-en");

  await page.goto(`${state.tenantOrigin}/students`, { waitUntil: "domcontentloaded" });
  await settle(page);
  await page
    .getByRole("tab", { name: "Students", exact: true })
    .click()
    .catch(() => undefined);
  await page.waitForTimeout(800);
  await page
    .getByRole("button", { name: /Enroll Student|Add Student|Register student/i })
    .first()
    .click();
  await page.locator('[role="dialog"]').first().waitFor({ state: "visible", timeout: 8_000 });
  await shot("students-create-modal", "1440-light-en");
  await closeOverlay();

  await page.keyboard.press("Meta+k");
  await page.waitForTimeout(900);
  await shot("command-palette", "1440-light-en");
  await closeOverlay();

  await page
    .getByRole("button", { name: /Notifications/i })
    .first()
    .click()
    .catch(() => undefined);
  await page.waitForTimeout(900);
  await shot("notifications-popover", "1440-light-en");
  await closeOverlay();

  await page.evaluate(() => window.dispatchEvent(new Event("offline")));
  await page.waitForTimeout(1_000);
  await shot("offline-indicator", "1440-light-en", { axe: false });

  await desktop.close();

  const mobile = await newContext(browser, {
    viewport: { width: 375, height: 812 },
    storageState: tenantStoragePath,
  });
  const mobilePage = await mobile.newPage();
  const mobileShot = async (name) => {
    await mobilePage.waitForTimeout(500);
    await capture(
      mobilePage,
      { name, path: new URL(mobilePage.url()).pathname, fullPage: false },
      "375-light-en",
      { axe: true },
    );
  };
  await mobilePage.goto(`${state.tenantOrigin}/`, { waitUntil: "domcontentloaded" });
  await settle(mobilePage);
  await mobilePage
    .getByRole("button", { name: /open menu|navigation menu|menu/i })
    .first()
    .click();
  await mobilePage.waitForTimeout(800);
  await mobileShot("mobile-sidebar");
  await mobilePage.keyboard.press("Escape");

  await mobilePage.goto(`${state.tenantOrigin}/contacts`, { waitUntil: "domcontentloaded" });
  await settle(mobilePage);
  await mobilePage
    .getByRole("button", { name: "Amina Bukhari", exact: true })
    .click()
    .catch(() => undefined);
  await mobilePage.waitForTimeout(1_000);
  await mobileShot("contacts-detail-drawer");
  await mobile.close();

  const platform = await newContext(browser, {
    viewport: { width: 1440, height: 900 },
    storageState: platformStoragePath,
  });
  const platformPage = await platform.newPage();
  await platformPage.goto(`${PLATFORM_BASE_URL}/platform/dashboard`, {
    waitUntil: "domcontentloaded",
  });
  await settle(platformPage, { main: false });
  // The onboarding CTA is permission/environment dependent; do not fail the whole
  // state corpus when this optional surface is unavailable.
  const createMadrasa = platformPage.getByRole("button", { name: /Create New Madrasa/i }).first();
  const canCaptureCreate = await createMadrasa
    .waitFor({ state: "visible", timeout: 8_000 })
    .then(() => true)
    .catch(() => false);
  if (canCaptureCreate) {
    await createMadrasa.click();
    await platformPage
      .locator('[role="dialog"]')
      .first()
      .waitFor({ state: "visible", timeout: 8_000 });
    await platformPage.waitForTimeout(700);
    await capture(
      platformPage,
      { name: "platform-create-dialog", path: "/platform/dashboard", fullPage: false },
      "1440-light-en",
      { axe: true },
    );
  } else {
    console.warn("[states] platform create CTA not available — skipped");
  }
  await platform.close();
}

async function readJson(page, targetPath) {
  return page.evaluate(async (target) => {
    const res = await fetch(target, { credentials: "include" });
    return { status: res.status, body: res.ok ? await res.json() : null };
  }, targetPath);
}

/**
 * The five-module review needs a populated Tasks directory. There is no task seed
 * script, so create a deterministic set through the real API after the faculty seed.
 * Idempotent per review tenant: skip when the list already has rows.
 */
async function seedReviewTasks(page, state) {
  if (!page.url().startsWith(state.tenantOrigin)) {
    await page.goto(`${state.tenantOrigin}/site.webmanifest`).catch(() => undefined);
  }
  const existing = await readJson(page, "/api/tasks?limit=1");
  if (existing.status !== 200) {
    throw new Error(`Task list preflight failed: ${existing.status}`);
  }
  const existingTotal = existing.body?.total ?? 0;
  const target = 60;
  if (existingTotal >= target) {
    console.log(`[tasks] already populated (${existingTotal}); skipping seed`);
    return;
  }

  const faculty = await readJson(page, "/api/faculty?limit=100");
  const facultyIds = (faculty.body?.faculty ?? [])
    .map((member) => String(member.id))
    .filter(Boolean)
    .slice(0, 6);
  const titles = [
    "Follow up on new admissions",
    "Review Hifz attendance for this week",
    "Prepare the monthly fee reminder",
    "Update faculty workload records",
    "Organise the parent-teacher meeting",
    "Verify contact details for new students",
    "Review the exam grading rubric",
    "Schedule the Quran competition rehearsal",
    "Audit library book returns",
    "Draft the Ramadan timetable",
  ];
  const statuses = ["todo", "in_progress", "in_review", "blocked", "completed", "cancelled"];
  const priorities = ["low", "medium", "high", "urgent"];
  const now = Date.now();
  let created = 0;

  for (let index = existingTotal; index < target; index += 1) {
    const base = {
      title: `${titles[index % titles.length]} ${String(index + 1).padStart(2, "0")}`,
      description: "Seeded for the rendered UI/UX review.",
      status: statuses[index % statuses.length],
      priority: priorities[index % priorities.length],
      startDate: new Date(now - (index % 9) * 86_400_000).toISOString().slice(0, 10),
      dueAt: new Date(now + ((index % 14) - 5) * 86_400_000 + 9 * 3_600_000).toISOString(),
    };
    const bodies =
      facultyIds.length > 0 && index % 2 === 0
        ? [{ ...base, assignees: [{ facultyId: facultyIds[index % facultyIds.length] }] }, base]
        : [base];
    let lastError;
    for (const body of bodies) {
      try {
        await postJson(page, state.tenantOrigin, "/api/tasks", body);
        created += 1;
        lastError = undefined;
        break;
      } catch (error) {
        lastError = error;
      }
    }
    if (lastError) console.warn(`[tasks] seed ${index + 1} failed: ${lastError.message}`);
  }

  let archived = [];
  if (existingTotal === 0) {
    const list = await readJson(page, "/api/tasks?limit=100");
    archived = (list.body?.tasks ?? []).slice(-2);
    for (const task of archived) {
      await postJson(page, state.tenantOrigin, `/api/tasks/${task.id}`, undefined, "DELETE").catch(
        (error) => console.warn(`[tasks] archive failed: ${error.message}`),
      );
    }
  }
  console.log(`[tasks] seeded ${created}, archived ${archived.length}`);
}

async function persistReviewLocale(page, state, locale) {
  try {
    await postJson(
      page,
      state.tenantOrigin,
      "/api/db/objects/global_settings",
      localeSettings(locale),
    );
  } catch (error) {
    if (!String(error).includes("401")) throw error;
    await loginTenantPage(page, state);
    await postJson(
      page,
      state.tenantOrigin,
      "/api/db/objects/global_settings",
      localeSettings(locale),
    );
  }
}

async function captureFiveModules(browser, state) {
  if (!existsSync(tenantStoragePath)) await prepareSessions(browser, state);

  const seedContext = await newContext(browser, {
    viewport: { width: 1440, height: 900 },
    storageState: tenantStoragePath,
  });
  const seedPage = await seedContext.newPage();
  await loginTenantPage(seedPage, state);
  await settle(seedPage);
  await seedReviewTasks(seedPage, state);
  await seedContext.storageState({ path: tenantStoragePath });
  await seedContext.close();

  for (const ctx of FIVE_MODULE_CONTEXTS) {
    const context = await newContext(browser, {
      viewport: ctx.viewport,
      theme: ctx.theme,
      storageState: tenantStoragePath,
      locale: "en",
    });
    const page = await context.newPage();
    for (const module of FIVE_MODULE_WORK) {
      if (ctx.modules && !ctx.modules.includes(module.name)) continue;
      await page.goto(`${state.tenantOrigin}${module.path}`, { waitUntil: "domcontentloaded" });
      await settle(page);
      await capture(page, module, `${ctx.label}-en`, { axe: true });
    }
    await context.close();
  }
}

async function captureFiveModuleLocales(browser, state) {
  const context = await newContext(browser, {
    viewport: FIVE_MODULE_LOCALES[0].viewport,
    theme: "light",
    storageState: tenantStoragePath,
  });
  const page = await context.newPage();
  await loginTenantPage(page, state);
  await settle(page);

  for (const item of FIVE_MODULE_LOCALES) {
    await page.setViewportSize(item.viewport);
    await persistReviewLocale(page, state, item.locale);
    for (const module of FIVE_MODULE_WORK) {
      await page.goto(`${state.tenantOrigin}${module.path}`, { waitUntil: "domcontentloaded" });
      await settle(page);
      await page
        .waitForFunction((expected) => document.documentElement.lang === expected, item.locale, {
          timeout: 12_000,
        })
        .catch(() => undefined);
      await page
        .waitForFunction(
          (label) => document.body.innerText.includes(label),
          { ar: "لوحة التحكم", ur: "ڈیش بورڈ", fa: "داشبورد" }[item.locale],
          { timeout: 20_000 },
        )
        .catch(() => undefined);
      await capture(page, module, `${item.label}-${item.locale}`, { axe: false });
    }
  }

  await persistReviewLocale(page, state, "en").catch(() => undefined);
  await context.close();
}

async function captureFiveModuleStates(browser, state) {
  const skipped = [];
  const probes = {};
  const label = "1440-light-en";
  const context = await newContext(browser, {
    viewport: { width: 1440, height: 900 },
    theme: "light",
    storageState: tenantStoragePath,
    locale: "en",
  });
  const page = await context.newPage();
  console.log("[states] opening session");
  await page.goto(`${state.tenantOrigin}/`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1_500);
  if (
    await page
      .locator('input[name="email"]')
      .isVisible({ timeout: 5_000 })
      .catch(() => false)
  ) {
    await loginTenantPage(page, state);
  }
  await settle(page);
  console.log("[states] session ready; seeding tasks");
  await seedReviewTasks(page, state);
  console.log("[states] seed done");
  await settle(page);

  const shot = (name, options = {}) =>
    capture(page, { name, path: new URL(page.url()).pathname, fullPage: false }, label, {
      axe: true,
      ...options,
    });
  const go = async (targetPath) => {
    await page.goto(`${state.tenantOrigin}${targetPath}`, { waitUntil: "domcontentloaded" });
    await settle(page);
  };
  const click = (locator, timeout = 6_000) => locator.first().click({ timeout });
  const firstDialog = () => page.locator('[role="dialog"], [role="alertdialog"]').first();
  const waitDialog = () => firstDialog().waitFor({ state: "visible", timeout: 8_000 });
  const escapeAll = async () => {
    for (let index = 0; index < 3; index += 1) {
      await page.keyboard.press("Escape").catch(() => undefined);
      await page.waitForTimeout(250);
    }
  };
  /** Persisted tier state survives reloads; every Work-only step must reset it. */
  const openWork = async (label) => {
    const tab = page.getByRole("tab", { name: new RegExp(`^${label}$`) });
    if (
      await tab
        .first()
        .isVisible()
        .catch(() => false)
    ) {
      await tab
        .first()
        .click({ timeout: 6_000 })
        .catch(() => undefined);
      await page.waitForTimeout(700);
    }
  };
  const step = async (name, action) => {
    try {
      await action();
      return true;
    } catch (error) {
      skipped.push({ name, error: String(error).slice(0, 220) });
      console.warn(`[skip] ${name}: ${String(error).slice(0, 140)}`);
      return false;
    }
  };
  const dialogFocus = () =>
    page.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"], [role="alertdialog"]');
      return {
        activeTag: document.activeElement?.tagName ?? null,
        insideDialog: dialog ? dialog.contains(document.activeElement) : null,
      };
    });

  // Dashboard
  await go("/");
  await step("dashboard-customize", async () => {
    await click(page.getByRole("button", { name: /^Customize$/ }));
    await page.waitForTimeout(600);
    await shot("dashboard-customize");
  });
  await step("dashboard-widget-builder", async () => {
    const add = page.getByRole("button", { name: /Add (Card|Widget)|New Widget/i });
    await click(add);
    await page.waitForTimeout(600);
    await shot("dashboard-widget-builder");
    await escapeAll();
  });
  await step("dashboard-insights", async () => {
    await go("/");
    await click(page.getByRole("button", { name: /Show insights/i }));
    await page.waitForTimeout(600);
    await shot("dashboard-insights");
  });
  await step("dashboard-print", async () => {
    await go("/");
    await page.emulateMedia({ media: "print" });
    await page.waitForTimeout(500);
    await page.screenshot({
      path: path.join(screensDir, `dashboard-print-${label}.png`),
      fullPage: true,
    });
    await page.emulateMedia({ media: "screen" });
  });
  await step("dashboard-error", async () => {
    await page.route("**/api/dashboard/summary**", (route) =>
      route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ type: "server_error", message: "Review-injected failure" }),
      }),
    );
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1_500);
    await shot("dashboard-error");
    await page.unroute("**/api/dashboard/summary**");
  });

  // Contacts
  await go("/contacts");
  await openWork("Contacts");
  await step("contacts-filters", async () => {
    await click(page.getByRole("button", { name: /^Filters$/ }));
    await page.waitForTimeout(400);
    await shot("contacts-filters");
    await escapeAll();
  });
  await step("contacts-bulk-bar", async () => {
    const selectAll = page
      .getByRole("checkbox", { name: /Select All/i })
      .or(page.getByRole("button", { name: /Select All/i }))
      .first();
    await selectAll.click({ timeout: 8_000 });
    await page.waitForTimeout(500);
    await shot("contacts-bulk-bar");
  });
  await step("contacts-drawer", async () => {
    await click(page.getByRole("button", { name: "Abdullah Al-Mansoor", exact: true }));
    await waitDialog();
    await shot("contacts-drawer");
    probes.contactsDrawerFocus = await dialogFocus();
    await escapeAll();
    probes.contactsDrawerFocusReturn = await page.evaluate(() => ({
      activeTag: document.activeElement?.tagName ?? null,
      activeLabel: document.activeElement?.getAttribute("aria-label") ?? null,
    }));
  });
  await step("contacts-form", async () => {
    await click(page.getByRole("button", { name: "Contact", exact: true }));
    await waitDialog();
    await shot("contacts-form");
    await escapeAll();
  });
  await step("contacts-import", async () => {
    await click(page.getByRole("button", { name: /^Import$/ }));
    await page.waitForTimeout(600);
    await shot("contacts-import");
    await escapeAll();
  });
  await step("contacts-duplicates", async () => {
    await click(page.getByRole("button", { name: /^Duplicates$/ }));
    await page.waitForTimeout(1_200);
    await shot("contacts-duplicates");
    await escapeAll();
  });
  await step("contacts-reports", async () => {
    await click(page.getByRole("tab", { name: /^Reports$/ }));
    await page.waitForTimeout(1_200);
    await shot("contacts-reports");
  });
  await step("contacts-setup", async () => {
    await click(page.getByRole("tab", { name: /^Setup$/ }));
    await page.waitForTimeout(1_200);
    await shot("contacts-setup");
  });
  await step("contacts-trash", async () => {
    await go("/contacts");
    await openWork("Contacts");
    await click(page.getByRole("button", { name: /Show Deleted/i }));
    await page.waitForTimeout(1_000);
    await shot("contacts-trash");
  });
  await step("contacts-empty", async () => {
    await go("/contacts");
    await openWork("Contacts");
    const search = page
      .locator('#main-content input[type="search"], #main-content input[placeholder*="earch"]')
      .first();
    await search.fill("zzzz-no-match");
    await page.waitForTimeout(900);
    await shot("contacts-empty");
  });

  // Students
  await go("/students");
  await openWork("Students");
  await step("students-bulk-bar", async () => {
    await click(page.getByRole("button", { name: /Select All/i }));
    await page.waitForTimeout(400);
    await shot("students-bulk-bar");
  });
  await step("students-drawer", async () => {
    await click(page.getByRole("button", { name: "Rabia Basri", exact: true }));
    await waitDialog();
    await shot("students-drawer");
    probes.studentsDrawerFocus = await dialogFocus();
    await escapeAll();
  });
  await step("students-form", async () => {
    await click(page.getByRole("button", { name: "Enroll Student", exact: true }));
    await waitDialog();
    await shot("students-form");
    await escapeAll();
  });
  await step("students-setup", async () => {
    await click(page.getByRole("tab", { name: /^Setup$/ }));
    await page.waitForTimeout(1_200);
    await shot("students-setup");
    const templateTab = page.getByRole("tab", { name: /Card Template|ID Card/i });
    if (
      await templateTab
        .first()
        .isVisible()
        .catch(() => false)
    ) {
      await click(templateTab);
      await page.waitForTimeout(1_500);
      await shot("students-card-template");
    }
  });
  await step("students-reports", async () => {
    await click(page.getByRole("tab", { name: /^Reports$/ }));
    await page.waitForTimeout(1_200);
    await shot("students-reports");
  });
  await step("students-import", async () => {
    await go("/students");
    await openWork("Students");
    await click(page.getByRole("button", { name: /^Import$/ }));
    await waitDialog();
    await shot("students-import");
    await escapeAll();
  });

  // Faculty
  await go("/faculty");
  await openWork("Faculties");
  await step("faculty-departments", async () => {
    await click(page.getByRole("tab", { name: /^Departments$/ }));
    await page.waitForTimeout(1_000);
    await shot("faculty-departments");
  });
  await step("faculty-designations", async () => {
    await click(page.getByRole("tab", { name: /^Designations$/ }));
    await page.waitForTimeout(1_000);
    await shot("faculty-designations");
  });
  await step("faculty-reports", async () => {
    await click(page.getByRole("tab", { name: /^Reports$/ }));
    await page.waitForTimeout(1_200);
    await shot("faculty-reports");
  });
  await step("faculty-setup", async () => {
    await click(page.getByRole("tab", { name: /^Setup$/ }));
    await page.waitForTimeout(1_000);
    await shot("faculty-setup");
  });
  await step("faculty-drawer", async () => {
    await click(page.getByRole("tab", { name: /^Faculties$/ }));
    await page.waitForTimeout(600);
    await click(page.getByRole("button", { name: "Abdullah Al-Mansoor", exact: true }));
    await waitDialog();
    await shot("faculty-drawer");
    const leave = page.getByRole("button", { name: /Manage Leave|Leave & Substitute/i });
    if (
      await leave
        .first()
        .isVisible()
        .catch(() => false)
    ) {
      await click(leave);
      await page.waitForTimeout(500);
      await shot("faculty-leave-modal");
    }
    await escapeAll();
  });
  await step("faculty-form", async () => {
    await go("/faculty");
    await openWork("Faculties");
    await click(page.getByRole("button", { name: "Faculty", exact: true }));
    await waitDialog();
    await shot("faculty-form");
    await escapeAll();
  });
  await step("faculty-designation-modal", async () => {
    await click(page.getByRole("button", { name: "Designation", exact: true }));
    await waitDialog();
    await shot("faculty-designation-modal");
    await escapeAll();
  });
  await step("faculty-all-gender-probe", async () => {
    await go("/faculty");
    await openWork("Faculties");
    const rows = () => page.locator("#main-content tbody tr").count();
    await click(page.getByRole("button", { name: /^Filters$/ }));
    await click(page.getByRole("menuitemradio", { name: /^Male$/ }));
    await page.waitForTimeout(1_000);
    const maleRows = await rows();
    await click(page.getByRole("button", { name: /^Filters$/ }));
    await click(page.getByRole("menuitemradio", { name: /^All genders$/ }));
    await page.waitForTimeout(1_200);
    const allRows = await rows();
    probes.facultyAllGenderFilter = { maleRows, allRows };
    await shot("faculty-all-gender-filter");
  });

  // Tasks
  await go("/tasks");
  await openWork("Tasks");
  await step("tasks-status-menu", async () => {
    const before = await page.locator('[role="dialog"]').count();
    await click(page.getByRole("button", { name: /Change Status/i }));
    await page.waitForTimeout(600);
    const after = await page.locator('[role="dialog"]').count();
    probes.tasksStatusMenu = { dialogsBefore: before, dialogsAfter: after };
    await shot("tasks-status-menu");
    await escapeAll();
  });
  await step("tasks-drawer", async () => {
    await page.locator("#main-content tbody tr").first().click();
    await waitDialog();
    await shot("tasks-drawer");
    await escapeAll();
  });
  await step("tasks-form-discard", async () => {
    await click(page.getByRole("button", { name: /^Create Task$/ }));
    await waitDialog();
    await shot("tasks-form");
    await page.locator('[role="dialog"] input[name="title"]').first().fill("Draft review task");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(700);
    probes.tasksDirtyCloseConfirm = await page
      .locator('[role="alertdialog"]')
      .first()
      .isVisible()
      .catch(() => false);
    await shot("tasks-form-discard");
    await escapeAll();
  });
  await step("tasks-import", async () => {
    await click(page.getByRole("button", { name: /^Import$/ }));
    await waitDialog();
    await shot("tasks-import");
    await escapeAll();
  });
  await step("tasks-reports", async () => {
    await click(page.getByRole("tab", { name: /^Reports$/ }));
    await page.waitForTimeout(1_200);
    await shot("tasks-reports");
  });
  await step("tasks-reports-error", async () => {
    await page.route("**/api/tasks/metrics**", (route) =>
      route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ type: "server_error", message: "Review-injected failure" }),
      }),
    );
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1_200);
    await click(page.getByRole("tab", { name: /^Reports$/ }));
    await page.waitForTimeout(1_500);
    await shot("tasks-reports-error");
    await page.unroute("**/api/tasks/metrics**");
  });
  await step("tasks-setup", async () => {
    await go("/tasks");
    await click(page.getByRole("tab", { name: /^Setup$/ }));
    await page.waitForTimeout(1_000);
    await shot("tasks-setup");
  });
  await step("tasks-pagination", async () => {
    await go("/tasks");
    await openWork("Tasks");
    const next = page.getByRole("button", { name: /^Next$/ });
    if (await next.isEnabled().catch(() => false)) {
      await click(next);
      await page.waitForTimeout(1_000);
      await shot("tasks-page-2");
    }
  });
  await step("tasks-trash", async () => {
    await go("/tasks");
    await openWork("Tasks");
    await click(page.getByRole("button", { name: /Show Archived/i }));
    await page.waitForTimeout(1_000);
    await shot("tasks-trash");
  });
  await step("tasks-empty", async () => {
    await go("/tasks");
    await openWork("Tasks");
    const search = page
      .locator('#main-content input[type="search"], #main-content input[placeholder*="earch"]')
      .first();
    await search.fill("zzzz-no-match");
    await page.waitForTimeout(900);
    await shot("tasks-empty");
  });

  await context.close();

  // Mobile card/drawer states
  const mobile = await newContext(browser, {
    viewport: { width: 375, height: 812 },
    theme: "light",
    storageState: tenantStoragePath,
    locale: "en",
  });
  const mobilePage = await mobile.newPage();
  await loginTenantPage(mobilePage, state);
  await settle(mobilePage);
  const mobileShot = async (name) => {
    await mobilePage.waitForTimeout(400);
    await capture(
      mobilePage,
      { name, path: new URL(mobilePage.url()).pathname, fullPage: false },
      "375-light-en",
      { axe: true },
    );
  };
  await step("mobile-contacts-cards", async () => {
    await mobilePage.goto(`${state.tenantOrigin}/contacts`, { waitUntil: "domcontentloaded" });
    await settle(mobilePage);
    await mobilePage.getByRole("button", { name: /Cards view/i }).click();
    await mobilePage.waitForTimeout(600);
    await mobileShot("contacts-cards");
    await mobilePage.getByRole("button", { name: "Abdullah Al-Mansoor", exact: true }).click();
    await mobilePage.waitForTimeout(800);
    await mobileShot("contacts-drawer-mobile");
    await mobilePage.keyboard.press("Escape");
  });
  await step("mobile-students-cards", async () => {
    await mobilePage.goto(`${state.tenantOrigin}/students`, { waitUntil: "domcontentloaded" });
    await settle(mobilePage);
    await mobilePage.getByRole("button", { name: /Cards view/i }).click();
    await mobilePage.waitForTimeout(600);
    await mobileShot("students-cards");
  });
  await step("mobile-tasks-cards", async () => {
    await mobilePage.goto(`${state.tenantOrigin}/tasks`, { waitUntil: "domcontentloaded" });
    await settle(mobilePage);
    await mobilePage.getByRole("button", { name: /Cards view/i }).click();
    await mobilePage.waitForTimeout(600);
    await mobileShot("tasks-cards");
  });
  await mobile.close();

  writeFileSync(
    path.join(outDir, "module-state-probes.json"),
    `${JSON.stringify({ probes, skipped }, null, 2)}\n`,
    "utf8",
  );
  console.log(`[states] probes=${JSON.stringify(probes)} skipped=${skipped.length}`);
}

async function runCapture(mode) {
  assertLocal();
  ensureDirs();
  const state = loadState();
  const browser = await chromium.launch();
  try {
    if (mode === "--session") {
      await prepareSessions(browser, state);
      return;
    }
    if (mode === "--capture-core") {
      await captureEntry(browser, state);
      await captureCore(browser, state, "en");
      await captureLocales(browser, state);
      return;
    }
    if (mode === "--capture-locales") {
      await captureLocales(browser, state);
      return;
    }
    if (mode === "--capture-breadth") {
      await captureBreadth(browser, state);
      await capturePlatform(browser, state);
      return;
    }
    if (mode === "--capture-states") {
      await captureStates(browser, state);
      return;
    }
    if (mode === "--capture-contacts") {
      await captureContacts(browser, state);
      return;
    }
    if (mode === "--capture-five-modules") {
      await captureFiveModules(browser, state);
      return;
    }
    if (mode === "--capture-five-module-locales") {
      await captureFiveModuleLocales(browser, state);
      return;
    }
    if (mode === "--capture-five-module-states") {
      await captureFiveModuleStates(browser, state);
      return;
    }
    throw new Error(`Unknown capture mode: ${mode}`);
  } finally {
    await browser.close();
  }
}

/**
 * Post-fix verification mode: re-measures the invariants the resolution claims,
 * so evidence is reproducible without re-running the full capture corpus.
 * Exits non-zero when any invariant regresses.
 */
async function verify(browser, state) {
  const checks = [];
  const record = (name, ok, detail) => {
    checks.push({ name, ok, detail });
    console.log(
      `${ok ? "✓" : "✗"} ${name}: ${typeof detail === "string" ? detail : JSON.stringify(detail)}`,
    );
  };

  // A fresh context: the corpus storage state can hold expired cookies, and a
  // half-authenticated session used to make every measurement below vacuous.
  const context = await newContext(browser, {
    viewport: { width: 375, height: 812 },
    locale: "en",
  });
  const page = await context.newPage();

  await loginTenantPage(page, state);
  await settle(page);

  // 1. Quick-filter presets fit their labels; the tray is the scroller.
  await page.goto(`${state.tenantOrigin}/students`, { waitUntil: "domcontentloaded" });
  await settle(page);
  const chips = await page.evaluate(() => {
    const groups = [...document.querySelectorAll("[role=group]")].filter(
      (group) => group.querySelectorAll("button[aria-pressed]").length >= 2,
    );
    return groups.map((group) => ({
      overflowX: getComputedStyle(group).overflowX,
      items: [...group.querySelectorAll("button[aria-pressed]")].map((button) => ({
        label: (button.textContent ?? "").trim().slice(0, 20),
        clientWidth: button.clientWidth,
        scrollWidth: button.scrollWidth,
      })),
    }));
  });
  const squeezed = chips.flatMap((group) =>
    group.items.filter((item) => item.scrollWidth > item.clientWidth + 1),
  );
  record(
    "quick-filter labels fit",
    squeezed.length === 0,
    squeezed.length === 0 ? "all presets fit" : squeezed,
  );

  // 1b. The metadata block is the density regression itself (407px -> ~250px at
  // 375). The 2-up layout is asserted by the later "mobile card metadata 2-up"
  // check, which also guards horizontal overflow.
  const metaDensity = await page.evaluate(() => {
    const grids = [...document.querySelectorAll("[data-card-meta-grid]")].filter(
      (grid) => grid.offsetParent !== null,
    );
    return {
      grids: grids.length,
      metaHeight: grids.length ? Math.round(grids[0].getBoundingClientRect().height) : 0,
    };
  });
  record(
    "card metadata height budget",
    metaDensity.grids > 0 && metaDensity.metaHeight > 0 && metaDensity.metaHeight <= 280,
    `${metaDensity.metaHeight}px`,
  );

  // 2. Settings integration panel copy column is no longer a 58px sliver.
  await page.goto(`${state.tenantOrigin}/settings`, { waitUntil: "domcontentloaded" });
  await settle(page);
  const notificationsLink = page
    .locator("#main-content")
    .getByText("Notifications", { exact: true })
    .first();
  if (await notificationsLink.isVisible().catch(() => false)) {
    await notificationsLink.click().catch(() => undefined);
    await page
      .waitForFunction(
        () =>
          [...document.querySelectorAll("p")].some((p) =>
            /Connect Gmail|SMTP|Outlook/i.test(p.textContent ?? ""),
          ),
        null,
        { timeout: 10_000 },
      )
      .catch(() => undefined);
  }
  const integrationWidth = await page.evaluate(() => {
    const description = [...document.querySelectorAll("p")].find((p) =>
      /Connect Gmail|SMTP|Outlook/i.test(p.textContent ?? ""),
    );
    return description ? Math.round(description.getBoundingClientRect().width) : 0;
  });
  record("integration panel copy width", integrationWidth >= 160, `${integrationWidth}px`);

  // 3. Open mobile drawer is axe-clean (the audit path added by UX-02).
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(`${state.tenantOrigin}/`, { waitUntil: "domcontentloaded" });
  await settle(page);
  const menuButton = page.getByRole("button", { name: "Open Navigation Menu" }).first();
  if (await menuButton.isVisible().catch(() => false)) {
    await menuButton.click();
    const drawer = page.locator('[role="dialog"][aria-label="Mobile Navigation"]').first();
    const opened = await drawer
      .waitFor({ state: "visible", timeout: 5_000 })
      .then(() => true)
      .catch(() => false);
    let serious = [];
    if (opened) {
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
        .analyze();
      serious = results.violations.filter((violation) =>
        ["serious", "critical"].includes(violation.impact),
      );
    }
    record(
      "mobile drawer contrast/a11y",
      opened && serious.length === 0,
      opened ? `${serious.length} serious/critical` : "drawer did not open",
    );
    await page.keyboard.press("Escape").catch(() => undefined);
  } else {
    record("mobile drawer contrast/a11y", false, "trigger missing");
  }

  // 4. Desktop: sort targets, greeting height, collapsed insights.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${state.tenantOrigin}/students`, { waitUntil: "domcontentloaded" });
  await settle(page);
  const sortTargets = await page.evaluate(() =>
    [...document.querySelectorAll("table thead th button")].slice(0, 6).map((button) => {
      const rect = button.getBoundingClientRect();
      const after = getComputedStyle(button, "::after");
      return {
        height: Math.max(
          rect.height,
          after.content === "none" ? 0 : Number.parseFloat(after.height) || 0,
        ),
      };
    }),
  );
  const smallTargets = sortTargets.filter((target) => target.height < 44);
  record(
    "sort-header hit area ≥ 44px",
    sortTargets.length > 0 && smallTargets.length === 0,
    sortTargets.length === 0
      ? "no sort headers rendered"
      : smallTargets.length
        ? smallTargets
        : `${sortTargets.length} headers`,
  );

  await page.goto(`${state.tenantOrigin}/`, { waitUntil: "domcontentloaded" });
  await settle(page);
  const dashboard = await page.evaluate(() => {
    const heading = document.querySelector("h1");
    const insights = [...document.querySelectorAll("button")].find((button) =>
      /Show insights|Hide insights/i.test(button.textContent ?? ""),
    );
    return {
      h1Height: heading ? Math.round(heading.getBoundingClientRect().height) : 0,
      scrollHeight: document.documentElement.scrollHeight,
      insightsExpanded: insights?.getAttribute("aria-expanded") ?? "absent",
    };
  });
  record(
    "greeting ≤ 2 lines",
    dashboard.h1Height > 0 && dashboard.h1Height <= 80,
    `${dashboard.h1Height}px`,
  );
  record("dashboard height", dashboard.scrollHeight < 3000, `${dashboard.scrollHeight}px`);
  record(
    "insights collapsed by default",
    dashboard.insightsExpanded === "false",
    dashboard.insightsExpanded,
  );

  // 5. Mobile directory cards pack metadata two-up (UX-17).
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(`${state.tenantOrigin}/students`, { waitUntil: "domcontentloaded" });
  await settle(page);
  const metaGrids = await page.evaluate(() => {
    const grids = [...document.querySelectorAll("#main-content div")].filter((element) => {
      const style = getComputedStyle(element);
      return (
        element.children.length > 1 &&
        style.display === "grid" &&
        style.borderTopWidth !== "0px" &&
        style.borderTopStyle !== "none"
      );
    });
    return {
      count: grids.length,
      columns: grids
        .slice(0, 3)
        .map((grid) => getComputedStyle(grid).gridTemplateColumns.split(" ").length),
      heights: grids.slice(0, 3).map((grid) => Math.round(grid.getBoundingClientRect().height)),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  record(
    "mobile card metadata 2-up",
    metaGrids.count > 0 &&
      metaGrids.columns.every((columns) => columns === 2) &&
      metaGrids.overflow <= 0,
    metaGrids,
  );

  // 6. Caps tracking is neutralised in a real Arabic session. A runtime `lang`
  // flip is not a valid probe: the app boots its language from server settings,
  // and Chromium does not reliably re-evaluate the `:is([lang])` invalidation
  // for an attribute mutated after first paint (measured: still tracked).
  await postJson(page, state.tenantOrigin, "/api/db/objects/global_settings", localeSettings("ar"));
  await page.goto(`${state.tenantOrigin}/students`, { waitUntil: "domcontentloaded" });
  await settle(page);
  const arabicTracking = await page.evaluate(() => {
    const element = [...document.querySelectorAll(".uppercase")].find(
      (node) => node.offsetParent !== null && /tracking-(wide|wider|widest)/.test(node.className),
    );
    return {
      lang: document.documentElement.lang,
      dir: document.documentElement.dir,
      letterSpacing: element ? getComputedStyle(element).letterSpacing : null,
    };
  });
  record(
    "RTL caps tracking neutralised",
    arabicTracking.lang === "ar" && arabicTracking.letterSpacing === "normal",
    arabicTracking,
  );
  // Leave the review tenant in English for the next run.
  await postJson(page, state.tenantOrigin, "/api/db/objects/global_settings", localeSettings("en"));

  await context.close();
  const failed = checks.filter((check) => !check.ok);
  console.log(`\n${checks.length - failed.length}/${checks.length} verification checks passed`);
  if (failed.length > 0) process.exitCode = 1;
}

async function main() {
  const mode = process.argv[2];
  if (mode === "--provision") {
    await provision();
    return;
  }
  if (!existsSync(statePath) && mode !== "--help") {
    throw new Error(`No review tenant state at ${statePath}; run --provision first.`);
  }
  if (mode === "--verify") {
    assertLocal();
    ensureDirs();
    const state = loadState();
    const browser = await chromium.launch();
    try {
      await verify(browser, state);
    } finally {
      await browser.close();
    }
    return;
  }
  if (
    mode === "--session" ||
    mode === "--capture-core" ||
    mode === "--capture-locales" ||
    mode === "--capture-breadth" ||
    mode === "--capture-states" ||
    mode === "--capture-contacts" ||
    mode === "--capture-five-modules" ||
    mode === "--capture-five-module-locales" ||
    mode === "--capture-five-module-states"
  ) {
    await runCapture(mode);
    return;
  }
  if (mode === "--help" || !mode) {
    console.log(
      "Usage: --provision | --session | --capture-core | --capture-locales | --capture-breadth | --capture-states | --capture-contacts | --capture-five-modules | --capture-five-module-locales | --capture-five-module-states | --verify",
    );
    console.log(`Corpus: ${outDir} (override with UIUX_REVIEW_RUN=<date>)`);
    return;
  }
  throw new Error(`Unknown mode: ${mode}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
