import { useMemo, useState } from "react";
import { LayoutDashboard } from "lucide-react";
import { type Contact, getPrimaryPhone, getPrimaryEmail } from "@mms/contracts";
import { useContactConfig } from "@mms/mod-contacts/frontend/tenant/components/ContactConfigContext";
import { usePermissions } from "./usePermissions.js";
import { useTranslation } from "@mms/fe-core/i18n";
import { ICON_MAP, DEFAULT_DETAIL_TAB_BY_KEY } from "../components/detail/contactDetailStyles";
import { useContactDetailActions } from "./useContactDetailActions.js";
import { useContactDetailFields } from "./useContactDetailFields.js";
import { useContactById } from "./useContacts.js";

export type { DetailFieldView } from "./useContactDetailFields.js";

export function useContactDetailViewModel({
  initialContact,
  allContacts,
  onUpdateContact,
  canWrite,
  onNavigateToContact,
}: {
  initialContact: Contact;
  allContacts: Contact[];
  onUpdateContact?: (contact: Contact) => Promise<void>;
  canWrite: boolean;
  onNavigateToContact?: (targetId: string | number) => void;
}) {
  const { enabledTabIds, isTabFieldEnabled, fields } = useContactConfig();
  const { role } = usePermissions();
  // role is string|undefined from usePermissions; "" maps to no-permission baseline in canViewContactField.
  const viewerRole = role ?? "";
  const { t } = useTranslation();
  const [contactState, setContactState] = useState<Contact>(initialContact);
  const activeContactId = contactState?.id != null ? String(contactState.id) : undefined;
  const {
    data: fullContact,
    isLoading: fullContactLoading,
    isFetching: fullContactFetching,
    isError: fullContactError,
    refetch: refetchFullContact,
  } = useContactById(activeContactId);

  // The row handed to the drawer is the lean summary projection; the child
  // collections only exist on the full record. While it hydrates (or when it
  // fails) the drawer must not present the summary as empty tab content.
  const isHydrating =
    Boolean(activeContactId) && !fullContact && (fullContactLoading || fullContactFetching);
  const hydrationFailed = Boolean(activeContactId) && !fullContact && fullContactError;

  const [prevInitialContact, setPrevInitialContact] = useState(initialContact);
  if (prevInitialContact !== initialContact) {
    setPrevInitialContact(initialContact);
    if (String(initialContact.id) !== String(contactState.id)) {
      setContactState(initialContact);
    } else if (!fullContact) {
      setContactState((prev) => ({
        ...initialContact,
        attachments: initialContact.attachments ?? prev.attachments,
      }));
    }
  }

  const [prevFullContact, setPrevFullContact] = useState(fullContact);
  if (prevFullContact !== fullContact) {
    setPrevFullContact(fullContact);
    if (fullContact && String(fullContact.id) === String(contactState.id)) {
      setContactState(fullContact);
    }
  }

  const isArchived = Boolean(contactState.deletedAt ?? initialContact.deletedAt);
  const canPersistContact = canWrite && Boolean(onUpdateContact) && !isArchived;

  // DEFAULT_DETAIL_TABS is a static constant — tabs are not driven by enabledTabIds.
  // If that changes, add enabledTabIds to deps and audit callers.
  const detailTabs = useMemo(() => {
    return Array.from(DEFAULT_DETAIL_TAB_BY_KEY.values()).map((tab) => ({
      key: tab.key,
      label: tab.labelKey ? t(tab.labelKey) : tab.label,
      icon: ICON_MAP[tab.icon || tab.key] || LayoutDashboard,
    }));
  }, [t]);

  const [activeTab, setActiveTab] = useState<string>(() => detailTabs[0]?.key || "");
  const [prevContactId, setPrevContactId] = useState(initialContact.id);
  if (prevContactId !== initialContact.id) {
    setPrevContactId(initialContact.id);
    setActiveTab(detailTabs[0]?.key || "");
  }

  const currentTabValid = detailTabs.some((tab) => tab.key === activeTab);
  const effectiveActiveTab = currentTabValid ? activeTab : detailTabs[0]?.key || "";

  const combinedActivities = useMemo(() => {
    const noteActs = contactState.activities || [];
    return [...noteActs].sort(
      (a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime(),
    );
  }, [contactState.activities]);

  const { grouped, formatFieldValue, visibleCollectionFields } = useContactDetailFields({
    fields,
    viewerRole,
    contactState,
    isTabFieldEnabled,
    t,
  });

  const primaryPhone = enabledTabIds.has("phones") ? getPrimaryPhone(contactState) : null;
  const primaryEmail = enabledTabIds.has("emails") ? getPrimaryEmail(contactState) : null;

  const { handleAddNote, handleNavigateToContact } = useContactDetailActions({
    allContacts,
    contactState,
    setContactState,
    canPersistContact,
    onUpdateContact,
    onNavigateToContact,
  });

  return {
    isHydrating,
    hydrationFailed,
    retryHydration: refetchFullContact,
    contactState,
    setContactState,
    canPersistContact,
    detailTabs,
    activeTab: effectiveActiveTab,
    setActiveTab,
    grouped,
    formatFieldValue,
    visibleCollectionFields,
    combinedActivities,
    primaryPhone,
    primaryEmail,
    handleAddNote,
    handleNavigateToContact,
  };
}
