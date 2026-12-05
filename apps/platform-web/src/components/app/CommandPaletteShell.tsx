import React from "react";
import { CommandPaletteModal } from "@mms/fe-core/components/CommandPaletteModal";
import {
  useCommandPaletteSearch,
  type UseCommandPaletteSearchOptions,
} from "@mms/ui/app/useCommandPaletteSearch";

export interface CommandPaletteShellRenderCtx<T> {
  query: string;
  setQuery: (q: string) => void;
  filteredItems: readonly T[];
}

export interface CommandPaletteShellProps<T> {
  open: boolean;
  onClose: () => void;
  filterItems: UseCommandPaletteSearchOptions<T>["filterItems"];
  onSelect: UseCommandPaletteSearchOptions<T>["onSelect"];
  ariaLabel: string;
  searchPlaceholder: string;
  getScreenReaderAnnouncement?: (query: string, items: readonly T[]) => string | undefined;
  footerTitle?: string;
  dialogClassName?: string;
  children: (ctx: CommandPaletteShellRenderCtx<T>) => React.ReactNode;
}

/**
 * Shared command-palette shell: shadcn CommandDialog chrome + search state.
 * cmdk owns the active result and arrow / Enter keys.
 * Prefer this over hand-rolling CommandPaletteModal + useCommandPaletteSearch.
 */
export function CommandPaletteShell<T>({
  open,
  onClose,
  filterItems,
  onSelect,
  ariaLabel,
  searchPlaceholder,
  getScreenReaderAnnouncement,
  footerTitle,
  dialogClassName,
  children,
}: CommandPaletteShellProps<T>): React.JSX.Element | null {
  const { query, setQuery, filteredItems } = useCommandPaletteSearch<T>({
    filterItems,
    onSelect,
    onClose,
  });

  return (
    <CommandPaletteModal
      open={open}
      onClose={onClose}
      ariaLabel={ariaLabel}
      searchPlaceholder={searchPlaceholder}
      query={query}
      onQueryChange={setQuery}
      screenReaderAnnouncement={getScreenReaderAnnouncement?.(query, filteredItems)}
      footerTitle={footerTitle}
      dialogClassName={dialogClassName}
    >
      {children({
        query,
        setQuery,
        filteredItems,
      })}
    </CommandPaletteModal>
  );
}
