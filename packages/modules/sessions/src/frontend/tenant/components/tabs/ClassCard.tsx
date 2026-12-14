import { MessageCircle, MessageSquare, Users, DollarSign, Clock } from "lucide-react";
import type { FacultyMember } from "@mms/contracts";

import { ModuleRowActionsMenu } from "@mms/ui/app/ModuleRowActionsMenu";
import { DropdownMenuItem } from "@mms/ui";
import { ProgressBar } from "@mms/ui";
import { StatusBadge, type StatusBadgeConfigItem } from "@mms/fe-core/components/StatusBadge";
import { DirectoryEntityCard } from "@mms/fe-core/components/DirectoryEntityCard";
import { EntityCard } from "@mms/fe-core/components/EntityCard";
import { DirectoryCardMetaTile } from "@mms/ui/app/DirectoryCardMetaTile";
import { useTranslation } from "@mms/fe-core/i18n";
import type { Class } from "../../lib/sessionsData";
import { genderStatusBadgeConfig } from "../../host/genderStatusBadge";
import {
  facultyNameById,
  resolveClassFacultyId,
  resolveClassFacultyName,
} from "../../host/facultyAssignment";

interface ClassCardProps {
  sessionClass: Class;
  faculty?: FacultyMember[];
  onEdit: (sessionClass: Class) => void;
  onCopy?: (sessionClass: Class) => void;
  onDelete: (id: string) => void;
  onMessage?: (channel: "sms" | "whatsapp" | "email", sessionClass: Class) => void;
  canWrite: boolean;
  canDelete?: boolean;
}

/** Work directory card — DirectoryEntityCard SSOT (do not hand-compose EntityCard). */
export function ClassCard({
  sessionClass,
  faculty,
  onEdit,
  onCopy,
  onDelete,
  onMessage,
  canWrite,
  canDelete = true,
}: ClassCardProps) {
  const { t } = useTranslation();
  const allFaculty = faculty ?? [];
  const rawCapacity = Reflect.get(sessionClass, "capacity");
  const maxCapacity =
    sessionClass.maxStudents ?? (typeof rawCapacity === "number" ? rawCapacity : 30);
  const enrolledCount = sessionClass.enrolled ?? 0;
  const capacityPercent = Math.round((enrolledCount / Math.max(1, maxCapacity)) * 100);
  const barColor =
    capacityPercent >= 100 ? "bg-destructive" : capacityPercent >= 80 ? "bg-warning" : "bg-success";
  const facultyLabel =
    facultyNameById(allFaculty, resolveClassFacultyId(sessionClass)) ||
    resolveClassFacultyName(sessionClass) ||
    t("sessions.classes.unassigned");
  const genderConfig: Record<string, StatusBadgeConfigItem> = genderStatusBadgeConfig(t, {
    includeAny: true,
  });

  const rawAgeMin = Reflect.get(sessionClass, "ageMin");
  const rawAgeMax = Reflect.get(sessionClass, "ageMax");
  const minAge = sessionClass.minAge ?? (typeof rawAgeMin === "number" ? rawAgeMin : 5);
  const maxAge = sessionClass.maxAge ?? (typeof rawAgeMax === "number" ? rawAgeMax : 18);

  const feeCount = sessionClass.fees?.length ?? 0;

  return (
    <DirectoryEntityCard
      entity={sessionClass}
      canSelect={false}
      onView={canWrite ? onEdit : undefined}
      onEdit={canWrite ? onEdit : undefined}
      className="group p-4 flex flex-col justify-between hover:border-primary/50 transition-all"
      header={{
        displayName: sessionClass.name,
        showSelect: false,
        subtitle: (
          <p className="m-0 truncate text-xs text-muted-foreground">
            {sessionClass.room || t("sessions.classes.noRoom")}
          </p>
        ),
      }}
      // The card's primary action edits the class, so the visible label must say "Edit" —
      // WCAG 2.5.3 label-in-name: the accessible name has to contain the visible text.
      viewLabel={t("common.edit")}
      viewAriaLabel={t("sessions.classes.editNamed", { name: sessionClass.name })}
      metadataSlot={
        <EntityCard.MetaGrid className="mb-3 mt-4">
          <DirectoryCardMetaTile label={t("sessions.classes.ageRange")}>
            <span className="font-semibold text-foreground">
              {t("sessions.classes.ageYears", { min: minAge, max: maxAge })}
            </span>
          </DirectoryCardMetaTile>
          <DirectoryCardMetaTile label={t("sessions.classes.form.gender")}>
            <StatusBadge status={sessionClass.gender || "mixed"} config={genderConfig} size="sm" />
          </DirectoryCardMetaTile>
        </EntityCard.MetaGrid>
      }
      overflowActions={
        canWrite ? (
          <ModuleRowActionsMenu
            triggerLabel={t("common.actionsFor", { name: sessionClass.name })}
            archived={false}
            canWrite
            canDelete={canDelete}
            editLabel={t("common.edit")}
            copyLabel={t("common.copy")}
            deleteLabel={t("common.delete")}
            onEdit={() => onEdit(sessionClass)}
            onCopy={onCopy ? () => onCopy(sessionClass) : undefined}
            onDelete={() => onDelete(sessionClass.id)}
            extras={
              <>
                <DropdownMenuItem onClick={() => onMessage?.("whatsapp", sessionClass)}>
                  <MessageCircle className="w-3.5 h-3.5 me-2" aria-hidden="true" />
                  {t("sessions.classes.messageWhatsApp", { name: sessionClass.name })}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onMessage?.("sms", sessionClass)}>
                  <MessageSquare className="w-3.5 h-3.5 me-2" aria-hidden="true" />
                  {t("sessions.classes.messageSms", { name: sessionClass.name })}
                </DropdownMenuItem>
              </>
            }
          />
        ) : undefined
      }
    >
      <div className="mb-3 flex items-center gap-2 text-sm text-muted-foreground">
        <Users className="h-3.5 w-3.5" aria-hidden="true" />
        <span>
          {t("nav.faculty")}: <span className="font-medium text-foreground">{facultyLabel}</span>
        </span>
      </div>

      <div className="mb-3 flex items-center gap-2 flex-wrap">
        <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
          <DollarSign className="h-3 w-3" />
          {feeCount > 0
            ? t("sessions.classes.feesCount", { count: feeCount })
            : t("sessions.classes.noFees")}
        </span>
        <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
          <Clock className="h-3 w-3" />
          {t("sessions.classes.periodsCount", {
            count: sessionClass.timetables?.[0]?.periods?.length ?? 0,
          })}
        </span>
        {sessionClass.scholarships && sessionClass.scholarships.length > 0 && (
          <span className="inline-flex items-center gap-1 rounded-md bg-secondary/10 text-secondary px-2 py-0.5 text-xs font-medium">
            {t("sessions.classes.scholarshipPercent", {
              percent: sessionClass.scholarships[0]?.percentage ?? 0,
            })}
          </span>
        )}
      </div>

      {/*
        Capacity figures must reach assistive tech as TEXT. The bar stays aria-hidden
        so the same number is not announced twice.
      */}
      <div>
        <div className="mb-1 flex items-center justify-between">
          <span className="text-xs text-muted-foreground">
            {t("sessions.classes.form.capacity")}
          </span>
          <span className="text-xs font-semibold text-foreground">
            {enrolledCount}/{maxCapacity}
          </span>
        </div>
        <ProgressBar
          value={Math.min(capacityPercent, 100)}
          fillClassName={barColor}
          trackClassName="bg-border"
          aria-hidden="true"
        />
      </div>
    </DirectoryEntityCard>
  );
}
