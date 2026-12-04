import { translateValidationMessage } from "@/lib/forms/translateValidationMessage";
import React, { useId, useState } from "react";
import {
  workspaceCreateAdminUserBodySchema,
  type PlatformContactDto,
  type PlatformWorkspaceRow as PlatformWorkspaceRowData,
} from "@mms/contracts";
import { UserPlus, Mail } from "lucide-react";
import { FormModal } from "@mms/fe-core/components/FormModal";
import { PasswordInput } from "@mms/fe-core/components/PasswordInput";
import { Field, FieldErrorMessage, LeadingIconInput } from "@mms/ui";
import { WorkspaceSummary } from "@/platform/features/workspaces/components/WorkspaceSummary";
import { WorkspacePasswordField } from "@/platform/features/workspaces/components/WorkspacePasswordField";
import { PlatformContactPicker } from "@/platform/features/contacts/components/PlatformContactPicker";
import { PlatformContactSummaryCard } from "@/platform/features/contacts/components/PlatformContactSummaryCard";
import { useTranslation } from "@mms/fe-core/i18n";
import { useIdentityReset } from "@/lib/forms/useIdentityReset";
import { useDirtySnapshot } from "@/lib/forms/useDirtySnapshot";
import { getPlatformErrorMessage } from "@/platform/features/auth/lib/platformAuthErrors";
import { CreateAdminResultCard } from "@/platform/features/workspaces/components/CreateAdminResultCard";

const EMPTY_ADMIN_DRAFT = { name: "", email: "", password: "", currentPassword: "" };

interface PlatformWorkspaceCreateAdminDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspace: PlatformWorkspaceRowData | null;
  createPending: boolean;
  onConfirm: (
    subdomain: string,
    data: { name: string; email: string; password?: string; currentPassword: string },
  ) => Promise<{ initialPassword: string; adminEmail: string; name: string }>;
}

