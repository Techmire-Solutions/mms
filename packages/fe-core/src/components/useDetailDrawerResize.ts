import { useCallback, useEffect, useRef, useState } from "react";
import type {
  CSSProperties,
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
  RefObject,
} from "react";
import type { DrawerSize } from "./DetailDrawerShell";
import {
  DRAWER_BOTTOM_FALLBACK_HEIGHT,
  DRAWER_RESIZE_STEP,
  DRAWER_RESIZE_STEP_LARGE,
  DRAWER_SIZE_FALLBACK_PX,
  clampDrawerResizeSize,
  clearStoredDrawerResizeSize,
  getDrawerResizeBounds,
  getDrawerResizeKeyboardDelta,
  getDrawerResizePointerDelta,
  getDrawerResizeStorageKey,
  isDrawerRightAnchored,
  readStoredDrawerResizeSize,
  writeStoredDrawerResizeSize,
  type DrawerResizeAxis,
} from "./detailDrawerResize";

export interface UseDetailDrawerResizeOptions {
  open: boolean;
  isBottom: boolean;
  /** Effective side for side sheets (`responsive` resolves to `end` on desktop). */
  side: "start" | "end";
  size: DrawerSize;
  isRtl: boolean;
  /** Localized accessible name ("Resize drawer"). */
  label: string;
  /** Id of the drawer panel, wired to the separator via `aria-controls`. */
  panelId: string;
  panelRef: RefObject<HTMLElement | null>;
}

export interface DetailDrawerResizeHandleProps {
  role: "separator";
  tabIndex: 0;
  "aria-orientation": "vertical" | "horizontal";
  "aria-label": string;
  "aria-controls": string;
  "aria-valuetext": string;
  "aria-keyshortcuts": string;
  title: string;
  "aria-valuemin": number;
  "aria-valuemax": number;
  "aria-valuenow": number;
  onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onKeyDown: (event: ReactKeyboardEvent<HTMLDivElement>) => void;
  onDoubleClick: (event: ReactMouseEvent<HTMLDivElement>) => void;
}

export interface DetailDrawerResizeResult {
  /** Inline width/height once the user has resized; `undefined` keeps the size prop. */
  panelStyle: CSSProperties | undefined;
  handleProps: DetailDrawerResizeHandleProps;
}

const FALLBACK_VIEWPORT = { width: 1024, height: 768 };

function readViewport(): { width: number; height: number } {
  if (typeof window === "undefined") return FALLBACK_VIEWPORT;
  return { width: window.innerWidth, height: window.innerHeight };
}

/**
 * Shared resize controller for `DetailDrawerShell`.
 *
 * Side sheets resize horizontally from their inner edge; bottom sheets resize
 * vertically from the top edge. Pointer dragging, arrow keys (Shift for a larger
 * step, Home/End for min/max) and double-click reset are supported, and the
 * chosen size is persisted per size bucket (width) / bottom sheet (height).
 */
