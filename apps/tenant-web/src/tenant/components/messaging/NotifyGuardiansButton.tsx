import React from "react";
import { ModuleOverlayLoadingFallback } from "@mms/fe-core/components/ModuleOverlayLoadingChrome";
import { MessageSquare } from "lucide-react";
import { studentFamilyContactIds } from "@mms/contracts";
import { Button } from "@mms/ui";
import { useMessageComposerState } from "@/hooks/useMessageComposerState";
import { useContactsByIds } from "@/tenant/hooks/collections/contacts";
import { useStudentsByIds } from "@/tenant/hooks/collections/students";
import { buildGuardianRecipients } from "./guardianRecipients";

const TenantMessageComposer = React.lazy(() => import("./TenantMessageComposer"));

export interface NotifyGuardiansButtonProps {
  studentIds: readonly string[];
  /** Prefilled text; staff review and send it from the composer (nothing is sent automatically). */
  message: string;
  label: string;
  disabled?: boolean;
}

/** Opens the message composer for the students' guardians with a prefilled notice. */
export function NotifyGuardiansButton({
  studentIds,
  message,
  label,
  disabled,
}: NotifyGuardiansButtonProps): React.JSX.Element {
  const studentsQuery = useStudentsByIds([...studentIds]);
  const students = studentsQuery.data ?? [];
  const contactsQuery = useContactsByIds(students.flatMap(studentFamilyContactIds));
  const loading = studentsQuery.isLoading || contactsQuery.isLoading;
  const { messagingTarget, openComposer, closeComposer } = useMessageComposerState();

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="min-h-11 gap-1.5"
        disabled={disabled || loading || studentIds.length === 0}
        onClick={() =>
          openComposer("sms", buildGuardianRecipients(students, contactsQuery.data ?? []), {
            initialMessage: message,
          })
        }
      >
        <MessageSquare className="size-4" aria-hidden />
        {label}
      </Button>
      {messagingTarget ? (
        <React.Suspense fallback={<ModuleOverlayLoadingFallback />}>
          <TenantMessageComposer
            channel={messagingTarget.channel}
            recipients={messagingTarget.recipients}
            initialMessage={messagingTarget.initialMessage}
            initialSubject={messagingTarget.initialSubject}
            onClose={closeComposer}
          />
        </React.Suspense>
      ) : null}
    </>
  );
}
