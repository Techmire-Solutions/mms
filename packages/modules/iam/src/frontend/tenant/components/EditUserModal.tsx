import React, { useEffect, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { User } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import {
  canManageTargetUser,
  editWorkspaceUserSchema,
  filterAssignableRoles,
  toTitleCase,
  type EditWorkspaceUserInput,
  type SystemUser,
  type WorkspaceRole,
  getInitials,
  getPrimaryEmail,
  getPrimaryPhone,
} from "@mms/contracts";
import { useTranslation } from "@mms/fe-core/i18n";
import { useAuth } from "@mms/fe-core/auth/AuthContext";
import { useWorkspaceRoles } from "../host/useWorkspaceRoles";
import { useContactById } from "../host/useContactById";
import { FormModal } from "@mms/fe-core/components/FormModal";
import { useUsersConfig } from "../host/useUsersConfig";
import { validateUserCustomFields } from "../lib/userCustomFieldValidation";
import { Form } from "@mms/ui/form";
import { firstZodFieldError } from "@mms/fe-core/forms/translateZodError";
import { mapApiFormError } from "@mms/fe-core/forms/serverFormErrors";
import { useSubmitGuard } from "@mms/fe-core/forms/useSubmitGuard";
import { EditUserModalFields } from "./EditUserModalFields";
import { useEditUserConcurrency } from "../hooks/useEditUserConcurrency";
import { EditUserConflictAlert } from "./EditUserConflictAlert";
import { EditUserSaveHint } from "./EditUserSaveHint";
import {
  buildCustomFieldDefaults,
  buildUserCustomFieldPayload,
} from "../lib/userCustomFieldPayload";

export interface EditUserModalProps {
  user: SystemUser;
  onClose: () => void;
  onSave: (user: SystemUser) => void | Promise<void>;
  /** Refreshes the directory after a stale-write conflict (the draft is kept). */
  onReloadUser?: (id: string) => void;
}

export function EditUserModal({
  user,
  onClose,
  onSave,
  onReloadUser,
}: EditUserModalProps): React.JSX.Element {
  const { t, language } = useTranslation();
  const { user: authUser } = useAuth();
  const workspaceRoles = useWorkspaceRoles();
  const { customFields } = useUsersConfig();
  // Optimistic concurrency (row version + stale-write recovery) lives in a hook.
  const concurrency = useEditUserConcurrency({
    userId: String(user.id),
    initialVersion: typeof user.updatedAt === "string" ? user.updatedAt : undefined,
    onReloadUser,
  });
  const canManageThisUser = canManageTargetUser(authUser?.role, user.role);
  const isSelf = Boolean(authUser && String(user.id) === String(authUser.id));
  const roleLockedByFaculty = user.roleSource === "faculty_designations";
  const assignableRoles = useMemo(() => {
    const filtered = filterAssignableRoles(workspaceRoles, authUser?.role);
    if (!roleLockedByFaculty) return filtered;
    const current = workspaceRoles.find((r: WorkspaceRole) => r.id === user.role);
    if (current && !filtered.some((r: WorkspaceRole) => r.id === current.id)) {
      return [...filtered, current];
    }
    if (!current && user.role) {
      return [
        ...filtered,
        {
          id: user.role,
          labelKey: "users.role.custom" as const,
          descriptionKey: "users.role.customDesc" as const,
          customLabel: user.role,
          isSystem: false,
          badgeVariant: "primary" as const,
          permissions: {},
          managedBy: "faculty_designations" as const,
        },
      ];
    }
    return filtered;
  }, [workspaceRoles, authUser?.role, roleLockedByFaculty, user.role]);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const guardSave = useSubmitGuard();

  const form = useForm<EditWorkspaceUserInput & Record<string, unknown>>({
    resolver: zodResolver(editWorkspaceUserSchema),
    defaultValues: {
      contactId: user.contactId ?? "",
      role: user.role,
      status: user.status,
      twoFactorEnabled: user.twoFactorEnabled,
      ...buildCustomFieldDefaults(customFields, user),
    },
  });

  // All three deps are stable while the modal is open: `form` (useForm returns a
  // referentially stable object), `user` (the `editing` snapshot lives in modal-layer
  // state), and `customFields` (memoized by `useUsersConfig` on the settings object,
  // which TanStack Query keeps referentially stable via structural sharing). The reset
  // therefore only fires when the edited user or the custom-field definitions change.
  useEffect(() => {
    form.reset({
      contactId: user.contactId ?? "",
      role: user.role,
      status: user.status,
      twoFactorEnabled: user.twoFactorEnabled,
      ...buildCustomFieldDefaults(customFields, user),
    });
  }, [form, user, customFields]);

  const watchedContactId = useWatch({ control: form.control, name: "contactId" });
  const { data: selectedContact, isLoading: isLoadingContact } = useContactById(
    watchedContactId ? String(watchedContactId) : undefined,
    Boolean(watchedContactId),
  );

  const submitUser = form.handleSubmit(async (values) => {
    if (!assignableRoles.some((role) => role.id === values.role)) {
      form.setError("role", { type: "manual", message: t("users.addErrorRole") });
      return;
    }
    // Self-protection mirrors the backend guard: an admin cannot change their own
    // role, or move their own account off "active", through the admin endpoint.
    if (isSelf && values.role !== user.role) {
      form.setError("role", { type: "manual", message: t("users.errors.cannotEditSelfRole") });
      return;
    }
    if (isSelf && values.status !== "active") {
      form.setError("status", { type: "manual", message: t("users.errors.cannotEditSelfStatus") });
      return;
    }
    const contact = selectedContact;
    if (!contact && watchedContactId) return;

    // A temporary grant is only meaningful with a different role and a future date.
    if (values.temporaryRole) {
      if (values.role === user.role) {
        form.setError("role", { type: "manual", message: t("users.addErrorRole") });
        return;
      }
      const expiry = typeof values.roleExpiry === "string" ? values.roleExpiry.trim() : "";
      if (!expiry || expiry < new Date().toISOString().slice(0, 10)) {
        form.setError("roleExpiry", { type: "manual", message: t("users.addErrorRoleExpiry") });
        return;
      }
    }

    const customErrors = validateUserCustomFields(customFields, values, language);
    if (Object.keys(customErrors).length > 0) {
      for (const [key, message] of Object.entries(customErrors)) {
        form.setError(key as Parameters<typeof form.setError>[0], {
          type: "manual",
          message,
        });
      }
      return;
    }

    const name = contact ? (toTitleCase(contact.name.trim()) as string) : user.name;
    const email = contact ? (getPrimaryEmail(contact) || "").toLowerCase() : user.email;
    const phone = contact ? getPrimaryPhone(contact) || "" : user.phone || "";
    const customFieldValues = buildUserCustomFieldPayload({
      customFields,
      values,
      stored: user,
      dirtyFields: form.formState.dirtyFields,
    });

    setServerError(null);
    setSubmitting(true);
    const expectedUpdatedAt = await concurrency.resolveVersion();
    try {
      await onSave({
        ...user,
        contactId: contact?.id || user.contactId,
        name,
        email,
        phone,
        role: values.role,
        status: values.status,
        twoFactorEnabled: values.twoFactorEnabled,
        avatarInitials: getInitials(name),
        ...(Object.keys(customFieldValues).length > 0 ? { customFields: customFieldValues } : {}),
        ...(values.temporaryRole
          ? { temporaryRole: true, roleExpiry: String(values.roleExpiry) }
          : {}),
        // Always send a row version: without it the server falls back to
        // last-write-wins, so a lost snapshot silently disables concurrency control.
        expectedUpdatedAt,
      });
      onClose();
    } catch (error: unknown) {
      // Field-level contract errors belong on the fields; the banner carries the
      // form-level reason. A toast alone left the modal looking like a no-op.
      const mapped = mapApiFormError(error);
      if (mapped.fieldErrors) {
        for (const [field, message] of Object.entries(mapped.fieldErrors)) {
          form.setError(field as keyof EditWorkspaceUserInput & string, {
            type: "server",
            message,
          });
        }
      }
      const status =
        typeof error === "object" && error !== null && "status" in error
          ? (error as { status?: unknown }).status
          : undefined;
      if (status === 409) {
        const conflictMsg =
          mapped.message &&
          mapped.message.trim() &&
          mapped.message.trim().toLowerCase() !== "conflict"
            ? mapped.message
            : t("users.conflictModified");
        setServerError(conflictMsg);
        concurrency.markConflict();
        return;
      }
      setServerError(mapped.message ?? t("errors.module.description"));
    } finally {
      setSubmitting(false);
    }
  });

  const handleReloadConflict = async (): Promise<void> => {
    await concurrency.reload();
    setServerError(null);
  };

  const handleSave = (event?: React.BaseSyntheticEvent): Promise<void> => {
    event?.preventDefault();
    return guardSave(() => submitUser(event)).then(() => undefined);
  };

  return (
    <FormModal
      open
      onClose={onClose}
      title={t("users.editTitle")}
      subtitle={selectedContact?.name || user.name}
      icon={User}
      error={serverError ?? (firstZodFieldError(form.formState.errors, t) || undefined)}
      cancelLabel={t("users.cancel")}
      saveLabel={t("users.saveChanges")}
      isDirty={form.formState.isDirty}
      discardUnsavedTitle={t("settings.unsavedChanges")}
      discardUnsavedDescription={t("common.discardUnsavedDescription")}
      discardConfirmLabel={t("common.yes")}
      discardCancelLabel={t("common.cancel")}
      onSave={() => {
        void handleSave();
      }}
      saving={submitting}
      saveDisabled={
        !canManageThisUser || !watchedContactId || isLoadingContact || !form.formState.isDirty
      }
      formId="edit-user-form"
    >
      <EditUserSaveHint
        canManageThisUser={canManageThisUser}
        hasContact={Boolean(watchedContactId)}
        isLoadingContact={isLoadingContact}
      />
      {concurrency.conflictOpen ? (
        <EditUserConflictAlert
          onReload={() => {
            void handleReloadConflict();
          }}
        />
      ) : null}
      <Form {...form}>
        <EditUserModalFields
          form={form}
          user={user}
          canManageThisUser={canManageThisUser}
          roleLockedByFaculty={roleLockedByFaculty}
          assignableRoles={assignableRoles}
          customFields={customFields}
          onSubmit={handleSave}
        />
      </Form>
    </FormModal>
  );
}
