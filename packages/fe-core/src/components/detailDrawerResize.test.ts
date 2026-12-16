import { afterEach, describe, expect, it } from "vitest";
import {
  DRAWER_RESIZE_MIN_HEIGHT,
  DRAWER_RESIZE_MIN_WIDTH,
  clampDrawerResizeSize,
  clearStoredDrawerResizeSize,
  getDrawerResizeBounds,
  getDrawerResizeKeyboardDelta,
  getDrawerResizePointerDelta,
  getDrawerResizeStorageKey,
  isDrawerRightAnchored,
  readStoredDrawerResizeSize,
  writeStoredDrawerResizeSize,
} from "./detailDrawerResize";

afterEach(() => {
  window.localStorage.clear();
});

describe("drawer resize helpers", () => {
  it("keeps a visible backdrop margin when computing bounds", () => {
    expect(getDrawerResizeBounds("width", { width: 1200, height: 800 })).toEqual({
      min: DRAWER_RESIZE_MIN_WIDTH,
      max: 1152,
    });
    expect(getDrawerResizeBounds("height", { width: 1200, height: 800 })).toEqual({
      min: DRAWER_RESIZE_MIN_HEIGHT,
      max: 776,
    });
  });

  it("never returns a max below the minimum on a tiny viewport", () => {
    const bounds = getDrawerResizeBounds("width", { width: 200, height: 200 });
    expect(bounds.max).toBe(DRAWER_RESIZE_MIN_WIDTH);
  });

  it("clamps and rounds sizes to pixel integers", () => {
    const bounds = { min: 320, max: 900 };
    expect(clampDrawerResizeSize(100, bounds)).toBe(320);
    expect(clampDrawerResizeSize(1500, bounds)).toBe(900);
    expect(clampDrawerResizeSize(500.6, bounds)).toBe(501);
  });

  it("converts pointer motion into size growth for both anchors", () => {
    // Right-anchored (LTR end): dragging the inner edge left grows the drawer.
    expect(
      getDrawerResizePointerDelta("width", {
        isRightAnchored: true,
        start: { x: 600, y: 0 },
        current: { x: 500, y: 0 },
      }),
    ).toBe(100);
    // Left-anchored (LTR start): dragging the inner edge right grows the drawer.
    expect(
      getDrawerResizePointerDelta("width", {
        isRightAnchored: false,
        start: { x: 600, y: 0 },
        current: { x: 700, y: 0 },
      }),
    ).toBe(100);
    // Bottom sheet: dragging the top edge up grows the drawer.
    expect(
      getDrawerResizePointerDelta("height", {
        isRightAnchored: false,
        start: { x: 0, y: 700 },
        current: { x: 0, y: 600 },
      }),
    ).toBe(100);
  });

  it("maps physically intuitive arrow keys to deltas for both anchors", () => {
    expect(getDrawerResizeKeyboardDelta("width", "ArrowLeft", 16, true)).toBe(16);
    expect(getDrawerResizeKeyboardDelta("width", "ArrowRight", 16, true)).toBe(-16);
    expect(getDrawerResizeKeyboardDelta("width", "ArrowRight", 16, false)).toBe(16);
    expect(getDrawerResizeKeyboardDelta("width", "ArrowLeft", 16, false)).toBe(-16);
    expect(getDrawerResizeKeyboardDelta("height", "ArrowUp", 16, false)).toBe(16);
    expect(getDrawerResizeKeyboardDelta("height", "ArrowDown", 16, false)).toBe(-16);
    expect(getDrawerResizeKeyboardDelta("height", "Home", 16, false)).toBeNull();
  });

  it("resolves right anchor from side and layout direction", () => {
    expect(isDrawerRightAnchored("end", false)).toBe(true);
    expect(isDrawerRightAnchored("start", false)).toBe(false);
    expect(isDrawerRightAnchored("end", true)).toBe(false);
    expect(isDrawerRightAnchored("start", true)).toBe(true);
  });

  it("persists width per size bucket and height for bottom sheets", () => {
    expect(getDrawerResizeStorageKey("width", "md")).toBe("mms.detailDrawer.width.md");
    expect(getDrawerResizeStorageKey("height", "md")).toBe("mms.detailDrawer.height.bottom");

    const key = getDrawerResizeStorageKey("width", "xl");
    expect(readStoredDrawerResizeSize(key)).toBeNull();
    writeStoredDrawerResizeSize(key, 640.4);
    expect(readStoredDrawerResizeSize(key)).toBe(640);
    clearStoredDrawerResizeSize(key);
    expect(readStoredDrawerResizeSize(key)).toBeNull();
  });

  it("ignores corrupt stored values", () => {
    const key = getDrawerResizeStorageKey("width", "sm");
    window.localStorage.setItem(key, "not-a-number");
    expect(readStoredDrawerResizeSize(key)).toBeNull();
    window.localStorage.setItem(key, "-20");
    expect(readStoredDrawerResizeSize(key)).toBeNull();
  });
});
