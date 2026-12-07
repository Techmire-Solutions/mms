import React from "react";
import { PinnedWidgetsBuilderSection } from "../../components/PinnedWidgetsBuilderSection";
import { PinnedWidgetsChrome } from "../../components/PinnedWidgetsChrome";
import { PinnedWidgetsGrid } from "../../components/PinnedWidgetsGrid";
import { usePinnedWidgetsController } from "../hooks/usePinnedWidgetsController";
import { CustomWidgetRenderer } from "./pinnedWidgets/CustomWidgetRenderer";
import { applyContactsWidgetWorkDrillDown } from "../../host/reportLibs";

export type { CustomWidget } from "../../lib/pinnedWidgetTypes";
export {
  getWidgetCollections,
  getFilteredRecords,
  computeWidgetSingleValue,
} from "../../lib/widgetDataUtils";
export { getOrInitializeCustomWidgets } from "../../lib/widgetDefaults";
export { DashboardWidgets } from "./pinnedWidgets/DashboardWidgets";
export { WidgetBuilder } from "../../components/pinnedWidgets/WidgetBuilder";

/**
 * PinnedWidgets Main Module Component. Exposes custom Widget builders.
 */
export default function PinnedWidgets({ category }: { category: string }): React.JSX.Element {
  const {
    t,
    disabledCardIds,
    toggleCardVisibility,
    sectionSettings,
    toggleSectionSetting,
    widgets,
    filteredWidgets,
    collections,
    isBuilderOpen,
    editingWidgetId,
    defaultCollection,
    handleToggleBuilder,
    handleCancelBuilder,
    handleSaveWidget,
    handleDeleteWidget,
    handleRestoreDefaultWidgets,
    hasMissingDefaults,
    handleTogglePin,
    handleEditClick,
    handleToggleSwitchStateLocal,
  } = usePinnedWidgetsController(category);

  return (
    <div className="space-y-4 font-sans text-start">
      <PinnedWidgetsChrome
        category={category}
        isBuilderOpen={isBuilderOpen}
        disabledCardIds={disabledCardIds}
        sectionSettings={sectionSettings}
        toggleCardVisibility={toggleCardVisibility}
        toggleSectionSetting={toggleSectionSetting}
        onToggleBuilder={handleToggleBuilder}
        t={t}
      />

      <PinnedWidgetsBuilderSection
        isBuilderOpen={isBuilderOpen}
        defaultCollection={defaultCollection}
        editWidgetConfig={widgets.find((widget: any) => widget.id === editingWidgetId) || null}
        category={category}
        onCancelEdit={handleCancelBuilder}
        onSaveWidget={handleSaveWidget}
        existingWidgets={widgets}
        renderWidget={(widget: any, isCompact: any) => (
          <CustomWidgetRenderer
            widget={widget}
            collections={collections}
            isCompact={isCompact}
            onSwitchToggle={handleToggleSwitchStateLocal}
            onMetricClick={(clicked: any) => {
              if (applyContactsWidgetWorkDrillDown(clicked)) return;
            }}
          />
        )}
      />

      <PinnedWidgetsGrid
        filteredWidgets={filteredWidgets}
        collections={collections}
        onTogglePin={handleTogglePin}
        onEditClick={handleEditClick}
        onDeleteWidget={handleDeleteWidget}
        onRestoreDefaults={handleRestoreDefaultWidgets}
        hasMissingDefaults={hasMissingDefaults}
        onSwitchToggle={handleToggleSwitchStateLocal}
        t={t}
        renderWidget={(widget: any, collectionArg: any) => (
          <CustomWidgetRenderer
            widget={widget}
            collections={collectionArg}
            hideTitle={true}
            onSwitchToggle={handleToggleSwitchStateLocal}
            onMetricClick={(clicked: any) => {
              if (applyContactsWidgetWorkDrillDown(clicked)) return;
            }}
          />
        )}
      />
    </div>
  );
}
