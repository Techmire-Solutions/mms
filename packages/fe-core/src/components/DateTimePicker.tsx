import * as React from "react";
import { combineIsoDateAndTime, splitIsoDateTime } from "@mms/contracts";
import { DatePicker } from "./DatePicker.js";
import { TimePicker } from "@mms/ui/app/TimePicker";
import { useTranslation } from "../i18n/index.js";
import { FORM_INPUT_ERROR } from "@mms/ui";
import { cn } from "@mms/ui";

export interface DateTimePickerProps {
  value?: string | null;
  onChange?: (value: string | null) => void;
  id?: string;
  name?: string;
  required?: boolean;
  disabled?: boolean;
  error?: boolean;
  className?: string;
  dateAriaLabel?: string;
  timeAriaLabel?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}

/** Composes DatePicker + TimePicker; stores ISO-8601 or `null`. */
export function DateTimePicker({
  value,
  onChange,
  id,
  name,
  required,
  disabled,
  error,
  className,
  dateAriaLabel,
  timeAriaLabel,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
}: DateTimePickerProps): React.JSX.Element {
  const { t } = useTranslation();
  const fallbackId = React.useId();
  const resolvedId = id || fallbackId;
  const resolvedName = name || fallbackId;
  const parts = value ? splitIsoDateTime(value) : null;
  const dateValue = parts?.date ?? "";
  const timeValue = parts?.time ?? "";
  const invalid = ariaInvalid ?? Boolean(error);
  const dateErrorClass = error
    ? "border-destructive focus-within:border-destructive focus-within:ring-destructive"
    : undefined;
  const timeErrorClass = error ? FORM_INPUT_ERROR : undefined;

  const emit = (nextDate: string, nextTime: string): void => {
    if (!nextDate.trim()) {
      onChange?.(null);
      return;
    }
    onChange?.(combineIsoDateAndTime(nextDate, nextTime));
  };

  return (
    // The `@container` must be an ancestor of the grid: applying it to the grid
    // itself made `@sm:` resolve against the surrounding form/modal (~670px), so
    // the date and time inputs were forced side-by-side inside a ~300px field and
    // the time placeholder clipped.
    <div className={cn("@container", className)}>
      <div className="grid grid-cols-1 gap-2 @sm:grid-cols-2">
        <DatePicker
          id={resolvedId}
          name={resolvedName}
          value={dateValue}
          onChange={(nextDate) => emit(nextDate, timeValue)}
          required={required}
          disabled={disabled}
          className={dateErrorClass}
          aria-label={dateAriaLabel || t("dateTimePicker.dateAria")}
          aria-invalid={invalid}
          aria-describedby={ariaDescribedBy}
        />
        <TimePicker
          id={`${resolvedId}-time`}
          name={`${resolvedName}-time`}
          value={timeValue}
          onChange={(nextTime) => emit(dateValue, nextTime)}
          required={required && Boolean(dateValue)}
          disabled={disabled || !dateValue}
          className={timeErrorClass}
          aria-label={timeAriaLabel || t("dateTimePicker.timeAria")}
          aria-invalid={invalid}
          aria-describedby={ariaDescribedBy}
        />
      </div>
    </div>
  );
}
