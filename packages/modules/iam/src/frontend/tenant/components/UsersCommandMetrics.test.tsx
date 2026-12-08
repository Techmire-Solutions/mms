import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UsersCommandMetrics } from "./UsersCommandMetrics";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const metricsState = vi.hoisted(() => ({
  data: undefined as
    | { total: number; active: number; suspended: number; admins: number; twoFaEnabled: number }
    | undefined,
  isLoading: true,
}));

vi.mock("../hooks/useUsersApi", () => ({
  useUsersMetrics: () => metricsState,
}));

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key, language: "en", dir: "ltr" }),
}));

function render(shown?: number) {
  const container = document.createElement("div");
  const root = createRoot(container);
  act(() => {
    root.render(<UsersCommandMetrics shown={shown} />);
  });
  return { container, root };
}

const labels = (container: HTMLElement): string[] =>
  Array.from(container.querySelectorAll("[data-testid]")).map((n) => n.textContent ?? "");

const text = (container: HTMLElement): string => container.textContent ?? "";

describe("UsersCommandMetrics", () => {
  afterEach(() => {
    metricsState.data = undefined;
    metricsState.isLoading = true;
  });

  it("renders dashes instead of zeros while the metrics query is loading", () => {
    const { container, root } = render();
    expect(text(container)).not.toContain("0");
    expect(text(container)).toContain("—");
    act(() => root.unmount());
  });

  it("renders every server metric once loaded, including the security counts", () => {
    metricsState.isLoading = false;
    metricsState.data = { total: 20, active: 15, suspended: 2, admins: 3, twoFaEnabled: 9 };
    const { container, root } = render();
    const content = text(container);
    for (const value of ["20", "15", "2", "3", "9"]) expect(content).toContain(value);
    expect(content).toContain("users.stats.admin");
    expect(content).toContain("users.stats.twoFa");
    act(() => root.unmount());
  });

  it("only shows the filtered card when a filtered count is supplied", () => {
    metricsState.isLoading = false;
    metricsState.data = { total: 20, active: 15, suspended: 2, admins: 3, twoFaEnabled: 9 };
    const unfiltered = render();
    expect(text(unfiltered.container)).not.toContain("users.stats.filtered");
    act(() => unfiltered.root.unmount());

    const filtered = render(7);
    expect(text(filtered.container)).toContain("users.stats.filtered");
    expect(text(filtered.container)).toContain("7");
    act(() => filtered.root.unmount());
    expect(labels).toBeDefined();
  });
});
