import { EmptyState } from "@mms/ui";
import { ErrorState } from "@mms/fe-core/components/ErrorState";
import { DetailSectionCard } from "@mms/fe-core/components/DetailSectionCard";
import { Badge } from "@mms/ui";
import { SectionLabel } from "@mms/ui";
import { Skeleton } from "@mms/ui";
import { useTranslation } from "@mms/fe-core/i18n";
import { BookOpen } from "lucide-react";
import { formatMoney, sessionTypeI18nKey, type Session } from "@mms/contracts";

export interface StudentDetailSessionsSectionProps {
  sessions: Session[];
  loading?: boolean;
  error?: boolean;
}

export function StudentDetailSessionsSection({
  sessions,
  loading,
  error,
}: StudentDetailSessionsSectionProps): React.JSX.Element {
  const { t } = useTranslation();
  const emptyDash = t("students.table.emptyDash");
  const title = t("students.detail.enrolledSessions", {
    count: loading ? 0 : sessions.length,
  });

  if (loading) {
    return (
      <DetailSectionCard title={title} className="p-3.5 space-y-2.5">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </DetailSectionCard>
    );
  }

  if (error) {
    return (
      <DetailSectionCard title={title} className="p-3.5">
        <ErrorState
          compact
          title={t("students.loadFailed")}
          description={t("students.loadFailedHint")}
        />
      </DetailSectionCard>
    );
  }

  if (sessions.length === 0) {
    return (
      <DetailSectionCard title={title} className="p-3.5">
        <EmptyState
          compact
          icon={BookOpen}
          title={t("students.detail.notEnrolled")}
          description={t("students.detail.notEnrolledDesc")}
        />
      </DetailSectionCard>
    );
  }

  return (
    <DetailSectionCard title={title} accentColor="purple" className="divide-y divide-border/50 p-0">
      {sessions.map((session: any) => {
        const typeKey = sessionTypeI18nKey(session.type);
        const typeLabel = typeKey ? t(typeKey) : t("sessions.types.other");
        return (
          <div key={session.id} className="p-3.5 space-y-2">
            <div className="flex items-center justify-between ms-1">
              <Badge
                as="span"
                size="sm"
                tone="primary"
                className="px-1.5 py-0.5 rounded-md font-bold uppercase"
              >
                {typeLabel}
              </Badge>
              <span className="text-xs font-bold text-muted-foreground">
                {t("students.detail.sessionFee", {
                  amount: formatMoney(session.baseFee ?? 0, session.currency),
                })}
              </span>
            </div>
            <h5 className="text-xs font-bold text-foreground ms-1">{session.name}</h5>
            {session.classes && session.classes.length > 0 ? (
              <div className="text-xs text-muted-foreground space-y-1 bg-muted/40 p-2 rounded-lg ms-1">
                <SectionLabel as="p" weight="bold" tracking="wider">
                  {t("students.detail.classAssignments")}
                </SectionLabel>
                {session.classes.map((sessionClass: any) => (
                  <div key={sessionClass.id} className="flex justify-between gap-1.5">
                    <span className="font-medium text-foreground">
                      {sessionClass.facultyName
                        ? t("students.detail.classByTeacher", {
                            name: sessionClass.name ?? "",
                            teacher: sessionClass.facultyName,
                          })
                        : sessionClass.name}
                    </span>
                    <span>
                      {t("students.detail.classRoom", { room: sessionClass.room || emptyDash })}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground italic ms-1">
                {t("students.detail.noClassesConfigured")}
              </p>
            )}
          </div>
        );
      })}
    </DetailSectionCard>
  );
}
