import React, { useMemo, useState } from "react";
import { Alert, Button, Checkbox, Input, Textarea } from "@mms/ui";
import { FormModal } from "@mms/fe-core/components/FormModal";
import { Field } from "@mms/fe-core/components/FormPrimitives";
import { FormSelect } from "@mms/fe-core/components/FormSelect";
import { useTranslation } from "@mms/fe-core/i18n";
import { usePlatformContacts } from "@/platform/features/contacts/hooks/usePlatformContacts";
import { usePlatformMessageTemplates } from "@/platform/features/messaging/hooks/usePlatformMessaging";
import { usePlatformSettingsQuery } from "@/platform/features/settings/hooks/usePlatformSettings";
import { getPlatformErrorMessage } from "@/platform/features/auth/lib/platformAuthErrors";
import {
  PLATFORM_MESSAGING_CHANNELS,
  PLATFORM_MESSAGING_CHANNEL_LABEL_KEYS,
  type PlatformMessagingChannel,
} from "@/platform/features/messaging/lib/platformMessagingChannels";

function getChannelAddress(
  contact: { email?: string | null; phone?: string | null },
  channel: PlatformMessagingChannel,
): string | null {
  const raw = channel === "email" ? contact.email : contact.phone;
  const trimmed = raw?.trim();
  return trimmed ? trimmed : null;
}

