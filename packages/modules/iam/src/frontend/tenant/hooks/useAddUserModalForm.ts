import { translateValidationMessage } from "@mms/fe-core/forms/translateValidationMessage";
import { useMemo, useState } from "react";
import {
  createWorkspaceUserSchema,
  filterAssignableRoles,
  getInitials,
  isValidEmail,
  normalizeAssignableRoleId,
  toTitleCase,
  todayISO,
  validatePasswordPolicy,
  type SystemUser,
  type ModuleCustomField,
} from "@mms/contracts";
import { useTranslation } from "@mms/fe-core/i18n";
import { useUsersConfig } from "../host/useUsersConfig";
import { useGlobalSettings } from "../host/useGlobalSettings";
import { useWorkspaceRoles } from "../host/useWorkspaceRoles";
import { useAuth } from "@mms/fe-core/auth/AuthContext";
import { useWorkspaceToday } from "../host/useWorkspaceToday";
import { notify } from "@mms/fe-core/notify";
import { mapApiFormError } from "@mms/fe-core/forms/serverFormErrors";
import { mapZodFormErrors } from "@mms/fe-core/forms/mapZodFormErrors";
import { useSubmitGuard } from "@mms/fe-core/forms/useSubmitGuard";
import { validateUserCustomFields } from "../lib/userCustomFieldValidation";
import type { AddUserFormState } from "../lib/addUserModalTypes";
import {
  INITIAL_ADD_USER_FORM,
  focusFirstInvalidAddUserField,
  isAddUserFormDirty,
  resolveAddUserErrorStep,
} from "../lib/addUserModalHelpers";

export interface UseAddUserModalFormProps {
  onAdd: (user: SystemUser) => void | Promise<void>;
  existingEmails: string[];
}

