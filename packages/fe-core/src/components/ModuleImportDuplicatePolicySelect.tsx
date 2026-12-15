import React, { useId } from "react";
import type { AppTranslationKey, ImportDuplicatePolicy } from "@mms/contracts";
import { Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@mms/ui";
import { useTranslation } from "../i18n/index.js";

const OPTIONS: ReadonlyArray<{ value: ImportDuplicatePolicy; labelKey: AppTranslationKey }> = [
  { value: "allow", labelKey: "module.import.duplicatePolicyAllow" },
  { value: "skip", labelKey: "module.import.duplicatePolicySkip" },
  { value: "reject", labelKey: "module.import.duplicatePolicyReject" },
];

export interface ModuleImportDuplicatePolicySelectProps {
  value?: ImportDuplicatePolicy;
  onChange?: (policy: ImportDuplicatePolicy) => void;
  disabled?: boolean;
}

/** Shared duplicate-row policy control for schema-backed import dialogs. */
export function ModuleImportDuplicatePolicySelect({
  value,
  onChange,
  disabled = false,
}: ModuleImportDuplicatePolicySelectProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const id = useId();
  if (!value || !onChange) return null;

  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{t("module.import.duplicatePolicy")}</Label>
      <Select
        value={value}
        onValueChange={(next) => {
          if (next === "allow" || next === "skip" || next === "reject") onChange(next);
        }}
        disabled={disabled}
      >
        <SelectTrigger id={id} className="h-11 min-h-11 w-full text-sm touch-target-coarse">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {OPTIONS.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {t(option.labelKey)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
