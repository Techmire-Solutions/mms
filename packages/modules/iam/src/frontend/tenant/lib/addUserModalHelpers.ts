import type { ModuleCustomField } from "@mms/contracts";
import type { AddUserFormState } from "./addUserModalTypes";

export const INITIAL_ADD_USER_FORM: AddUserFormState = {
  contactId: null,
  name: "",
  email: "",
  phone: "",
  role: "",
  status: "active",
  temporaryRole: false,
  roleExpiry: "",
  setupMethod: "invite",
  password: "",
  forceReset: true,
  twoFactorEnabled: false,
};

export function isAddUserFormDirty(
  form: AddUserFormState,
  customFields: readonly ModuleCustomField[],
): boolean {
  return (
    form.contactId !== null ||
    form.name !== "" ||
    form.email !== "" ||
    form.phone !== "" ||
    form.role !== "" ||
    form.status !== "active" ||
    form.temporaryRole !== false ||
    form.roleExpiry !== "" ||
    form.setupMethod !== "invite" ||
    (form.password ?? "") !== "" ||
    form.forceReset !== true ||
    form.twoFactorEnabled !== false ||
    customFields.some((cf) => {
      const value = form[cf.id];
      return value !== undefined && value !== "" && value !== cf.defaultValue;
    })
  );
}

export function resolveAddUserErrorStep(
  keys: readonly string[],
  customFields: readonly ModuleCustomField[],
): number | null {
  if (keys.some((key) => key === "contactId" || key === "email")) return 1;
  if (
    keys.some(
      (key) =>
        key === "role" ||
        key === "roleExpiry" ||
        customFields.some((customField) => customField.id === key),
    )
  ) {
    return 2;
  }
  if (keys.some((key) => key === "password")) return 3;
  return null;
}

export function focusFirstInvalidAddUserField(keys: readonly string[]): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  window.requestAnimationFrame(() => {
    const formElement = document.getElementById("add-user-modal-form");
    if (!formElement) return;
    const invalidElement =
      formElement.querySelector<HTMLElement>('[aria-invalid="true"]') ??
      (keys[0] ? formElement.querySelector<HTMLElement>(`[name="${keys[0]}"]`) : null);
    invalidElement?.focus();
  });
}
