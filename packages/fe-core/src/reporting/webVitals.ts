/**
 * Production CLS sampling for the locale/route layout-shift investigation.
 *
 * This is deliberately dependency-free and tiny: one PerformanceObserver for
 * `layout-shift`, a sampled page-view decision, and a single Sentry warning on
 * page hide. It intentionally does not ship a metrics SDK or a new endpoint.
 *
 * @module webVitals
 */

import { reportClientWarn } from "./clientErrorReporting.js";

export interface LayoutShiftLike {
  value: number;
  hadRecentInput?: boolean;
}

export interface ClsAccumulator {
  value: number;
  add(entry: LayoutShiftLike): void;
}

/** Cumulative Layout Shift accumulator; input-triggered shifts are excluded. */
export function createClsAccumulator(): ClsAccumulator {
  const accumulator: ClsAccumulator = {
    value: 0,
    add(entry) {
      if (entry.hadRecentInput) return;
      accumulator.value += entry.value;
    },
  };
  return accumulator;
}

export interface WebVitalsContext {
  kind: "web_vitals";
  metric: "CLS";
  value: number;
  route: string;
  language: string;
  sampleRate: number;
}

export interface WebVitalsReporterOptions {
  enabled: boolean;
  /** Fraction of page views sampled; 0–1. */
  sampleRate?: number;
  /** Injectable for tests. */
  random?: () => number;
  /** Injectable for tests; defaults to a Sentry warning. */
  report?: (context: WebVitalsContext) => void;
}

/**
 * Starts CLS sampling. Returns a cleanup function, or `undefined` when the
 * reporter is disabled/unsampled. Safe in non-browser and unsupported browsers.
 */
export function initWebVitalsReporter({
  enabled,
  sampleRate = 0.05,
  random = Math.random,
  report = (context) => reportClientWarn("web_vitals", { ...context }),
}: WebVitalsReporterOptions): (() => void) | undefined {
  if (!enabled || typeof window === "undefined" || typeof PerformanceObserver === "undefined") {
    return undefined;
  }
  if (random() >= sampleRate) return undefined;

  const accumulator = createClsAccumulator();
  let observer: PerformanceObserver | undefined;
  let flushed = false;

  try {
    observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const shift = entry as PerformanceEntry & LayoutShiftLike;
        if (typeof shift.value === "number") accumulator.add(shift);
      }
    });
    observer.observe({ type: "layout-shift", buffered: true });
  } catch {
    return undefined;
  }

  const flush = (): void => {
    if (flushed || accumulator.value <= 0) return;
    flushed = true;
    report({
      kind: "web_vitals",
      metric: "CLS",
      value: Number(accumulator.value.toFixed(4)),
      route: window.location.pathname,
      language: document.documentElement.lang || navigator.language || "",
      sampleRate,
    });
  };

  const onVisibility = (): void => {
    if (document.visibilityState === "hidden") flush();
  };

  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("pagehide", flush);

  return () => {
    observer?.disconnect();
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("pagehide", flush);
  };
}
