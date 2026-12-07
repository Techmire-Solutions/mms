import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ModuleWorkToolbar } from "./ModuleWorkToolbar";
import type { ModuleWorkToolbarProps } from "./moduleWorkToolbarTypes";

/** The gold-standard header contract — add a control only by amending this union. */
type GoldToolbarKey =
  | "shownCountLabel"
  | "regionLabel"
  | "surface"
  | "search"
  | "onSearchChange"
  | "searchPlaceholder"
  | "searchId"
  | "isSearching"
  | "searchShortcutHint"
  | "filterButton"
  | "hasActiveFilters"
  | "onClearFilters"
  | "clearFiltersLabel"
  | "filterChips"
  | "trashToggle"
  | "viewModeToggle"
  | "columnCustomizer";

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const baseProps = {
  regionLabel: "Contacts filters",
  search: "",
  onSearchChange: vi.fn(),
  searchPlaceholder: "Search contacts...",
  searchId: "contacts-work-search",
};

const trashToggle = {
  canViewDeleted: true,
  viewingDeleted: false,
  onToggle: vi.fn(),
  activeLabel: "Show Active",
  deletedLabel: "Show Deleted",
};

describe("ModuleWorkToolbar", () => {
  it("exposes only the gold-standard header props", () => {
    expectTypeOf<keyof ModuleWorkToolbarProps>().toEqualTypeOf<GoldToolbarKey>();
  });

  it("renders the labelled region, search field, and `/` shortcut hint", () => {
    const html = renderToStaticMarkup(<ModuleWorkToolbar {...baseProps} />);

    expect(html).toContain('role="region"');
    expect(html).toContain('aria-label="Contacts filters"');
    expect(html).toContain('placeholder="Search contacts..."');
    expect(html).toContain("<kbd");
    expect(html).toContain('aria-keyshortcuts="/"');
  });

  it("suppresses the shortcut hint when the consumer has no shortcut handler", () => {
    const html = renderToStaticMarkup(
      <ModuleWorkToolbar {...baseProps} searchShortcutHint={false} />,
    );

    expect(html).not.toContain("<kbd");
    expect(html).not.toContain("aria-keyshortcuts");
  });

  it("suppresses the shortcut hint when no search id is provided", () => {
    const { searchId: _searchId, ...withoutId } = baseProps;
    const html = renderToStaticMarkup(<ModuleWorkToolbar {...withoutId} />);

    expect(html).not.toContain("<kbd");
    expect(html).not.toContain("aria-keyshortcuts");
  });

  it("announces the shown count only when a label is supplied", () => {
    const withoutCount = renderToStaticMarkup(<ModuleWorkToolbar {...baseProps} />);
    expect(withoutCount).not.toContain('role="status"');

    const withCount = renderToStaticMarkup(
      <ModuleWorkToolbar {...baseProps} shownCountLabel="Showing 42 contacts" />,
    );
    expect(withCount).toContain('role="status"');
    expect(withCount).toContain("Showing 42 contacts");
  });

  it("renders the gold controls in contract order and nothing else", () => {
    const html = renderToStaticMarkup(
      <ModuleWorkToolbar
        {...baseProps}
        hasActiveFilters
        onClearFilters={vi.fn()}
        clearFiltersLabel="Clear filters"
        filterButton={
          <button type="button" data-testid="filter-btn">
            Filters
          </button>
        }
        trashToggle={trashToggle}
        viewModeToggle={{ viewMode: "table", onViewModeChange: vi.fn() }}
      />,
    );

    const order = [
      html.indexOf('placeholder="Search contacts..."'),
      html.indexOf('data-testid="filter-btn"'),
      html.indexOf("Clear filters"),
      html.indexOf("Show Deleted"),
      html.indexOf("common.viewMode.group"),
    ];
    expect(order.every((index) => index >= 0)).toBe(true);
    expect([...order].sort((left, right) => left - right)).toEqual(order);
  });

  it("never renders IO chrome (Add/Export/Refresh/density) in the header", () => {
    const html = renderToStaticMarkup(
      <ModuleWorkToolbar
        {...baseProps}
        viewModeToggle={{ viewMode: "table", onViewModeChange: vi.fn() }}
      />,
    );

    expect(html).not.toContain("density");
    expect(html).not.toContain("Create");
    expect(html).not.toContain("Export");
    expect(html).not.toContain("Refresh");
  });

  it("exposes the layout controls as a labelled roving toolbar", () => {
    const html = renderToStaticMarkup(
      <ModuleWorkToolbar
        {...baseProps}
        viewModeToggle={{ viewMode: "table", onViewModeChange: vi.fn() }}
        columnCustomizer={{
          registry: [{ key: "name", label: "Name", enabled: true, order: 0, fixed: true }],
          onUpdate: vi.fn(),
        }}
      />,
    );
    expect(html).toContain('role="toolbar"');
    expect(html).toContain('aria-label="common.layoutTools"');
    // At 375 the view/density/columns controls exceed the row; the toolbar must wrap
    // instead of pushing the Columns trigger off-screen.
    expect(html).toContain("flex-wrap");
  });

  it("renders the divider only when both the filter and layout groups exist", () => {
    const layoutOnly = renderToStaticMarkup(
      <ModuleWorkToolbar
        {...baseProps}
        viewModeToggle={{ viewMode: "table", onViewModeChange: vi.fn() }}
      />,
    );
    expect(layoutOnly).not.toContain("w-px");

    const both = renderToStaticMarkup(
      <ModuleWorkToolbar
        {...baseProps}
        filterButton={<button type="button">Filters</button>}
        viewModeToggle={{ viewMode: "table", onViewModeChange: vi.fn() }}
      />,
    );
    expect(both).toContain("w-px");
  });

  it("swaps the trash label in trash mode", () => {
    const html = renderToStaticMarkup(
      <ModuleWorkToolbar
        {...baseProps}
        trashToggle={{ ...trashToggle, viewingDeleted: true }}
        viewModeToggle={{ viewMode: "table", onViewModeChange: vi.fn() }}
      />,
    );

    expect(html).toContain("Show Active");
    expect(html).not.toContain("Show Deleted");
  });

  it("renders the card surface by default and a chrome-less surface when nested", () => {
    const card = renderToStaticMarkup(<ModuleWorkToolbar {...baseProps} />);
    expect(card).toContain("rounded-2xl");

    const plain = renderToStaticMarkup(<ModuleWorkToolbar {...baseProps} surface="plain" />);
    expect(plain).not.toContain("rounded-2xl");
  });
});

