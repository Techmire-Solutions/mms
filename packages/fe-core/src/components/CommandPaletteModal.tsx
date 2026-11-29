import React from "react";
import { cn, CommandDialog, CommandInput } from "@mms/ui";

export interface CommandPaletteModalProps {
  open: boolean;
  onClose: () => void;
  ariaLabel: string;
  searchPlaceholder: string;
  query: string;
  onQueryChange: (query: string) => void;
  screenReaderAnnouncement?: string;
  /** The results, normally a `CommandResultsList` (cmdk groups and items). */
  children: React.ReactNode;
  footerTitle?: string;
  footerTrailing?: React.ReactNode;
  className?: string;
  dialogClassName?: string;
}

/**
 * Global command palette on the shadcn `CommandDialog` (Radix Dialog + cmdk).
 * Radix owns the focus trap, Escape and focus return; cmdk owns the active
 * result and arrow / Enter keys. Callers filter (`shouldFilter={false}`).
 */
export function CommandPaletteModal({
  open,
  onClose,
  ariaLabel,
  searchPlaceholder,
  query,
  onQueryChange,
  screenReaderAnnouncement,
  children,
  footerTitle,
  footerTrailing,
  className,
  dialogClassName,
}: CommandPaletteModalProps): React.JSX.Element {
  return (
    <CommandDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={ariaLabel}
      shouldFilter={false}
      className={cn("rounded-xl surface-overlay", dialogClassName)}
      commandClassName={className}
    >
      <CommandInput
        value={query}
        onValueChange={onQueryChange}
        placeholder={searchPlaceholder}
        aria-label={searchPlaceholder}
        wrapperClassName="border-border/60"
        trailing={
          <kbd className="hidden sm:inline-flex items-center gap-1 rounded border border-border bg-muted/60 px-2 py-0.5 text-2xs font-mono font-bold text-muted-foreground select-none">
            ESC
          </kbd>
        }
      />

      {screenReaderAnnouncement ? (
        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {screenReaderAnnouncement}
        </div>
      ) : null}

      {children}

      {/* Footer Shortcuts Bar */}
      {footerTitle || footerTrailing ? (
        <div className="border-t border-border/50 px-4 py-2 bg-muted/30 flex items-center justify-between text-3xs text-muted-foreground font-medium select-none">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <kbd className="rounded border border-border bg-background px-1 py-0.2 font-mono text-2xs">
                ↑
              </kbd>
              <kbd className="rounded border border-border bg-background px-1 py-0.2 font-mono text-2xs">
                ↓
              </kbd>
            </span>
            <span className="flex items-center gap-1">
              <kbd className="rounded border border-border bg-background px-1 py-0.2 font-mono text-2xs">
                ↵
              </kbd>
            </span>
          </div>
          {footerTrailing ??
            (footerTitle ? (
              <span className="hidden sm:inline font-semibold">{footerTitle}</span>
            ) : null)}
        </div>
      ) : null}
    </CommandDialog>
  );
}
