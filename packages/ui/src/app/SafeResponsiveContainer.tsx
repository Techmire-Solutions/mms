import React, { useEffect, useRef, useState } from "react";
import { ResponsiveContainer, type ResponsiveContainerProps } from "recharts";

type SafeResponsiveContainerProps = Omit<ResponsiveContainerProps, "width" | "height"> & {
  width?: number | string;
  height?: number | string;
  /** Accessible label rendered as role="img" + aria-label on the wrapper (WCAG 1.1.1). */
  ariaLabel?: string;
};

/**
 * Delays Recharts mounting until the container has real dimensions.
 * This avoids zero-width warnings while report tabs animate into view.
 */
export function SafeResponsiveContainer({
  width = "100%",
  height,
  ariaLabel,
  onResize,
  children,
  ...props
}: SafeResponsiveContainerProps): React.JSX.Element {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onResizeRef = useRef(onResize);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    onResizeRef.current = onResize;
  }, [onResize]);

  useEffect(() => {
    if (size.width > 0 && size.height > 0) {
      onResizeRef.current?.(size.width, size.height);
    }
  }, [size.width, size.height]);

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;

    const commitSize = (rawWidth: number, rawHeight: number): void => {
      const nextWidth = Math.round(rawWidth);
      const nextHeight = Math.round(rawHeight);
      setSize((prev) =>
        prev.width === nextWidth && prev.height === nextHeight
          ? prev
          : { width: nextWidth, height: nextHeight },
      );
    };

    const rect = node.getBoundingClientRect();
    commitSize(rect.width, rect.height);

    if (typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        commitSize(entry.contentRect.width, entry.contentRect.height);
      }
    });

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const wrapperStyle: React.CSSProperties = {
    width,
    height,
    minWidth: 0,
    minHeight: typeof height === "number" ? height : 1,
  };

  return (
    <div
      ref={containerRef}
      style={wrapperStyle}
      role={ariaLabel ? "img" : undefined}
      aria-label={ariaLabel}
    >
      {size.width > 0 && size.height > 0 ? (
        <ResponsiveContainer
          {...props}
          width={size.width}
          height={size.height}
          minWidth={1}
          minHeight={1}
          initialDimension={{ width: size.width, height: size.height }}
        >
          {children}
        </ResponsiveContainer>
      ) : null}
    </div>
  );
}

export default SafeResponsiveContainer;
