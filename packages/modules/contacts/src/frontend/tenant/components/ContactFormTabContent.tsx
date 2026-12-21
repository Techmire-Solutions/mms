import React from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { Alert } from "@mms/ui";
import { useTranslation } from "@mms/fe-core/i18n";
import { ContactBasicTab } from "./formTabs/ContactBasicTab.js";
import { ContactFormFilesTab } from "./formTabs/ContactFormFilesTab.js";
import { ContactFormNestedTabsDispatcher } from "./ContactFormNestedTabsDispatcher.js";
import type { ContactSubListTabBaseProps } from "./formTabs/types.js";
import type { useContactFormDraft } from "../hooks/useContactFormDraft";
import { normalizeContactFormTabId, type FieldDefinition } from "@mms/contracts";

export type ContactFormDraftState = ReturnType<typeof useContactFormDraft>;

export interface ContactFormTabContentProps {
  tab: string;
  draft: ContactFormDraftState;
  lockGender: boolean;
  defaultCountry: string;
  defaultCity: string;
  defaultProvince: string;
}

const EMPTY_FIELDS: Record<string, FieldDefinition[]> = {};

function subListBaseProps(draft: ContactFormDraftState): ContactSubListTabBaseProps {
  return {
    contactDraft: draft.contactDraft,
    getLocalId: draft.getLocalId,
    getListItemError: draft.getListItemError,
    isFieldEnabled: draft.isFieldEnabled,
    isFieldRequired: draft.isFieldRequired,
    fields: draft.fields ?? EMPTY_FIELDS,
    formInstanceId: draft.formInstanceId,
    addSubListItem: draft.addSubListItem,
    ensureSubListItem: draft.ensureSubListItem,
    updateSubListItem: draft.updateSubListItem,
    removeSubListItem: draft.removeSubListItem,
    setPrimarySubListItem: draft.setPrimarySubListItem,
  };
}

/**
 * Dispatches active ContactForm tab view rendering (Basic info vs nested collection lists vs custom tabs).
 */
export function ContactFormTabContent({
  tab,
  draft,
  lockGender,
  defaultCountry,
  defaultCity,
  defaultProvince,
}: ContactFormTabContentProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const normalizedTab = normalizeContactFormTabId(tab);

  if (draft.lookupsLoading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground"
      >
        <Loader2 className="h-5 w-5 animate-spin text-primary shrink-0" aria-hidden />
        <span>{t("common.loading")}</span>
      </div>
    );
  }

  const listBase = subListBaseProps(draft);

  const renderTabBody = () => {
    if (normalizedTab === "basic") {
      return (
        <ContactBasicTab
          contactDraft={draft.contactDraft}
          formInstanceId={draft.formInstanceId}
          isFieldEnabled={draft.isFieldEnabled}
          isFieldRequired={draft.isFieldRequired}
          getFieldError={draft.getFieldError}
          updateDraft={draft.updateDraft}
          cropSrc={draft.cropSrc}
          setCropSrc={draft.setCropSrc}
          genders={draft.genders}
          onUpdateGenders={draft.updateGenders}
          tags={draft.tags}
          onUpdateTags={draft.updateTags}
          lockGender={lockGender}
          fields={draft.fields}
          handleAvatarChange={draft.handleAvatarChange}
          onAvatarFileSelect={draft.handleAvatarFileSelect}
        />
      );
    }

    if (normalizedTab === "files") {
      return (
        <ContactFormFilesTab contactDraft={draft.contactDraft} updateDraft={draft.updateDraft} />
      );
    }

    return (
      <ContactFormNestedTabsDispatcher
        normalizedTab={normalizedTab}
        draft={draft}
        listBase={listBase}
        defaultCountry={defaultCountry}
        defaultCity={defaultCity}
        defaultProvince={defaultProvince}
      />
    );
  };

  const body = renderTabBody();
  if (!body) return null;

  return (
    <div className="space-y-3">
      {draft.duplicateCount > 0 && (
        <div role="status" aria-live="polite">
          <Alert
            tone="warning"
            density="compact"
            icon={AlertTriangle}
            title={t("contacts.duplicates.title")}
            description={[
              t("contacts.duplicates.potentialDuplicatesAlert", { count: draft.duplicateCount }),
              draft.duplicateNames && draft.duplicateNames.length > 0
                ? t("contacts.duplicates.existingRecords", {
                    names: draft.duplicateNames.join(", "),
                  })
                : "",
            ]
              .filter(Boolean)
              .join(" ")}
          />
        </div>
      )}
      {body}
    </div>
  );
}
