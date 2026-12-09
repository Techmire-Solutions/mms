import React, { useEffect, useRef } from "react";
import { Check, X } from "lucide-react";
import { Button, CompactSegmentedControl, SectionLabel, cn } from "@mms/ui";
import { FormSelect } from "./FormSelect";
import { useTranslation } from "../i18n/index.js";
import type { TranslationFunction } from "../i18n/index.js";

export interface PageSizeOption {
  value: string;
  label: string;
}

export function getStandardPageSizeOptions(
  t: TranslationFunction | ReturnType<typeof useTranslation>["t"],
): PageSizeOption[] {
  return [
    { value: "a4", label: t("reports.builder.formatA4") },
    { value: "letter", label: t("reports.builder.formatLetter") },
    { value: "a3", label: t("reports.builder.formatA3") },
    { value: "legal", label: t("reports.builder.formatLegal") },
  ];
}

export interface ExportPdfSettingsPopoverProps {
  open: boolean;
  orientation: "p" | "l";
  onOrientationChange: (orientation: "p" | "l") => void;
  pageSize: string;
  onPageSizeChange: (pageSize: string) => void;
  placement?: "top" | "bottom";
  onClose?: () => void;
  idPrefix?: string;
  className?: string;
}

/**
 * Shared PDF export settings popover primitive.
 * Enforces SSOT for orientation selection, page sizes, explicit close/save affordances,
 * Escape + outside-pointer dismissal, and auto-apply confirmation across export tools.
 */
export function ExportPdfSettingsPopover({
  open,
  orientation,
  onOrientationChange,
  pageSize,
  onPageSizeChange,
  placement = "bottom",
  onClose,
  idPrefix = "export",
  className,
}: ExportPdfSettingsPopoverProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const panelId = `${idPrefix}-pdf-settings`;

  useEffect(() => {
    if (!open || !onClose) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target || popoverRef.current?.contains(target)) return;
      if (target instanceof Element && target.closest(`[aria-controls="${panelId}"]`)) {
        return;
      }
      onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("pointerdown", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [open, onClose, panelId]);

  if (!open) return null;

  const pageSizeOptions = getStandardPageSizeOptions(t);
  const positionClass = placement === "top" ? "bottom-full mb-2" : "top-full mt-2";

  return (
    <div
      ref={popoverRef}
      id={panelId}
      role="group"
      aria-label={t("reports.export.settings")}
      className={cn(
        "absolute end-0 surface-overlay rounded-xl p-3 z-popover flex flex-col gap-3 min-w-popover-md max-w-full text-start",
        positionClass,
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b border-border/50 pb-2">
        <SectionLabel weight="bold">{t("reports.export.settings")}</SectionLabel>
        {onClose && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label={t("common.close")}
            className="h-11 w-11 rounded-lg text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </Button>
        )}
      </div>
      <div className="space-y-1.5">
        <SectionLabel as="label" htmlFor={`${idPrefix}-orientation`} weight="bold">
          {t("reports.export.orientation")}
        </SectionLabel>
        <CompactSegmentedControl
          options={[
            { value: "p", label: t("reports.export.portrait") },
            { value: "l", label: t("reports.export.landscape") },
          ]}
          value={orientation}
          onChange={(val) => onOrientationChange(val as "p" | "l")}
          fill
        />
      </div>
      <div className="space-y-1.5">
        <SectionLabel as="label" htmlFor={`${idPrefix}-page-size`} weight="bold">
          {t("reports.export.pageSize")}
        </SectionLabel>
        <FormSelect
          id={`${idPrefix}-page-size`}
          value={pageSize}
          onChange={onPageSizeChange}
          options={pageSizeOptions}
        />
      </div>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Check className="w-3.5 h-3.5 text-success shrink-0" aria-hidden="true" />
        <span>{t("reports.export.autoSavedHint")}</span>
      </p>
      {onClose && (
        <Button
          type="button"
          variant="default"
          size="sm"
          onClick={onClose}
          className="min-h-11 w-full rounded-lg text-xs cursor-pointer"
        >
          {t("common.save")}
        </Button>
      )}
    </div>
  );
}