export function useAddUserModalForm({ onAdd, existingEmails }: UseAddUserModalFormProps) {
  const { t, language } = useTranslation();
  const { user: authUser } = useAuth();
  const workspaceRoles = useWorkspaceRoles();
  const assignableRoles = filterAssignableRoles(workspaceRoles, authUser?.role);
  const today = useWorkspaceToday();
  const { customFields } = useUsersConfig();
  const globalSettings = useGlobalSettings();
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const guardSubmit = useSubmitGuard();

  const [form, setForm] = useState<AddUserFormState>(INITIAL_ADD_USER_FORM);

  const isDirty = useMemo(() => isAddUserFormDirty(form, customFields), [form, customFields]);

  /** Validates the step the user is looking at (per-step UX gate). */
  const computeStepErrors = (): Record<string, string> => {
    const validationErrors: Record<string, string> = {};
    if (step === 1) {
      const trimmedEmail = form.email.trim();
      if (!form.contactId) validationErrors.contactId = t("users.addErrorContact");
      else if (!trimmedEmail) validationErrors.email = t("users.addErrorContactEmail");
      else if (
        trimmedEmail.includes("@")
          ? !isValidEmail(trimmedEmail)
          : trimmedEmail.length < 3 || /\s/.test(trimmedEmail)
      )
        validationErrors.email = t("auth.emailInvalid");
      else if (existingEmails.includes(trimmedEmail.toLowerCase()))
        validationErrors.email = t("users.addErrorContactExists");
    }
    if (step === 2) {
      const resolvedRole = normalizeAssignableRoleId(form.role, workspaceRoles);
      if (!resolvedRole) validationErrors.role = t("users.addErrorRole");
      else if (!assignableRoles.some((role) => role.id === resolvedRole)) {
        validationErrors.role = t("users.addErrorRole");
      }
      if (form.temporaryRole) {
        if (!form.roleExpiry) validationErrors.roleExpiry = t("users.addErrorRoleExpiry");
        else if (form.roleExpiry < today) {
          validationErrors.roleExpiry = t("users.addErrorRoleExpiryPast");
        }
      }
      Object.assign(
        validationErrors,
        validateUserCustomFields(
          customFields,
          form as unknown as Record<string, unknown>,
          language,
        ),
      );
    }
    if (form.setupMethod === "password") {
      if (!form.password) {
        validationErrors.password = t("users.addErrorPassword");
      } else {
        const policyResult = validatePasswordPolicy(form.password, globalSettings.passwordPolicy);
        if (!policyResult.valid) {
          validationErrors.password = policyResult.errorKey
            ? t(policyResult.errorKey)
            : policyResult.message;
        }
      }
    }
    setErrors(validationErrors);
    return validationErrors;
  };

  const handleNext = (): void => {
    const validationErrors = computeStepErrors();
    const keys = Object.keys(validationErrors);
    if (keys.length > 0) {
      focusFirstInvalidAddUserField(keys);
      return;
    }
    setStep((currentStep) => currentStep + 1);
  };

  const handleBack = (): void => {
    setErrors({});
    setStep((currentStep) => currentStep - 1);
  };

  const handleSubmit = async (): Promise<void> => {
    await guardSubmit(async () => {
      const validationErrors = computeStepErrors();
      const keys = Object.keys(validationErrors);
      if (keys.length > 0) {
        focusFirstInvalidAddUserField(keys);
        return;
      }

      const resolvedRole = normalizeAssignableRoleId(form.role, workspaceRoles);
      if (!assignableRoles.some((role) => role.id === resolvedRole)) {
        setErrors({ role: t("users.addErrorRole") });
        setFormError(t("common.formPleaseFixErrors"));
        setStep(2);
        focusFirstInvalidAddUserField(["role"]);
        return;
      }
      if (form.temporaryRole && (!form.roleExpiry || form.roleExpiry < today)) {
        setErrors({ roleExpiry: t("users.addErrorRoleExpiry") });
        setFormError(t("common.formPleaseFixErrors"));
        setStep(2);
        focusFirstInvalidAddUserField(["roleExpiry"]);
        return;
      }
      // The same write contract the users API enforces. The step checks above stay
      // for per-step UX; this is the final gate.
      const parsed = createWorkspaceUserSchema.safeParse({
        contactId: form.contactId,
        role: resolvedRole,
        status: form.status,
        temporaryRole: form.temporaryRole,
        roleExpiry: form.roleExpiry,
        setupMethod: form.setupMethod,
        password: form.setupMethod === "password" ? form.password : undefined,
        forceReset: form.forceReset,
        twoFactorEnabled: form.twoFactorEnabled,
        customFields: buildCustomFieldValues(form, customFields),
      });
      if (!parsed.success) {
        const mappedErrors = mapZodFormErrors(parsed.error, (message) =>
          translateValidationMessage(message, t),
        );
        const errorKeys = Object.keys(mappedErrors);
        const targetStep = resolveAddUserErrorStep(errorKeys, customFields);
        if (targetStep !== null && targetStep !== step) {
          setStep(targetStep);
        }
        setErrors(mappedErrors);
        setFormError(t("common.formPleaseFixErrors"));
        focusFirstInvalidAddUserField(errorKeys);
        return;
      }

      setSubmitting(true);
      setFormError(null);
      const activeWorkspace = authUser?.workspaceSubdomain?.trim().toLowerCase();
      // Setup custom fields travel as one validated map (`customFields`), the only
      // shape the backend persists into `profile_json`. Blank values are omitted so
      // an unused field does not litter the stored profile.
      const customFieldValues = Object.fromEntries(
        customFields
          .map((customField: ModuleCustomField): [string, string] | null => {
            const raw = form[customField.id] ?? customField.defaultValue ?? "";
            const value = String(raw).trim();
            return value ? [customField.id, value] : null;
          })
          .filter((entry: [string, string] | null): entry is [string, string] => entry !== null),
      );
      const newUser = {
        id: `u${crypto.randomUUID()}`,
        contactId: form.contactId!,
        name: toTitleCase(form.name.trim()) as string,
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        role: resolvedRole,
        ...(activeWorkspace ? { workspaceSubdomain: activeWorkspace } : {}),
        status:
          form.setupMethod === "invite"
            ? "inactive"
            : form.status === "inactive"
              ? "active"
              : form.status,
        mustChangePassword: form.setupMethod === "password" ? form.forceReset !== false : false,
        temporaryPassword: form.setupMethod === "password" ? form.password : undefined,
        twoFactorEnabled: form.twoFactorEnabled,
        lastLogin: "",
        createdDate: todayISO(),
        failedLoginAttempts: 0,
        activeSessions: 0,
        avatarInitials: getInitials(form.name),
        setupMethod: form.setupMethod,
        password: form.setupMethod === "password" ? form.password : undefined,
        forceReset: form.forceReset,
        temporaryRole: form.temporaryRole,
        roleExpiry: form.temporaryRole ? form.roleExpiry : undefined,
        ...(Object.keys(customFieldValues).length > 0 ? { customFields: customFieldValues } : {}),
      } satisfies SystemUser & {
        setupMethod: AddUserFormState["setupMethod"];
        password?: string;
        forceReset?: boolean;
        temporaryRole?: boolean;
        roleExpiry?: string;
        customFields?: Record<string, string>;
      };
      try {
        await onAdd(newUser);
        // Keep the modal mounted so the created-account summary is actually visible;
        // the Done action closes it.
        setSuccess(true);
      } catch (error: unknown) {
        const mapped = mapApiFormError(error);
        if (mapped.fieldErrors) {
          const errorKeys = Object.keys(mapped.fieldErrors);
          const targetStep = resolveAddUserErrorStep(errorKeys, customFields);
          if (targetStep !== null && targetStep !== step) {
            setStep(targetStep);
          }
          setErrors((prev) => ({ ...prev, ...mapped.fieldErrors }));
          focusFirstInvalidAddUserField(errorKeys);
        }
        setFormError(mapped.message ?? t("errors.module.description"));
        if (!mapped.fieldErrors) {
          notify.error(t("errors.module.title"), {
            description: mapped.message,
          });
        }
      } finally {
        setSubmitting(false);
      }
    });
  };

  return {
    t,
    step,
    submitting,
    success,
    isDirty,
    errors,
    formError,
    form,
    setForm,
    handleNext,
    handleBack,
    handleSubmit,
  };
}

/** Custom-field map for the create payload (same rules as the edit form). */
function buildCustomFieldValues(
  form: Record<string, unknown>,
  customFields: readonly ModuleCustomField[],
): Record<string, string | number | boolean | null> {
  // A brand-new account has nothing stored, so only values the admin entered are
  // sent — never an untouched registry default.
  const values: Record<string, string | number | boolean | null> = {};
  for (const field of customFields) {
    if (field.showInForm === false) continue;
    const raw = form[field.id];
    if (raw === undefined || raw === null) continue;
    if (typeof raw === "boolean" || typeof raw === "number") {
      values[field.id] = raw;
      continue;
    }
    const text = String(raw).trim();
    if (text) values[field.id] = text;
  }
  return values;
}
