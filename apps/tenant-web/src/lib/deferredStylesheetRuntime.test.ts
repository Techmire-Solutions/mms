import { describe, expect, it } from "vitest";
import {
  activateDeferredStylesheet,
  DEFERRED_STYLESHEET_SELECTOR,
} from "./deferredStylesheetRuntime";

function fixture(head: string): Document {
  const doc = document.implementation.createHTMLDocument("test");
  doc.head.innerHTML = head;
  return doc;
}

describe("activateDeferredStylesheet", () => {
  it("flips the deferred stylesheet to all", () => {
    const doc = fixture(
      '<link rel="stylesheet" data-mms-styles="deferred" media="print" href="/assets/a.css">',
    );
    const link = doc.querySelector(DEFERRED_STYLESHEET_SELECTOR) as HTMLLinkElement;

    expect(link.media).toBe("print");
    expect(activateDeferredStylesheet(doc)).toBe(1);
    expect(link.media).toBe("all");
  });

  it("is idempotent", () => {
    const doc = fixture('<link rel="stylesheet" data-mms-styles="deferred" media="print">');
    expect(activateDeferredStylesheet(doc)).toBe(1);
    expect(activateDeferredStylesheet(doc)).toBe(0);
  });

  it("ignores normal stylesheets, preloads and icons", () => {
    const doc = fixture(
      '<link rel="stylesheet" href="/assets/main.css">' +
        '<link rel="modulepreload" href="/assets/chunk.js">' +
        '<link rel="icon" href="/favicon.svg">',
    );

    expect(activateDeferredStylesheet(doc)).toBe(0);
    for (const link of doc.querySelectorAll("link")) {
      expect((link as HTMLLinkElement).media).toBe("");
    }
  });

  it("is a no-op without a document", () => {
    expect(activateDeferredStylesheet(undefined)).toBe(0);
  });
});