export function useDetailDrawerResize({
  open,
  isBottom,
  side,
  size,
  isRtl,
  label,
  panelId,
  panelRef,
}: UseDetailDrawerResizeOptions): DetailDrawerResizeResult {
  const axis: DrawerResizeAxis = isBottom ? "height" : "width";
  const storageKey = getDrawerResizeStorageKey(axis, size);
  const isRightAnchored = !isBottom && isDrawerRightAnchored(side, isRtl);

  const [customSize, setCustomSize] = useState<number | null>(() =>
    readStoredDrawerResizeSize(storageKey),
  );
  const [prevStorageKey, setPrevStorageKey] = useState(storageKey);
  const [measuredSize, setMeasuredSize] = useState<number | null>(null);
  const cleanupDragRef = useRef<(() => void) | null>(null);

  // Reload the persisted size when the size bucket / orientation changes
  // (render-phase reset avoids a cascade of state updates in an effect).
  if (prevStorageKey !== storageKey) {
    setPrevStorageKey(storageKey);
    setCustomSize(readStoredDrawerResizeSize(storageKey));
  }

  // Measure the class-driven default so aria-valuenow reflects the real size.
  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    if (!panel) return;
    const measure = () => {
      const rect = panel.getBoundingClientRect();
      const next = Math.round(isBottom ? rect.height : rect.width);
      if (next > 0) setMeasuredSize(next);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(panel);
    return () => observer.disconnect();
  }, [open, isBottom, panelRef]);

  // A drag in flight must drop its window listeners if the drawer unmounts.
  useEffect(() => {
    return () => {
      cleanupDragRef.current?.();
      cleanupDragRef.current = null;
    };
  }, []);

  const getBounds = useCallback(() => getDrawerResizeBounds(axis, readViewport()), [axis]);

  const bounds = getBounds();
  const fallbackSize = isBottom ? DRAWER_BOTTOM_FALLBACK_HEIGHT : DRAWER_SIZE_FALLBACK_PX[size];
  const currentSize = clampDrawerResizeSize(customSize ?? measuredSize ?? fallbackSize, bounds);

  const commitSize = useCallback(
    (next: number) => {
      setCustomSize(next);
      writeStoredDrawerResizeSize(storageKey, next);
    },
    [storageKey],
  );

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || cleanupDragRef.current) return;
    const panel = panelRef.current;
    if (!panel) return;

    event.preventDefault();
    event.stopPropagation();

    const rect = panel.getBoundingClientRect();
    const measured = isBottom ? rect.height : rect.width;
    const startSize = measured > 0 ? measured : currentSize;
    const startCustom = customSize;
    const start = { x: event.clientX, y: event.clientY };
    const previousUserSelect = document.body.style.userSelect;
    document.body.style.userSelect = "none";

    const nextFromPointer = (pointer: { clientX: number; clientY: number }): number => {
      const delta = getDrawerResizePointerDelta(axis, {
        isRightAnchored,
        start,
        current: { x: pointer.clientX, y: pointer.clientY },
      });
      return clampDrawerResizeSize(startSize + delta, getBounds());
    };

    const handlePointerMove = (moveEvent: PointerEvent) => {
      setCustomSize(nextFromPointer(moveEvent));
    };

    const cleanup = () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerCancel);
      document.body.style.userSelect = previousUserSelect;
      cleanupDragRef.current = null;
    };

    const handlePointerUp = (upEvent: PointerEvent) => {
      const next = nextFromPointer(upEvent);
      cleanup();
      commitSize(next);
    };

    const handlePointerCancel = () => {
      cleanup();
      setCustomSize(startCustom);
    };

    cleanupDragRef.current = cleanup;
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerCancel);
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? DRAWER_RESIZE_STEP_LARGE : DRAWER_RESIZE_STEP;
    const liveBounds = getBounds();
    let next: number | null = null;

    if (event.key === "Home") {
      next = liveBounds.min;
    } else if (event.key === "End") {
      next = liveBounds.max;
    } else {
      const delta = getDrawerResizeKeyboardDelta(axis, event.key, step, isRightAnchored);
      if (delta == null) return;
      next = currentSize + delta;
    }

    event.preventDefault();
    event.stopPropagation();
    commitSize(clampDrawerResizeSize(next, liveBounds));
  };

  const handleDoubleClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    clearStoredDrawerResizeSize(storageKey);
    setCustomSize(null);
  };

  return {
    panelStyle:
      customSize == null
        ? undefined
        : isBottom
          ? { height: `${customSize}px`, maxHeight: "calc(100dvh - 24px)" }
          : { width: `${customSize}px`, maxWidth: "calc(100vw - 48px)" },
    handleProps: {
      role: "separator",
      tabIndex: 0,
      "aria-orientation": isBottom ? "horizontal" : "vertical",
      "aria-label": label,
      "aria-controls": panelId,
      "aria-valuetext": `${currentSize} px`,
      "aria-keyshortcuts": isBottom
        ? "ArrowUp ArrowDown Home End"
        : "ArrowLeft ArrowRight Home End",
      title: label,
      "aria-valuemin": bounds.min,
      "aria-valuemax": bounds.max,
      "aria-valuenow": currentSize,
      onPointerDown: handlePointerDown,
      onKeyDown: handleKeyDown,
      onDoubleClick: handleDoubleClick,
    },
  };
}
