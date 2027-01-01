import React, { useId } from "react";
import { ModalHeader } from "./ModalHeader";
import { FormModalTabs } from "./FormModalTabs";
import { FormModalFooter } from "./FormModalFooter";
import { FormErrorBanner, type FormError } from "./FormErrorBanner";
import type { SubTab } from "@mms/ui/app/SubTabBar";
import { useTranslation } from "../i18n/index.js";
import { cn, Dialog, DialogContent, DialogTitle } from "@mms/ui";
import { focusPanelOnOpen } from "./panelFocus";

export interface ModalProps<K extends string = string> {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  /** Accessible name for a dialog rendered without a `title` (WCAG 4.1.2). */
  ariaLabel?: string;
  subtitle?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  size?: "sm" | "md" | "lg" | "xl" | "2xl" | "3xl";
  headerExtra?: React.ReactNode;
  headerActions?: React.ReactNode;
  panelClassName?: string;
  footer?: React.ReactNode;
  priority?: boolean;
  dismissible?: boolean;
  /** Announces an in-flight save to assistive tech (`aria-busy`) and blocks dismissal. */
  busy?: boolean;
  children: React.ReactNode;
  // Consolidated FormModal capabilities
  progress?: number;
  progressLabel?: React.ReactNode;
  error?: string | readonly FormError[];
  /** Action that resolves the errors; shown directly below the error banner. */
  errorAction?: React.ReactNode;
  /** Legacy index-based jump for plain string errors. */
  onSelectError?: (index: number) => void;
  tabs?: readonly SubTab<K>[];
  activeTab?: K;
  onTabChange?: (key: K) => void;
  dir?: "ltr" | "rtl";
  cancelLabel?: string;
  saveLabel?: string;
  onSave?: (options?: { keepOpen?: boolean }) => void | Promise<unknown>;
  isDirty?: boolean;
  saving?: boolean;
  saveDisabled?: boolean;
  saved?: boolean;
  savedLabel?: string;
  footerStart?: React.ReactNode;
  hideFooter?: boolean;
  formId?: string;
  /** Footer save-button treatment; destructive for irreversible confirmations. */
  saveVariant?: "primary" | "destructive";
}

const SIZE = {
  sm: "max-w-sm",
  md: "max-w-lg",
  lg: "max-w-2xl",
  xl: "max-w-4xl",
  "2xl": "max-w-6xl",
  "3xl": "max-w-modal-3xl",
};

/**
 * Unified accessible Modal primitive supporting modal headers, tab headers,
 * form footers, progress indicators, and compound component composition.
 */
