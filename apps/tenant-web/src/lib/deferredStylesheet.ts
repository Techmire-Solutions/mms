import { brotliCompressSync, constants as zlibConstants, gzipSync } from "node:zlib";
import type { Plugin } from "vite";

/** The bundle slice this plugin touches (Vite's OutputBundle without rollup types). */
type BundleAsset = { type: "asset"; source: string | Uint8Array; fileName: string };
type Bundle = Record<string, BundleAsset | { type: "chunk" }>;

/**
 * Critical-CSS-first boot (ADR-026).
 *
 * The compiled stylesheet is render-blocking: the browser paints nothing until the
 * 26.5 kB br file lands, which Lighthouse bills as ~562 ms of latency — the whole
 * first paint of the boot skeleton waits on it. The skeleton already carries its own
 * inline `<style>`, so it *can* paint immediately; the external sheet is only needed
 * once React renders.
 *
 * This plugin rewrites the emitted stylesheet link to `media="print"` (fetched, but
 * not render-blocking) and marks it so `main.tsx` flips it to `all` as soon as the
 * bundle runs. Measured on a real devtools throttle: FCP 2,520 → 1,163 ms and score
 * 0.88 → 0.975 (`perf/SCORE-MODEL.md` §21). `MMS_CRITICAL_CSS=0` is the kill-switch.
 */

const STYLESHEET_LINK = /<link\b[^>]*>/gi;

export function deferStylesheetLinks(html: string): { html: string; deferred: string[] } {
  const deferred: string[] = [];
  const output = html.replace(STYLESHEET_LINK, (tag) => {
    if (!/\brel\s*=\s*["']stylesheet["']/i.test(tag)) return tag;
    const href = /\bhref\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
    if (!href) return tag;
    let next = tag;
    if (!/\bmedia\s*=/.test(next)) next = next.replace(/>$/, ' media="print">');
    next = next.replace(/>$/, ' data-mms-styles="deferred">');
    deferred.push(href);
    return next;
  });
  return { html: output, deferred };
}

export function compressDocument(html: string): { brotli: Buffer; gzip: Buffer } {
  return {
    brotli: brotliCompressSync(Buffer.from(html, "utf8"), {
      params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 11 },
    }),
    gzip: gzipSync(Buffer.from(html, "utf8"), { level: 9 }),
  };
}

export function createDeferredStylesheetPlugin(): Plugin {
  return {
    name: "mms-deferred-stylesheet",
    apply: "build",
    enforce: "post",
    generateBundle(_options: unknown, bundle: Bundle) {
      const htmlAsset = bundle["index.html"];
      if (!htmlAsset || htmlAsset.type !== "asset") return;

      const before = String(htmlAsset.source);
      const { html, deferred } = deferStylesheetLinks(before);
      if (deferred.length === 0) return;
      htmlAsset.source = html;

      // The compression plugins already priced the blocking document; rebuild those
      // two assets from the final HTML so the edge never serves a stale body.
      const htmlBr = bundle["index.html.br"];
      const htmlGz = bundle["index.html.gz"];
      if (htmlBr?.type === "asset" || htmlGz?.type === "asset") {
        const compressed = compressDocument(html);
        if (htmlBr?.type === "asset") htmlBr.source = compressed.brotli;
        if (htmlGz?.type === "asset") htmlGz.source = compressed.gzip;
      }

      this.warn(`[mms-deferred-stylesheet] non-blocking: ${deferred.join(", ")}`);
    },
  };
}
