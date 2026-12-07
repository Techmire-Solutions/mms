import type React from "react";
import type { ModuleColumnRegistryEntry } from "@mms/contracts";
import type { ModuleColumnCustomizerLabels } from "./ModuleColumnCustomizer";
import type { WorkDirectoryViewMode } from "../tenant/index.js";
import type { EntityDescriptor } from "./entityRegistryTypes";

/**
 * GOLD-STANDARD TABLE HEADER CONTRACT — the Sessions Work directory is the reference.
 *
 * The header renders exactly: Search · Filters · Show Deleted | Table/Cards toggle ·
 * Columns (plus a conditional Clear-filters button and filter-chip row while filters
 * are active). Anything else — Create/Add, Import, Export, Refresh, density, status
 * pills, inline date-range bars, sort chips, a second trash toggle — is banned from
 * this surface. IO belongs to the page `headerActions`; facets and date ranges belong
 * inside the single Filters popover.
 *
 * Norm: `mms-module-architecture` §2. Ratchet: `scripts/check-work-directory.mjs`
 * (gold toolbar surface).
 */

/** Trash/archive toggle config shared by every toolbar layer. */
export interface WorkToolbarTrashToggle {
  canViewDeleted: boolean;
  viewingDeleted: boolean;
  onToggle: (viewing: boolean) => void;
  activeLabel: string;
  deletedLabel: string;
}

/** Table/cards segmented control config. */
export interface WorkToolbarViewModeToggle {
  viewMode: WorkDirectoryViewMode;
  onViewModeChange: (mode: WorkDirectoryViewMode) => void;
}

/** Column visibility/order/reset config (adapted onto `ModuleColumnCustomizer`). */
export interface WorkToolbarColumnCustomizer {
  registry?: ModuleColumnRegistryEntry[];
  entityType?: string;
  descriptor?: EntityDescriptor<unknown>;
  onUpdate: (layout: ModuleColumnRegistryEntry[]) => void;
  onReset?: () => void;
  labels?: Partial<ModuleColumnCustomizerLabels>;
  disabled?: boolean;
  className?: string;
}

export interface ModuleWorkToolbarProps {
  // 1. Accessibility & Layout
  shownCountLabel?: string;
  regionLabel: string;
  /**
   * `card` (default) owns the `WORK_SURFACE` chrome; `plain` is for toolbars already
   * nested inside a surface (e.g. `DataTable`) so a page never shows a card-in-card.
   */
  surface?: "card" | "plain";

  // 2. Search
  search: string;
  onSearchChange: (val: string) => void;
  searchPlaceholder: string;
  searchId?: string;
  isSearching?: boolean;
  /**
   * Show the decorative `/` hint and the input's `aria-keyshortcuts`. Only truthful when
   * the consumer wires the focus shortcut for `searchId`; `false` hides both.
   */
  searchShortcutHint?: boolean;

  // 3. Middle Area (Filters)
  filterButton?: React.ReactNode;
  hasActiveFilters?: boolean;
  onClearFilters?: () => void;
  clearFiltersLabel?: string;
  filterChips?: React.ReactNode;

  // 4. Trash + layout controls (the only right-hand controls allowed)
  trashToggle?: WorkToolbarTrashToggle;
  viewModeToggle?: WorkToolbarViewModeToggle;
  columnCustomizer?: WorkToolbarColumnCustomizer;
}
