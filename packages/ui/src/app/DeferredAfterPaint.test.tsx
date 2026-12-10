import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DeferredAfterPaint } from "./DeferredAfterPaint";

declare global {
  // eslint-disable-next-line no-var
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

describe("DeferredAfterPaint", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    // Fake only the deferral timer: with the real one, `act(async …)` can yield long
    // enough (especially on a loaded CI worker) for the 0 ms deferral to fire before the
    // first assertion, which made this suite flaky. React's own scheduling keeps using
    // the real MessageChannel.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    vi.useRealTimers();
    container.remove();
    globalThis.IS_REACT_ACT_ENVIRONMENT = undefined;
  });

  const flushDeferral = async (): Promise<void> => {
    // The mount is deferred to a macrotask after the first commit (and after the
    // browser has had a chance to paint). Advancing the faked timer inside `act`
    // makes that turn explicit instead of racing the test.
    await act(async () => {
      vi.advanceTimersByTime(0);
    });
  };

  it("renders the fallback in the first commit and the children only afterwards", async () => {
    await act(async () => {
      root.render(
        <DeferredAfterPaint fallback={<p data-testid="placeholder">loading</p>}>
          <p data-testid="content">ready</p>
        </DeferredAfterPaint>,
      );
    });

    // First commit: heavy children must not be part of it, or their render work
    // lands inside the frame that paints the LCP element.
    expect(container.querySelector('[data-testid="placeholder"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="content"]')).toBeNull();

    await flushDeferral();

    expect(container.querySelector('[data-testid="content"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="placeholder"]')).toBeNull();
  });

  it("defaults the fallback to nothing so the caller can reserve its own space", async () => {
    await act(async () => {
      root.render(
        <DeferredAfterPaint>
          <p data-testid="content">ready</p>
        </DeferredAfterPaint>,
      );
    });

    expect(container.textContent).toBe("");
    expect(container.querySelector('[data-testid="content"]')).toBeNull();

    await flushDeferral();

    expect(container.querySelector('[data-testid="content"]')).not.toBeNull();
  });
});
