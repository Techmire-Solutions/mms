import type React from "react";
import { useCallback, useEffect, useRef, useState, useMemo, useId } from "react";
import { User } from "lucide-react";
import { FormModal } from "@mms/fe-core/components/FormModal";
import { ErrorState } from "@mms/fe-core/components/ErrorState";
import { Skeleton } from "@mms/ui";
import type { FormErrorItem } from "@mms/fe-core/components/FormErrorBanner";
import { useTranslation } from "@mms/fe-core/i18n";
import type { Contact } from "@mms/contracts";
import { getScopedBrandingSettings } from "@mms/fe-core/lib/settingsPreviewStore";
import { useContactById } from "../hooks/useContacts.js";
import { useContactFormDraft } from "../hooks/useContactFormDraft";
import { useContactConfig } from "@mms/mod-contacts/frontend/tenant/components/ContactConfigContext";
import { ContactFormTabContent } from "./ContactFormTabContent.js";
import { ContactFormFooterStart } from "./ContactFormFooterStart.js";
import {
  computeContactTabErrorCounts,
  buildContactFormVisibleTabs,
  buildContactValidationErrorItems,
} from "../lib/contactFormTabUtils";
import { computeContactRequiredProgress } from "../lib/contactRequiredProgress";
import { focusContactField } from "@mms/mod-contacts/frontend/tenant/lib/contactFormFocus";

export interface ContactFormProps {
  open?: boolean;
  contact?: Contact;
  onClose: () => void;
  onSave: (contact: Contact) => void | Promise<void>;
  defaultCountry?: string;
  defaultCity?: string;
  defaultProvince?: string;
  initialDraft?: Partial<Contact>;
  /** Tab shown when the form opens; a hidden tab falls back to the first visible one. */
  initialTab?: string;
  lockGender?: boolean;
  /** Raise above other modals (e.g. create from ContactPicker inside a form). */
  nested?: boolean;
  priority?: boolean;
}

