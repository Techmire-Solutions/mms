import { useNavigate } from "react-router-dom";
import { resolveFacultyStatusRoles, type FacultyQuickFilter } from "@mms/contracts";
import { ROUTES } from "@mms/fe-core/config/routes";
import {
  applyContactsWorkDrillDown,
  contactsWidgetToWorkDrillDown,
} from "@/tenant/hooks/collections/contacts";
import { applyEnrollmentsWorkDrillDown } from "@/tenant/hooks/collections/enrollments";
import { applyFacultyWorkDrillDown } from "@/tenant/hooks/collections/faculty";
import { applySessionsWorkDrillDown } from "@/tenant/hooks/collections/sessions";
import { applyStudentsWorkDrillDown } from "@/tenant/hooks/collections/students";

/** Minimal widget shape needed to map a widget click to Work filters. */
export interface WidgetRecordsSource {
  collection: string;
  filterField?: string;
  filterOperator?: string;
  filterValue?: string;
}

/** The widget's equality filter value for `field`, when the directory can reproduce it. */
function equalityFilter(widget: WidgetRecordsSource, field: string): string | undefined {
  if (widget.filterField?.trim() !== field) return undefined;
  if (widget.filterOperator && widget.filterOperator !== "equals") return undefined;
  return widget.filterValue?.trim() || undefined;
}

function facultyQuickFilter(status: string | undefined): FacultyQuickFilter | undefined {
  const roles = resolveFacultyStatusRoles();
  if (status === roles.active) return "active";
  if (status === roles.inactive) return "inactive";
  if (status === roles.onLeave) return "onLeave";
  return undefined;
}

/**
 * Opens the Work directory behind a widget's number, filtered to the set it counts.
 *
 * Covers the collections whose widgets read SQL aggregates only: the browser holds no
 * rows for them, so a drill-down drawer would always be empty. Returns `false` for
 * every other collection, whose rows are loaded and belong in the drawer.
 */
export function openWidgetRecords(
  widget: WidgetRecordsSource,
  navigate: (path: string) => void,
): boolean {
  const status = equalityFilter(widget, "status");
  switch (widget.collection) {
    case "contacts":
      applyContactsWorkDrillDown(contactsWidgetToWorkDrillDown(widget) ?? {});
      navigate(ROUTES.contacts);
      return true;
    case "students":
      applyStudentsWorkDrillDown({ status, gender: equalityFilter(widget, "gender") });
      navigate(ROUTES.students);
      return true;
    case "faculty":
      applyFacultyWorkDrillDown({ quickFilter: facultyQuickFilter(status) });
      navigate(ROUTES.faculty);
      return true;
    case "sessions":
      applySessionsWorkDrillDown({ status });
      navigate(ROUTES.sessions);
      return true;
    case "enrollments":
      applyEnrollmentsWorkDrillDown({ subTab: "directory", status });
      navigate(ROUTES.enrollments);
      return true;
    default:
      return false;
  }
}

/** Router-bound {@link openWidgetRecords} for the analytics host. */
export function useOpenWidgetRecords(): (widget: WidgetRecordsSource) => boolean {
  const navigate = useNavigate();
  return (widget) => openWidgetRecords(widget, navigate);
}
