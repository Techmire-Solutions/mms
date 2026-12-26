import React from "react";
import { ListChecks } from "lucide-react";
import type { AppTranslationKey } from "@mms/contracts";
import { Badge, SectionCard, ToggleRow } from "@mms/ui";
import { ErrorState } from "@mms/fe-core/components/ErrorState";
import { useTranslation } from "@mms/fe-core/i18n";
import type { ContactsRequiredFieldsSetupState } from "../hooks/useContactsRequiredFieldsSetup";

export interface ContactsRequiredFieldsSectionProps {
  /** Draft + save state owned by the Setup panel (single footer). */
  state: ContactsRequiredFieldsSetupState;
}

/** Contacts Setup: which fields this workspace insists on before a contact can be saved. */
export function ContactsRequiredFieldsSection({
  state,
}: ContactsRequiredFieldsSectionProps): React.JSX.Element {
  const { t } = useTranslation();

  if (state.loadFailed) {
    return <ErrorState title={t("contacts.setup.requiredFieldsLoadFailed")} />;
  }

  return (
    <SectionCard
      title={t("contacts.setup.requiredFields")}
      subtitle={t("contacts.setup.requiredFieldsDescription")}
      icon={ListChecks}
    >
      <ul className="space-y-2">
        {state.rows.map((row) => {
          const label = row.labelKey ? t(row.labelKey as AppTranslationKey) : row.label;
          return (
            <li key={row.id}>
              <ToggleRow
                variant="bordered"
                ariaLabel={label}
                label={
                  <span className="flex flex-wrap items-center gap-2">
                    <span>{label}</span>
                    {row.locked ? (
                      <Badge variant="outline" size="sm">
                        {t("contacts.setup.requiredFieldsAlways")}
                      </Badge>
                    ) : null}
                  </span>
                }
                description={row.isList ? t("contacts.setup.requiredFieldsAtLeastOne") : undefined}
                checked={row.required}
                onCheckedChange={(next) => state.setRequired(row.id, next)}
                disabled={row.locked || !state.ready || state.saving}
              />
            </li>
          );
        })}
      </ul>
    </SectionCard>
  );
}

export default ContactsRequiredFieldsSection;
