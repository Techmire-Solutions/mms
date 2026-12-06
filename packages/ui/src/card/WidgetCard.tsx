import React from "react";
import { cn } from "../utils";
import { Card, type CardAccentColor } from "./Card";

export interface WidgetCardProps extends React.HTMLAttributes<HTMLDivElement> {
  accentColor?: CardAccentColor;
  children: React.ReactNode;
  ariaLabelledby?: string;
  ref?: React.Ref<HTMLDivElement>;
  /** Optional narrative/AI summary text displayed at the bottom of the widget. */
  narrativeText?: string;
}

/**
 * WidgetCard is a design system primitive that wraps the Card component.
 * It provides interactive dashboard-specific styles (e.g. lift on hover) and color accent stripes.
 */
export function WidgetCard({
  className,
  accentColor,
  ariaLabelledby,
  children,
  ref,
  narrativeText,
  role,
  ...props
}: WidgetCardProps) {
  return (
    <Card
      ref={ref}
      accentColor={accentColor}
      className={cn(
        // WidgetCardHeader reserves the stripe inset itself (so its divider and tint
        // reach the stripe) and bodies bring their own padding; Card's inset on top
        // pushed widget content ~48px from the start edge vs ~20px from the end.
        "ps-0",
        "hover:-translate-y-1 hover:shadow-surface-lg transition-all duration-300 text-start",
        accentColor === "destructive" && "border-destructive/30 hover:border-destructive/55",
        className,
      )}
      role={role ?? (ariaLabelledby ? "group" : undefined)}
      aria-labelledby={ariaLabelledby}
      {...props}
    >
      {children}
      {narrativeText && (
        <p className="text-xs text-muted-foreground leading-relaxed border-t border-border/30 pt-2 mt-2">
          {narrativeText}
        </p>
      )}
    </Card>
  );
}

WidgetCard.displayName = "WidgetCard";
