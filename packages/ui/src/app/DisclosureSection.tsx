import React, { type ElementType, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "../utils";

export interface DisclosureSectionProps {
  /** DOM id of the `<details>` element (error-jump target). */
  id: string;
  title: ReactNode;
  /** One-line state shown next to the title, e.g. "No fee" or "Sat, Sun". */
  summary?: ReactNode;
  icon?: ElementType;
  /** Controlled open state. Omit for an uncontrolled section. */
  open?: boolean;
  /** Called only for user toggles, never for changes that mirror `open`. */
  onOpenChange?: (open: boolean) => void;
  /** Forces the section open and switches the chrome to the error tone. */
  hasError?: boolean;
  /** Visible + accessible label shown in the summary while `hasError` is set. */
  errorLabel?: string;
  className?: string;
  children: ReactNode;
}

/**
 * Collapsible form section on native `<details>/<summary>` (modern-web-guidance `accordion`):
 * the browser owns keyboard/AT semantics and find-in-page; the marker sits before the label and
 * rotates for RTL. No heading inside `<summary>` (screen readers drop it).
 */
export function DisclosureSection({
  id,
  title,
  summary,
  icon: Icon,
  open,
  onOpenChange,
  hasError = false,
  errorLabel,
  className,
  children,
}: DisclosureSectionProps): React.JSX.Element {
  const effectiveOpen = open === undefined ? (hasError ? true : undefined) : open || hasError;

  const handleToggle = (event: React.SyntheticEvent<HTMLDetailsElement>) => {
    const next = event.currentTarget.open;
    // `toggle` also fires after React applies the `open` prop; only report real user changes.
    if (effectiveOpen !== undefined && next === effectiveOpen) return;
    onOpenChange?.(next);
  };

  return (
    <details
      id={id}
      open={effectiveOpen}
      onToggle={handleToggle}
      data-error={hasError ? "true" : undefined}
      className={cn(
        "group rounded-2xl border bg-card text-start shadow-sm",
        hasError ? "border-destructive/50" : "border-border/60",
        className,
      )}
    >
      <summary
        className={cn(
          "flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-2 rounded-2xl px-4 py-2",
          "[&::-webkit-details-marker]:hidden hover:bg-muted/30",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20",
        )}
      >
        <ChevronDown
          aria-hidden="true"
          className="size-4 shrink-0 -rotate-90 text-muted-foreground motion-safe:transition-transform rtl:rotate-90 group-open:rotate-0"
        />
        {Icon ? (
          <span
            aria-hidden="true"
            className={cn(
              "flex size-6 shrink-0 items-center justify-center rounded-lg",
              hasError ? "bg-destructive/10" : "bg-primary/10",
            )}
          >
            <Icon className={cn("size-3.5", hasError ? "text-destructive" : "text-primary")} />
          </span>
        ) : null}
        <span className="min-w-0 text-sm font-semibold text-foreground">{title}</span>
        {summary ? (
          <span className="min-w-0 flex-1 basis-auto text-pretty text-xs text-muted-foreground max-md:basis-full max-md:ps-12">
            {summary}
          </span>
        ) : (
          <span className="flex-1" />
        )}
        {hasError && errorLabel ? (
          <span className="shrink-0 rounded-full bg-destructive/10 px-2 py-0.5 text-2xs font-semibold text-destructive">
            {errorLabel}
          </span>
        ) : null}
      </summary>
      <div className="space-y-3 px-4 pb-4 pt-1">{children}</div>
    </details>
  );
}

DisclosureSection.displayName = "DisclosureSection";