describe("ModuleWorkToolbar search debounce", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.useFakeTimers();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.useRealTimers();
  });

  function typeInto(input: HTMLInputElement, value: string): void {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setter?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }

  function searchInput(): HTMLInputElement {
    const input = container.querySelector<HTMLInputElement>("input");
    if (!input) throw new Error("search input not rendered");
    return input;
  }

  it("given rapid keystrokes, should push only the settled value once", () => {
    // Arrange
    const onSearchChange = vi.fn();
    act(() => {
      root.render(<ModuleWorkToolbar {...baseProps} onSearchChange={onSearchChange} />);
    });

    // Act — three keystrokes within the debounce window
    act(() => {
      typeInto(searchInput(), "a");
      typeInto(searchInput(), "al");
      typeInto(searchInput(), "ali");
    });

    // Assert — keystrokes stay local; the page controller has not been notified
    expect(onSearchChange).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(250);
    });

    expect(onSearchChange).toHaveBeenCalledTimes(1);
    expect(onSearchChange).toHaveBeenCalledWith("ali");
  });

  it("given an external reset, should adopt it without echoing it back", () => {
    // Arrange
    const onSearchChange = vi.fn();
    act(() => {
      root.render(
        <ModuleWorkToolbar {...baseProps} search="ali" onSearchChange={onSearchChange} />,
      );
    });
    expect(searchInput().value).toBe("ali");

    // Act — parent clears the search (clear filters / drill-down)
    act(() => {
      root.render(<ModuleWorkToolbar {...baseProps} search="" onSearchChange={onSearchChange} />);
    });

    // Assert — adopted immediately, never echoed
    expect(searchInput().value).toBe("");
    expect(onSearchChange).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(onSearchChange).not.toHaveBeenCalled();
  });
});
