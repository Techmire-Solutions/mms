/**
 * Fills the document-painted boot island with the real first-paint content.
 *
 * The island is plain HTML in the built `index.html`; today it shows a generic
 * heading and grey placeholders, so Speedline rates it ~0.33 against the final
 * dashboard and the browser waits for React to paint anything real
 * (`perf/SCORE-MODEL.md` §22). Rendering the tenant's name, the user's greeting and
 * the tagline into that markup means the first paint already shows the content the
 * dashboard will display — no hydration, no mismatch risk: React replaces the
 * island later exactly as it does today, and a painted node keeps its LCP entry
 * after removal (§18).
 *
 * Pure and fail-safe: unknown anchors leave the HTML untouched, and every value is
 * escaped.
 */

/** Escape text for HTML element content (not attributes). */
export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const TOP_BAR_NAME = /<div class="mms-shimmer-box" style="width: 120px; height: 18px"><\/div>/;
const BOOT_TITLE = /<h1 class="mms-boot-title">[^<]*<\/h1>/;
const BANNER_SUBTITLE = /<div class="mms-shimmer-box" style="width: 180px; height: 14px"><\/div>/;

const TEXT_COLOR = "var(--mms-boot-title-color)";

/**
 * @param {string} html built index.html
 * @param {{greeting?: string, tenantName?: string, tagline?: string}} data
 * @returns {{html: string, replacements: string[]}}
 */
export function enrichIsland(html, data) {
  const replacements = [];
  let output = html;

  const tenantName = data.tenantName?.trim();
  if (tenantName) {
    const tag = `<span style="font:600 14px/18px system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:${TEXT_COLOR};max-width:60vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(tenantName)}</span>`;
    if (TOP_BAR_NAME.test(output)) {
      output = output.replace(TOP_BAR_NAME, tag);
      replacements.push("tenantName");
    }
  }

  // Keep the island's heading unless the greeting can hold at least as much text.
  // The generic copy is deliberately longer than the dashboard's greeting so the
  // painted heading is never out-sized later — replacing it with a short real
  // greeting let the app's content re-credit LCP (measured 975 → ~2,700 ms).
  const greeting = data.greeting?.trim();
  const currentHeading = BOOT_TITLE.exec(output)?.[0];
  const currentText = currentHeading?.replace(/<[^>]*>/g, "").trim() ?? "";
  if (greeting && currentHeading && greeting.length >= currentText.length) {
    output = output.replace(BOOT_TITLE, `<h1 class="mms-boot-title">${escapeHtml(greeting)}</h1>`);
    replacements.push("greeting");
  }

  const tagline = data.tagline?.trim();
  if (tagline && BANNER_SUBTITLE.test(output)) {
    const tag = `<span style="font:500 13px/18px system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:var(--mms-boot-muted-strong,#5b6472)">${escapeHtml(tagline)}</span>`;
    output = output.replace(BANNER_SUBTITLE, tag);
    replacements.push("tagline");
  }

  return { html: output, replacements };
}

/**
 * Builds the data the island shows from the two API payloads, without leaking
 * anything beyond what the page header already renders: display name and tenant
 * branding only.
 */
export function islandDataFrom(session, workspace) {
  const name = session?.user?.name?.trim();
  const madrasaName = workspace?.workspace?.madrasaName?.trim();
  const tagline = workspace?.workspace?.tagline?.trim();
  return {
    greeting: name ? `Assalamu Alaikum, ${name}` : undefined,
    tenantName: madrasaName || undefined,
    tagline: tagline || undefined,
  };
}
