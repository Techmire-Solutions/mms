import * as React from "react";
import { Drawer as DrawerPrimitive } from "vaul";
import { useReturnFocus } from "../modal/useReturnFocus";
import { OVERLAY_BACKDROP } from "../theme/formStyles";
import { cn } from "../utils";

/**
 * shadcn/ui Drawer (new-york) on `vaul`: the mobile bottom sheet with native
 * drag-to-dismiss. MMS deltas: `aria-modal="true"`, the `z-modal` token, the
 * shared backdrop, focus return for controlled drawers.
 */
export function Drawer(props: React.ComponentProps<typeof DrawerPrimitive.Root>) {
  return <DrawerPrimitive.Root data-slot="drawer" {...props} />;
}

export const DrawerPortal = DrawerPrimitive.Portal;

export function DrawerTrigger(props: React.ComponentProps<typeof DrawerPrimitive.Trigger>) {
  return <DrawerPrimitive.Trigger data-slot="drawer-trigger" {...props} />;
}

export function DrawerClose(props: React.ComponentProps<typeof DrawerPrimitive.Close>) {
  return <DrawerPrimitive.Close data-slot="drawer-close" {...props} />;
}

export function DrawerOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DrawerPrimitive.Overlay>) {
  return (
    <DrawerPrimitive.Overlay
      data-slot="drawer-overlay"
      data-overlay-backdrop="true"
      className={cn("fixed inset-0 z-modal overscroll-contain", OVERLAY_BACKDROP, className)}
      {...props}
    />
  );
}

export interface DrawerContentProps extends React.ComponentProps<typeof DrawerPrimitive.Content> {
  overlayClassName?: string;
}

export function DrawerContent({
  className,
  children,
  overlayClassName,
  onOpenAutoFocus,
  onCloseAutoFocus,
  ...props
}: DrawerContentProps) {
  const returnFocus = useReturnFocus({ onOpenAutoFocus, onCloseAutoFocus });
  return (
    <DrawerPortal>
      <DrawerOverlay className={overlayClassName} />
      <DrawerPrimitive.Content
        data-slot="drawer-content"
        aria-modal="true"
        className={cn(
          "group/drawer-content fixed inset-x-0 bottom-0 z-modal mt-24 flex h-auto max-h-drawer flex-col rounded-t-3xl border-t bg-background text-foreground outline-none overscroll-contain ps-[env(safe-area-inset-left)] pe-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)]",
          className,
        )}
        {...returnFocus}
        {...props}
      >
        <div
          data-slot="drawer-handle"
          aria-hidden="true"
          className="mx-auto mt-3 mb-1 h-1.5 w-12 shrink-0 rounded-full bg-muted"
        />
        {children}
      </DrawerPrimitive.Content>
    </DrawerPortal>
  );
}

export function DrawerHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="drawer-header"
      className={cn("flex flex-col gap-1.5 p-4 text-center sm:text-start", className)}
      {...props}
    />
  );
}

export function DrawerFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="drawer-footer"
      className={cn("mt-auto flex flex-col gap-2 p-4", className)}
      {...props}
    />
  );
}

/** With `asChild` the consumer owns the title element and its typography. */
export function DrawerTitle({
  className,
  asChild,
  ...props
}: React.ComponentProps<typeof DrawerPrimitive.Title>) {
  return (
    <DrawerPrimitive.Title
      data-slot="drawer-title"
      asChild={asChild}
      className={cn(!asChild && "font-semibold text-foreground", className)}
      {...props}
    />
  );
}

export function DrawerDescription({
  className,
  ...props
}: React.ComponentProps<typeof DrawerPrimitive.Description>) {
  return (
    <DrawerPrimitive.Description
      data-slot="drawer-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}
