import React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { translateAppParams } from "@mms/contracts";
import { TranslationProvider, type TranslationContextValue } from "../i18n";
import { DetailDrawerShell } from "./DetailDrawerShell";

/**
 * Real English copy (the "en" pack is registered in the shared test setup) so
 * the archive banner and header actions assert observable strings, not keys.
 */
const EN_PROVIDER: TranslationContextValue = {
  language: "en",
  t: ((key: string, args?: Record<string, string | number>) =>
    translateAppParams(key as never, "en", args as never)) as TranslationContextValue["t"],
  isLoading: false,
  dir: "ltr",
  isRtl: false,
};

describe("DetailDrawerShell Component", () => {
  it("instantiates DetailDrawerShell element structure with open prop", () => {
    function DrawerWrapper({ open }: { open: boolean }) {
      return (
        <DetailDrawerShell open={open} onClose={() => {}} title="Test DetailDrawerShell">
          <div>DetailDrawerShell Content</div>
        </DetailDrawerShell>
      );
    }

    const openElement = <DrawerWrapper open={true} />;
    const closedElement = <DrawerWrapper open={false} />;

    expect(openElement.type).toBe(DrawerWrapper);
    expect(closedElement.type).toBe(DrawerWrapper);
  });

  it("exposes compound components DetailDrawerShell.Header, DetailDrawerShell.ArchiveBanner, DetailDrawerShell.RestoreOrEditAction", () => {
    expect(DetailDrawerShell.Header).toBeDefined();
    expect(DetailDrawerShell.ArchiveBanner).toBeDefined();
    expect(DetailDrawerShell.RestoreOrEditAction).toBeDefined();
  });

  it("accepts side and size variants", () => {
    const handleClose = vi.fn();
    const element = (
      <DetailDrawerShell
        open={true}
        onClose={handleClose}
        title="Side DetailDrawerShell"
        side="start"
        size="lg"
        archiveBanner={<div>Archived Record</div>}
      >
        <p>DetailDrawerShell Body</p>
      </DetailDrawerShell>
    );

    expect(element.props.side).toBe("start");
    expect(element.props.size).toBe("lg");
    expect(element.props.title).toBe("Side DetailDrawerShell");
  });

  it("focuses the drawer panel on open instead of a header action", async () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <DetailDrawerShell
          open
          onClose={() => {}}
          title="Focus target"
          headerActions={
            <button type="button" aria-label="Delete">
              Delete
            </button>
          }
        >
          <button type="button">Edit</button>
        </DetailDrawerShell>,
      );
    });

    const panel = document.querySelector('[role="dialog"]');
    expect(panel).not.toBeNull();
    expect(document.activeElement).toBe(panel);

    await act(async () => root.unmount());
    container.remove();
    document.body.innerHTML = "";
  });

  it("renders scroll-state-container with top and bottom affordance indicators", async () => {
    const { createRoot } = await import("react-dom/client");
    const { act } = await import("react");
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <DetailDrawerShell open={true} onClose={() => {}} title="Scrollable DetailDrawerShell">
          <div>Item 1</div>
          <div>Item 2</div>
        </DetailDrawerShell>,
      );
    });

    const scrollContainer = document.querySelector(".scroll-state-container");
    expect(scrollContainer).not.toBeNull();
    expect(scrollContainer?.querySelector(".scroll-indicator-top")).not.toBeNull();
    expect(scrollContainer?.querySelector(".scroll-indicator-bottom")).not.toBeNull();

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  /**
   * `archived` is the single SSOT for soft-delete chrome: the shell derives the
   * archive banner and the restore-or-edit header action so no module has to
   * rebuild `isArchived`/`headerExtraNode`/`headerActionsNode` by hand.
   */
  describe("archived prop", () => {
    async function render(element: React.ReactElement): Promise<void> {
      const container = document.createElement("div");
      document.body.appendChild(container);
      const root = createRoot(container);
      await act(async () => {
        root.render(<TranslationProvider value={EN_PROVIDER}>{element}</TranslationProvider>);
      });
      renderedRoots.push({ root, container });
    }

    const renderedRoots: { root: ReturnType<typeof createRoot>; container: HTMLElement }[] = [];

    afterEach(async () => {
      for (const { root, container } of renderedRoots.splice(0)) {
        await act(async () => {
          root.unmount();
        });
        container.remove();
      }
      document.body.innerHTML = "";
    });

    it("renders the archive banner and the restore action when the entity is deleted", async () => {
      const onRestore = vi.fn();
      await render(
        <DetailDrawerShell
          onClose={() => {}}
          title="Archived record"
          archived={{ deletedAt: "2026-01-01T00:00:00.000Z", onRestore, canRestore: true }}
        >
          <div>Body</div>
        </DetailDrawerShell>,
      );

      // Banner copy comes from DetailDrawerArchivedBanner's default describe().
      expect(document.body.textContent).toContain("Archived on");
      expect(document.querySelector('[aria-label="Restore"]')).not.toBeNull();
      expect(document.querySelector('[aria-label="Edit"]')).toBeNull();
    });

    it("hides the banner and the restore action for a live (non-deleted) entity", async () => {
      const onEdit = vi.fn();
      await render(
        <DetailDrawerShell
          onClose={() => {}}
          title="Live record"
          archived={{
            deletedAt: null,
            canRestore: true,
            onRestore: vi.fn(),
            canEdit: true,
            onEdit,
          }}
        >
          <div>Body</div>
        </DetailDrawerShell>,
      );

      expect(document.body.textContent).not.toContain("Archived on");
      expect(document.querySelector('[aria-label="Restore"]')).toBeNull();
      // Live + canEdit + onEdit => the edit action, not the restore action.
      expect(document.querySelector('[aria-label="Edit"]')).not.toBeNull();
    });

    it("settles the live edit action on onEdit when pressed", async () => {
      const onEdit = vi.fn();
      await render(
        <DetailDrawerShell
          onClose={() => {}}
          title="Live record"
          archived={{ deletedAt: null, canEdit: true, onEdit }}
        >
          <div>Body</div>
        </DetailDrawerShell>,
      );

      const editButton = document.querySelector<HTMLButtonElement>('[aria-label="Edit"]');
      expect(editButton).not.toBeNull();
      await act(async () => {
        editButton?.click();
      });
      expect(onEdit).toHaveBeenCalledTimes(1);
    });

    it("renders no edit action when canEdit is set without an onEdit handler", async () => {
      await render(
        <DetailDrawerShell
          onClose={() => {}}
          title="Live read-only record"
          archived={{ deletedAt: null, canEdit: true }}
        >
          <div>Body</div>
        </DetailDrawerShell>,
      );

      expect(document.querySelector('[aria-label="Edit"]')).toBeNull();
    });

    it("renders no archive chrome when `archived` is omitted", async () => {
      await render(
        <DetailDrawerShell onClose={() => {}} title="Plain record">
          <div>Body</div>
        </DetailDrawerShell>,
      );

      expect(document.body.textContent).not.toContain("Archived on");
      expect(document.querySelector('[aria-label="Restore"]')).toBeNull();
      expect(document.querySelector('[aria-label="Edit"]')).toBeNull();
    });

    it("does not offer restore when canRestore is false or onRestore is absent", async () => {
      await render(
        <DetailDrawerShell
          onClose={() => {}}
          title="Read-only archived record"
          archived={{
            deletedAt: "2026-01-01T00:00:00.000Z",
            canRestore: false,
            onRestore: vi.fn(),
          }}
        >
          <div>Body</div>
        </DetailDrawerShell>,
      );

      // Banner still communicates the archived state, but no restore affordance.
      expect(document.body.textContent).toContain("Archived on");
      expect(document.querySelector('[aria-label="Restore"]')).toBeNull();
    });

    it("honours an explicit headerExtra override over the derived banner", async () => {
      await render(
        <DetailDrawerShell
          onClose={() => {}}
          title="Archived record with custom extra"
          headerExtra={<div data-testid="custom-extra">Custom</div>}
          archived={{ deletedAt: "2026-01-01T00:00:00.000Z", onRestore: vi.fn() }}
        >
          <div>Body</div>
        </DetailDrawerShell>,
      );

      expect(document.querySelector('[data-testid="custom-extra"]')).not.toBeNull();
      expect(document.body.textContent).not.toContain("Archived on");
    });

    it("honours an explicit headerActions override over the derived action", async () => {
      await render(
        <DetailDrawerShell
          onClose={() => {}}
          title="Archived record with custom actions"
          headerActions={<button type="button" aria-label="Custom action" />}
          archived={{ deletedAt: "2026-01-01T00:00:00.000Z", onRestore: vi.fn(), canRestore: true }}
        >
          <div>Body</div>
        </DetailDrawerShell>,
      );

      expect(document.querySelector('[aria-label="Custom action"]')).not.toBeNull();
      expect(document.querySelector('[aria-label="Restore"]')).toBeNull();
    });

    it("invokes onRestore when the derived restore action is pressed", async () => {
      const onRestore = vi.fn();
      await render(
        <DetailDrawerShell
          onClose={() => {}}
          title="Archived record"
          archived={{ deletedAt: "2026-01-01T00:00:00.000Z", onRestore, canRestore: true }}
        >
          <div>Body</div>
        </DetailDrawerShell>,
      );

      const restoreButton = document.querySelector<HTMLButtonElement>('[aria-label="Restore"]');
      expect(restoreButton).not.toBeNull();
      await act(async () => {
        restoreButton?.click();
      });
      expect(onRestore).toHaveBeenCalledTimes(1);
    });
  });
});

