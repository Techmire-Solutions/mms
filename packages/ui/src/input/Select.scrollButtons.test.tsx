import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../input/Select";

/** The month list must only move when the user scrolls it, never because the pointer rests on it. */
describe("SelectContent scrollButtons", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("shows a scrollbar instead of hover-scrolling strips when turned off", () => {
    act(() =>
      root.render(
        <Select open value="1">
          <SelectTrigger aria-label="Month">
            <SelectValue />
          </SelectTrigger>
          <SelectContent scrollButtons={false}>
            <SelectItem value="1">January</SelectItem>
          </SelectContent>
        </Select>,
      ),
    );
    const viewport = document.querySelector("[data-radix-select-viewport]");
    expect(viewport?.className).toContain("[scrollbar-width:thin]!");
  });
});
