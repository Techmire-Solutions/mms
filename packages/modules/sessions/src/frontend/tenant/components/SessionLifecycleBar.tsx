import React, { useState } from "react";
import { CalendarClock, Ban, CopyPlus } from "lucide-react";
import {
  canTransitionSession,
  normalizeSessionStatus,
  todayISO,
  type Session,
} from "@mms/contracts";
import { Button } from "@mms/ui";
import { Field } from "@mms/fe-core/components/FormPrimitives";
import { FormModal } from "@mms/fe-core/components/FormModal";
import { DatePicker } from "@mms/fe-core/components/DatePicker";
import { Alert } from "@mms/ui";
import { Textarea } from "@mms/ui";
import { FORM_INPUT } from "@mms/ui";
import { useTranslation } from "@mms/fe-core/i18n";
import { scrollAndFocusFirstError } from "@mms/fe-core/forms/formAutoScroll";
import { useEnrollmentsCollection } from "../host/enrollmentsCollection";
import { NotifyGuardiansButton } from "../host/NotifyGuardiansButton";
import { useSessionLifecycleActions } from "../hooks/useSessionLifecycleOps";
import { useSessionRolloverRuns } from "../hooks/useSessionRollover";
import { useSessionTerm } from "../hooks/useSessionTerm";
import { SessionRolloverModal } from "./SessionRolloverModal";

type Action = "cancel" | "postpone";

/** Session-level actions: postpone (before start), cancel, and a guardian notice after cancel. */
export function SessionLifecycleBar({ session }: { session: Session }): React.JSX.Element | null {
  const { t } = useTranslation();
  const sessionTerm = useSessionTerm();
  const [action, setAction] = useState<Action | null>(null);
  const [day, setDay] = useState("");
  const [reason, setReason] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [rolloverOpen, setRolloverOpen] = useState(false);
  const latestRun = useSessionRolloverRuns(String(session.id)).data?.[0];
  const { cancel, postpone, isPending } = useSessionLifecycleActions();
  const state = normalizeSessionStatus(session.status);
  const cancelled = state === "cancelled";
  const studentIds = [
    ...new Set(
      useEnrollmentsCollection({ enabled: cancelled, sessionId: String(session.id) }).map(
        (enrollment: any) => enrollment.studentId,
      ),
    ),
  ];
  const canPostpone = state === "draft" || state === "open";
  const canCancel = !cancelled && canTransitionSession(session.status, "cancelled");
  const canPromote = state === "in_progress" || state === "completed";

  const open = (next: Action) => {
    setDay(todayISO());
    setReason("");
    setAttempted(false);
    setAction(next);
  };
  const reasonValid = reason.trim().length >= 3;
  const submit = async () => {
    setAttempted(true);
    if (!reasonValid || (action === "postpone" && !day)) {
      scrollAndFocusFirstError([
        action === "postpone" && !day ? "session-postpone-start" : "session-lifecycle-reason",
      ]);
      return;
    }
    const id = String(session.id);
    // OCC: cancel/postpone are refused when the session changed since this panel read it.
    const token = {
      ...(session.version !== undefined ? { expectedVersion: session.version } : {}),
      ...(session.updatedAt ? { expectedUpdatedAt: session.updatedAt } : {}),
    };
    const saved =
      action === "cancel"
        ? await cancel(id, { reason: reason.trim() }, token)
        : await postpone(id, { startDate: day, reason: reason.trim() }, token);
    if (saved) setAction(null);
  };

  return (
    // `contents`: the buttons join the drawer's action row and wrap together with its siblings.
    <div className="contents">
      {canPostpone ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11 gap-1.5"
          onClick={() => open("postpone")}
        >
          <CalendarClock className="size-4" aria-hidden />
          {t("sessions.lifecycleOps.postpone")}
        </Button>
      ) : null}
      {canCancel ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11 gap-1.5 text-destructive"
          onClick={() => open("cancel")}
        >
          <Ban className="size-4" aria-hidden />
          {t("sessions.lifecycleOps.cancel", { term: sessionTerm })}
        </Button>
      ) : null}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="min-h-11 gap-1.5"
        onClick={() => setRolloverOpen(true)}
      >
        <CopyPlus className="size-4" aria-hidden />
        {t("sessions.rollover.action")}
      </Button>
      {latestRun ? (
        <span role="status" className="self-center text-xs text-muted-foreground">
          {t(`sessions.rollover.run.${latestRun.status}`)}
        </span>
      ) : null}
      {rolloverOpen ? (
        <SessionRolloverModal
          key={session.id}
          session={session}
          open
          canPromote={canPromote}
          onClose={() => setRolloverOpen(false)}
        />
      ) : null}
      {cancelled ? (
        <NotifyGuardiansButton
          studentIds={studentIds}
          label={t("sessions.lifecycleOps.notifyGuardians")}
          message={t("sessions.lifecycleOps.notifyMessage", { session: session.name })}
        />
      ) : null}
      <FormModal
        open={action !== null}
        onClose={() => setAction(null)}
        title={
          action === "cancel"
            ? t("sessions.lifecycleOps.cancelTitle", { session: session.name })
            : t("sessions.lifecycleOps.postponeTitle", { session: session.name })
        }
        icon={action === "cancel" ? Ban : CalendarClock}
        size="md"
        cancelLabel={t("common.cancel")}
        saveLabel={
          action === "cancel"
            ? t("sessions.lifecycleOps.cancel", { term: sessionTerm })
            : t("sessions.lifecycleOps.postpone")
        }
        saving={isPending}
        saveDisabled={isPending}
        isDirty={reason.trim().length > 0 || (action === "postpone" && day !== todayISO())}
        discardUnsavedTitle={t("settings.unsavedChanges")}
        discardUnsavedDescription={t("enrollments.ops.discardDescription")}
        discardConfirmLabel={t("common.yes")}
        discardCancelLabel={t("common.cancel")}
        saveVariant={action === "cancel" ? "destructive" : "primary"}
        onSave={() => void submit()}
      >
        <div className="space-y-4 py-1 text-start">
          <Alert
            density="compact"
            description={
              action === "cancel"
                ? t("sessions.lifecycleOps.cancelHint")
                : t("sessions.lifecycleOps.postponeHint")
            }
          />
          {action === "postpone" ? (
            <Field
              id="session-postpone-start"
              label={t("sessions.lifecycleOps.newStart")}
              required
              error={attempted && !day ? t("common.formPleaseFixErrors") : undefined}
            >
              <DatePicker
                id="session-postpone-start"
                name="startDate"
                value={day}
                min={todayISO()}
                disabled={isPending}
                onChange={setDay}
              />
            </Field>
          ) : null}
          <Field
            id="session-lifecycle-reason"
            label={t("enrollments.ops.reason")}
            hint={t("enrollments.ops.reasonHint")}
            error={attempted && !reasonValid ? t("enrollments.ops.reasonRequired") : undefined}
            required
          >
            <Textarea
              id="session-lifecycle-reason"
              name="reason"
              className={FORM_INPUT}
              rows={3}
              maxLength={500}
              value={reason}
              disabled={isPending}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
        </div>
      </FormModal>
    </div>
  );
}
