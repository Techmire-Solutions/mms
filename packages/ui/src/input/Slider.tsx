import * as React from "react";
import * as SliderPrimitive from "@radix-ui/react-slider";
import { cn } from "../utils";

export interface SliderProps extends React.ComponentProps<typeof SliderPrimitive.Root> {
  /**
   * Optional custom formatter for aria-valuetext to announce human-readable
   * units to assistive screen readers (e.g. (v) => `${v}%`).
   * Modern Web Guidance: slider.
   */
  formatValueText?: (value: number) => string;
}

export const Slider = ({
  ref,
  className,
  formatValueText,
  value,
  defaultValue,
  ...props
}: SliderProps) => {
  const values = value ?? defaultValue ?? [0];
  const thumbCount = Array.isArray(values) && values.length > 0 ? values.length : 1;

  return (
    <SliderPrimitive.Root
      data-slot="slider"
      ref={ref}
      value={value}
      defaultValue={defaultValue}
      className={cn(
        "relative flex w-full touch-none select-none items-center data-[disabled]:opacity-50 data-[orientation=vertical]:h-full data-[orientation=vertical]:min-h-44 data-[orientation=vertical]:w-auto data-[orientation=vertical]:flex-col",
        className,
      )}
      {...props}
    >
      <SliderPrimitive.Track
        data-slot="slider-track"
        className="relative grow overflow-hidden rounded-full bg-muted data-[orientation=horizontal]:h-1.5 data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-1.5"
      >
        <SliderPrimitive.Range
          data-slot="slider-range"
          className="absolute bg-primary data-[orientation=horizontal]:h-full data-[orientation=vertical]:w-full"
        />
      </SliderPrimitive.Track>
      {Array.from({ length: thumbCount }).map((_, index) => {
        const thumbValue = Array.isArray(values) ? values[index] : undefined;
        const valueText =
          typeof thumbValue === "number" && formatValueText
            ? formatValueText(thumbValue)
            : undefined;

        return (
          <SliderPrimitive.Thumb
            data-slot="slider-thumb"
            key={index}
            aria-label={props["aria-label"]}
            aria-valuetext={valueText}
            className="relative block size-4 shrink-0 rounded-full border border-primary bg-background shadow-sm transition-[color,box-shadow] hover:ring-4 hover:ring-ring/50 focus-visible:outline-hidden focus-visible:ring-4 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 after:absolute after:start-1/2 after:top-1/2 after:h-11 after:w-11 after:-translate-x-1/2 rtl:after:translate-x-1/2 after:-translate-y-1/2 after:content-['']"
          />
        );
      })}
    </SliderPrimitive.Root>
  );
};
Slider.displayName = SliderPrimitive.Root.displayName;