/** Broadcast composer (shared FormModal lifecycle). */
export function MessagingComposeModal({
  saving,
  onClose,
  onSend,
}: {
  saving: boolean;
  onClose: () => void;
  onSend: (input: {
    channel: PlatformMessagingChannel;
    subject?: string | null;
    body: string;
    contactIds: string[];
  }) => Promise<void>;
}): React.JSX.Element {
  const { t } = useTranslation();
  const {
    data: contacts = [],
    isLoading: contactsLoading,
    isError: contactsError,
    refetch: refetchContacts,
  } = usePlatformContacts({ limit: 500 });
  const { data: templates = [] } = usePlatformMessageTemplates();
  const { data: settings } = usePlatformSettingsQuery();
  const [channel, setChannel] = useState<PlatformMessagingChannel>("email");
  const [templateId, setTemplateId] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [recipientQuery, setRecipientQuery] = useState("");
  const [contactIds, setContactIds] = useState<string[]>([]);
  const [formError, setFormError] = useState<string | null>(null);

  const channelTemplates = useMemo(
    () => templates.filter((tpl) => tpl.channel === channel),
    [templates, channel],
  );

  const filteredContacts = useMemo(() => {
    const q = recipientQuery.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.email?.toLowerCase().includes(q) ?? false) ||
        (c.phone?.toLowerCase().includes(q) ?? false),
    );
  }, [contacts, recipientQuery]);

  const reachableVisibleIds = useMemo(
    () => filteredContacts.filter((c) => Boolean(getChannelAddress(c, channel))).map((c) => c.id),
    [filteredContacts, channel],
  );

  const channelDisabled =
    settings !== undefined &&
    ((channel === "email" && !settings.emailNotifications) ||
      (channel === "sms" && !settings.smsNotifications) ||
      (channel === "whatsapp" && !settings.whatsAppNotifications));

  const handleChannelChange = (next: PlatformMessagingChannel): void => {
    setChannel(next);
    setTemplateId("");
    setContactIds((current) => {
      const byId = new Map(contacts.map((c) => [c.id, c]));
      return current.filter((id) => {
        const contact = byId.get(id);
        return contact ? Boolean(getChannelAddress(contact, next)) : false;
      });
    });
  };

  const handleTemplateChange = (nextId: string): void => {
    setTemplateId(nextId);
    const tpl = channelTemplates.find((item) => item.id === nextId);
    if (!tpl) return;
    if (channel === "email" && tpl.subject) setSubject(tpl.subject);
    setBody(tpl.body);
  };

  const toggle = (id: string, checked: boolean): void => {
    setContactIds((current) => (checked ? [...current, id] : current.filter((c) => c !== id)));
  };

  const allReachableSelected =
    reachableVisibleIds.length > 0 && reachableVisibleIds.every((id) => contactIds.includes(id));

  const handleToggleAllReachable = (): void => {
    if (allReachableSelected) {
      const visibleSet = new Set(reachableVisibleIds);
      setContactIds((current) => current.filter((id) => !visibleSet.has(id)));
    } else {
      setContactIds((current) => [...new Set([...current, ...reachableVisibleIds])]);
    }
  };

  const isDirty = Boolean(subject.trim() || body.trim() || contactIds.length > 0);
  const missingSubject = channel === "email" && !subject.trim();
  const saveDisabled =
    channelDisabled ||
    contactsLoading ||
    contactsError ||
    contactIds.length === 0 ||
    !body.trim() ||
    missingSubject;

  const handleSend = async (): Promise<void> => {
    setFormError(null);
    try {
      await onSend({
        channel,
        subject: channel === "email" ? subject.trim() : null,
        body,
        contactIds,
      });
    } catch (error) {
      setFormError(
        getPlatformErrorMessage(error, t, undefined, "platform.messaging.status.failed"),
      );
    }
  };

  return (
    <FormModal
      open
      onClose={onClose}
      title={t("platform.messaging.compose")}
      saveLabel={t("platform.messaging.send")}
      onSave={handleSend}
      isDirty={isDirty}
      error={formError ?? undefined}
      discardUnsavedTitle={t("settings.unsavedChanges")}
      discardUnsavedDescription={t("settings.unsavedChanges")}
      saving={saving}
      saveDisabled={saveDisabled}
      tall
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id="m-channel" label={t("platform.messaging.channel")}>
            <FormSelect
              id="m-channel"
              name="channel"
              value={channel}
              onChange={(value) => handleChannelChange(value as PlatformMessagingChannel)}
              options={PLATFORM_MESSAGING_CHANNELS.map((c) => ({
                value: c,
                label: t(PLATFORM_MESSAGING_CHANNEL_LABEL_KEYS[c]),
              }))}
            />
          </Field>
          {channelTemplates.length > 0 ? (
            <Field id="m-template" label={t("platform.messaging.templatePicker")}>
              <FormSelect
                id="m-template"
                name="template"
                value={templateId}
                onChange={handleTemplateChange}
                options={[
                  { value: "", label: "—" },
                  ...channelTemplates.map((tpl) => ({ value: tpl.id, label: tpl.name })),
                ]}
              />
            </Field>
          ) : null}
        </div>

        {channelDisabled ? (
          <Alert tone="warning">{t("platform.messaging.channelDisabledWarning")}</Alert>
        ) : null}

        {channel === "email" ? (
          <Field id="m-subject" label={t("platform.messaging.subject")} required>
            <Input id="m-subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
          </Field>
        ) : null}

        <Field
          id="m-body"
          label={t("platform.messaging.body")}
          required
          hint={t("messaging.charCount", { count: body.length })}
        >
          <Textarea id="m-body" rows={5} value={body} onChange={(e) => setBody(e.target.value)} />
        </Field>

        <Field id="m-recipients" label={t("platform.messaging.recipients")} required>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Input
                id="m-recipient-search"
                value={recipientQuery}
                onChange={(e) => setRecipientQuery(e.target.value)}
                placeholder={t("messaging.searchRecipients")}
                className="flex-1"
              />
              {reachableVisibleIds.length > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleToggleAllReachable}
                >
                  {allReachableSelected ? t("common.deselectAll") : t("messaging.selectAllVisible")}
                </Button>
              ) : null}
            </div>
            <div className="max-h-48 space-y-2 overflow-y-auto rounded-md border border-border p-2">
              {contactsLoading ? (
                <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
                  {t("common.loading")}
                </p>
              ) : contactsError ? (
                <div className="space-y-2 text-sm">
                  <Alert tone="destructive" density="compact" role="alert">
                    {t("platform.contacts.loadFailed")}
                  </Alert>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void refetchContacts()}
                  >
                    {t("common.tryAgain")}
                  </Button>
                </div>
              ) : filteredContacts.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("platform.contacts.emptyTitle")}</p>
              ) : null}
              {!contactsLoading &&
                !contactsError &&
                filteredContacts.map((contact) => {
                  const address = getChannelAddress(contact, channel);
                  const disabled = !address;
                  return (
                    <div
                      key={contact.id}
                      className={`flex items-center gap-2 text-sm ${disabled ? "opacity-50" : ""}`}
                    >
                      <Checkbox
                        id={`m-recipient-${contact.id}`}
                        aria-label={contact.name}
                        disabled={disabled}
                        checked={contactIds.includes(contact.id)}
                        onCheckedChange={(checked) => toggle(contact.id, Boolean(checked))}
                      />
                      <span className="truncate">
                        {contact.name} ({address ?? t("platform.messaging.recipientMissingAddress")}
                        )
                      </span>
                    </div>
                  );
                })}
            </div>
          </div>
        </Field>
      </div>
    </FormModal>
  );
}