const RTL_PROVIDER: TranslationContextValue = {
  ...EN_PROVIDER,
  language: "ar",
  dir: "rtl",
  isRtl: true,
};

describe("DetailDrawerShell resize", () => {
  const roots: { root: ReturnType<typeof createRoot>; container: HTMLElement }[] = [];

  async function render(
    element: React.ReactElement,
    provider: TranslationContextValue = EN_PROVIDER,
  ): Promise<void> {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(<TranslationProvider value={provider}>{element}</TranslationProvider>);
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

  function getPanel(): HTMLElement {
    const panel =
      document.querySelector<HTMLElement>('[data-slot="sheet-content"]') ??
      document.querySelector<HTMLElement>('[data-slot="drawer-content"]');
    if (!panel) throw new Error("drawer panel not rendered");
    return panel;
  }

  function getHandle(): HTMLElement {
    const handle = document.querySelector<HTMLElement>('[data-slot="drawer-resize-handle"]');
    if (!handle) throw new Error("resize handle not rendered");
    return handle;
  }

  function stubRect(panel: HTMLElement, width: number, height: number): void {
    Object.defineProperty(panel, "getBoundingClientRect", {
      configurable: true,
      value: () => ({
        width,
        height,
        top: 0,
        left: 0,
        right: width,
        bottom: height,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }),
    });
  }

  function pointerEvent(type: string, coords: { x?: number; y?: number } = {}): Event {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.assign(event, { clientX: coords.x ?? 0, clientY: coords.y ?? 0, button: 0 });
    return event;
  }

  function keyEvent(key: string, shiftKey = false): KeyboardEvent {
    return new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true });
  }

  it("exposes an accessible resize separator on a side drawer", async () => {
    await render(
      <DetailDrawerShell open onClose={() => {}} title="Resize target" side="end" size="md">
        <div>Body</div>
      </DetailDrawerShell>,
    );

    const handle = getHandle();
    expect(handle.getAttribute("role")).toBe("separator");
    expect(handle.getAttribute("tabindex")).toBe("0");
    expect(handle.getAttribute("aria-orientation")).toBe("vertical");
    expect(handle.getAttribute("aria-label")).toBe("Resize drawer");
    expect(handle.getAttribute("aria-valuenow")).toBe("448");
    expect(handle.getAttribute("aria-valuetext")).toBe("448 px");
    expect(handle.getAttribute("aria-keyshortcuts")).toBe("ArrowLeft ArrowRight Home End");
    const panel = getPanel();
    expect(handle.getAttribute("aria-controls")).toBe(panel.id);
    expect(panel.id).not.toBe("");
    expect(panel.contains(handle)).toBe(true);
  });

  it("widens a side drawer by dragging its inner edge and persists the width", async () => {
    await render(
      <DetailDrawerShell open onClose={() => {}} title="Resize target" side="end" size="md">
        <div>Body</div>
      </DetailDrawerShell>,
    );
    const panel = getPanel();
    stubRect(panel, 448, 700);
    const handle = getHandle();

    await act(async () => {
      handle.dispatchEvent(pointerEvent("pointerdown", { x: 800, y: 300 }));
      window.dispatchEvent(pointerEvent("pointermove", { x: 700, y: 300 }));
    });
    expect(panel.style.width).toBe("548px");

    await act(async () => {
      window.dispatchEvent(pointerEvent("pointerup", { x: 700, y: 300 }));
    });
    expect(panel.style.width).toBe("548px");
    expect(window.localStorage.getItem("mms.detailDrawer.width.md")).toBe("548");
  });

  it("shrinks a side drawer by dragging toward its anchored edge", async () => {
    await render(
      <DetailDrawerShell open onClose={() => {}} title="Resize target" side="end" size="md">
        <div>Body</div>
      </DetailDrawerShell>,
    );
    const panel = getPanel();
    stubRect(panel, 448, 700);
    const handle = getHandle();

    await act(async () => {
      handle.dispatchEvent(pointerEvent("pointerdown", { x: 700, y: 300 }));
      window.dispatchEvent(pointerEvent("pointermove", { x: 800, y: 300 }));
    });
    expect(panel.style.width).toBe("348px");
  });

  it("resizes with arrow keys, Shift for a larger step, and Home/End bounds", async () => {
    await render(
      <DetailDrawerShell open onClose={() => {}} title="Resize target" side="end" size="md">
        <div>Body</div>
      </DetailDrawerShell>,
    );
    const panel = getPanel();
    const handle = getHandle();

    await act(async () => {
      handle.dispatchEvent(keyEvent("ArrowLeft"));
    });
    expect(panel.style.width).toBe("464px");

    await act(async () => {
      handle.dispatchEvent(keyEvent("ArrowLeft", true));
    });
    expect(panel.style.width).toBe("512px");

    await act(async () => {
      handle.dispatchEvent(keyEvent("Home"));
    });
    expect(panel.style.width).toBe("320px");

    await act(async () => {
      handle.dispatchEvent(keyEvent("End"));
    });
    expect(panel.style.width).toBe(`${window.innerWidth - 48}px`);
  });

  it("restores the persisted width on open and resets it on double-click", async () => {
    window.localStorage.setItem("mms.detailDrawer.width.md", "620");
    await render(
      <DetailDrawerShell open onClose={() => {}} title="Resize target" side="end" size="md">
        <div>Body</div>
      </DetailDrawerShell>,
    );
    const panel = getPanel();
    const handle = getHandle();

    expect(panel.style.width).toBe("620px");

    await act(async () => {
      handle.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true }));
    });
    expect(panel.style.width).toBe("");
    expect(window.localStorage.getItem("mms.detailDrawer.width.md")).toBeNull();
  });

  it("reverts a cancelled drag to the size before the drag", async () => {
    window.localStorage.setItem("mms.detailDrawer.width.md", "500");
    await render(
      <DetailDrawerShell open onClose={() => {}} title="Resize target" side="end" size="md">
        <div>Body</div>
      </DetailDrawerShell>,
    );
    const panel = getPanel();
    stubRect(panel, 500, 700);
    const handle = getHandle();

    await act(async () => {
      handle.dispatchEvent(pointerEvent("pointerdown", { x: 800, y: 300 }));
      window.dispatchEvent(pointerEvent("pointermove", { x: 700, y: 300 }));
    });
    expect(panel.style.width).toBe("600px");

    await act(async () => {
      window.dispatchEvent(pointerEvent("pointercancel"));
    });
    expect(panel.style.width).toBe("500px");
  });

  it("resizes a bottom sheet vertically from its top edge", async () => {
    await render(
      <DetailDrawerShell open onClose={() => {}} title="Bottom sheet" side="bottom">
        <div>Body</div>
      </DetailDrawerShell>,
    );
    const panel = getPanel();
    stubRect(panel, 390, 400);
    const handle = getHandle();

    expect(handle.getAttribute("aria-orientation")).toBe("horizontal");
    expect(handle.getAttribute("aria-keyshortcuts")).toBe("ArrowUp ArrowDown Home End");

    await act(async () => {
      handle.dispatchEvent(pointerEvent("pointerdown", { x: 100, y: 500 }));
      window.dispatchEvent(pointerEvent("pointermove", { x: 100, y: 400 }));
    });
    expect(panel.style.height).toBe("500px");

    await act(async () => {
      window.dispatchEvent(pointerEvent("pointerup", { x: 100, y: 400 }));
    });
    expect(window.localStorage.getItem("mms.detailDrawer.height.bottom")).toBe("500");
  });

  it("mirrors the arrow direction when the layout is RTL", async () => {
    await render(
      <DetailDrawerShell open onClose={() => {}} title="Resize target" side="end" size="md">
        <div>Body</div>
      </DetailDrawerShell>,
      RTL_PROVIDER,
    );
    const panel = getPanel();
    const handle = getHandle();

    await act(async () => {
      handle.dispatchEvent(keyEvent("ArrowRight"));
    });
    expect(panel.style.width).toBe("464px");

    await act(async () => {
      handle.dispatchEvent(keyEvent("ArrowLeft"));
    });
    expect(panel.style.width).toBe("448px");
  });
});
