import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import DateFormatSelect from "./DateFormatSelect";

describe("DateFormatSelect", () => {
  it("keeps the closed trigger to the pattern so it does not truncate", () => {
    const html = renderToStaticMarkup(
      <DateFormatSelect value="DD/MM/YYYY" onChange={vi.fn()} language="en" />,
    );
    const doc = new DOMParser().parseFromString(html, "text/html");
    const trigger = doc.querySelector('[role="combobox"]');

    expect(trigger?.textContent?.trim()).toBe("DD/MM/YYYY");
    expect(trigger?.textContent).not.toContain("·");
  });
});