export function ContactForm({
  open = true,
  contact,
  onClose,
  onSave,
  defaultCountry = "",
  defaultCity = "",
  defaultProvince = "",
  initialDraft,
  initialTab = "basic",
  lockGender = false,
  nested = false,
  priority = false,
}: ContactFormProps): React.JSX.Element {
  const { t, dir } = useTranslation();
  const formDomId = `contact-form-${useId().replace(/:/g, "")}`;
  const { enabledTabIds, requiredTabIds, fields, isTabFieldEnabled, isTabFieldRequired, formTabs } =
    useContactConfig();
  const [tab, setTab] = useState(initialTab);
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setTab(initialTab);
    }
  }

  const branding = getScopedBrandingSettings();
  const effectiveCountry = defaultCountry || branding.country || "";
  const effectiveCity = defaultCity || branding.city || "";
  const effectiveProvince = defaultProvince || branding.region || "";

  /** Set from the draft hook below; the focus callback is created before it. */
  const formInstanceIdRef = useRef<string>("new");
  const handleValidationTab = useCallback((tabId: string, fieldId?: string, index?: number) => {
    setTab(tabId);
    // The tab body mounts in this commit; the helper waits two frames plus a
    // retry before focusing, so the control exists by then.
    focusContactField({
      formInstanceId: formInstanceIdRef.current,
      tabId,
      fieldId,
      index,
    });
  }, []);

  const activeContactId = open && contact?.id != null ? String(contact.id) : undefined;
  const {
    data: hydratedContact,
    isLoading: fullContactLoading,
    isFetching: fullContactFetching,
    isError: fullContactError,
    refetch: refetchFullContact,
  } = useContactById(activeContactId, Boolean(activeContactId));
  const resolvedContact =
    hydratedContact && contact && String(hydratedContact.id) === String(contact.id)
      ? hydratedContact
      : contact;

  const draft = useContactFormDraft({
    open,
    contact: resolvedContact,
    initialDraft,
    defaultCountry: effectiveCountry,
    defaultCity: effectiveCity,
    defaultProvince: effectiveProvince,
    onSave,
    onClose,
    onValidationTab: handleValidationTab,
  });

  useEffect(() => {
    formInstanceIdRef.current = draft.formInstanceId;
  }, [draft.formInstanceId]);

  const tabErrorCounts = useMemo(
    () => computeContactTabErrorCounts(draft.validationErrors),
    [draft.validationErrors],
  );

  const visibleTabs = useMemo(
    () =>
      buildContactFormVisibleTabs({
        enabledTabIds,
        collectionCounts: draft.collectionCounts,
        tabErrorCounts,
        formTabs,
        t,
      }),
    [draft.collectionCounts, tabErrorCounts, enabledTabIds, formTabs, t],
  );

  const activeTab = visibleTabs.some((tabItem) => tabItem.key === tab)
    ? tab
    : (visibleTabs[0]?.key ?? "basic");

  const validationErrorItems = useMemo(
    () => buildContactValidationErrorItems(Boolean(draft.lookupsError), draft.validationErrors, t),
    [draft.lookupsError, draft.validationErrors, t],
  );
  const validationErrorBannerItems = useMemo<FormErrorItem[] | undefined>(
    () =>
      validationErrorItems?.map((item) => {
        const tabId = item.tabId;
        return {
          message: item.message,
          onSelect:
            !draft.lookupsError && tabId
              ? () => handleValidationTab(tabId, item.fieldId, item.index)
              : undefined,
        };
      }),
    [draft.lookupsError, handleValidationTab, validationErrorItems],
  );
  const errorItems =
    validationErrorBannerItems ?? (draft.formError ? [{ message: draft.formError }] : undefined);

  // The directory row is a lean summary (child collections are omitted as `[]`).
  // Editing or saving it before the full record hydrates would wipe stored child
  // rows, so the body is gated on hydration and Save stays disabled on failure.
  const awaitingFullContact = Boolean(
    activeContactId && !hydratedContact && (fullContactLoading || fullContactFetching),
  );
  const hydrationFailed = Boolean(activeContactId && !hydratedContact && fullContactError);
  // Missing required fields do not disable Save: saving opens the first missing field and
  // names it, while a dead button only told the user that something, somewhere, was missing.
  const saveDisabled =
    draft.lookupsLoading ||
    awaitingFullContact ||
    hydrationFailed ||
    (Boolean(resolvedContact) && !draft.isDirty);

  const requiredProgress = useMemo(
    () =>
      computeContactRequiredProgress({
        contactDraft: draft.contactDraft,
        basicFields: fields?.basic,
        enabledTabIds,
        requiredTabIds,
        isTabFieldEnabled,
        isTabFieldRequired,
      }),
    [
      draft.contactDraft,
      fields,
      enabledTabIds,
      requiredTabIds,
      isTabFieldEnabled,
      isTabFieldRequired,
    ],
  );
  const showRequiredProgress =
    requiredProgress.total > 0 && !awaitingFullContact && !hydrationFailed;

  return (
    <FormModal
      open={open}
      onClose={onClose}
      title={contact ? t("contacts.form.editTitle") : t("contacts.form.addTitle")}
      subtitle={
        contact
          ? t("contacts.form.editing", { name: contact.name || "" })
          : t("contacts.form.createNewContact")
      }
      icon={User}
      size="xl"
      tall
      priority={Boolean(priority || nested)}
      saveOnTabChange={false}
      error={errorItems}
      tabs={visibleTabs}
      activeTab={activeTab}
      onTabChange={setTab}
      showTabProgress={false}
      progress={showRequiredProgress ? requiredProgress.percent : undefined}
      progressLabel={
        showRequiredProgress
          ? t("contacts.form.requiredProgress", {
              filled: requiredProgress.filled,
              total: requiredProgress.total,
            })
          : undefined
      }
      tabPanelIdPrefix={`${formDomId}-tab`}
      dir={dir}
      cancelLabel={t("common.cancel")}
      saveLabel={t("contacts.form.saveContact")}
      onSave={draft.handleSave}
      isDirty={draft.isDirty}
      saving={draft.saving}
      saveDisabled={saveDisabled}
      discardUnsavedTitle={t("contacts.form.discardUnsavedTitle")}
      discardUnsavedDescription={t("contacts.form.discardUnsavedDescription")}
      discardConfirmLabel={t("contacts.form.discardChanges")}
      discardCancelLabel={t("contacts.form.keepEditing")}
      footerStart={
        <ContactFormFooterStart
          contactDraft={draft.contactDraft}
          collectionCounts={draft.collectionCounts}
          noChanges={Boolean(contact) && !draft.isDirty}
          t={t}
        />
      }
      formId={formDomId}
    >
      <form
        id={formDomId}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          // Enter mirrors the FormModal save button: same gate, same guarded handler.
          if (!saveDisabled) void draft.handleSave();
        }}
      >
        {awaitingFullContact ? (
          <div role="status" aria-live="polite" aria-busy="true" className="space-y-3 py-2">
            <span className="sr-only">{t("common.loading")}</span>
            <Skeleton className="h-11 w-full rounded-xl" aria-hidden="true" />
            <Skeleton className="h-24 w-full rounded-2xl" aria-hidden="true" />
            <Skeleton className="h-11 w-full rounded-xl" aria-hidden="true" />
          </div>
        ) : hydrationFailed ? (
          <ErrorState
            title={t("contacts.detail.loadFailed")}
            description={t("contacts.loadFailedHint")}
            onRetry={() => void refetchFullContact()}
          />
        ) : (
          <ContactFormTabContent
            tab={activeTab}
            draft={draft}
            lockGender={lockGender}
            defaultCountry={effectiveCountry}
            defaultCity={effectiveCity}
            defaultProvince={effectiveProvince}
          />
        )}
      </form>
    </FormModal>
  );
}

export default ContactForm;
