import React, { Suspense } from "react";
import { ModuleDrawerLoadingSkeleton } from "./ModuleOverlayLoadingChrome";
import type { DrawerSide, DrawerSize } from "./DetailDrawerShell";

export interface DetailDrawerOverlayProps {
  /** Must match the lazy drawer's own `size` so the fallback never jumps width. */
  size?: DrawerSize;
  /** Must match the lazy drawer's own `side`. */
  side?: DrawerSide;
  children: React.ReactNode;
}

/**
 * The fallback half of {@link DetailDrawerOverlay}, for boundaries that mix a lazy
 * drawer with other lazy overlays and so cannot own a drawer-only boundary.
 * Prefer `DetailDrawerOverlay` unless the `Suspense` genuinely spans both.
 */
export function DetailDrawerLoadingFallback({
  size = "md",
  side = "responsive",
}: {
  size?: DrawerSize;
  side?: DrawerSide;
} = {}): React.JSX.Element {
  return <ModuleDrawerLoadingSkeleton size={size} side={side} />;
}

/**
 * Suspense boundary for a lazily-loaded detail drawer.
 *
 * Pairs the boundary with {@link ModuleDrawerLoadingSkeleton} so overlay layers
 * stop repeating `Suspense fallback={<ModuleDrawerLoadingSkeleton />}` and
 * cannot drift from the drawer's real size/side.
 */
export function DetailDrawerOverlay({
  size = "md",
  side = "responsive",
  children,
}: DetailDrawerOverlayProps): React.JSX.Element {
  return (
    <Suspense fallback={<DetailDrawerLoadingFallback size={size} side={side} />}>
      {children}
    </Suspense>
  );
}
