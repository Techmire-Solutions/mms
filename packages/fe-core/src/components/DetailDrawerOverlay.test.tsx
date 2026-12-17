import React, { lazy } from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { translateAppParams } from "@mms/contracts";
import { TranslationProvider, type TranslationContextValue } from "../i18n";
import { DetailDrawerOverlay } from "./DetailDrawerOverlay";

const EN_PROVIDER: TranslationContextValue = {
  language: "en",
  t: ((key: string, args?: Record<string, string | number>) =>
    translateAppParams(key as never, "en", args as never)) as TranslationContextValue["t"],
  isLoading: false,
  dir: "ltr",
  isRtl: false,
};

const roots: { root: ReturnType<typeof createRoot>; container: HTMLElement }[] = [];

async function render(element: React.ReactElement): Promise<void> {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(<TranslationProvider value={EN_PROVIDER}>{element}</TranslationProvider>);
  });
  roots.push({ root, container });
}

afterEach(async () => {
  for (const { root, container } of roots.splice(0)) {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  }
  document.body.innerHTML = "";
});

/** A lazy child that never resolves within the assertion window → fallback shows. */
function makePendingChild(): React.LazyExoticComponent<() => React.JSX.Element> {
  return lazy(() => new Promise<{ default: () => React.JSX.Element }>(() => {}));
}

describe("DetailDrawerOverlay", () => {
  it("renders the drawer loading skeleton while the lazy drawer is pending", async () => {
    const Pending = makePendingChild();
    await render(
      <DetailDrawerOverlay size="2xl">
        <Pending />
      </DetailDrawerOverlay>,
    );

    // The skeleton announces loading and renders a real dialog panel.
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    expect(document.body.textContent).not.toContain("Real drawer");
  });

  it("renders the resolved drawer once the chunk lands", async () => {
    const Resolved = lazy(() =>
      Promise.resolve({ default: () => <div data-testid="real-drawer">Real drawer</div> }),
    );
    await render(
      <DetailDrawerOverlay>
        <Resolved />
      </DetailDrawerOverlay>,
    );

    expect(document.querySelector('[data-testid="real-drawer"]')).not.toBeNull();
  });

  it("forwards size to the fallback so it matches the real drawer width", async () => {
    const Pending = makePendingChild();
    await render(
      <DetailDrawerOverlay size="3xl" side="end">
        <Pending />
      </DetailDrawerOverlay>,
    );

    const panel = document.querySelector<HTMLElement>('[role="dialog"]');
    expect(panel).not.toBeNull();
    // "3xl" => sm:max-w-3xl, matching DRAWER_SIZE_MAP.
    expect(panel?.className).toContain("sm:max-w-3xl");
  });
});
