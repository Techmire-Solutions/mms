import { useEffect, useState, type RefObject } from "react";

export interface InlineOverflow {
  /** Content is hidden before the visible area (left in LTR, right in RTL). */
  start: boolean;
  /** Content is hidden after the visible area. */
  end: boolean;
}

const NONE: InlineOverflow = { start: false, end: false };

/**
 * Tracks which inline edges of a horizontal scroller hide content.
 * `contentKey` re-measures when the content changes without a resize.
 */
export function useInlineOverflow(
  ref: RefObject<HTMLElement | null>,
  contentKey: string,
): InlineOverflow {
  const [overflow, setOverflow] = useState<InlineOverflow>(NONE);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      // `scrollLeft` is negative in RTL, so the distance from the start is its magnitude.
      const offset = Math.abs(el.scrollLeft);
      const start = offset > 1;
      const end = el.scrollWidth - el.clientWidth - offset > 1;
      setOverflow((prev) => (prev.start === start && prev.end === end ? prev : { start, end }));
    };
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(el);
    for (const child of el.children) observer?.observe(child);
    return () => {
      el.removeEventListener("scroll", measure);
      observer?.disconnect();
    };
  }, [ref, contentKey]);

  return overflow;
}
