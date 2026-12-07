import * as React from "react";
import { ExternalLink, MoreHorizontal, type LucideIcon } from "lucide-react";
import { Button } from "../button/Button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../dropdown-menu/DropdownMenu";
import { cn } from "../utils";

/**
 * Shared row/card action-menu trigger chrome.
 *
 * One trigger per action cell, always visible at rest (hover-only reveal made the
 * primary record affordance undiscoverable, and touch has no hover). Both classes
 * live here so tables and cards cannot fork the trigger.
 */
export const ROW_ACTIONS_TRIGGER_CLASS =
  "min-h-11 min-w-11 rounded-lg border border-border/50 bg-background/50 text-muted-foreground shadow-none transition-colors hover:bg-muted hover:text-foreground data-[state=open]:bg-muted data-[state=open]:text-foreground";

export const ROW_ACTIONS_CARD_TRIGGER_CLASS =
  "min-h-11 min-w-11 rounded-xl border border-border/50 text-muted-foreground shadow-none transition-colors hover:bg-muted hover:text-foreground data-[state=open]:bg-muted data-[state=open]:text-foreground dark:border-border/30";

export const ROW_ACTIONS_CONTENT_CLASS = "w-48 max-w-[min(20rem,calc(100vw-2rem))]";

/** One menu entry: a command (`onSelect`) or a destination (`href`). */
export interface RowActionItem {
  id: string;
  label: string;
  icon?: LucideIcon;
  tone?: "default" | "destructive";
  disabled?: boolean;
  hidden?: boolean;
  /** Command entry — mutually exclusive with `href`. */
  onSelect?: () => void;
  /** Destination entry rendered as a real anchor (middle-click/copy URL keep working). */
  href?: string;
  /** Opens `href` in a new tab with `rel="noopener noreferrer"`. Default true. */
  external?: boolean;
  /** Render a separator above this entry (destructive entries always get one). */
  separatorBefore?: boolean;
}

export interface RowActionsMenuProps {
  /** Accessible trigger name; include the record name (`common.actionsFor`). */
  triggerLabel: string;
  items: readonly RowActionItem[];
  /** Logical alignment; `end` in RTL opens toward the inline end. Default `end`. */
  align?: "start" | "center" | "end";
  /** Trigger chrome context. Default `table`. */
  triggerVariant?: "table" | "card";
  triggerClassName?: string;
  contentClassName?: string;
  /** Trigger icon size class. */
  iconClassName?: string;
  /** True while the row action is in flight — disables the trigger. */
  busy?: boolean;
  /** Optional controlled open state (useful in tests and programmatic menus). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Localized “opens in a new tab” suffix for external link items. */
  newTabLabel?: string;
  /**
   * Item-only extras, rendered before the destructive cluster. Only for legacy
   * JSX item groups (e.g. the person-messaging trio); new menus should use `items`.
   */
  children?: React.ReactNode;
}

/**
 * The single 3-dot row/card action menu used by every directory and catalog.
 *
 * Command items are buttons, destination items are anchors; destructive items are
 * separated and last; the trigger is one 44px button with a record-specific name.
 */
export function RowActionsMenu({
  triggerLabel,
  items,
  align = "end",
  triggerVariant = "table",
  triggerClassName,
  contentClassName,
  iconClassName = "size-4",
  busy = false,
  open,
  onOpenChange,
  newTabLabel,
  children,
}: RowActionsMenuProps): React.JSX.Element | null {
  const visibleItems = items.filter((item) => !item.hidden);
  if (visibleItems.length === 0 && !children) return null;

  const defaultTriggerClass =
    triggerVariant === "card" ? ROW_ACTIONS_CARD_TRIGGER_CLASS : ROW_ACTIONS_TRIGGER_CLASS;

  const renderEntry = (item: RowActionItem, index: number): React.ReactNode => {
    const Icon = item.icon;
    const isDestructive = item.tone === "destructive";
    const previous = visibleItems[index - 1];
    const needsSeparator =
      item.separatorBefore || (isDestructive && index > 0 && previous?.tone !== "destructive");

    const content = (
      <>
        {Icon ? <Icon className="size-4 shrink-0" aria-hidden /> : null}
        <span className="min-w-0 break-words">{item.label}</span>
        {item.href && item.external !== false ? (
          <>
            <ExternalLink className="ms-auto size-3.5 shrink-0 text-muted-foreground" aria-hidden />
            {newTabLabel ? <span className="sr-only"> ({newTabLabel})</span> : null}
          </>
        ) : null}
      </>
    );

    const entry =
      item.href && !item.disabled ? (
        <DropdownMenuItem
          key={item.id}
          asChild
          variant={isDestructive ? "destructive" : "default"}
          className="cursor-pointer"
        >
          <a
            href={item.href}
            target={item.external === false ? undefined : "_blank"}
            rel={item.external === false ? undefined : "noopener noreferrer"}
          >
            {content}
          </a>
        </DropdownMenuItem>
      ) : (
        <DropdownMenuItem
          key={item.id}
          variant={isDestructive ? "destructive" : "default"}
          disabled={item.disabled}
          onSelect={() => item.onSelect?.()}
          className="cursor-pointer"
        >
          {content}
        </DropdownMenuItem>
      );

    return (
      <React.Fragment key={`${item.id}-${index}`}>
        {needsSeparator ? <DropdownMenuSeparator /> : null}
        {entry}
      </React.Fragment>
    );
  };

  // Extras render before the destructive cluster, preserving the legacy
  // view → edit → extras → delete order of `ModuleRowActionsMenu`.
  const firstDestructiveIndex = visibleItems.findIndex((item) => item.tone === "destructive");
  const beforeExtras =
    firstDestructiveIndex === -1 ? visibleItems : visibleItems.slice(0, firstDestructiveIndex);
  const afterExtras = firstDestructiveIndex === -1 ? [] : visibleItems.slice(firstDestructiveIndex);

  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          aria-label={triggerLabel}
          aria-busy={busy || undefined}
          disabled={busy}
          className={cn(
            "justify-center p-0",
            defaultTriggerClass,
            triggerClassName,
            "disabled:opacity-50",
          )}
        >
          <MoreHorizontal className={iconClassName} aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={align}
        className={cn(ROW_ACTIONS_CONTENT_CLASS, contentClassName)}
        collisionPadding={8}
      >
        {beforeExtras.map((item, index) => renderEntry(item, index))}
        {children}
        {afterExtras.map((item, index) => renderEntry(item, beforeExtras.length + index))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
