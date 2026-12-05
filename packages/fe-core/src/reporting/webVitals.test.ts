import { describe, expect, it, vi } from "vitest";
import { createClsAccumulator, initWebVitalsReporter } from "./webVitals.js";

vi.mock("./clientErrorReporting.js", () => ({
  reportClientWarn: vi.fn(),
}));

describe("web vitals CLS sampling", () => {
  it("accumulates layout shifts but ignores input-triggered shifts", () => {
    const accumulator = createClsAccumulator();
    accumulator.add({ value: 0.1 });
    accumulator.add({ value: 0.4, hadRecentInput: true });
    accumulator.add({ value: 0.05 });

    expect(accumulator.value).toBeCloseTo(0.15);
  });

  it("does nothing when disabled or unsampled", () => {
    expect(initWebVitalsReporter({ enabled: false })).toBeUndefined();
    expect(
      initWebVitalsReporter({ enabled: true, sampleRate: 0.1, random: () => 0.5 }),
    ).toBeUndefined();
  });
});
