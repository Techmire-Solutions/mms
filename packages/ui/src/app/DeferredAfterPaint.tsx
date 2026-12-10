import React, { useEffect, useState } from "react";

export interface DeferredAfterPaintProps {
  children: React.ReactNode;
  /**
   * What occupies the slot during the first commit. Nothing by default: callers
   * that defer above-the-fold content pass a placeholder with the same box
   * height as the real content, so the swap cannot shift the layout.
   */
  fallback?: React.ReactNode;
  /** Extra milliseconds after the first paint, for callers that want a wider gap. */
  delayMs?: number;
}

/**
 * Defers a subtree past the browser's first paint.
 *
 * A React commit is atomic: everything rendered in the same commit is painted
 * together, so a heavy child delays the paint of its already-cheap siblings
 * (observed on the tenant dashboard — the greeting `<h1>` is the LCP element but
 * only painted once the metric grid and widget tiers had rendered). Mounting the
 * heavy subtree from an effect turns that one long commit into a cheap first
 * paint followed by a separate task, which is what the LCP/TBT metrics model.
 *
 * This is *not* a lazy-loading mechanism — the children's code is expected to be
 * in the same chunk. Use `LazyDeferredView` when the cost being avoided is the
 * network fetch, and this component when the cost is the render itself.
 */
export function DeferredAfterPaint({
  children,
  fallback = null,
  delayMs = 0,
}: DeferredAfterPaintProps): React.JSX.Element {
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    if (isReady) return;
    // A timer (rather than a microtask or a state update during render) guarantees
    // the first commit has been handed to the browser before the heavy render
    // starts; `requestAnimationFrame` can still fire before the first paint.
    const timer = setTimeout(() => setIsReady(true), delayMs);
    return () => clearTimeout(timer);
  }, [isReady, delayMs]);

  return <>{isReady ? children : fallback}</>;
}

export default DeferredAfterPaint;
