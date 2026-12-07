import React, { useMemo, useState } from "react";
import { Card } from "@mms/ui";
import { Filter, X, ChevronDown, ChevronUp } from "lucide-react";
import { m, AnimatePresence } from "framer-motion";
import { DatePicker } from "@mms/fe-core/components/DatePicker";
import { SectionFilterField } from "@mms/fe-core/components/SectionFilterField";
import { Button } from "@mms/ui";
import { Badge } from "@mms/ui";
import { Field } from "@mms/ui/app/FormField";
import { FormSelect } from "@mms/fe-core/components/FormSelect";
import { useSessionsCollection } from "../host/sessionsCollection";
import { useAcademicTerms } from "../host/useAcademicTerms";
import { useFacultyContractList } from "../host/facultyCollection";
import { FACULTY_MODULE_MANIFEST, todayISOInTimeZone, type FacultyMember } from "@mms/contracts";
import { activeFacultyForAssignment, resolveClassFacultyId } from "../host/facultyAssignment";
import { useTranslation } from "@mms/fe-core/i18n";
import { useGlobalSettings } from "../host/useGlobalSettings";

export interface AttendanceFilterState {
  sessionId: string;
  classId: string;
  /** Narrows the roster to one section of the class (empty = all sections). */
  sectionId?: string;
  facultyId: string;
  date: string;
}

export interface AttendanceFiltersProps {
  filters: AttendanceFilterState;
  onChange: (newFilters: AttendanceFilterState) => void;
}

/**
 * AttendanceFilters
 *
 * A collapsible filter component for the attendance records view.
 * Allows filtering by session, class, faculty, and date.
 *
 * @param props - The component props.
 * @returns The rendered filters component.
 */
