import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DashedFileDropZone } from "./DashedFileDropZone";

const base = {
  onDraggingChange: () => {},
  onFiles: () => {},
  title: "Drop files",
  description: "PDF or images",
  inputAriaLabel: "Upload file",
};

describe("DashedFileDropZone (shadcn styling)", () => {
  it.each([
    ["compact", undefined],
    ["browse", "Browse"],
  ])("%s zone exposes its slot and drag state without faded icons", (_name, browseLabel) => {
    const idle = renderToStaticMarkup(
      <DashedFileDropZone {...base} isDragging={false} browseLabel={browseLabel} />,
    );
    const dragging = renderToStaticMarkup(
      <DashedFileDropZone {...base} isDragging browseLabel={browseLabel} />,
    );
    expect(idle).toContain('data-slot="file-drop-zone"');
    expect(idle).not.toContain("data-dragging");
    expect(dragging).toContain('data-dragging="true"');
    expect(idle).not.toMatch(/(^|\s)opacity-40(\s|")/);
    expect(idle).not.toContain("hover:scale-105");
    expect(idle).toContain("rounded-lg");
    if (browseLabel === undefined) expect(idle).toContain("whitespace-normal");
  });

  it("names the zone from its visible copy so label-content-name-mismatch cannot fire", () => {
    const html = renderToStaticMarkup(<DashedFileDropZone {...base} isDragging={false} />);

    // WCAG 2.5.3: the accessible name is `${title} ${description}` …
    expect(html).toContain('aria-label="Drop files PDF or images"');
    // … and the visible lines must concatenate with that same space. Adjacent
    // block elements have no implicit whitespace in textContent, which is what
    // axe compares against (2026-12-09 contacts review, import dialogs).
    expect(html).toContain("Drop files</p> <p");
  });
});
