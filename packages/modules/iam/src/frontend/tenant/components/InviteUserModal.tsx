import React, { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { UserPlus } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import {
  filterAssignableRoles,
  inviteWorkspaceUserSchema,
  normalizeAssignableRoleId,
  toTitleCase,
  type InviteWorkspaceUserInput,
  type SystemUser,
  getInitials,
  todayISO,
  getPrimaryEmail,
  getPrimaryPhone,
} from "@mms/contracts";
import { useTranslation } from "@mms/fe-core/i18n";
import { useAuth } from "@mms/fe-core/auth/AuthContext";
import { useWorkspaceRoles } from "../host/useWorkspaceRoles";
import { useContactById } from "../host/useContactById";
import { FormModal } from "@mms/fe-core/components/FormModal";
import { Form } from "@mms/ui/form";
import { firstZodFieldError } from "@mms/fe-core/forms/translateZodError";
import { mapApiFormError } from "@mms/fe-core/forms/serverFormErrors";
import { useSubmitGuard } from "@mms/fe-core/forms/useSubmitGuard";
import { InviteUserFormFields } from "./InviteUserFormFields";

export interface InviteUserModalProps {
  onClose: () => void;
  onInvite: (user: SystemUser) => void | Promise<void>;
  existingContactIds?: (string | number)[];
}

export function InviteUserModal({
  onClose,
  onInvite,
  existingContactIds = [],
}: InviteUserModalProps): React.JSX.Element {
  const { t } = useTranslation();
  const { user: authUser } = useAuth();
  const workspaceRoles = useWorkspaceRoles();
  const assignableRoles = useMemo(
    () => filterAssignableRoles(workspaceRoles, authUser?.role),
    [workspaceRoles, authUser?.role],
  );
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const guardSave = useSubmitGuard();

  const excludeIds = (() => existingContactIds.map(String))();

  const form = useForm<InviteWorkspaceUserInput>({
    resolver: zodResolver(inviteWorkspaceUserSchema),
    defaultValues: {
      contactId: "",
      role: "",
      status: "inactive",
      sendEmail: true,
    },
  });

  const watchedContactId = useWatch({ control: form.control, name: "contactId" });
  const { data: selectedContact, isLoading: isLoadingContact } = useContactById(
    watchedContactId ? String(watchedContactId) : undefined,
    Boolean(watchedContactId),
  );

  const submitInvite = form.handleSubmit(async (values) => {
    const resolvedRole = normalizeAssignableRoleId(values.role, workspaceRoles);
    if (!assignableRoles.some((role) => role.id === resolvedRole)) {
      form.setError("role", { type: "manual", message: t("users.addErrorRole") });
      return;
    }
    const contact = selectedContact;
    if (!contact) {
      form.setError("contactId", { type: "manual", message: t("users.addErrorContact") });
      return;
    }
    setServerError(null);
    const name = toTitleCase(contact.name.trim()) as string;
    const email = (getPrimaryEmail(contact) || "").toLowerCase();
    const phone = getPrimaryPhone(contact) || "";
    const activeWorkspace = authUser?.workspaceSubdomain?.trim().toLowerCase();
    const user = {
      id: `u${crypto.randomUUID()}`,
      contactId: contact.id,
      name,
      email,
      phone,
      role: resolvedRole,
      ...(activeWorkspace ? { workspaceSubdomain: activeWorkspace } : {}),
      status: values.status,
      avatarInitials: getInitials(name),
      lastLogin: "",
      createdDate: todayISO(),
      failedLoginAttempts: 0,
      twoFactorEnabled: false,
      activeSessions: 0,
      sendEmail: values.sendEmail,
    } satisfies SystemUser & { sendEmail: boolean };
    setSubmitting(true);
    try {
      await onInvite(user);
      onClose();
    } catch (error: unknown) {
      const mapped = mapApiFormError(error);
      if (mapped.fieldErrors) {
        for (const [field, message] of Object.entries(mapped.fieldErrors)) {
          form.setError(field as keyof InviteWorkspaceUserInput, { type: "manual", message });
        }
      }
      setServerError(mapped.message ?? t("errors.module.description"));
    } finally {
      setSubmitting(false);
    }
  });

  const handleSave = (): Promise<void | undefined> => guardSave(() => submitInvite());

  return (
    <FormModal
      open
      onClose={onClose}
      title={t("users.inviteTitle")}
      subtitle={t("users.inviteSubtitle")}
      icon={UserPlus}
      error={serverError ?? firstZodFieldError(form.formState.errors, t) ?? undefined}
      cancelLabel={t("users.cancel")}
      saveLabel={t("users.inviteSubmit")}
      isDirty={form.formState.isDirty}
      discardUnsavedTitle={t("settings.unsavedChanges")}
      discardUnsavedDescription={t("common.discardUnsavedDescription")}
      discardConfirmLabel={t("common.yes")}
      discardCancelLabel={t("common.cancel")}
      onSave={() => {
        void handleSave();
      }}
      saving={submitting}
      saveDisabled={submitting || !watchedContactId || isLoadingContact}
      formId="invite-user-form"
    >
      <Form {...form}>
        <form
          id="invite-user-form"
          noValidate
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void handleSave();
          }}
        >
          <InviteUserFormFields
            form={form}
            excludeIds={excludeIds}
            assignableRoles={assignableRoles}
            t={t}
          />
        </form>
      </Form>
    </FormModal>
  );
}
