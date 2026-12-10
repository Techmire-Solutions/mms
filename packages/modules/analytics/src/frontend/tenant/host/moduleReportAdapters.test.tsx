import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { configureAnalyticsHost, type AnalyticsHostValue } from "../host.js";
import { adapter } from "./moduleReportAdapters";

const hostWith = (
  reportModuleAdapters: Record<string, React.ComponentType<Record<string, unknown>>>,
): AnalyticsHostValue => ({ reportModuleAdapters }) as unknown as AnalyticsHostValue;

const pending = (): Promise<{ default: React.ComponentType }> => new Promise(() => {});

describe("host report adapters", () => {
  it("renders the Suspense fallback while a lazily-bound report component is pending", () => {
    configureAnalyticsHost(hostWith({ ActivityLogs: React.lazy(pending) as never }));

    // A lazy adapter must not tear down the report body: the boundary keeps the
    // pending render local, so the surrounding report chrome still paints.
    expect(renderToStaticMarkup(<>{adapter("ActivityLogs", {})}</>)).toBe("");
  });

  it("renders the bound component once it is available", () => {
    configureAnalyticsHost(hostWith({ ActivityLogs: (() => <p>activity logs</p>) as never }));

    expect(renderToStaticMarkup(<>{adapter("ActivityLogs", {})}</>)).toContain("activity logs");
  });

  it("keeps the debug fallback for a name the host never bound", () => {
    configureAnalyticsHost(hostWith({}));

    expect(renderToStaticMarkup(<>{adapter("MissingAdapter", { a: 1 })}</>)).toContain(
      'data-testid="adapter-fallback"',
    );
  });
});
