import React from "react";
import { Clock } from "lucide-react";
import { cn } from "../utils";
import { CommandEmpty, CommandGroup, CommandItem, CommandList } from "../command/Command";

export interface CommandResultsSection<T> {
  category: string;
  items: readonly T[];
}

export interface CommandResultsListProps<T> {
  sections: readonly CommandResultsSection<T>[];
  /** Ignored: cmdk assigns the listbox id and wires `aria-controls` itself. */
  listboxId?: string;
  getItemId: (item: T) => string;
  onSelect: (item: T) => void;
  /** Fires when the pointer moves onto a row (e.g. route prefetch). */
  onHoverItem?: (item: T) => void;
  recentsCategoryKey?: string;
  recentsLabel?: string;
  emptyState?: React.ReactNode;
  scrollClassName?: string;
  categoryHeaderClassName?: string;
  rowClassName?: string;
  /** Rows style their selected state with `group-data-[selected=true]/command-item:`. */
  renderRow: (item: T) => React.ReactNode;
}

/**
 * Grouped command results on cmdk (shadcn Command). cmdk owns the active row,
 * arrow / Home / End / Enter keys and the listbox ARIA; callers keep their own
 * filtering (the palette runs with `shouldFilter={false}`).
 */
export function CommandResultsList<T>({
  sections,
  getItemId,
  onSelect,
  onHoverItem,
  recentsCategoryKey,
  recentsLabel,
  emptyState,
  scrollClassName,
  categoryHeaderClassName,
  rowClassName,
  renderRow,
}: CommandResultsListProps<T>): React.JSX.Element {
  return (
    <CommandList className={cn("p-2 pb-3", scrollClassName)}>
      <CommandEmpty>{emptyState}</CommandEmpty>
      {sections.map(({ category, items }) => {
        const isRecents = category === recentsCategoryKey;
        return (
          <CommandGroup
            key={category}
            className={categoryHeaderClassName}
            heading={
              <span className="flex items-center gap-1.5">
                {isRecents && <Clock className="h-3 w-3" aria-hidden="true" />}
                {isRecents ? recentsLabel : category}
              </span>
            }
          >
            {items.map((item) => (
              <CommandItem
                // A recent item also appears in its category: the value must be unique.
                key={getItemId(item)}
                value={`${category}::${getItemId(item)}`}
                onSelect={() => onSelect(item)}
                onPointerMove={() => onHoverItem?.(item)}
                className={cn("gap-3 rounded-lg px-3 py-2.5 text-start", rowClassName)}
              >
                {renderRow(item)}
              </CommandItem>
            ))}
          </CommandGroup>
        );
      })}
    </CommandList>
  );
}

export function groupCommandResults<T>(
  items: readonly T[],
  getCategory: (item: T) => string,
): CommandResultsSection<T>[] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const category = getCategory(item);
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category)!.push(item);
  }
  return Array.from(groups.entries()).map(([category, groupItems]) => ({
    category,
    items: groupItems,
  }));
}
