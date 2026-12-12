import type { ModuleColumnRegistryEntry } from "@mms/contracts";
import { DirectoryEntityCard } from "@mms/fe-core/components/DirectoryEntityCard";
import { ENTITY_CARD_OVERFLOW_TRIGGER_CLASS } from "@mms/ui/app/entityCardChrome";
import type { StatusBadgeConfigItem } from "@mms/fe-core/components/StatusBadge";
import { ProgressBar } from "@mms/ui";
import { useTranslation } from "@mms/fe-core/i18n";
import type { Session } from "../lib/sessionsData";
import { SessionListRowActions } from "./SessionListRowActions";
import { getSessionVisibleWorkColumns } from "../lib/sessionListVisibleColumns";
import { getSessionCapacityMeta, renderSessionWorkColumnValue } from "./sessionWorkColumnCell";
import { SessionCapacityPill } from "./SessionCapacityPill";

export interface SessionCardProps {
  session: Session;
  isSelected?: boolean;
  selectedIds?: string[];
  canSelectSessions: boolean;
  showDeleted: boolean;
  canWrite?: boolean;
  canDelete: boolean;
  isColumnVisible: (key: string) => boolean;
  columnRegistry: ModuleColumnRegistryEntry[];
  statusConfig: Record<string, StatusBadgeConfigItem>;
  typeConfig: Record<string, StatusBadgeConfigItem>;
  onView: (session: Session) => void;
  onCopy?: (session: Session) => void;
  onToggleSelectedSession: (id: string, checked: boolean) => void;
  onRequestDelete: (id: string) => void;
  onRestore: (id: string) => void;
  reducedMotion?: boolean;
}

/** Work directory card — DirectoryEntityCard SSOT (do not hand-compose EntityCard). */
export function SessionCard({
  session,
  isSelected,
  selectedIds = [],
  canSelectSessions,
  showDeleted,
  canWrite = false,
  canDelete,
  isColumnVisible,
  columnRegistry,
  statusConfig,
  typeConfig,
  onView,
  onCopy,
  onToggleSelectedSession,
  onRequestDelete,
  onRestore,
  reducedMotion = false,
}: SessionCardProps): React.JSX.Element {
  const { t } = useTranslation();
  const effectiveSelectedIds =
    selectedIds.length > 0 ? selectedIds : isSelected ? [session.id] : [];
  const { totalCapacity, capacityPercent, classCount } = getSessionCapacityMeta(session);
  const visibleColumns = getSessionVisibleWorkColumns(columnRegistry, isColumnVisible, {
    excludeFace: true,
  });
  const columnOptions = { t, statusConfig, typeConfig };

  return (
    <DirectoryEntityCard
      entity={session}
      selectedIds={effectiveSelectedIds}
      canSelect={canSelectSessions}
      onToggleSelected={onToggleSelectedSession}
      onView={onView}
      reducedMotion={reducedMotion}
      header={{
        displayName: session.name,
        subtitle: (
          <div className="flex flex-col gap-1 mt-0.5">
            {session.description && (
              <p className="text-xs text-muted-foreground line-clamp-1">{session.description}</p>
            )}
            <SessionCapacityPill session={session} />
          </div>
        ),
      }}
      viewLabel={t("sessions.actionViewShort")}
      viewAriaLabel={`${t("sessions.table.viewProfile")} - ${session.name}`}
      columns={visibleColumns}
      keyFor={(col) => col.key}
      labelFor={(col) => col.label}
      renderValue={(col) =>
        renderSessionWorkColumnValue(session, col.key, { ...columnOptions, emptyFallback: null })
      }
      overflowActions={
        canDelete || (canWrite && !showDeleted && onCopy) ? (
          <SessionListRowActions
            session={session}
            showDeleted={showDeleted}
            canWrite={canWrite}
            canDelete={canDelete}
            hideViewItem
            onView={onView}
            onCopy={onCopy}
            triggerClassName={ENTITY_CARD_OVERFLOW_TRIGGER_CLASS}
            onRequestDelete={onRequestDelete}
            onRestore={onRestore}
          />
        ) : null
      }
    >
      {totalCapacity > 0 ? (
        <div>
          <ProgressBar
            value={Math.min(capacityPercent, 100)}
            fillClassName={
              capacityPercent >= 100
                ? "bg-destructive"
                : capacityPercent >= 80
                  ? "bg-warning"
                  : "bg-success"
            }
            trackClassName="h-1 bg-border"
            aria-hidden="true"
          />
          <p className="text-xs text-muted-foreground mt-1">
            {t("sessions.card.capacityUsed", {
              percent: capacityPercent,
              count: classCount,
              classesLabel:
                classCount === 1
                  ? t("sessions.card.classSingular")
                  : t("sessions.card.classPlural"),
            })}
          </p>
        </div>
      ) : null}
    </DirectoryEntityCard>
  );
}
