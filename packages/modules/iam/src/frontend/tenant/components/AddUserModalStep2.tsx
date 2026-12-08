import type React from "react";
import { useMemo } from "react";
import { AnimatePresence, m } from "framer-motion";
import { CalendarClock } from "lucide-react";
import { Alert, Checkbox } from "@mms/ui";
import { Label } from "@mms/ui";
import { DatePicker } from "@mms/fe-core/components/DatePicker";

import { useTranslation } from "@mms/fe-core/i18n";
import { useAuth } from "@mms/fe-core/auth/AuthContext";
import { useWorkspaceRoles } from "../host/useWorkspaceRoles";
import {
  filterAssignableRoles,
  type FieldDefinition,
  type ModuleCustomField,
} from "@mms/contracts";
import { FieldErrorMessage } from "@mms/fe-core/components/FormPrimitives";
import { useWorkspaceToday } from "../host/useWorkspaceToday";
import { RegistryCustomFieldsGrid } from "@mms/fe-core/components/RegistryCustomFieldsGrid";
import { useUsersConfig } from "../host/useUsersConfig";
import { RoleCard } from "./AddUserModalRoleCard";
import { useRoleRadioNav } from "../lib/useRoleRadioNav";
import type { AddUserStepProps } from "../lib/addUserModalTypes";

export function Step2({ form, setForm, errors }: AddUserStepProps): React.JSX.Element {
  const { t } = useTranslation();
  const { user } = useAuth();
  const today = useWorkspaceToday();
  const { customFields } = useUsersConfig();
  const workspaceRoles = useWorkspaceRoles();
  const assignableRoles = useMemo(
    () => filterAssignableRoles(workspaceRoles, user?.role),
    [workspaceRoles, user?.role],
  );
  const selectRole = (id: string): void =>
    setForm((previousForm) => ({ ...previousForm, role: id }));
  const roleNav = useRoleRadioNav(assignableRoles, form.role, selectRole, "add-user");

  return (
    <div className="space-y-4">
      {assignableRoles.length === 0 ? (
        // Defensive: the page only offers create/invite when the actor can assign a
        // role, so this appears only if the catalog was emptied mid-session.
        <Alert
          tone="destructive"
          density="compact"
          role="alert"
          description={t("users.noAssignableRoles")}
        />
      ) : (
        <div
          className="space-y-2"
          role="radiogroup"
          aria-label={t("users.fieldRole")}
          aria-invalid={Boolean(errors.role) || undefined}
          tabIndex={errors.role ? 0 : undefined}
          data-field="role"
          data-role-scope="add-user"
        >
          {assignableRoles.map((role, index) => (
            <RoleCard
              key={role.id}
              role={role}
              selected={form.role === role.id}
              onSelect={selectRole}
              tabbable={roleNav.isTabbable(role.id, index)}
              onArrowNavigate={(direction) => roleNav.onArrowNavigate(index, direction)}
            />
          ))}
        </div>
      )}
      <FieldErrorMessage message={errors.role} />

      {(() => {
        const fields: FieldDefinition[] = customFields
          .filter((field: ModuleCustomField) => field.showInForm !== false)
          .map((field: ModuleCustomField, index: number) => ({
            key: field.id,
            label: field.label,
            type: field.type,
            enabled: true,
            order: index,
            options: field.options,
            placeholder: field.placeholder,
            required: field.required,
          }));
        if (fields.length === 0) return null;
        return (
          <div className="space-y-2">
            <p className="text-xs font-bold text-foreground">{t("customFields.title")}</p>
            <RegistryCustomFieldsGrid
              fields={fields}
              values={form as unknown as Record<string, unknown>}
              errors={errors}
              idPrefix="add-user-custom-field"
              className="grid grid-cols-1 gap-4 sm:grid-cols-2"
              onChange={(key, value) =>
                setForm(
                  (previousForm) => ({ ...previousForm, [key]: value }) as typeof previousForm,
                )
              }
            />
          </div>
        );
      })()}

      <div>
        <div className="flex items-center gap-2">
          <Checkbox
            id="users-temporary-role"
            checked={!!form.temporaryRole}
            onCheckedChange={(checked) =>
              setForm((previousForm) => ({
                ...previousForm,
                temporaryRole: !!checked,
                roleExpiry: "",
              }))
            }
            className="cursor-pointer"
          />
          <Label
            htmlFor="users-temporary-role"
            className="mb-0 flex cursor-pointer items-center gap-1.5 text-xs font-medium normal-case tracking-normal text-foreground select-none"
          >
            <CalendarClock className="h-3.5 w-3.5 text-muted-foreground" />
            {t("users.addTemporaryRole")}
          </Label>
        </div>
        <AnimatePresence>
          {form.temporaryRole && (
            <m.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden mt-2"
            >
              <DatePicker
                id="users-role-expiry"
                name="roleExpiry"
                value={form.roleExpiry || ""}
                min={today}
                onChange={(val) =>
                  setForm((previousForm) => ({ ...previousForm, roleExpiry: val }))
                }
                aria-label={t("users.addTemporaryRole")}
                className="w-full"
              />
              <FieldErrorMessage message={errors.roleExpiry} />
            </m.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
