import React from "react";
import { ClipboardList } from "lucide-react";
import { formatDate } from "@mms/contracts";
import { useTranslation } from "@mms/fe-core/i18n";
import { DetailDrawerShell } from "@mms/fe-core/components/DetailDrawerShell";
import { DetailSectionCard } from "@mms/fe-core/components/DetailSectionCard";
import { DetailAttributeRow } from "@mms/fe-core/components/DetailAttributeRow";
import { StatusBadge, type StatusBadgeConfigItem } from "@mms/fe-core/components/StatusBadge";
import {
  getAttendanceStatusInfo,
  type AttendanceRecord,
  type AttendanceStatus,
} from "../lib/attendanceData";

export interface AttendanceDetailDrawerProps {
  record: AttendanceRecord | null;
  onClose: () => void;
  /** Resolved class/session label for the record's `classId`. */
  classLabel: (classId: string) => string;
  statuses: AttendanceStatus[];
  canWrite?: boolean;
  canDelete?: boolean;
  onEdit?: (record: AttendanceRecord) => void;
  onRestore?: (id: string) => void | Promise<void>;
}

/** Read-only attendance record detail drawer (one drawer per module work directory). */
export function AttendanceDetailDrawer({
  record,
  onClose,
  classLabel,
  statuses,
  canWrite = false,
  canDelete = false,
  onEdit,
  onRestore,
}: AttendanceDetailDrawerProps): React.JSX.Element | null {
  const { t } = useTranslation();
  if (!record) return null;

  const info = getAttendanceStatusInfo(record.status, statuses);
  const statusConfig: Record<string, StatusBadgeConfigItem> = info
    ? {
        [record.status]: {
          label: info.label,
          cls: `${info.bg} ${info.text} ${info.border} font-semibold`,
          dot: info.dot,
        },
      }
    : {};

  return (
    <DetailDrawerShell
      open
      onClose={onClose}
      title={record.studentName || "—"}
      subtitle={classLabel(record.classId)}
      icon={ClipboardList}
      size="lg"
      archived={{
        deletedAt: record.deletedAt,
        canEdit: Boolean(canWrite && onEdit),
        canRestore: Boolean(canDelete),
        onEdit: onEdit ? () => onEdit(record) : undefined,
        onRestore: onRestore ? () => onRestore(record.id) : undefined,
        restoreLabel: t("attendance.restoreRecord"),
      }}
    >
      <div className="space-y-5">
        <DetailSectionCard
          title={t("common.details")}
          className="overflow-hidden divide-y divide-border"
        >
          <DetailAttributeRow
            label={t("attendance.columns.student")}
            value={record.studentName || "—"}
          />
          <DetailAttributeRow label={t("attendance.detail.rollNo")} value={record.rollNo || "—"} />
          <DetailAttributeRow
            label={t("attendance.columns.class")}
            value={classLabel(record.classId)}
          />
          <DetailAttributeRow
            label={t("attendance.columns.session")}
            value={record.sessionName || "—"}
          />
          <DetailAttributeRow
            label={t("attendance.columns.date")}
            value={formatDate(record.date, true)}
          />
          <DetailAttributeRow
            label={t("attendance.columns.status")}
            value={<StatusBadge status={record.status} config={statusConfig} size="sm" />}
          />
          <DetailAttributeRow label={t("attendance.columns.timeIn")} value={record.timeIn || "—"} />
          <DetailAttributeRow
            label={t("attendance.columns.timeOut")}
            value={record.timeOut || "—"}
          />
          <DetailAttributeRow label={t("attendance.columns.notes")} value={record.notes || "—"} />
          <DetailAttributeRow
            label={t("attendance.detail.markedBy")}
            value={record.markedBy || "—"}
          />
        </DetailSectionCard>

        {record.deletionReason ? (
          <DetailSectionCard title={t("attendance.detail.deletionReason")} className="p-4">
            <p className="whitespace-pre-wrap text-sm text-foreground m-0">
              {record.deletionReason}
            </p>
          </DetailSectionCard>
        ) : null}
      </div>
    </DetailDrawerShell>
  );
}
