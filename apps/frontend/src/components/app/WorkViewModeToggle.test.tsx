import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { WorkViewModeToggle } from "./WorkViewModeToggle";
import type { AppTranslationKey } from "@mms/shared";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("framer-motion", () => ({
  motion: {
    span: ({
      layoutId,
      className,
      children,
      "aria-hidden": ariaHidden,
    }: {
      layoutId?: string;
      className?: string;
      children?: React.ReactNode;
      "aria-hidden"?: boolean;
    }) => (
      <span data-layout-id={layoutId} aria-hidden={ariaHidden} className={className}>
        {children}
      </span>
    ),
  },
}));

vi.mock("@/hooks/useTranslation", () => ({
  useTranslation: () => ({
    t: (key: AppTranslationKey) => {
      const map: Partial<Record<AppTranslationKey, string>> = {
        "common.viewMode.group": "View mode",
        "common.viewMode.table": "Table view",
        "common.viewMode.cards": "Cards view",
      };
      return map[key] ?? key;
    },
  }),
}));

describe("WorkViewModeToggle Component", () => {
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
    document.body.removeChild(container);
  });

  it('renders table mode active with aria-pressed="true" on table button', () => {
    const html = renderToStaticMarkup(
      <WorkViewModeToggle viewMode="table" onViewModeChange={vi.fn()} />,
    );

    expect(html).toContain('aria-label="View mode"');
    expect(html).toContain('aria-label="Table view"');
    expect(html).toContain('aria-label="Cards view"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('aria-pressed="false"');
  });

  it('renders cards mode active with aria-pressed="true" on cards button', () => {
    const html = renderToStaticMarkup(
      <WorkViewModeToggle viewMode="cards" onViewModeChange={vi.fn()} />,
    );

    expect(html).toContain('aria-label="Table view"');
    expect(html).toContain('aria-label="Cards view"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('aria-pressed="false"');
  });

  it("dispatches onViewModeChange with table and cards on button clicks", async () => {
    const onViewModeChange = vi.fn();

    await act(async () => {
      root.render(<WorkViewModeToggle viewMode="table" onViewModeChange={onViewModeChange} />);
    });

    const buttons = container.querySelectorAll("button");
    expect(buttons.length).toBe(2);

    const tableButton = buttons[0];
    const cardsButton = buttons[1];

    await act(async () => {
      cardsButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onViewModeChange).toHaveBeenCalledWith("cards");

    await act(async () => {
      tableButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onViewModeChange).toHaveBeenCalledWith("table");
  });

  it("renders the selected segment as a tonal span, never a solid fill or a div", () => {
    const html = renderToStaticMarkup(
      <WorkViewModeToggle viewMode="table" onViewModeChange={vi.fn()} />,
    );

    expect(html).toContain("bg-primary/10");
    expect(html).toContain("text-primary");
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain("<div data-layout-id");
  });

  it("gives every mounted toggle its own layout id", () => {
    const html = renderToStaticMarkup(
      <>
        <WorkViewModeToggle viewMode="table" onViewModeChange={vi.fn()} />
        <WorkViewModeToggle viewMode="cards" onViewModeChange={vi.fn()} />
      </>,
    );

    const ids = [...html.matchAll(/data-layout-id="([^"]+)"/g)].map((match) => match[1]);
    expect(ids).toHaveLength(2);
    expect(ids[0]).toBeTruthy();
    expect(ids[1]).toBeTruthy();
    expect(ids[0]).not.toBe(ids[1]);
  });

  it("renders disabled state and custom className when provided", () => {
    const html = renderToStaticMarkup(
      <WorkViewModeToggle
        viewMode="table"
        onViewModeChange={vi.fn()}
        disabled={true}
        className="custom-toggle-class"
      />,
    );

    expect(html).toContain('disabled=""');
    expect(html).toContain("custom-toggle-class");
  });
});
