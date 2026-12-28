import React from "react";
import { CheckCircle2, Save } from "lucide-react";
import { Button } from "@mms/ui";
import { cn } from "@mms/ui";

export interface FormModalFooterProps {
  footerStart?: React.ReactNode;
  cancelLabel: string;
  saveLabel: string;
  savedLabel?: string;
  onClose: () => void;
  onSave?: (options?: { keepOpen?: boolean }) => void | Promise<unknown>;
  saving: boolean;
  saveDisabled: boolean;
  saved: boolean;
  form?: string;
  saveVariant?: "primary" | "destructive";
}

export const FormModalFooter = function FormModalFooter({
  footerStart,
  cancelLabel,
  saveLabel,
  savedLabel,
  onClose,
  onSave,
  saving,
  saveDisabled,
  saved,
  form,
  saveVariant = "primary",
}: FormModalFooterProps): React.JSX.Element {
  return (
    <div
      className={cn(
        "flex w-full flex-col items-stretch gap-2.5 sm:flex-row sm:items-center",
        footerStart ? "justify-between" : "justify-end",
      )}
    >
      {/* `contents` on phones: a summary hidden there must not leave an empty gap. */}
      {footerStart ? (
        <div className="contents sm:block sm:min-w-0 sm:flex-1">{footerStart}</div>
      ) : null}
      {/* Side by side on phones; long translations wrap with the save button on top. */}
      <div className="flex w-full flex-wrap-reverse items-stretch gap-2.5 sm:ms-auto sm:w-auto sm:flex-nowrap sm:items-center">
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={saving}
          className="flex-1 sm:flex-none"
        >
          {cancelLabel}
        </Button>
        <Button
          type={form ? "submit" : "button"}
          variant={saveVariant}
          form={form}
          onClick={
            form
              ? undefined
              : () => {
                  void onSave?.();
                }
          }
          disabled={saving || saveDisabled || saved}
          loading={saving}
          loadingText={saveLabel}
          className="min-w-filter-sm flex-1 sm:flex-none"
        >
          {saved ? (
            <>
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              {savedLabel ?? saveLabel}
            </>
          ) : (
            <>
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              {saveLabel}
            </>
          )}
        </Button>
      </div>
    </div>
  );
};
