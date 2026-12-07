import React, { useEffect } from "react";
import { X } from "lucide-react";
import { Button, CompactSegmentedControl } from "@mms/ui";
import { FormSelect } from "./FormSelect";
import { SectionLabel } from "@mms/ui";
import { useTranslation } from "../i18n/index.js";
import { cn } from "@mms/ui";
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
 * Enforces SSOT for orientation selection, page sizes, and popover styling across export tools.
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

  useEffect(() => {
    if (!open || !onClose) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const pageSizeOptions = getStandardPageSizeOptions(t);
  const positionClass = placement === "top" ? "bottom-full mb-2" : "top-full mt-2";

  return (
    <div
      id={`${idPrefix}-pdf-settings`}
      role="group"
      aria-label={t("reports.export.settings")}
      className={cn(
        "absolute end-0 surface-overlay rounded-xl p-3 z-popover flex flex-col gap-3 min-w-popover-md max-w-full text-start",
        positionClass,
        className,
      )}
    >
      {onClose && (
        <div className="flex items-center justify-between gap-2 border-b border-border/50 pb-2">
          <SectionLabel weight="bold">{t("reports.export.settings")}</SectionLabel>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label={t("common.close")}
            className="h-6 w-6 rounded-lg text-muted-foreground hover:text-foreground"
          >
            <X className="w-3.5 h-3.5" />
          </Button>
        </div>
      )}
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
      {onClose && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onClose}
          className="w-full rounded-lg text-xs"
        >
          {t("common.close")}
        </Button>
      )}
    </div>
  );
}
