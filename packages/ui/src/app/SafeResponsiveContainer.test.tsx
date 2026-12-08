import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Line, LineChart } from "recharts";
import { SafeResponsiveContainer } from "./SafeResponsiveContainer";
import { StatCardSparkline } from "./StatCardSparkline";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

interface ObservedEntry {
  target: Element;
  callback: ResizeObserverCallback;
}

class MockResizeObserver {
  static instances: MockResizeObserver[] = [];
  private readonly observed: ObservedEntry[] = [];
  private readonly callback: ResizeObserverCallback;

  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
    MockResizeObserver.instances.push(this);
  }

  observe(target: Element): void {
    this.observed.push({ target, callback: this.callback });
  }

  unobserve(target: Element): void {
    for (let i = this.observed.length - 1; i >= 0; i -= 1) {
      if (this.observed[i]?.target === target) {
        this.observed.splice(i, 1);
      }
    }
  }

  disconnect(): void {
    this.observed.length = 0;
  }

  static triggerAll(width: number, height: number): void {
    for (const instance of MockResizeObserver.instances) {
      for (const entry of instance.observed) {
        entry.callback(
          [
            {
              target: entry.target,
              contentRect: {
                width,
                height,
                top: 0,
                left: 0,
                bottom: height,
                right: width,
                x: 0,
                y: 0,
                toJSON: () => ({}),
              } as DOMRectReadOnly,
              borderBoxSize: [] as unknown as ReadonlyArray<ResizeObserverSize>,
              contentBoxSize: [] as unknown as ReadonlyArray<ResizeObserverSize>,
              devicePixelContentBoxSize: [] as unknown as ReadonlyArray<ResizeObserverSize>,
            },
          ],
          instance as unknown as ResizeObserver,
        );
      }
    }
  }
}

function getRechartsDimensionWarnings(warnSpy: ReturnType<typeof vi.spyOn>): unknown[][] {
  return warnSpy.mock.calls.filter((args) =>
    args.some((arg) => typeof arg === "string" && arg.includes("should be greater than 0")),
  );
}

describe("SafeResponsiveContainer & StatCardSparkline", () => {
  let container: HTMLDivElement;
  let root: Root;
  let originalResizeObserver: typeof ResizeObserver;
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    MockResizeObserver.instances = [];
    originalResizeObserver = globalThis.ResizeObserver;
    globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;
    window.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;
    warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    warnSpy.mockRestore();
    globalThis.ResizeObserver = originalResizeObserver;
    window.ResizeObserver = originalResizeObserver;
  });

  it("mounts StatCardSparkline at 0x0 and resizes to 64x32 without Recharts 0x0 warnings", async () => {
    await act(async () => {
      root.render(<StatCardSparkline data={[10, 25, 18, 30]} />);
    });

    await act(async () => {
      MockResizeObserver.triggerAll(0, 0);
    });
    expect(getRechartsDimensionWarnings(warnSpy)).toHaveLength(0);

    await act(async () => {
      MockResizeObserver.triggerAll(64, 32);
    });
    expect(getRechartsDimensionWarnings(warnSpy)).toHaveLength(0);
    expect(container.querySelector(".recharts-wrapper")).not.toBeNull();
  });

  it("defers chart mount at 0x0, renders fixed dimensions cleanly, and unmounts on collapse", async () => {
    const onResize = vi.fn();

    await act(async () => {
      root.render(
        <SafeResponsiveContainer
          width="100%"
          height={200}
          minWidth={0}
          minHeight={0}
          initialDimension={{ width: 1, height: 1 }}
          onResize={onResize}
        >
          <LineChart data={[{ v: 1 }, { v: 2 }]}>
            <Line dataKey="v" isAnimationActive={false} />
          </LineChart>
        </SafeResponsiveContainer>,
      );
    });

    await act(async () => {
      MockResizeObserver.triggerAll(0, 0);
    });
    expect(container.querySelector(".recharts-wrapper")).toBeNull();
    expect(getRechartsDimensionWarnings(warnSpy)).toHaveLength(0);

    await act(async () => {
      MockResizeObserver.triggerAll(320, 200);
    });
    expect(container.querySelector(".recharts-wrapper")).not.toBeNull();
    expect(container.querySelector(".recharts-responsive-container")).toBeNull();
    expect(onResize).toHaveBeenCalledWith(320, 200);
    expect(getRechartsDimensionWarnings(warnSpy)).toHaveLength(0);

    await act(async () => {
      MockResizeObserver.triggerAll(0, 0);
    });
    expect(container.querySelector(".recharts-wrapper")).toBeNull();
    expect(getRechartsDimensionWarnings(warnSpy)).toHaveLength(0);
  });
});
