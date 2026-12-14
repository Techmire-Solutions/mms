import React, { useId } from "react";
import { cn, Drawer, DrawerContent, DrawerTitle, Sheet, SheetContent, SheetTitle } from "@mms/ui";
import { useMediaQuery } from "../tenant";
import { DetailDrawerHeader } from "./DetailDrawerHeader";
import { focusPanelOnOpen } from "./panelFocus";
import {
  DetailDrawerArchivedBanner,
  DetailDrawerRestoreOrEditAction,
} from "./DetailDrawerArchiveChrome";
import { DRAWER_SIZE_MAP, getDrawerPanelBorder } from "./drawerVariants";

export type DrawerSide = "start" | "end" | "bottom" | "responsive";
export type DrawerSize = "sm" | "md" | "lg" | "xl" | "2xl" | "3xl" | "full";

export interface DrawerProps {
  open?: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  badge?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  size?: DrawerSize;
  side?: DrawerSide;
  headerActions?: React.ReactNode;
  headerExtra?: React.ReactNode;
  footer?: React.ReactNode;
  archiveBanner?: React.ReactNode;
  children: React.ReactNode;
  ariaLabel?: string;
  className?: string;
  contentClassName?: string;
}

/**
 * Record drawer on shadcn primitives: a Radix `Sheet` from the start/end edge on
 * desktop and a vaul `Drawer` (bottom sheet with native drag-to-dismiss) below
 * `sm` when `side` is `bottom` or `responsive`. Focus trap, focus return, scroll
 * lock, Escape and outside-press come from Radix; nested Radix dialogs stack.
 */
export function DetailDrawerShell({
  open = true,
  onClose,
  title,
  subtitle,
  badge,
  icon: Icon,
  size = "md",
  side = "responsive",
  headerActions,
  headerExtra,
  footer,
  archiveBanner,
  children,
  ariaLabel,
  className,
  contentClassName,
}: DrawerProps): React.JSX.Element | null {
  const isDesktop = useMediaQuery("(min-width: 640px)");
  const titleId = useId();
  const isBottom = side === "bottom" || (side === "responsive" && !isDesktop);
  const handleOpenChange = (next: boolean): void => {
    if (!next) onClose();
  };
  // An explicit ariaLabel wins over the visible title, as before.
  const labelProps = ariaLabel ? { "aria-label": ariaLabel, "aria-labelledby": undefined } : {};
  const TitleSlot = isBottom ? DrawerTitle : SheetTitle;

  const body = (
    <>
      {title ? (
        <DetailDrawerHeader
          titleId={titleId}
          title={
            <TitleSlot asChild>
              <span>{title}</span>
            </TitleSlot>
          }
          subtitle={subtitle}
          badge={badge}
          icon={Icon}
          headerActions={headerActions}
          headerExtra={headerExtra}
          onClose={onClose}
          isDesktop={isDesktop}
        />
      ) : (
        <TitleSlot className="sr-only">{ariaLabel}</TitleSlot>
      )}

      {archiveBanner ? <div className="px-5 pt-3">{archiveBanner}</div> : null}

      <div
        className={cn(
          "relative flex-1 overflow-y-auto overscroll-contain scroll-state-container px-5 py-5 space-y-6",
          contentClassName,
        )}
      >
        <div className="scroll-indicator-top" aria-hidden="true" />
        {children}
        <div className="scroll-indicator-bottom" aria-hidden="true" />
      </div>

      {footer && (
        <div className="px-5 py-4 border-t border-border/30 bg-muted/20 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 flex-shrink-0">
          {footer}
        </div>
      )}
    </>
  );

  const panelClass =
    "min-w-0 max-w-full gap-0 bg-card p-0 text-start shadow-drawer border-foreground/12";

  if (isBottom) {
    return (
      <Drawer open={open} onOpenChange={handleOpenChange}>
        <DrawerContent
          aria-describedby={undefined}
          {...labelProps}
          tabIndex={-1}
          onOpenAutoFocus={focusPanelOnOpen}
          className={cn(panelClass, className)}
        >
          {body}
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent
        side={side === "start" ? "start" : "end"}
        showCloseButton={false}
        aria-describedby={undefined}
        {...labelProps}
        tabIndex={-1}
        onOpenAutoFocus={focusPanelOnOpen}
        className={cn(
          panelClass,
          "w-full",
          getDrawerPanelBorder(side),
          DRAWER_SIZE_MAP[size],
          className,
        )}
      >
        {body}
      </SheetContent>
    </Sheet>
  );
}

DetailDrawerShell.Header = DetailDrawerHeader;
DetailDrawerShell.ArchiveBanner = DetailDrawerArchivedBanner;
DetailDrawerShell.RestoreOrEditAction = DetailDrawerRestoreOrEditAction;
