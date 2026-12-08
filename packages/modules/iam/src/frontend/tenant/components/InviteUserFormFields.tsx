import React from "react";
import type { UseFormReturn } from "react-hook-form";
import {
  USER_STATUS_VALUES,
  type InviteWorkspaceUserInput,
  type WorkspaceRole,
} from "@mms/contracts";
import ContactPicker from "../host/ContactPicker";
import { CheckboxField } from "@mms/ui";
import { FormSelect } from "@mms/fe-core/components/FormSelect";
import { FormControl, FormField, FormItem, FormLabel } from "@mms/ui/form";
import { TranslatedFormMessage } from "@mms/fe-core/forms/TranslatedFormMessage";
import type { TranslationFunction } from "@mms/fe-core/i18n";
import { RoleCard } from "./AddUserModalRoleCard";
import { useRoleRadioNav } from "../lib/useRoleRadioNav";

export interface InviteUserFormFieldsProps {
  form: UseFormReturn<InviteWorkspaceUserInput>;
  excludeIds: string[];
  assignableRoles: WorkspaceRole[];
  t: TranslationFunction;
}

export function InviteUserFormFields({
  form,
  excludeIds,
  assignableRoles,
  t,
}: InviteUserFormFieldsProps): React.JSX.Element {
  const roleNav = useRoleRadioNav(
    assignableRoles,
    form.watch("role"),
    (id) => form.setValue("role", id, { shouldDirty: true, shouldValidate: true }),
    "invite-user",
  );
  return (
    <>
      <FormField
        control={form.control}
        name="contactId"
        render={({ field }) => (
          <FormItem>
            <ContactPicker
              label={t("users.fieldContact")}
              value={field.value || null}
              excludeIds={excludeIds}
              onChange={(id: string) => field.onChange(id ?? "")}
              searchPlaceholder={t("users.contactSearch")}
              emptyTitle={t("users.contactEmptyTitle")}
              emptyHint={t("users.contactEmptyHint")}
            />
            <TranslatedFormMessage messageKey={form.formState.errors.contactId?.message} />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="role"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t("users.fieldRole")}</FormLabel>
            {/* Same RoleCard + radio contract as the add wizard and the edit modal. */}
            <div
              role="radiogroup"
              aria-label={t("users.fieldRole")}
              aria-invalid={Boolean(form.formState.errors.role) || undefined}
              className="mt-1.5 max-h-56 space-y-2 overflow-y-auto pe-1"
              data-role-scope="invite-user"
            >
              {assignableRoles.map((workspaceRole, index) => (
                <RoleCard
                  key={workspaceRole.id}
                  role={workspaceRole}
                  selected={field.value === workspaceRole.id}
                  onSelect={(id) => field.onChange(id)}
                  tabbable={roleNav.isTabbable(workspaceRole.id, index)}
                  onArrowNavigate={(direction) => roleNav.onArrowNavigate(index, direction)}
                />
              ))}
            </div>
            <TranslatedFormMessage messageKey={form.formState.errors.role?.message} />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="status"
        render={({ field }) => (
          <FormItem>
            <FormLabel htmlFor="invite-status">{t("users.fieldStatus")}</FormLabel>
            <FormControl>
              <FormSelect
                id="invite-status"
                name="status"
                value={field.value}
                onChange={field.onChange}
                options={USER_STATUS_VALUES.map((status) => ({
                  value: status,
                  label: t(`users.status.${status}`),
                }))}
              />
            </FormControl>
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="sendEmail"
        render={({ field }) => (
          <FormItem>
            <CheckboxField
              id={field.name}
              name={field.name}
              checked={field.value}
              onCheckedChange={field.onChange}
              label={t("users.inviteSendEmail")}
              labelClassName="text-xs"
            />
          </FormItem>
        )}
      />
    </>
  );
}
