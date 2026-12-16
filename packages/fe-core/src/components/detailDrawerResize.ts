import type { DrawerSize } from "./DetailDrawerShell";

/** Smallest comfortable side-sheet width (keeps the header title readable). */
export const DRAWER_RESIZE_MIN_WIDTH = 320;
/** Smallest usable bottom-sheet height. */
export const DRAWER_RESIZE_MIN_HEIGHT = 240;
/** Arrow-key resize step; Shift amplifies it. */
export const DRAWER_RESIZE_STEP = 16;
export const DRAWER_RESIZE_STEP_LARGE = 48;

/** Tailwind `max-w-*` defaults for each shell size (used until the panel is measured). */
export const DRAWER_SIZE_FALLBACK_PX: Record<DrawerSize, number> = {
  sm: 384,
  md: 448,
  lg: 512,
  xl: 576,
  "2xl": 672,
  "3xl": 768,
  full: 896,
};

/** Default height assumed for a bottom sheet before it is measured. */
export const DRAWER_BOTTOM_FALLBACK_HEIGHT = 480;

export type DrawerResizeAxis = "width" | "height";

export interface DrawerResizeBounds {
  min: number;
  max: number;
}

export interface DrawerResizePoint {
  x: number;
  y: number;
}

/**
 * Persist user-chosen drawer sizes per size bucket, not per module: a user who
 * widens a `2xl` drawer expects the next `2xl` drawer to open at that width.
 */
export function getDrawerResizeStorageKey(axis: DrawerResizeAxis, size: DrawerSize): string {
  return axis === "height" ? "mms.detailDrawer.height.bottom" : `mms.detailDrawer.width.${size}`;
}

/**
 * Leave a visible strip of backdrop so the drawer can still be dismissed by
 * clicking outside.
 */
export function getDrawerResizeBounds(
  axis: DrawerResizeAxis,
  viewport: { width: number; height: number },
): DrawerResizeBounds {
  if (axis === "height") {
    return {
      min: DRAWER_RESIZE_MIN_HEIGHT,
      max: Math.max(DRAWER_RESIZE_MIN_HEIGHT, Math.round(viewport.height - 24)),
    };
  }
  return {
    min: DRAWER_RESIZE_MIN_WIDTH,
    max: Math.max(DRAWER_RESIZE_MIN_WIDTH, Math.round(viewport.width - 48)),
  };
}

export function clampDrawerResizeSize(value: number, bounds: DrawerResizeBounds): number {
  return Math.round(Math.min(bounds.max, Math.max(bounds.min, value)));
}

/**
 * Pointer movement converted into size growth.
 * - Side sheets: the inner edge moves with the pointer; the panel is anchored to
 *   the inline-start (left in LTR) or inline-end (right in LTR) edge.
 * - Bottom sheets: the top edge moves with the pointer.
 */
export function getDrawerResizePointerDelta(
  axis: DrawerResizeAxis,
  options: { isRightAnchored: boolean; start: DrawerResizePoint; current: DrawerResizePoint },
): number {
  if (axis === "height") return options.start.y - options.current.y;
  return options.isRightAnchored
    ? options.start.x - options.current.x
    : options.current.x - options.start.x;
}

/**
 * Keyboard delta for the arrows (Home/End are handled by the caller). Arrow
 * directions are physical so resizing feels the same in LTR and RTL layouts
 * once `isRightAnchored` has been resolved from the layout direction.
 */
export function getDrawerResizeKeyboardDelta(
  axis: DrawerResizeAxis,
  key: string,
  step: number,
  isRightAnchored: boolean,
): number | null {
  if (axis === "height") {
    if (key === "ArrowUp") return step;
    if (key === "ArrowDown") return -step;
    return null;
  }
  if (key === "ArrowLeft") return isRightAnchored ? step : -step;
  if (key === "ArrowRight") return isRightAnchored ? -step : step;
  return null;
}

/** Whether the side panel is physically anchored to the right edge. */
export function isDrawerRightAnchored(side: "start" | "end", isRtl: boolean): boolean {
  return isRtl ? side === "start" : side === "end";
}

export function readStoredDrawerResizeSize(storageKey: string): number | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (raw == null) return null;
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 ? Math.round(value) : null;
  } catch {
    return null;
  }
}

export function writeStoredDrawerResizeSize(storageKey: string, size: number): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKey, String(Math.round(size)));
  } catch {
    // Storage can be blocked (private mode / quota); resizing still works in-session.
  }
}

export function clearStoredDrawerResizeSize(storageKey: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(storageKey);
  } catch {
    // Ignore — nothing to reset if storage is unavailable.
  }
}
