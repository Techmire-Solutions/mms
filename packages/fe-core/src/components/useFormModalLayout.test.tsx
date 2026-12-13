import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { useFormModalLayout } from "./useFormModalLayout";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

type LayoutOptions = Parameters<typeof useFormModalLayout>[0];
type LayoutResult = ReturnType<typeof useFormModalLayout>;

const tabs = [
  { key: "details", label: "Details" },
  { key: "more", label: "More options" },
] as const;

let captured: LayoutResult | null = null;
let layoutOptions: LayoutOptions;

function LayoutProbe(): React.JSX.Element | null {
  captured = useFormModalLayout(layoutOptions);
  return null;
}

describe("useFormModalLayout tab progress", () => {
  let container: HTMLDivElement;
  let root: Root;

  const mount = (next: LayoutOptions): LayoutResult => {
    layoutOptions = next;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => {
      root.render(React.createElement(LayoutProbe));
    });
    return captured!;
  };

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    document.body.innerHTML = "";
    captured = null;
  });

  it("renders a tab-derived progress bar by default", () => {
    const result = mount({
      open: true,
      size: "lg",
      tall: false,
      tabs,
      activeTab: "details",
      builderMode: false,
      showBuilderToggle: false,
    });

    expect(result.resolvedHeaderExtra).toBeTruthy();
  });

  it("omits the tab progress bar when the later tabs are optional", () => {
    const result = mount({
      open: true,
      size: "lg",
      tall: false,
      tabs,
      activeTab: "details",
      builderMode: false,
      showBuilderToggle: false,
      showTabProgress: false,
    });

    expect(result.resolvedHeaderExtra).toBeUndefined();
  });

  it("still renders caller-supplied headerExtra without tab progress", () => {
    const headerExtra = React.createElement("div", { "data-testid": "lock-notice" }, "Locked");
    const result = mount({
      open: true,
      size: "lg",
      tall: false,
      tabs,
      activeTab: "details",
      builderMode: false,
      showBuilderToggle: false,
      showTabProgress: false,
      headerExtra,
    });

    expect(result.resolvedHeaderExtra).toBe(headerExtra);
  });
});
