import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./Tabs";

describe("shadcn Tabs primitive", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it("renders slotted tabs with a 44px trigger and a linked panel", async () => {
    await act(async () =>
      root.render(
        <Tabs defaultValue="a">
          <TabsList>
            <TabsTrigger value="a">Alpha</TabsTrigger>
            <TabsTrigger value="b">Beta</TabsTrigger>
          </TabsList>
          <TabsContent value="a">Panel A</TabsContent>
          <TabsContent value="b">Panel B</TabsContent>
        </Tabs>,
      ),
    );
    expect(container.querySelector('[data-slot="tabs"]')).not.toBeNull();
    expect(container.querySelector('[data-slot="tabs-list"]')?.getAttribute("role")).toBe(
      "tablist",
    );
    const trigger = container.querySelector<HTMLElement>('[data-slot="tabs-trigger"]');
    expect(trigger?.className).toContain("min-h-11");
    const panel = container.querySelector<HTMLElement>('[data-slot="tabs-content"]');
    expect(panel?.getAttribute("role")).toBe("tabpanel");
    expect(panel?.id).toBe(trigger?.getAttribute("aria-controls"));
  });
});
