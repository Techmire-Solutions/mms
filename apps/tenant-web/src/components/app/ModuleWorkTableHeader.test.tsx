import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ModuleWorkTableHeader } from "@mms/fe-core/components/ModuleWorkTableHeader";

describe("ModuleWorkTableHeader", () => {
  const columns = [
    { id: "name", label: "Name" },
    { id: "gender", label: "Gender" },
    { id: "phone", label: "Phone" },
  ];

  it("renders columns and sticky classes without selection", () => {
    const html = renderToStaticMarkup(
      <table>
        <ModuleWorkTableHeader
          columns={columns}
          getColumnWidth={() => 120}
          setColumnWidth={vi.fn()}
          stickyColumnIds={["name"]}
          stickyLeftOffsets={{ name: 0 }}
          actionsLabel="Actions"
        />
      </table>,
    );

    expect(html).toContain("Name");
    expect(html).toContain("Gender");
    expect(html).toContain("Phone");
    expect(html).toContain("Actions");
    expect(html).toContain("inset-inline-start:0");
  });

  it("renders selection checkbox and offsets sticky column with start-12", () => {
    const onSelectAll = vi.fn();
    const html = renderToStaticMarkup(
      <table>
        <ModuleWorkTableHeader
          columns={columns}
          getColumnWidth={() => 120}
          setColumnWidth={vi.fn()}
          stickyColumnIds={["name"]}
          stickyLeftOffsets={{ name: 48 }}
          selection={{
            allSelected: false,
            someSelected: true,
            onSelectAll,
            ariaLabel: "Select all",
          }}
        />
      </table>,
    );

    expect(html).toContain("inset-inline-start:48px");
    expect(html).toContain('aria-label="Select all"');
  });

  it("triggers selection when clicking selection header cell", () => {
    const onSelectAll = vi.fn();
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(
        <table>
          <ModuleWorkTableHeader
            columns={columns}
            getColumnWidth={() => 120}
            setColumnWidth={vi.fn()}
            selection={{
              allSelected: false,
              someSelected: false,
              onSelectAll,
              ariaLabel: "Select all",
            }}
          />
        </table>,
      );
    });

    const selectTh = container.querySelector("th.cursor-pointer") as HTMLElement;
    expect(selectTh).toBeTruthy();
    act(() => {
      selectTh.click();
    });
    expect(onSelectAll).toHaveBeenCalled();

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("pins first column, selection, and actions headers vertically at top-0 with z-raised and opaque bg-card matching sibling headers", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(
        <table>
          <ModuleWorkTableHeader
            columns={columns}
            getColumnWidth={() => 120}
            setColumnWidth={vi.fn()}
            stickyColumnIds={["name"]}
            stickyLeftOffsets={{ name: 48 }}
            actionsLabel="Actions"
            selection={{
              allSelected: false,
              someSelected: false,
              onSelectAll: vi.fn(),
              ariaLabel: "Select all",
            }}
          />
        </table>,
      );
    });

    const thead = container.querySelector("thead") as HTMLElement;
    expect(thead.classList.contains("sticky")).toBe(true);
    expect(thead.classList.contains("top-0")).toBe(true);
    expect(thead.classList.contains("z-raised")).toBe(true);
    expect(thead.classList.contains("bg-card")).toBe(true);

    const ths = Array.from(container.querySelectorAll("th"));
    expect(ths).toHaveLength(5);
    const [checkboxTh, nameTh, genderTh, phoneTh, actionsTh] = ths;

    for (const pinnedTh of [checkboxTh, nameTh, actionsTh]) {
      expect(pinnedTh.classList.contains("sticky")).toBe(true);
      expect(pinnedTh.classList.contains("top-0")).toBe(true);
      expect(pinnedTh.classList.contains("z-raised")).toBe(true);
      expect(pinnedTh.classList.contains("bg-card")).toBe(true);
    }
    expect(nameTh.style.insetInlineStart).toBe("48px");

    for (const regularTh of [genderTh, phoneTh]) {
      expect(regularTh.classList.contains("sticky")).toBe(true);
      expect(regularTh.classList.contains("top-0")).toBe(true);
      expect(regularTh.classList.contains("z-sticky")).toBe(true);
      expect(regularTh.classList.contains("bg-card")).toBe(true);
    }

    act(() => {
      root.unmount();
    });
    container.remove();
  });
});
