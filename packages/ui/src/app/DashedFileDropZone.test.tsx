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
});
