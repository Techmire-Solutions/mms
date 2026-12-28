/**
 * @file SessionDetail.tsx
 * @description Detail drawer for Session records (Classes, Timetable, Discounts, Budget, Events, Tabarruk).
 */
import React, { useState } from "react";
import { m, AnimatePresence } from "framer-motion";
import { GraduationCap, Wallet, UserCheck, Link2, History, Award, ArrowRight } from "lucide-react";
import { DetailDrawerShell } from "@mms/fe-core/components/DetailDrawerShell";
import { DrawerSyncStatusFooter } from "@mms/fe-core/components/DetailDrawerArchiveChrome";
import { SessionArchivedBanner } from "./SessionArchivedBanner";
import { StatusBadge } from "@mms/fe-core/components/StatusBadge";
import {
  formatMoney,
  SESSIONS_MODULE_MANIFEST,
  formatDate,
  isSessionReadOnly,
  sessionTypeI18nKey,
  type Session,
  type AppTranslationKey,
} from "@mms/contracts";
import { useModulePermissions } from "../host/usePermissions";
import { useMediaQuery, useReducedMotion } from "@mms/fe-core/tenant";
import { SubTabBar, type SubTab } from "@mms/ui/app/SubTabBar";
import { useTranslation } from "@mms/fe-core/i18n";
import { useAcademicTerms } from "../host/useAcademicTerms";
import { useSessionTerm } from "../hooks/useSessionTerm";
import { sessionLifecycleDisplay } from "../hooks/sessionLifecycleDisplay";

import { ClassesTab } from "./tabs/ClassesTab";
import { FacultyManagementTab } from "./tabs/FacultyManagementTab";
import { BudgetTab } from "./tabs/BudgetTab";
import { RegistrationLinksTab } from "./tabs/RegistrationLinksTab";
import { SessionActivityTab } from "./tabs/SessionActivityTab";
import { SessionCompletionTab } from "./tabs/SessionCompletionTab";
import { SessionLifecycleBar } from "./SessionLifecycleBar";
import { SessionMessageActions } from "./SessionMessageActions";

const TAB_KEYS = [
  "classes",
  "faculty",
  "budget",
  "registration",
  "completion",
  "activity",
] as const;

const TAB_ICONS = {
  classes: GraduationCap,
  faculty: UserCheck,
  budget: Wallet,
  registration: Link2,
  completion: Award,
  activity: History,
} as const;

const TAB_COMPONENTS: Record<string, React.ElementType> = {
  classes: ClassesTab,
  faculty: FacultyManagementTab,
  budget: BudgetTab,
  registration: RegistrationLinksTab,
  completion: SessionCompletionTab,
  activity: SessionActivityTab,
};

export interface SessionDetailProps {
  session: Session;
  onClose: () => void;
  onUpdate: (session: Session) => void | Promise<void>;
  onEdit: (session: Session) => void;
  canDelete?: boolean;
  onRestore?: (sessionId: string) => void | Promise<void>;
}

