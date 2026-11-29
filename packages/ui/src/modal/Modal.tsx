import React from "react";
import { X } from "lucide-react";
import { Button } from "../button/Button";
import { cn } from "../utils";
import { useUiConfig } from "../theme/UiConfigContext";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "./Dialog";

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  /** Accessible name for a dialog rendered without a `title` (WCAG 4.1.2). */
  ariaLabel?: string;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode | React.ComponentType<{ className?: string }>;
  size?: "sm" | "md" | "lg" | "xl" | "2xl";
  headerExtra?: React.ReactNode;
  footer?: React.ReactNode;
  dismissible?: boolean;
  priority?: boolean;
  className?: string;
  children: React.ReactNode;
}

const SIZE_MAP = {
  sm: "max-w-sm",
  md: "max-w-lg",
  lg: "max-w-2xl",
  xl: "max-w-4xl",
  "2xl": "max-w-6xl",
};

/**
 * Presentational modal on the shadcn Dialog (Radix): focus trap, focus return,
 * scroll lock, Escape and outside-press dismissal come from Radix. A
 * non-dismissible modal swallows both so the user must resolve it.
 */
export function Modal({
  open,
  onClose,
  title,
  subtitle,
  icon,
  size = "md",
  headerExtra,
  footer,
  dismissible = true,
  priority = false,
  className,
  ariaLabel,
  children,
}: ModalProps): React.JSX.Element {
  const { labels } = useUiConfig();
  const blockDismiss = (event: Event) => {
    if (!dismissible) event.preventDefault();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && dismissible) onClose();
      }}
    >
      <DialogContent
        priority={priority}
        showCloseButton={false}
        {...(subtitle ? {} : { "aria-describedby": undefined })}
        onEscapeKeyDown={blockDismiss}
        onInteractOutside={blockDismiss}
        className={cn(
          "flex max-h-modal w-dialog-mobile flex-col gap-0 rounded-xl bg-card p-0 text-card-foreground shadow-2xl sm:w-full",
          SIZE_MAP[size],
          className,
        )}
      >
        {!title && <DialogTitle className="sr-only">{ariaLabel}</DialogTitle>}
        {(title || dismissible) && (
          <div className="flex items-start justify-between border-b border-border p-5">
            <div className="flex items-center gap-3">
              {icon && (
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary [&_svg]:size-5">
                  {React.isValidElement(icon)
                    ? icon
                    : React.createElement(icon as React.ComponentType<{ className?: string }>, {
                        className: "h-5 w-5",
                      })}
                </div>
              )}
              <div className="space-y-1">
                {title && <DialogTitle className="tracking-tight">{title}</DialogTitle>}
                {subtitle && <DialogDescription className="text-xs">{subtitle}</DialogDescription>}
              </div>
            </div>

            <div className="flex items-center gap-2">
              {headerExtra}
              {dismissible && (
                <DialogClose asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="text-muted-foreground hover:text-foreground"
                    aria-label={labels.close}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </DialogClose>
              )}
            </div>
          </div>
        )}

        <div className="overflow-y-auto p-5">{children}</div>

        {footer && (
          <div className="flex items-center justify-end gap-3 border-t border-border bg-muted/30 px-5 py-4">
            {footer}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