export function Modal<K extends string = string>({
  open,
  onClose,
  title,
  ariaLabel,
  subtitle,
  icon,
  size = "md",
  headerExtra,
  headerActions,
  panelClassName,
  footer,
  priority = false,
  dismissible = true,
  busy = false,
  children,
  progress,
  progressLabel,
  error,
  errorAction,
  onSelectError,
  tabs,
  activeTab,
  onTabChange,
  dir,
  cancelLabel,
  saveLabel,
  onSave,
  saving = false,
  saveDisabled = false,
  saved = false,
  savedLabel,
  footerStart,
  hideFooter = false,
  formId,
  saveVariant = "primary",
}: ModalProps<K>): React.JSX.Element | null {
  const { t } = useTranslation();
  const titleId = useId();
  const hasTabs = Boolean(tabs && tabs.length > 1 && activeTab !== undefined);
  const effectiveSize =
    size === "xl" || size === "2xl" || size === "3xl" ? size : hasTabs ? "xl" : size;

  const errors = (() => {
    if (!error) return [];
    return (Array.isArray(error) ? error : [error]).filter(Boolean);
  })();

  const handlePanelKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    if (
      event.key !== "Enter" ||
      event.defaultPrevented ||
      event.nativeEvent.isComposing ||
      formId ||
      !onSave ||
      saving ||
      saveDisabled
    ) {
      return;
    }
    const target = event.target as HTMLElement;
    if (!(target instanceof HTMLInputElement)) return;
    if (["checkbox", "radio", "file", "button", "submit", "reset"].includes(target.type)) {
      return;
    }
    if (target.closest('[role="listbox"], [role="menu"], [aria-expanded="true"]')) return;
    event.preventDefault();
    void onSave();
  };

  const resolvedFooter = (() => {
    if (footer !== undefined) return footer;
    if (hideFooter || !onSave) return null;
    return (
      <FormModalFooter
        footerStart={footerStart}
        cancelLabel={cancelLabel ?? t("common.cancel")}
        saveLabel={saveLabel ?? t("common.save")}
        savedLabel={savedLabel}
        onClose={onClose}
        onSave={() => {
          void onSave();
        }}
        saving={saving}
        saveDisabled={saveDisabled}
        saved={saved}
        form={formId}
        saveVariant={saveVariant}
      />
    );
  })();

  const blockDismiss = (event: Event): void => {
    if (!dismissible) event.preventDefault();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && dismissible) onClose();
      }}
    >
      <DialogContent
        priority={priority}
        showCloseButton={false}
        aria-describedby={undefined}
        aria-busy={busy || undefined}
        tabIndex={-1}
        onOpenAutoFocus={focusPanelOnOpen}
        onEscapeKeyDown={blockDismiss}
        onInteractOutside={blockDismiss}
        onKeyDown={handlePanelKeyDown}
        data-print-unclamp
        className={cn(
          "@container flex max-h-modal w-dialog-mobile min-w-0 flex-col gap-0 overflow-y-auto rounded-2xl border-foreground/12 bg-card p-0 text-card-foreground shadow-surface-lg sm:w-modal-sm print:static print:w-auto print:max-h-none print:translate-x-0 print:translate-y-0 print:overflow-visible print:rounded-none print:border-none print:bg-transparent print:p-0 print:m-0 print:shadow-none",
          SIZE[effectiveSize],
          panelClassName,
        )}
      >
        {title ? (
          <ModalHeader
            titleId={titleId}
            title={
              <DialogTitle asChild>
                <span>{title}</span>
              </DialogTitle>
            }
            subtitle={subtitle}
            icon={icon}
            headerActions={headerActions}
            headerExtra={headerExtra}
            progress={progress}
            progressLabel={progressLabel}
            onClose={onClose}
            dismissible={dismissible}
            className="print:hidden"
          />
        ) : (
          <DialogTitle className="sr-only">{ariaLabel}</DialogTitle>
        )}

        {errors.length > 0 && (
          <div data-print-hide className="shrink-0 print:hidden">
            <FormErrorBanner errors={errors} onSelectError={onSelectError} />
            {errorAction ? <div className="px-4 pb-3 sm:px-6">{errorAction}</div> : null}
          </div>
        )}

        <div
          className={cn(
            "flex-1 overscroll-contain p-4 sm:p-6 print:p-0 print:m-0 print:overflow-visible print:space-y-0",
            tabs && activeTab !== undefined && onTabChange
              ? // The floor keeps fields usable on very short screens (landscape phones):
                // below it the whole panel scrolls instead of the body collapsing to 0.
                "overflow-hidden flex min-h-72 flex-col"
              : "overflow-y-auto space-y-4",
          )}
        >
          {tabs && activeTab !== undefined && onTabChange ? (
            <FormModalTabs tabs={tabs} activeTab={activeTab} onTabChange={onTabChange} dir={dir}>
              {children}
            </FormModalTabs>
          ) : (
            children
          )}
        </div>

        {resolvedFooter && (
          <div
            data-slot="modal-footer"
            data-print-hide
            className="relative z-sticky shrink-0 px-4 py-3 sm:px-6 border-t border-border/40 bg-muted/20 flex items-center justify-end rounded-b-2xl print:hidden"
          >
            {resolvedFooter}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

Modal.Header = ModalHeader;
Modal.Tabs = FormModalTabs;
Modal.Footer = FormModalFooter;
Modal.Error = FormErrorBanner;
