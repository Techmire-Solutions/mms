import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { DateTimePicker } from "./DateTimePicker";

describe("DateTimePicker", () => {
  it("uses a local container so date and time stack inside a narrow field", () => {
    const html = renderToStaticMarkup(
      <DateTimePicker id="due-at" value="2026-12-04T10:30" onChange={vi.fn()} />,
    );
    const doc = new DOMParser().parseFromString(html, "text/html");
    const container = [...doc.querySelectorAll("div")].find(
      (element) => element.className.includes("@container") && element.children.length === 1,
    );
    const grid = container?.firstElementChild as HTMLElement | null;

    expect(container).toBeTruthy();
    expect(container?.className).not.toContain("grid-cols-1");
    expect(grid?.className).toContain("grid-cols-1");
    expect(grid?.className).toContain("@sm:grid-cols-2");
    expect(doc.querySelector('input[type="time"]')).toBeTruthy();
  });
});
