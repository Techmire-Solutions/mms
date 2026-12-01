import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { buttonVariants } from "../button/Button";
import { useUiConfig } from "../theme/UiConfigContext";
import { OVERLAY_BACKDROP } from "../theme/formStyles";
import { cn } from "../utils";
import { useReturnFocus } from "./useReturnFocus";

/**
 * shadcn/ui Dialog (new-york) on `@radix-ui/react-dialog`.
 *
 * MMS deltas from stock shadcn: logical (RTL-safe) centring, the `z-modal` /
 * `z-modal-priority` stacking tokens, the shared `OVERLAY_BACKDROP`, an explicit
 * `aria-modal="true"` (Radix relies on `aria-hidden` siblings, but the route
 * announcer and print rules key off `aria-modal`), and a 44px close target.
 */
export const Dialog = DialogPrimitive.Root;
export const DialogPortal = DialogPrimitive.Portal;

export function DialogTrigger(props: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
}

export function DialogClose(props: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

export interface DialogOverlayProps extends React.ComponentProps<typeof DialogPrimitive.Overlay> {
  priority?: boolean;
}

export function DialogOverlay({ className, priority = false, ...props }: DialogOverlayProps) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      data-overlay-backdrop="true"
      className={cn(
        "fixed inset-0 overscroll-contain data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 motion-reduce:animate-none",
        priority ? "z-modal-priority" : "z-modal",
        OVERLAY_BACKDROP,
        className,
      )}
      {...props}
    />
  );
}

export interface DialogContentProps extends React.ComponentProps<typeof DialogPrimitive.Content> {
  /** Renders the corner close button (shadcn default). */
  showCloseButton?: boolean;
  /** Accessible name for the close button; defaults to the UI config label. */
  closeLabel?: string;
  /** Stacks above regular modals (e.g. a confirm raised from a form). */
  priority?: boolean;
  overlayClassName?: string;
}

export function DialogContent({
  className,
  children,
  showCloseButton = true,
  closeLabel,
  priority = false,
  overlayClassName,
  onOpenAutoFocus,
  onCloseAutoFocus,
  ...props
}: DialogContentProps) {
  const { labels } = useUiConfig();
  const returnFocus = useReturnFocus({ onOpenAutoFocus, onCloseAutoFocus });
  return (
    <DialogPortal>
      <DialogOverlay priority={priority} className={overlayClassName} />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        aria-modal="true"
        className={cn(
          "fixed start-1/2 top-1/2 grid w-dialog-mobile max-w-lg -translate-x-1/2 rtl:translate-x-1/2 -translate-y-1/2 gap-4 rounded-lg border border-border bg-background p-6 text-foreground shadow-lg outline-none duration-200 overscroll-contain data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 motion-reduce:animate-none sm:w-full",
          priority ? "z-modal-priority" : "z-modal",
          className,
        )}
        {...returnFocus}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            aria-label={closeLabel ?? labels.close}
            className={cn(
              buttonVariants({ variant: "ghost", size: "icon" }),
              "absolute end-2 top-2 text-muted-foreground",
            )}
          >
            <X aria-hidden="true" />
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPortal>
  );
}

export function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-2 text-center sm:text-start", className)}
      {...props}
    />
  );
}

export function DialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn("flex flex-col-reverse gap-2 sm:flex-row sm:justify-end", className)}
      {...props}
    />
  );
}

/** With `asChild` the consumer owns the title element and its typography. */
export function DialogTitle({
  className,
  asChild,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      asChild={asChild}
      className={cn(!asChild && "text-lg font-semibold leading-none text-balance", className)}
      {...props}
    />
  );
}

export function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn("text-sm text-muted-foreground text-pretty", className)}
      {...props}
    />
  );
}
