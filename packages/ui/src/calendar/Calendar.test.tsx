import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Calendar } from "./Calendar";

const MONTH = new Date(2026, 1, 1); // Feb 2026: starts on a Sunday, ends with outside days

describe("shadcn Calendar", () => {
  const html = renderToStaticMarkup(
    <Calendar mode="single" month={MONTH} disabled={{ before: new Date(2026, 1, 10) }} />,
  );
  const doc = new DOMParser().parseFromString(html, "text/html");

  it("tags the root and day buttons with shadcn slots", () => {
    expect(doc.querySelector('[data-slot="calendar"]')).not.toBeNull();
    const day = doc.querySelector<HTMLElement>('[data-slot="calendar-day-button"]');
    expect(day?.getAttribute("data-day")).toBeTruthy();
  });

  it("keeps outside-month and weekday text solid (no alpha on muted text)", () => {
    expect(html).not.toMatch(/text-muted-foreground\/\d/);
  });
});