export function AttendanceFilters({
  filters,
  onChange,
}: AttendanceFiltersProps): React.JSX.Element {
  const { t } = useTranslation();
  const terms = useAcademicTerms();
  const [open, setOpen] = useState(true);
  const sessions = useSessionsCollection();
  const { data: activeFacultyPage } = useFacultyContractList({
    page: 1,
    limit: FACULTY_MODULE_MANIFEST.maxPageSize,
    status: "active",
  });
  const assignableFaculty = activeFacultyForAssignment(
    (activeFacultyPage?.body?.faculty ?? []) as FacultyMember[],
  );

  const allClasses = useMemo(
    () =>
      sessions.flatMap((session: any) =>
        (session.classes || []).map((sessionClass: any) => ({
          ...sessionClass,
          sessionId: session.id,
          sessionName: session.name,
        })),
      ),
    [sessions],
  );

  const setFilterValue = (key: keyof AttendanceFilterState, value: string) =>
    onChange({ ...filters, [key]: value });

  // Memoized so a date keystroke or an unrelated filter change does not
  // re-flatten/re-filter every class of every session in the workspace.
  const sessionClasses = useMemo(
    () =>
      allClasses.filter(
        (sessionClass: any) =>
          (!filters.sessionId || sessionClass.sessionId === filters.sessionId) &&
          (!filters.facultyId || resolveClassFacultyId(sessionClass) === filters.facultyId),
      ),
    [allClasses, filters.sessionId, filters.facultyId],
  );

  const setRelationFilter = (key: "sessionId" | "facultyId", value: string): void => {
    const nextFilters = { ...filters, [key]: value };
    const selectedClassRemainsAvailable = allClasses.some(
      (sessionClass: any) =>
        sessionClass.id === filters.classId &&
        (!nextFilters.sessionId || sessionClass.sessionId === nextFilters.sessionId) &&
        (!nextFilters.facultyId || resolveClassFacultyId(sessionClass) === nextFilters.facultyId),
    );
    onChange({
      ...nextFilters,
      classId: selectedClassRemainsAvailable ? filters.classId : "",
    });
  };

  // The marking day is the workspace's calendar day (the server gates writes on it), so "is this a
  // non-default day?" cannot use the device clock.
  const { timezone } = useGlobalSettings();
  const today = todayISOInTimeZone(timezone);

  const activeCount = [
    filters.sessionId,
    filters.classId,
    filters.facultyId,
    filters.date && filters.date !== today,
  ].filter(Boolean).length;

  const reset = () =>
    onChange({
      sessionId: "",
      classId: "",
      facultyId: "",
      date: today,
    });

  return (
    <Card accentColor="primary" className="p-0 overflow-hidden">
      {/* The Clear action is a sibling of the toggle, never a descendant: a button inside the
          toggle button is a nested-interactive axe violation (serious). */}
      <div className="flex w-full min-h-11 items-center gap-2 px-4 py-3 border-b border-transparent hover:bg-muted/50 transition-colors text-foreground">
        <Button
          type="button"
          variant="ghost"
          onClick={() => setOpen((isOpen) => !isOpen)}
          aria-expanded={open}
          aria-controls="filters-panel"
          className="h-auto min-h-11 min-w-0 flex-1 cursor-pointer select-none justify-between gap-2 rounded-md px-0 py-0 text-start font-normal shadow-none hover:bg-transparent active:bg-transparent"
        >
          <span className="flex min-w-0 items-center gap-2">
            <Filter className="w-4 h-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="text-sm font-semibold text-foreground m-0 truncate">
              {t("attendance.filters.title")}
            </span>
            {activeCount > 0 && (
              <Badge pill className="px-1.5 font-bold">
                {activeCount}
              </Badge>
            )}
          </span>
          {open ? (
            <ChevronUp className="w-4 h-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          )}
        </Button>
        {activeCount > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={reset}
            className="shrink-0 text-xs text-muted-foreground hover:text-destructive flex items-center gap-1 transition-colors min-h-11 px-2 hover:bg-transparent"
          >
            <X className="w-3 h-3" aria-hidden="true" /> {t("attendance.filters.clear")}
          </Button>
        )}
      </div>

      <AnimatePresence>
        {open && (
          <m.div
            id="filters-panel"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-4 pt-4 border-t border-border grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              {/* Session */}
              <Field id="filter-session" label={t("attendance.filters.session")}>
                <FormSelect
                  id="filter-session"
                  name="sessionId"
                  value={filters.sessionId}
                  onChange={(value) => setRelationFilter("sessionId", value)}
                  placeholder={t("attendance.filters.allSessions")}
                  options={sessions.map((session: any) => ({
                    value: session.id,
                    label: session.name,
                  }))}
                />
              </Field>

              {/* Class */}
              <Field id="filter-class" label={t("attendance.filters.class")}>
                <FormSelect
                  id="filter-class"
                  name="classId"
                  value={filters.classId}
                  onChange={(value) => onChange({ ...filters, classId: value, sectionId: "" })}
                  placeholder={t("attendance.filters.allClasses")}
                  options={sessionClasses.map((sessionClass: any) => ({
                    value: sessionClass.id,
                    label: sessionClass.name,
                  }))}
                />
              </Field>

              <SectionFilterField
                sectionLabel={terms.section.singular}
                sections={
                  allClasses.find((sessionClass: any) => sessionClass.id === filters.classId)
                    ?.sections ?? []
                }
                value={filters.sectionId ?? ""}
                onChange={(value) => setFilterValue("sectionId", value)}
              />

              {/* Faculty */}
              <Field id="filter-faculty" label={t("attendance.filters.faculty")}>
                <FormSelect
                  id="filter-faculty"
                  name="facultyId"
                  value={filters.facultyId}
                  onChange={(value) => setRelationFilter("facultyId", value)}
                  placeholder={t("attendance.filters.allFaculty")}
                  options={assignableFaculty.map((member: any) => ({
                    value: member.id,
                    label: member.name || "Unknown",
                  }))}
                />
              </Field>

              {/* Date */}
              <Field id="filter-date" label={t("attendance.filters.date")}>
                <DatePicker
                  id="filter-date"
                  name="date"
                  value={filters.date}
                  onChange={(value) => setFilterValue("date", value)}
                />
              </Field>
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </Card>
  );
}
