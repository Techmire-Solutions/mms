import React, { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRoot, type Root } from "react-dom/client";
import { FormErrorBanner } from "./FormErrorBanner";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

async function renderBanner(element: React.ReactElement) {
  await act(async () => {
    root.render(element);
  });
}

describe("FormErrorBanner", () => {
  it("keeps legacy string errors selectable through onSelectError", async () => {
    const onSelectError = vi.fn();
    await renderBanner(
      <FormErrorBanner errors={["name required"]} onSelectError={onSelectError} />,
    );

    const button = container.querySelector("button");
    expect(button?.textContent).toContain("name required");
    await act(async () => {
      button?.click();
    });
    expect(onSelectError).toHaveBeenCalledWith(0);
  });

  it("renders an item-level onSelect as a button", async () => {
    const onSelect = vi.fn();
    await renderBanner(<FormErrorBanner errors={[{ message: "field required", onSelect }]} />);

    const button = container.querySelector("button");
    expect(button?.textContent).toContain("field required");
    await act(async () => {
      button?.click();
    });
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it("renders items without onSelect as plain text even with a legacy callback", async () => {
    const onSelectError = vi.fn();
    await renderBanner(
      <FormErrorBanner errors={[{ message: "Server failed" }]} onSelectError={onSelectError} />,
    );

    expect(container.querySelector("button")).toBeNull();
    expect(container.querySelector("p")?.textContent).toContain("Server failed");
  });

  it("mixes selectable field errors with non-selectable server messages", async () => {
    await renderBanner(
      <FormErrorBanner
        errors={[{ message: "field required", onSelect: vi.fn() }, { message: "Server failed" }]}
      />,
    );

    expect(container.querySelectorAll("button")).toHaveLength(1);
    expect(container.textContent).toContain("field required");
    expect(container.textContent).toContain("Server failed");
  });
});
