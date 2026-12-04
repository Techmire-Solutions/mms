import { FormModal } from "@mms/fe-core/components/FormModal";
import { Alert } from "@mms/ui";
import { useCmdEnterShortcut } from "@mms/fe-core/hooks/useCmdEnterShortcut";
import { useTranslation } from "@mms/fe-core/i18n";
import type {
  MessageTemplate,
  StandardMessagingRecipient as MessagingRecipient,
} from "@mms/contracts";
import { MessageComposerDispatchControls } from "@/components/messageComposer/MessageComposerDispatchControls";
import { MessageComposerFormBody } from "@/components/messageComposer/MessageComposerFormBody";
import type { DispatchSpeed } from "@/components/messageComposer/messageComposerDispatchService";
import {
  MessageComposerRecipients,
  type RecipientPickerSlotProps,
} from "@/components/messageComposer/MessageComposerRecipients";
import { useMessageComposerModel } from "@/components/messageComposer/useMessageComposerModel";

export type { RecipientPickerSlotProps };

const COMPOSER_FORM_ID = "message-composer-form";

export interface MessageComposerProps {
  channel: "sms" | "whatsapp" | "email";
  recipients: MessagingRecipient[];
  onClose: () => void;
  templates?: MessageTemplate[];
  initialMessage?: string;
  initialSubject?: string;
  onSent?: (sent: { recipientId: string | number; body: string }[]) => void;
  madrasaName?: string;
  user?: unknown;
  useServerGateway?: boolean;
  defaultDispatchSpeed?: DispatchSpeed;
  defaultCountryCode?: string;
  renderRecipientPicker?: (props: RecipientPickerSlotProps) => React.ReactNode;
}

export function MessageComposer(props: MessageComposerProps): React.JSX.Element {
  const { t } = useTranslation();
  const model = useMessageComposerModel(props);
  const { step, dispatch, isEmail, isSms, isBulk, Icon } = model;
  const canGoPrevious = step === "compose" && props.recipients.length === 0;

  /** FormModal onClose after discard confirm, or immediate close when clean. */
  const handleClose = () => {
    if (canGoPrevious) {
      if (model.isDirty) {
        model.discardDraftAndGoBack();
      } else {
        model.setStep("pick");
      }
      return;
    }
    model.discardDraftAndClose();
  };

  const cancelLabel = canGoPrevious ? t("common.previous") : t("common.cancel");
  const { saveDisabled, handleSave } = model;

  // Cmd/Ctrl + Enter sends when valid — but never while the discard-confirmation
  // dialog is open (the shared hook checks for an open alertdialog).
  useCmdEnterShortcut({
    enabled: true,
    onTrigger: () => {
      if (!saveDisabled) handleSave();
    },
    allowTyping: true,
  });

  return (
    <FormModal
      open
      priority
      size={step === "pick" ? "2xl" : "xl"}
      onClose={handleClose}
      title={model.title}
      subtitle={model.subtitle}
      icon={Icon}
      cancelLabel={cancelLabel}
      saveLabel={model.saveLabel}
      saving={step === "compose" && (dispatch.opening || dispatch.saving)}
      onSave={model.handleSave}
      saveDisabled={model.saveDisabled}
      formId={COMPOSER_FORM_ID}
      isDirty={model.isDirty}
      discardUnsavedTitle={t("settings.unsavedChanges")}
      discardUnsavedDescription={t("messaging.discardComposeDraft")}
      discardConfirmLabel={t("common.yes")}
      discardCancelLabel={t("common.cancel")}
    >
      <form
        id={COMPOSER_FORM_ID}
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!model.saveDisabled) model.handleSave();
        }}
      >
        {step === "compose" && (
          <>
            <p className="text-xs leading-relaxed text-muted-foreground">{model.note}</p>
            {dispatch.pendingAudit ? (
              <Alert density="compact" description={t("messaging.pendingAuditHint")} />
            ) : null}
            <MessageComposerDispatchControls
              skippedCount={dispatch.skippedRecipients.length}
              isEmail={isEmail}
              isSms={isSms}
              isBulk={isBulk}
              opening={dispatch.opening}
              dispatchSpeed={dispatch.dispatchSpeed}
              dispatchProgress={dispatch.dispatchProgress}
              isPaused={dispatch.isPaused}
              useServerGateway={model.useServerGateway}
              onUseServerGatewayChange={model.setUseServerGateway}
              onShowSkipped={model.showSkipped}
              onDispatchSpeedChange={dispatch.setDispatchSpeed}
              onPausedChange={dispatch.setIsPaused}
              onCancel={dispatch.cancelDispatch}
            />
            <MessageComposerFormBody
              channel={props.channel}
              channelTemplates={model.channelTemplates}
              templateId={model.templateId}
              subject={model.subject}
              message={model.message}
              messageError={model.bodyError}
              subjectError={model.subjectError}
              eligibleRecipients={dispatch.eligibleRecipients}
              previewIndex={model.previewIndex}
              personalizeOptions={dispatch.personalizeOptions}
              onTemplateChange={model.changeTemplate}
              onSubjectChange={model.setSubject}
              onMessageChange={model.setMessage}
              onMessageBlur={() => model.syncTokenErrorsOnBlur("body")}
              onSubjectBlur={() => model.syncTokenErrorsOnBlur("subject")}
              onPreviewIndexChange={model.setPreviewIndex}
            />
          </>
        )}
        <MessageComposerRecipients
          isEmail={isEmail}
          isSms={isSms}
          recipientTab={model.recipientTab}
          search={model.recipientSearch}
          displayedRecipients={model.displayedRecipients}
          validatedRecipients={dispatch.validatedRecipients}
          eligibleRecipients={dispatch.eligibleRecipients}
          skippedRecipients={dispatch.skippedRecipients}
          previewIndex={model.previewIndex}
          message={model.message}
          disabled={model.isBusy}
          onRecipientTabChange={model.setRecipientTab}
          onSearchChange={model.setRecipientSearch}
          onPreviewIndexChange={model.setPreviewIndex}
          onSendOne={(recipient) => void dispatch.sendOne(recipient)}
          onAdd={model.addRecipient}
          onRemove={model.removeRecipient}
          onAddMany={model.addRecipients}
          onRemoveMany={model.removeRecipients}
          isPickStep={step === "pick"}
          isServerGateway={model.useServerGateway}
          renderRecipientPicker={props.renderRecipientPicker}
        />
      </form>
    </FormModal>
  );
}

export default MessageComposer;
