import { brotliDecompressSync, gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  compressDocument,
  createDeferredStylesheetPlugin,
  deferStylesheetLinks,
} from "./deferredStylesheet";

const page = (head: string): string =>
  `<!doctype html><html><head>${head}</head><body><div id="root"></div></body></html>`;

describe("deferStylesheetLinks", () => {
  it("makes the compiled stylesheet non-blocking and marks it for the runtime flip", () => {
    const { html, deferred } = deferStylesheetLinks(
      page('<link rel="stylesheet" crossorigin href="/assets/index-abc.css">'),
    );

    expect(deferred).toEqual(["/assets/index-abc.css"]);
    expect(html).toContain('media="print"');
    expect(html).toContain('data-mms-styles="deferred"');
    expect(html).toContain('rel="stylesheet"');
  });

  it("leaves modulepreload and icon links alone", () => {
    const { html, deferred } = deferStylesheetLinks(
      page('<link rel="modulepreload" href="/assets/a.js"><link rel="icon" href="/favicon.svg">'),
    );

    expect(deferred).toEqual([]);
    expect(html).not.toContain("media=");
  });

  it("does not duplicate an existing media attribute", () => {
    const { html } = deferStylesheetLinks(
      page('<link rel="stylesheet" media="screen" href="/assets/a.css">'),
    );

    expect(html.match(/media=/g)).toHaveLength(1);
    expect(html).toContain('media="screen"');
  });
});

describe("createDeferredStylesheetPlugin", () => {
  it("rewrites the document and re-compresses the precompressed siblings", () => {
    const source = page('<link rel="stylesheet" href="/assets/index-abc.css">');
    const { brotli, gzip } = compressDocument(source);
    const bundle = {
      "index.html": { type: "asset", fileName: "index.html", source },
      "index.html.br": { type: "asset", fileName: "index.html.br", source: brotli },
      "index.html.gz": { type: "asset", fileName: "index.html.gz", source: gzip },
    };
    const warn: string[] = [];
    const plugin = createDeferredStylesheetPlugin();

    (plugin.generateBundle as unknown as (o: unknown, b: unknown) => void).call(
      { warn: (message: string) => warn.push(message) },
      {},
      bundle,
    );

    const html = String(bundle["index.html"].source);
    expect(html).toContain('media="print"');
    expect(brotliDecompressSync(bundle["index.html.br"].source).toString("utf8")).toBe(html);
    expect(gunzipSync(bundle["index.html.gz"].source).toString("utf8")).toBe(html);
    expect(warn).toHaveLength(1);
  });
});