export function PlatformWorkspaceCreateAdminDialog({
  open,
  onOpenChange,
  workspace,
  createPending,
  onConfirm,
}: PlatformWorkspaceCreateAdminDialogProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const emailId = useId();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [gender, setGender] = useState<"male" | "female" | "">("");
  const [selectedContactId, setSelectedContactId] = useState("");
  const [password, setPassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [result, setResult] = useState<{
    initialPassword: string;
    adminEmail: string;
    name: string;
  } | null>(null);
  const [error, setError] = useState("");

  useIdentityReset(`${open}:${workspace?.subdomain ?? "none"}`, () => {
    setName("");
    setEmail("");
    setPhone("");
    setGender("");
    setSelectedContactId("");
    setPassword("");
    setCurrentPassword("");
    setResult(null);
    setError("");
  });

  const handleSelectContact = (contact: PlatformContactDto | null): void => {
    if (!contact) {
      setSelectedContactId("");
      setName("");
      setEmail("");
      setPhone("");
      setGender("");
      return;
    }
    setSelectedContactId(contact.id);
    setName(contact.name);
    setEmail(contact.email ?? "");
    setPhone(contact.phone ?? "");
    setGender(contact.gender ?? "");
    if (error) setError("");
  };

  const identity = `${open}:${workspace?.subdomain ?? "none"}`;
  const { isDirty } = useDirtySnapshot(
    { name, email, password, currentPassword },
    identity,
    EMPTY_ADMIN_DRAFT,
  );

  if (!workspace) return null;

  const handleCreate = async () => {
    if (createPending) return;
    if (!name.trim()) {
      setError(t("platform.validationEnterName"));
      return;
    }
    if (!email.trim() || !email.includes("@")) {
      setError(t("platform.validationEnterValidEmail"));
      return;
    }
    if (password && password.length < 8) {
      setError(t("platform.validationPasswordLength"));
      return;
    }
    if (!currentPassword.trim()) {
      setError(t("platform.validationConfirmPlatformPassword"));
      return;
    }
    setError("");
    const parsed = workspaceCreateAdminUserBodySchema.safeParse({
      name: name.trim(),
      email: email.trim(),
      password: password || undefined,
      currentPassword,
    });
    if (!parsed.success) {
      setError(translateValidationMessage(parsed.error.issues[0]?.message, t));
      return;
    }
    try {
      const res = await onConfirm(workspace.subdomain, parsed.data);
      setResult(res);
    } catch (err: unknown) {
      setError(getPlatformErrorMessage(err, t, undefined, "platform.loadFailed"));
    }
  };

  const handleClose = () => {
    if (createPending) return;
    setName("");
    setEmail("");
    setPassword("");
    setCurrentPassword("");
    setResult(null);
    setError("");
    onOpenChange(false);
  };

  const fieldError = error || undefined;

  return (
    <FormModal
      open={open}
      onClose={handleClose}
      title={t("platform.createAdminUser")}
      subtitle={t("platform.createAdminSubtitle", {
        name: workspace.madrasaName,
        subdomain: workspace.subdomain,
      })}
      icon={UserPlus}
      size="md"
      error={result ? undefined : fieldError}
      cancelLabel={result ? undefined : t("common.cancel")}
      saveLabel={result ? t("common.close") : t("platform.createAdminBtn")}
      onSave={result ? handleClose : handleCreate}
      saving={createPending}
      isDirty={!result && isDirty}
      discardUnsavedTitle={t("settings.unsavedChanges")}
      discardUnsavedDescription={t("common.discardUnsavedDescription")}
      formId={result ? undefined : "platform-create-admin-form"}
    >
      {result ? (
        <CreateAdminResultCard
          name={result.name}
          adminEmail={result.adminEmail}
          initialPassword={result.initialPassword}
        />
      ) : (
        <form
          id="platform-create-admin-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!createPending) void handleCreate();
          }}
          className="space-y-3"
        >
          <WorkspaceSummary workspace={workspace} />

          <PlatformContactPicker
            id={`create-admin-contact-${workspace.subdomain}`}
            value={selectedContactId}
            disabled={createPending}
            required
            onSelect={handleSelectContact}
          />

          {selectedContactId ? (
            <PlatformContactSummaryCard name={name} email={email} phone={phone} gender={gender}>
              {!email.trim() ? (
                <Field
                  id={emailId}
                  label={t("platform.adminEmailLabel")}
                  required
                  error={error === t("platform.validationEnterValidEmail") ? error : undefined}
                >
                  <LeadingIconInput
                    icon={Mail}
                    type="email"
                    id={emailId}
                    placeholder={t("platform.adminEmailPlaceholder")}
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError("");
                    }}
                    className="h-11 text-sm"
                    disabled={createPending}
                  />
                </Field>
              ) : null}
            </PlatformContactSummaryCard>
          ) : null}

          <WorkspacePasswordField
            label={t("platform.initialPasswordLabel")}
            placeholder={t("platform.initialPasswordPlaceholder")}
            value={password}
            onChange={(val) => {
              setPassword(val);
              if (error) setError("");
            }}
            pending={createPending}
            error={error === t("platform.validationPasswordLength") ? error : undefined}
          />

          <Field
            id={`create-step-up-${workspace.subdomain}`}
            label={t("platform.confirmPlatformPassword")}
            required
            error={error === t("platform.validationConfirmPlatformPassword") ? error : undefined}
          >
            <PasswordInput
              id={`create-step-up-${workspace.subdomain}`}
              name="platformPassword"
              autoComplete="current-password"
              placeholder={t("platform.confirmPlatformPasswordHint")}
              value={currentPassword}
              onChange={(e) => {
                setCurrentPassword(e.target.value);
                if (error) setError("");
              }}
              className="h-11 text-sm"
              disabled={createPending}
            />
          </Field>

          {fieldError ? <FieldErrorMessage message={fieldError} /> : null}
        </form>
      )}
    </FormModal>
  );
}
