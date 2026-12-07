import { useEffect, useState } from "react";
import { useTranslation } from "@mms/fe-core/i18n";
import { getObject, saveObject } from "../../host/reportLibs";
import { isRestWidgetCollection, persistWidgetRecordToggle } from "../../lib/widgetRecordToggle";
import { toggleDashboardSwitchState } from "../components/pinnedWidgets/useDashboardSectionSettings";
import { useWidgetCollections } from "../../lib/useReportCollections";
import { useDashboardConfig } from "../../host/useDashboardConfig";
import { useContactsWidgetAggregates } from "../../host/collections";
import { useStudentsWidgetAggregates } from "../../host/collections";
import { useFacultyWidgetAggregates } from "../../host/collections";
import { useSessionsWidgetAggregates } from "../../host/collections";
import { useEnrollmentsWidgetAggregates } from "../../host/collections";
import { useFinanceWidgetAggregates } from "../../host/collections";
import { notify } from "@mms/fe-core/notify";
import type { CustomWidget } from "../../lib/pinnedWidgetTypes";
import { buildDefaultCustomWidgets } from "../../lib/widgetDefaults";
const DEFAULT_SECTION_SETTINGS: Record<string, boolean> = {
  enrollmentChart: true,
  revenueChart: true,
  attendanceChart: true,
  hasanatChart: true,
  sessionsTable: true,
  todayAttendance: true,
  feeSummary: true,
  outstandingFees: true,
  overdueObligations: true,
};
export function usePinnedWidgetsController(category: string) {
  const { t } = useTranslation();
  const {
    disabledCardIds,
    toggleCardVisibility,
    customWidgets: widgets,
    deleteWidget,
    toggleWidgetPin,
    saveWidget,
  } = useDashboardConfig();
  const [isBuilderOpen, setIsBuilderOpen] = useState(false);
  const [editingWidgetId, setEditingWidgetId] = useState<string | null>(null);
  const [sectionSettings, setSectionSettings] = useState<Record<string, boolean>>(() => {
    return getObject<Record<string, boolean>>(
      "dashboard_section_settings",
      DEFAULT_SECTION_SETTINGS,
    );
  });

  // Keep the local copy in sync when another surface (DashboardWidgets) toggles the
  // same section keys and broadcasts `local-database-update` (same protocol as
  // `useKpiSummaryCustomCards`).
  useEffect(() => {
    const syncSectionSettings = () => {
      const stored = getObject<Record<string, boolean>>(
        "dashboard_section_settings",
        DEFAULT_SECTION_SETTINGS,
      );
      setSectionSettings((current: any) => {
        const keys = new Set([...Object.keys(current), ...Object.keys(stored)]);
        for (const key of keys) {
          if (Boolean(current[key]) !== Boolean(stored[key])) return stored;
        }
        return current;
      });
    };
    window.addEventListener("local-database-update", syncSectionSettings);
    return () => window.removeEventListener("local-database-update", syncSectionSettings);
  }, []);
  const normalizedCategory = (() => {
    if (category === "faculty") return "faculty";
    if (category === "finance" || category === "financial") return "financial";
    if (category === "academic" || category === "examinations") return "examinations";
    if (category === "question-bank" || category === "questionBank") return "questionBank";
    return category;
  })();
  const defaultCollection = (() => {
    if (normalizedCategory === "students") return "students";
    if (normalizedCategory === "contacts") return "contacts";
    if (normalizedCategory === "faculty") return "faculty";
    if (normalizedCategory === "attendance") return "attendance_records";
    if (normalizedCategory === "financial" || normalizedCategory === "accounting")
      return "finance_invoices";
    if (normalizedCategory === "hasanat") return "hasanat_distributions";
    if (normalizedCategory === "sessions") return "sessions";
    if (normalizedCategory === "enrollments") return "enrollments";
    if (normalizedCategory === "questionBank") return "questions";
    if (normalizedCategory === "examinations") return "assessment_results";
    return "students";
  })() as CustomWidget["collection"];
  const filteredWidgets = (() => {
    return widgets.filter((widget: any) => {
      // Home-dashboard StatisticsGrid role cards (e.g. admin/accountant copies of Total Contacts)
      // belong to DashboardPage, not module Reports pinned widgets.
      if (widget.widgetType === "card" && Boolean(widget.role)) return false;
      const widgetCategory =
        widget.category === "faculty"
          ? "faculty"
          : widget.category === "finance"
            ? "financial"
            : widget.category === "academic"
              ? "examinations"
              : widget.category === "question-bank"
                ? "questionBank"
                : widget.category;
      return widgetCategory === normalizedCategory;
    });
  })();
  const missingDefaultWidgets = (() => {
    const existingIds = new Set(widgets.map((w: any) => w.id));
    return buildDefaultCustomWidgets().filter((widget: any) => {
      if (existingIds.has(widget.id)) return false;
      if (widget.widgetType === "card" && Boolean(widget.role)) return false;
      const widgetCategory =
        widget.category === "faculty"
          ? "faculty"
          : widget.category === "finance"
            ? "financial"
            : widget.category === "academic"
              ? "examinations"
              : widget.category === "question-bank"
                ? "questionBank"
                : widget.category;
      return widgetCategory === normalizedCategory;
    });
  })();
  const handleRestoreDefaultWidgets = () => {
    for (const widget of missingDefaultWidgets) {
      saveWidget(widget);
    }
  };
  const requiredCollections = (() => {
    const required = new Set(
      filteredWidgets.map((widget: any) => widget.collection as any),
    ) as ReadonlySet<any>;
    return required;
  })();
  const collections = useWidgetCollections({
    enabled: filteredWidgets.length > 0,
    requiredCollections,
  });
  useContactsWidgetAggregates(filteredWidgets);
  useStudentsWidgetAggregates(filteredWidgets);
  useFacultyWidgetAggregates(filteredWidgets);
  useSessionsWidgetAggregates(filteredWidgets);
  useEnrollmentsWidgetAggregates(filteredWidgets);
  useFinanceWidgetAggregates(filteredWidgets);
  const toggleSectionSetting = (key: string) => {
    const nextSectionSettings = { ...sectionSettings, [key]: !sectionSettings[key] };
    setSectionSettings(nextSectionSettings);
    saveObject("dashboard_section_settings", nextSectionSettings);
    window.dispatchEvent(new Event("local-database-update"));
  };
  const handleDeleteWidget = (id: string) => {
    deleteWidget(id);
  };
  const handleTogglePin = (id: string) => {
    toggleWidgetPin(id);
  };
  const handleEditClick = (widget: CustomWidget) => {
    setEditingWidgetId(widget.id);
    setIsBuilderOpen(true);
  };
  const handleOpenCreateBuilder = () => {
    setEditingWidgetId(null);
    setIsBuilderOpen(true);
  };
  const handleToggleBuilder = () => {
    if (isBuilderOpen) {
      setIsBuilderOpen(false);
      setEditingWidgetId(null);
    } else {
      handleOpenCreateBuilder();
    }
  };
  const handleCancelBuilder = () => {
    setIsBuilderOpen(false);
    setEditingWidgetId(null);
  };
  const handleSaveWidget = async (savedWidget: CustomWidget) => {
    try {
      await saveWidget(savedWidget);
      setIsBuilderOpen(false);
      setEditingWidgetId(null);
    } catch {
      // onError already toasted; keep builder open for retry.
    }
  };
  const handleToggleSwitchStateLocal = (widget: CustomWidget) => {
    if (widget.switchActionType === "app_setting") {
      // Delegates to the shared helper — the same code path `DashboardWidgets` uses,
      // so both surfaces read/write one section-settings record consistently.
      toggleDashboardSwitchState(widget.switchStateKey || "");
      return;
    }
    const collectionName = widget.switchCollection;
    const recordId = widget.switchRecordId;
    const targetField = widget.switchField || "status";
    if (!collectionName || !recordId) return;
    if (!isRestWidgetCollection(collectionName)) {
      notify.error(t("reports.widgets.errorToggleFailed"));
      return;
    }
    void (async () => {
      try {
        await persistWidgetRecordToggle({
          collectionName,
          recordId: String(recordId),
          field: targetField,
        });
      } catch {
        notify.error(t("reports.widgets.errorToggleFailed"));
      }
    })();
  };
  return {
    t,
    widgets,
    filteredWidgets,
    collections,
    disabledCardIds,
    toggleCardVisibility,
    sectionSettings,
    toggleSectionSetting,
    isBuilderOpen,
    editingWidgetId,
    defaultCollection,
    handleToggleBuilder,
    handleCancelBuilder,
    handleSaveWidget,
    handleDeleteWidget,
    handleRestoreDefaultWidgets,
    hasMissingDefaults: missingDefaultWidgets.length > 0,
    handleTogglePin,
    handleEditClick,
    handleToggleSwitchStateLocal,
  };
}