export const SessionDetail = function SessionDetail({
  session,
  onClose,
  onUpdate,
  onEdit,
  canDelete = false,
  onRestore,
}: SessionDetailProps): React.JSX.Element {
  const { t, isRtl } = useTranslation();
  const reducedMotion = useReducedMotion();
  // Same breakpoint as the shell: below it the drawer is a bottom sheet, where pinned chrome
  // would leave no room for the tabs, so everything but the title scrolls with the content.
  const isWide = useMediaQuery("(min-width: 640px)");
  const terms = useAcademicTerms();
  const sessionTerm = useSessionTerm();
  const { canWrite, canOverrideLock } = useModulePermissions(SESSIONS_MODULE_MANIFEST);
  const [tab, setTab] = useState<string>("classes");
  const TabContent = TAB_COMPONENTS[tab];
  const isArchived = Boolean(session.deletedAt);
  // completed/cancelled are terminal: only an override-capable user may still edit them.
  const readOnlyStatus = isSessionReadOnly(session.status);
  const canMutate = canWrite && !isArchived && (!readOnlyStatus || canOverrideLock);

  const typeKey = sessionTypeI18nKey(session.type);
  const sessionTypeLabel = typeKey ? t(typeKey) : session.type;

  const { statusConfig } = sessionLifecycleDisplay(t);

  const tabs: readonly SubTab[] = (() =>
    TAB_KEYS.map((key) => ({
      key,
      label:
        key === "classes"
          ? terms.class.plural
          : t(`sessions.detail.tab.${key}` as AppTranslationKey),
      icon: TAB_ICONS[key],
    })))();

  const formatSessionDate = (date?: string | null) => formatDate(date, true);

  // Audience messaging is a read of the session roster; it hides itself without
  // `messaging.write`, and never on an archived session.
  const messageActions = <SessionMessageActions session={session} />;

  const headerActions = (
    <div className="flex items-center gap-2">
      {isWide ? messageActions : null}
      <DetailDrawerShell.RestoreOrEditAction
        isArchived={isArchived}
        canRestore={canDelete}
        canEdit={canMutate}
        restoreLabel={t("sessions.restore")}
        editLabel={t("sessions.detail.editTitle", { term: sessionTerm })}
        onRestore={onRestore ? () => onRestore(String(session.id)) : undefined}
        onEdit={() => onEdit(session)}
      />
    </div>
  );

  const dateRange = (
    <span className="inline-flex items-center gap-1">
      {formatSessionDate(session.startDate)}
      <ArrowRight className="size-3 rtl:rotate-180" aria-hidden="true" />
      {formatSessionDate(session.endDate)}
    </span>
  );

  const summary = isArchived ? (
    t("sessions.detail.archivedSubtitle")
  ) : (
    <div className="mt-1 space-y-1">
      <div className="flex items-center gap-x-3 gap-y-1 text-xs text-muted-foreground flex-wrap">
        {dateRange}
        <span className="font-semibold text-foreground">
          {t("sessions.form.perMonth", {
            amount: formatMoney(session.baseFee, session.currency),
          })}
        </span>
      </div>
      {session.description ? (
        <p className="line-clamp-2 text-pretty text-xs text-muted-foreground">
          {session.description}
        </p>
      ) : null}
    </div>
  );

  const statusAndActions = (
    <>
      <div className="flex items-center gap-2 flex-wrap">
        {isArchived ? <span className="text-xs text-muted-foreground">{dateRange}</span> : null}
        <StatusBadge status={session.status} config={statusConfig} />
        {sessionTypeLabel ? (
          <span className="text-xs text-muted-foreground">{sessionTypeLabel}</span>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2 empty:hidden">
        {isWide ? null : messageActions}
        {canWrite && !isArchived ? <SessionLifecycleBar session={session} /> : null}
      </div>
    </>
  );

  return (
    <DetailDrawerShell
      onClose={onClose}
      title={session.name}
      subtitle={isWide || isArchived ? summary : undefined}
      icon={GraduationCap}
      ariaLabel={t("sessions.detail.ariaLabel", { term: sessionTerm })}
      size="2xl"
      headerActions={headerActions}
      archiveBanner={isArchived ? <SessionArchivedBanner session={session} /> : undefined}
      headerExtra={isWide ? statusAndActions : undefined}
      footer={
        <DrawerSyncStatusFooter
          isArchived={isArchived}
          archivedLabel={t("sessions.detail.archivedSubtitle")}
          syncedLabel={t("sessions.detail.synced")}
        />
      }
    >
      {isWide ? null : (
        <div className="space-y-3">
          {isArchived ? null : summary}
          {statusAndActions}
        </div>
      )}

      {/* The offset cancels the shell's `py-5`, so rows never show above the pinned tabs. */}
      <div className="sticky -top-5 z-10 -mx-5 bg-card px-5 pt-1">
        <SubTabBar
          tabs={tabs}
          value={tab}
          onChange={setTab}
          variant="underline"
          panelIdPrefix="session-detail-subtab"
          linkPanels
          resetScrollOnChange={false}
        />
      </div>

      <div className="flex-1">
        <AnimatePresence mode="wait">
          <m.section
            key={tab}
            role="tabpanel"
            id={`session-detail-subtab-panel-${tab}`}
            aria-labelledby={`session-detail-subtab-tab-${tab}`}
            initial={reducedMotion ? false : { opacity: 0, x: isRtl ? -8 : 8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reducedMotion ? undefined : { opacity: 0, x: isRtl ? 8 : -8 }}
            transition={reducedMotion ? { duration: 0 } : { duration: 0.18 }}
          >
            <TabContent
              session={session}
              onUpdate={onUpdate}
              canWrite={canMutate}
              canMutate={canMutate}
              onEdit={() => onEdit(session)}
              onNavigateTab={setTab}
            />
          </m.section>
        </AnimatePresence>
      </div>
    </DetailDrawerShell>
  );
};
