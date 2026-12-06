import * as React from "react";
import * as SheetPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { buttonVariants } from "../button/Button";
import { useReturnFocus } from "../modal/useReturnFocus";
import { useUiConfig } from "../theme/UiConfigContext";
import { OVERLAY_BACKDROP } from "../theme/formStyles";
import { cn } from "../utils";

/**
 * shadcn/ui Sheet (new-york) on `@radix-ui/react-dialog`.
 *
 * MMS deltas: logical sides (`start` / `end` mirror in RTL instead of shadcn's
 * physical left/right), `aria-modal="true"`, the `z-modal` token, the shared
 * backdrop, focus return for controlled sheets and a 44px close button.
 */
export const Sheet = SheetPrimitive.Root;
export const SheetPortal = SheetPrimitive.Portal;

export function SheetTrigger(props: React.ComponentProps<typeof SheetPrimitive.Trigger>) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />;
}

export function SheetClose(props: React.ComponentProps<typeof SheetPrimitive.Close>) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />;
}

export function SheetOverlay({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Overlay>) {
  return (
    <SheetPrimitive.Overlay
      data-slot="sheet-overlay"
      data-overlay-backdrop="true"
      className={cn(
        "fixed inset-0 z-modal overscroll-contain data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 motion-reduce:animate-none",
        OVERLAY_BACKDROP,
        className,
      )}
      {...props}
    />
  );
}

export type SheetSide = "start" | "end" | "top" | "bottom";

const SIDE_CLASSES: Record<SheetSide, string> = {
  end: "inset-y-0 end-0 h-full w-3/4 border-s pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] sm:max-w-sm data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right rtl:data-[state=closed]:slide-out-to-left rtl:data-[state=open]:slide-in-from-left",
  start:
    "inset-y-0 start-0 h-full w-3/4 border-e pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] sm:max-w-sm data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left rtl:data-[state=closed]:slide-out-to-right rtl:data-[state=open]:slide-in-from-right",
  top: "inset-x-0 top-0 h-auto border-b pt-[env(safe-area-inset-top)] data-[state=closed]:slide-out-to-top data-[state=open]:slide-in-from-top",
  bottom:
    "inset-x-0 bottom-0 h-auto border-t pb-[env(safe-area-inset-bottom)] data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom",
};

export interface SheetContentProps extends React.ComponentProps<typeof SheetPrimitive.Content> {
  side?: SheetSide;
  showCloseButton?: boolean;
  closeLabel?: string;
  overlayClassName?: string;
}

export function SheetContent({
  className,
  children,
  side = "end",
  showCloseButton = true,
  closeLabel,
  overlayClassName,
  onOpenAutoFocus,
  onCloseAutoFocus,
  ...props
}: SheetContentProps) {
  const { labels } = useUiConfig();
  const returnFocus = useReturnFocus({ onOpenAutoFocus, onCloseAutoFocus });
  return (
    <SheetPortal>
      <SheetOverlay className={overlayClassName} />
      <SheetPrimitive.Content
        data-slot="sheet-content"
        aria-modal="true"
        className={cn(
          "fixed z-modal flex flex-col gap-4 bg-background text-foreground shadow-lg outline-none overscroll-contain transition ease-in-out data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:duration-300 data-[state=open]:duration-500 motion-reduce:animate-none",
          SIDE_CLASSES[side],
          className,
        )}
        {...returnFocus}
        {...props}
      >
        {children}
        {showCloseButton && (
          <SheetPrimitive.Close
            data-slot="sheet-close"
            aria-label={closeLabel ?? labels.close}
            className={cn(
              buttonVariants({ variant: "ghost", size: "icon" }),
              "absolute end-2 top-2 text-muted-foreground",
            )}
          >
            <X aria-hidden="true" />
          </SheetPrimitive.Close>
        )}
      </SheetPrimitive.Content>
    </SheetPortal>
  );
}

export function SheetHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-header"
      className={cn("flex flex-col gap-1.5 p-4", className)}
      {...props}
    />
  );
}

export function SheetFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn("mt-auto flex flex-col gap-2 p-4", className)}
      {...props}
    />
  );
}

/** With `asChild` the consumer owns the title element and its typography. */
export function SheetTitle({
  className,
  asChild,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Title>) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      asChild={asChild}
      className={cn(!asChild && "font-semibold text-foreground", className)}
      {...props}
    />
  );
}

export function SheetDescription({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Description>) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}
