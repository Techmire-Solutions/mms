import type React from "react";
import { getDisplayName, type AppTranslationKey, type Contact } from "@mms/contracts";
import type { useContactFormDraft } from "../hooks/useContactFormDraft";
import { FormFooterEntityChip } from "@mms/ui/app/FormFooterChip";
import { Badge, cn } from "@mms/ui";

type FormDraft = ReturnType<typeof useContactFormDraft>;

export interface ContactFormFooterStartProps {
  contactDraft: Partial<Contact>;
  collectionCounts: FormDraft["collectionCounts"];
  /** Editing an unchanged contact: explain why Save is disabled. */
  noChanges?: boolean;
  t: (key: AppTranslationKey, params?: Record<string, string | number>) => string;
}

export function ContactFormFooterStart({
  contactDraft,
  collectionCounts,
  noChanges = false,
  t,
}: ContactFormFooterStartProps): React.JSX.Element | null {
  // Nothing to summarise until the contact has a name.
  if (!noChanges && !contactDraft.firstName?.trim()) return null;

  const pluralize = (
    count: number,
    oneKey: AppTranslationKey,
    manyKey: AppTranslationKey,
  ): string => `${count} ${t(count === 1 ? oneKey : manyKey)}`;

  return (
    // On phones the summary gives its height to the fields: the tabs carry the same counts.
    // Only "no changes" stays, because it explains the disabled Save button.
    <div
      className={cn(
        "flex-wrap items-center gap-2.5 text-xs",
        noChanges ? "flex" : "hidden sm:flex",
      )}
    >
      <FormFooterEntityChip className="hidden sm:inline">
        {getDisplayName(contactDraft)}
      </FormFooterEntityChip>
      {noChanges ? (
        <span className="text-muted-foreground">{t("contacts.form.noChanges")}</span>
      ) : null}
      <div className="hidden flex-wrap items-center gap-1.5 sm:flex">
        {collectionCounts.filledPhones > 0 && (
          <Badge as="span" size="sm" tone="primary">
            {pluralize(
              collectionCounts.filledPhones,
              "contacts.form.countPhoneOne",
              "contacts.form.tabPhones",
            )}
          </Badge>
        )}
        {collectionCounts.filledEmails > 0 && (
          <Badge as="span" size="sm" tone="warning">
            {pluralize(
              collectionCounts.filledEmails,
              "contacts.form.countEmailOne",
              "contacts.form.tabEmails",
            )}
          </Badge>
        )}
        {collectionCounts.filledAddresses > 0 && (
          <Badge as="span" size="sm" tone="success">
            {pluralize(
              collectionCounts.filledAddresses,
              "contacts.form.countAddressOne",
              "contacts.form.tabAddresses",
            )}
          </Badge>
        )}
        {collectionCounts.filledSocials > 0 && (
          <Badge as="span" size="sm" tone="info">
            {pluralize(
              collectionCounts.filledSocials,
              "contacts.form.countSocialOne",
              "contacts.form.tabSocials",
            )}
          </Badge>
        )}
        {collectionCounts.filledEducation > 0 && (
          <Badge as="span" size="sm" tone="info">
            {collectionCounts.filledEducation} {t("contacts.form.tabEducation")}
          </Badge>
        )}
        {collectionCounts.filledExperience > 0 && (
          <Badge as="span" size="sm" tone="muted">
            {collectionCounts.filledExperience} {t("contacts.form.tabExperience")}
          </Badge>
        )}
        {collectionCounts.filledSkills > 0 && (
          <Badge as="span" size="sm" tone="success">
            {pluralize(
              collectionCounts.filledSkills,
              "contacts.form.countSkillOne",
              "contacts.form.tabSkills",
            )}
          </Badge>
        )}
        {collectionCounts.filledRelationships > 0 && (
          <Badge as="span" size="sm" tone="destructive">
            {pluralize(
              collectionCounts.filledRelationships,
              "contacts.form.countRelationshipOne",
              "contacts.detail.relationships",
            )}
          </Badge>
        )}
        {collectionCounts.filledBankDetails > 0 && (
          <Badge as="span" size="sm" tone="primary">
            {pluralize(
              collectionCounts.filledBankDetails,
              "contacts.form.countBankDetailOne",
              "contacts.form.tabBankDetails",
            )}
          </Badge>
        )}
      </div>
    </div>
  );
}
