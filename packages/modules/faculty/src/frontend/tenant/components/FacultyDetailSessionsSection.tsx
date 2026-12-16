import React from "react";
import { BookOpen, School, Users, DoorOpen, UserCheck } from "lucide-react";
import { sessionTypeI18nKey, type AppTranslationKey } from "@mms/contracts";
import { Card } from "@mms/ui";
import { EmptyState } from "@mms/ui";
import { ErrorState } from "@mms/fe-core/components/ErrorState";
import { DetailSectionCard } from "@mms/fe-core/components/DetailSectionCard";
import { DetailSectionTitle } from "@mms/ui/app/DetailSectionTitle";
import { Badge } from "@mms/ui";
import { Skeleton } from "@mms/ui";
import { useTranslation } from "@mms/fe-core/i18n";
import {
  CLASS_FACULTY_ROLE_LABEL_KEYS,
  type FacultyAssignedClassItem,
} from "../lib/facultyAssignment";

function sessionStatusLabel(status: string, t: (key: AppTranslationKey) => string): string {
  const key = `sessions.status.${status}` as AppTranslationKey;
  const translated = t(key);
  return translated === key ? status : translated;
}

function classRoleLabel(
  item: FacultyAssignedClassItem,
  t: (key: AppTranslationKey) => string,
): string {
  if (item.roleSystemKey) return t(CLASS_FACULTY_ROLE_LABEL_KEYS[item.roleSystemKey]);
  return item.roleName?.trim() ?? "";
}

export interface FacultyDetailSessionsSectionProps {
  assignedClasses: FacultyAssignedClassItem[];
  loading?: boolean;
  error?: boolean;
}

export function FacultyDetailSessionsSection({
  assignedClasses,
  loading,
  error,
}: FacultyDetailSessionsSectionProps): React.JSX.Element {
  const { t } = useTranslation();
  const assignedClassesTitle = t("faculty.detail.assignedClasses");

  if (loading) {
    return (
      <DetailSectionCard title={assignedClassesTitle} className="p-3.5 space-y-2.5">
        <Skeleton className="h-12 w-full rounded-xl" />
        <Skeleton className="h-12 w-full rounded-xl" />
      </DetailSectionCard>
    );
  }

  if (error) {
    return (
      <DetailSectionCard title={assignedClassesTitle} className="p-3.5">
        <ErrorState
          compact
          title={t("faculty.loadFailed")}
          description={t("faculty.loadFailedHint")}
        />
      </DetailSectionCard>
    );
  }

  if (assignedClasses.length === 0) {
    return (
      <DetailSectionCard title={assignedClassesTitle} className="p-3.5">
        <EmptyState
          compact
          icon={School}
          title={t("faculty.detail.noAssignedClasses")}
          description={t("faculty.empty.subtitle")}
        />
      </DetailSectionCard>
    );
  }

  const totalEnrolled = assignedClasses.reduce((sum, item) => sum + (item.enrolled ?? 0), 0);
  const totalCapacity = assignedClasses.reduce((sum, item) => sum + (item.capacity ?? 0), 0);

  // Multi-card list: title + summary KPIs + per-class cards
  return (
    <div className="space-y-3">
      <DetailSectionTitle count={assignedClasses.length}>{assignedClassesTitle}</DetailSectionTitle>

      {/* Madrasa Teaching Load & Halqa Capacity KPI Strip */}
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-xl border border-border/60 bg-muted/30 p-2.5 flex items-center gap-2">
          <School className="w-4 h-4 text-primary shrink-0" aria-hidden />
          <div className="min-w-0">
            <span className="text-2xs text-muted-foreground block truncate">
              {t("faculty.detail.assignedClasses")}
            </span>
            <span className="font-bold text-foreground text-sm tabular-nums">
              {assignedClasses.length}
            </span>
          </div>
        </div>
        <div className="rounded-xl border border-border/60 bg-muted/30 p-2.5 flex items-center gap-2">
          <Users className="w-4 h-4 text-primary shrink-0" aria-hidden />
          <div className="min-w-0">
            <span className="text-2xs text-muted-foreground block truncate">
              {t("faculty.report.studentsLabel")}
            </span>
            <span className="font-bold text-foreground text-sm tabular-nums">
              {totalEnrolled}
              {totalCapacity > 0 ? (
                <span className="text-2xs text-muted-foreground font-normal ms-1">
                  / {totalCapacity}
                </span>
              ) : null}
            </span>
          </div>
        </div>
      </div>

      <div className="space-y-2.5">
        {assignedClasses.map((item) => {
          const typeKey = item.sessionType ? sessionTypeI18nKey(item.sessionType) : null;
          const typeLabel = typeKey ? t(typeKey) : item.sessionType || "";

          return (
            <Card
              key={`${item.sessionId}-${item.classId}`}
              accentColor="primary"
              className="p-3.5 space-y-2.5 bg-card hover:bg-card/90 transition-colors border-border/70"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <BookOpen className="w-4 h-4 text-primary shrink-0" aria-hidden />
                  <h5 className="text-sm font-bold text-foreground truncate">{item.className}</h5>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                  {classRoleLabel(item, t) ? (
                    <Badge
                      as="span"
                      size="sm"
                      tone="primary"
                      className="px-2 py-0.5 rounded-md text-2xs font-bold uppercase tracking-wider"
                    >
                      <UserCheck className="w-3 h-3 me-1" aria-hidden />
                      {classRoleLabel(item, t)}
                    </Badge>
                  ) : null}
                  {item.isPrimary ? (
                    <Badge
                      as="span"
                      size="sm"
                      tone="success"
                      className="px-2 py-0.5 rounded-md text-2xs font-bold uppercase tracking-wider"
                    >
                      {t("sessions.classes.faculty.primaryBadge")}
                    </Badge>
                  ) : null}
                  {typeLabel ? (
                    <Badge
                      as="span"
                      size="sm"
                      tone="primary"
                      className="px-2 py-0.5 rounded-md text-2xs font-bold uppercase tracking-wider"
                    >
                      {typeLabel}
                    </Badge>
                  ) : null}
                </div>
              </div>

              <div className="text-xs text-muted-foreground bg-muted/40 p-2.5 rounded-xl space-y-1.5 border border-border/40">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-foreground/90 truncate">
                    {item.sessionName}
                  </span>
                  {item.sessionStatus ? (
                    <span className="text-2xs uppercase font-bold text-muted-foreground tracking-wider">
                      {sessionStatusLabel(item.sessionStatus, t)}
                    </span>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1 text-3xs text-muted-foreground border-t border-border/40">
                  {item.room ? (
                    <div className="flex items-center gap-1">
                      <DoorOpen className="w-3.5 h-3.5 text-primary/70" aria-hidden />
                      <span>{t("faculty.detail.room", { room: item.room })}</span>
                    </div>
                  ) : null}

                  {item.enrolled != null ? (
                    <div className="flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-primary/70" aria-hidden />
                      <span>{t("faculty.detail.enrolledCount", { count: item.enrolled })}</span>
                      {item.capacity ? (
                        <span className="text-muted-foreground">
                          ({t("faculty.detail.capacity", { capacity: item.capacity })})
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
