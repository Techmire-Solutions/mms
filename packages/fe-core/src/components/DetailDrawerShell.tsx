import React, { useId } from "react";
import { cn, Drawer, DrawerContent, DrawerTitle, Sheet, SheetContent, SheetTitle } from "@mms/ui";
import { useMediaQuery } from "../tenant";
import { useTranslation } from "../i18n";
import { DetailDrawerHeader } from "./DetailDrawerHeader";
import { focusPanelOnOpen } from "./panelFocus";
import {
  DetailDrawerArchivedBanner,
  DetailDrawerRestoreOrEditAction,
} from "./DetailDrawerArchiveChrome";
import { DRAWER_SIZE_MAP, getDrawerPanelBorder } from "./drawerVariants";
import { useDetailDrawerResize } from "./useDetailDrawerResize";

export type DrawerSide = "start" | "end" | "bottom" | "responsive";
export type DrawerSize = "sm" | "md" | "lg" | "xl" | "2xl" | "3xl" | "full";

/**
 * Soft-delete chrome for a record drawer, derived by the shell so modules never
 * rebuild the `isArchived` + banner + restore/edit wiring by hand.
 */
export interface DrawerArchivedChrome {
  deletedAt: unknown;
  purgeAfter?: unknown;
  /** Manifest retention policy in days (null = keep indefinitely). */
  retentionDays?: number | null;
  /** Localized banner description built from the formatted archive date. */
  describe?: (formattedDate: string) => string;
  canRestore?: boolean;
  canEdit?: boolean;
  onRestore?: () => void | Promise<void>;
  onEdit?: () => void;
  restoreLabel?: string;
  editLabel?: string;
}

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
  /**
   * Soft-delete state. When set, the shell renders the archive banner and the
   * restore-or-edit header action itself. An explicit `headerExtra` /
   * `headerActions` always wins, so callers keep full override control.
   */
  archived?: DrawerArchivedChrome;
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
 * Every drawer is resizable from its inner edge (wide side sheets) or top edge
 * (bottom sheets): drag, arrow keys, Home/End, double-click to reset.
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
  archived,
  children,
  ariaLabel,
  className,
  contentClassName,
}: DrawerProps): React.JSX.Element | null {
  const isDesktop = useMediaQuery("(min-width: 640px)");
  const { t, isRtl } = useTranslation();
  const titleId = useId();
  const isBottom = side === "bottom" || (side === "responsive" && !isDesktop);
  const effectiveSide: "start" | "end" = side === "start" ? "start" : "end";
  const panelId = useId();
  const panelRef = React.useRef<HTMLDivElement | null>(null);
  const handleOpenChange = (next: boolean): void => {
    if (!next) onClose();
  };
  // An explicit ariaLabel wins over the visible title, as before.
  const labelProps = ariaLabel ? { "aria-label": ariaLabel, "aria-labelledby": undefined } : {};
  const TitleSlot = isBottom ? DrawerTitle : SheetTitle;
  const { panelStyle, handleProps } = useDetailDrawerResize({
    open,
    isBottom,
    side: effectiveSide,
    size,
    isRtl,
    label: t("common.resizeDrawer"),
    panelId,
    panelRef,
  });

  // Derived soft-delete chrome. Explicit props win so callers keep override control.
  const isArchived = Boolean(archived?.deletedAt);
  const resolvedHeaderExtra =
    headerExtra ??
    (isArchived ? (
      <DetailDrawerArchivedBanner
        deletedAt={archived?.deletedAt}
        purgeAfter={archived?.purgeAfter}
        retentionDays={archived?.retentionDays}
        describe={archived?.describe}
      />
    ) : undefined);
  const resolvedHeaderActions =
    headerActions ??
    (archived ? (
      <DetailDrawerRestoreOrEditAction
        isArchived={isArchived}
        canRestore={Boolean(archived.canRestore)}
        canEdit={Boolean(archived.canEdit)}
        onRestore={archived.onRestore}
        onEdit={archived.onEdit}
        restoreLabel={archived.restoreLabel ?? t("common.restore")}
        editLabel={archived.editLabel ?? t("common.edit")}
      />
    ) : undefined);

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
          headerActions={resolvedHeaderActions}
          headerExtra={resolvedHeaderExtra}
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
  const resizeHandle = (
    <div
      {...handleProps}
      data-slot="drawer-resize-handle"
      data-vaul-no-drag=""
      className={cn(
        "absolute z-elevated flex select-none items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
        "after:absolute after:bg-border/70 hover:after:bg-primary/60 focus-visible:after:bg-primary/60",
        isBottom
          ? "-top-3 inset-x-0 h-6 cursor-row-resize touch-pan-x after:inset-x-1 after:top-1/2 after:h-px"
          : cn(
              "inset-y-0 w-6 cursor-col-resize touch-pan-y after:inset-y-1 after:start-1/2 after:w-px",
              effectiveSide === "start" ? "-end-3" : "-start-3",
            ),
      )}
    />
  );

  if (isBottom) {
    return (
      <Drawer open={open} onOpenChange={handleOpenChange}>
        <DrawerContent
          id={panelId}
          ref={panelRef}
          style={panelStyle}
          aria-describedby={undefined}
          {...labelProps}
          tabIndex={-1}
          onOpenAutoFocus={focusPanelOnOpen}
          className={cn(panelClass, className)}
        >
          {body}
          {resizeHandle}
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent
        id={panelId}
        ref={panelRef}
        style={panelStyle}
        side={effectiveSide}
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
        {resizeHandle}
      </SheetContent>
    </Sheet>
  );
}

DetailDrawerShell.Header = DetailDrawerHeader;
DetailDrawerShell.ArchiveBanner = DetailDrawerArchivedBanner;
DetailDrawerShell.RestoreOrEditAction = DetailDrawerRestoreOrEditAction;
