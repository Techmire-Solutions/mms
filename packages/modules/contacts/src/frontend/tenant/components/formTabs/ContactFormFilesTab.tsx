import React, { useRef, useState, type ChangeEvent } from "react";
import { Download, Eye, FileText, Trash2 } from "lucide-react";
import { formatDate, todayISO, type Contact } from "@mms/contracts";
import { useTranslation } from "@mms/fe-core/i18n";
import { attachmentViewUrl, uploadAttachmentFile } from "@mms/fe-core/lib/attachmentUpload";
import { notify } from "@mms/fe-core/notify";
import { Button, Card, cn } from "@mms/ui";
import { DashedFileDropZone } from "@mms/ui/app/DashedFileDropZone";
import { MESSAGING_ICON_BTN, MESSAGING_ICON_BTN_TONES } from "@mms/ui/app/messagingActionStyles";
import {
  CONTACT_ATTACHMENT_ACCEPT,
  isAllowedContactAttachment,
  MAX_CONTACT_ATTACHMENT_MB,
  MAX_CONTACT_ATTACHMENT_SIZE_BYTES,
} from "../../hooks/useContactDetailAttachments.js";

export interface ContactFormFilesTabProps {
  contactDraft: Partial<Contact>;
  updateDraft: (patch: Partial<Contact>) => void;
}

/**
 * Files / Reference Documents tab inside Create & Edit Contact modals.
 */
export function ContactFormFilesTab({
  contactDraft,
  updateDraft,
}: ContactFormFilesTabProps): React.JSX.Element {
  const { t, language } = useTranslation();
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const attachments = contactDraft.attachments ?? [];

  const handleFiles = async (filesList: FileList | null) => {
    if (!filesList || filesList.length === 0) return;
    const files = Array.from(filesList);
    const validFiles: File[] = [];

    for (const file of files) {
      if (file.size > MAX_CONTACT_ATTACHMENT_SIZE_BYTES) {
        notify.error(
          t("contacts.detail.fileTooLarge", {
            name: file.name,
            maxMb: MAX_CONTACT_ATTACHMENT_MB,
          }),
        );
        continue;
      }
      if (!isAllowedContactAttachment(file)) {
        notify.error(t("contacts.detail.unsupportedFileType", { name: file.name }));
        continue;
      }
      validFiles.push(file);
    }

    if (validFiles.length === 0) return;
    setIsUploading(true);
    try {
      const results = await Promise.all(validFiles.map((file) => uploadAttachmentFile(file)));
      const nextAttachments = [
        ...attachments,
        ...results.map((res) => ({
          id: crypto.randomUUID(),
          name: res.name,
          type: res.type,
          size: res.size,
          url: res.url,
          date: todayISO(),
        })),
      ];
      updateDraft({ attachments: nextAttachments });
      notify.success(t("contacts.detail.uploadSuccess"));
    } catch {
      notify.error(t("contacts.detail.uploadFailed"));
    } finally {
      setIsUploading(false);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    void handleFiles(e.target.files);
  };

  const handleRemove = (id: string) => {
    updateDraft({ attachments: attachments.filter((item) => item.id !== id) });
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <DashedFileDropZone
          isDragging={isDragging}
          onDraggingChange={setIsDragging}
          onFiles={(files) => {
            void handleFiles(files);
          }}
          onFileChange={handleFileChange}
          fileInputRef={fileInputRef}
          isUploading={isUploading}
          accept={CONTACT_ATTACHMENT_ACCEPT}
          multiple
          title={
            isUploading
              ? t("contacts.detail.uploading")
              : t("contacts.detail.cloudStorageRepository")
          }
          description={t("contacts.detail.dragDropDocuments")}
          inputAriaLabel={t("contacts.detail.cloudStorageRepository")}
          inputId="contact-form-document-upload-input"
          inputName="contactFormDocumentUpload"
          browseLabel={t("contacts.detail.browseFiles")}
        />
        <p className="text-xs text-muted-foreground">
          {t("contacts.detail.uploadTerms", { maxMb: MAX_CONTACT_ATTACHMENT_MB })}
        </p>
      </div>

      {attachments.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-6">
          {t("contacts.detail.repositoryEmpty")}
        </p>
      ) : (
        <Card className="divide-y divide-border/50 p-0">
          {attachments.map((file) => (
            <div
              key={file.id}
              className="flex items-center justify-between p-3 hover:bg-muted/30 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 rounded-lg bg-muted text-muted-foreground">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-foreground truncate">{file.name}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {new Intl.NumberFormat(language || undefined, {
                      minimumFractionDigits: 1,
                      maximumFractionDigits: 1,
                    }).format(file.size / 1024)}{" "}
                    {t("contacts.detail.kbLabel")} · {formatDate(file.date)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <a
                  href={attachmentViewUrl(file.url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t("contacts.detail.viewFile", { name: file.name })}
                  className={cn(
                    MESSAGING_ICON_BTN,
                    MESSAGING_ICON_BTN_TONES.link,
                    "flex items-center justify-center",
                  )}
                >
                  <Eye className="w-3.5 h-3.5" />
                </a>
                <a
                  href={file.url}
                  download={file.name}
                  aria-label={t("contacts.detail.downloadFile", { name: file.name })}
                  className={cn(
                    MESSAGING_ICON_BTN,
                    MESSAGING_ICON_BTN_TONES.link,
                    "flex items-center justify-center",
                  )}
                >
                  <Download className="w-3.5 h-3.5" />
                </a>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t("contacts.detail.deleteFile", { name: file.name })}
                  onClick={() => handleRemove(file.id)}
                  className="min-h-11 min-w-11 rounded-xl text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors shadow-none"
                  type="button"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
