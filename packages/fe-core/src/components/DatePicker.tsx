import * as React from "react";
import { Calendar as CalendarIcon, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@mms/ui";
import { cn } from "@mms/ui";
import { useTranslation } from "../i18n";
import { useDatePickerState } from "./useDatePickerState";
import { keepOpenForChrome, resolveDatePickerHiddenValue } from "@mms/ui/app/datePickerBounds";
import type { DatePickerProps } from "@mms/ui/app/datePickerTypes";
import { isImeSafeEnter } from "@mms/ui";

export type { DatePickerProps };

/**
 * The calendar grid (react-day-picker + the month/year chrome) is only needed
 * once the popover opens. Loading it lazily keeps ~27 KB gzip of calendar code
 * off every page that merely renders a date field/filter bar.
 */
const YearPickerGrid = React.lazy(() =>
  import("./YearPickerGrid").then((m) => ({ default: m.YearPickerGrid })),
);
const DatePickerCalendarContent = React.lazy(() =>
  import("./DatePickerCalendarContent").then((m) => ({
    default: m.DatePickerCalendarContent,
  })),
);

export function DatePicker({
  ref,
  value,
  onChange,
  onBlur,
  onInvalidChange,
  placeholder,
  className,
  disabled,
  readOnly,
  calendarOnly = true,
  allowManualInput = false,
  min,
  max,
  id,
  name,
  required,
  autoComplete,
  mode = "date",
  yearOnly,
  minYear,
  maxYear,
  dateFormat,
  holidays,
  "aria-label": ariaLabel,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
}: DatePickerProps) {
  const { t } = useTranslation();
  const rootRef = React.useRef<HTMLDivElement>(null);
  /** Set when the calendar opens from a click on a typeable input, which must keep focus. */
  const keepInputFocusRef = React.useRef(false);
  const isCalendarOnly = (calendarOnly && !allowManualInput) || Boolean(readOnly);
  const state = useDatePickerState({
    value,
    onChange,
    onBlur,
    onInvalidChange,
    min,
    max,
    mode,
    yearOnly,
    minYear,
    maxYear,
    dateFormat,
  });

  const isInvalid = Boolean(ariaInvalid || state.invalidReason);
  const resolvedId = id || state.fallbackId;
  const invalidErrorId = `${resolvedId}-invalid-error`;
  const mergedDescribedBy =
    [ariaDescribedBy, state.invalidReason ? invalidErrorId : undefined].filter(Boolean).join(" ") ||
    undefined;
  const resolvedName = name || state.fallbackId;
  const dialogId = `${resolvedId}-popover`;
  const resolvedPlaceholder = placeholder || (state.isYearMode ? "YYYY" : state.dateFormat);
  const hiddenValue = resolveDatePickerHiddenValue(value, state.isYearMode);

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (isImeSafeEnter(event)) {
      event.preventDefault();
      if (isCalendarOnly && !state.open) {
        state.setOpen(true);
      } else {
        if (!isCalendarOnly) {
          state.handleBlur();
        }
        state.setOpen(false);
      }
    } else if (event.key === "Escape") {
      state.setOpen(false);
    } else if (
      (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === " ") &&
      (event.altKey || !state.open)
    ) {
      event.preventDefault();
      state.setOpen(true);
    } else if (isCalendarOnly && (event.key === "Backspace" || event.key === "Delete")) {
      event.preventDefault();
      if (!disabled) {
        state.handleClear();
      }
    }
  };

  return (
    <>
      <div
        ref={rootRef}
        className={cn(
          "group relative flex min-h-11 w-full items-center rounded-lg border bg-background px-3 text-sm text-foreground transition-all",
          isInvalid
            ? "border-destructive focus-within:border-destructive focus-within:ring-2 focus-within:ring-destructive/20"
            : "border-border hover:border-border/80 focus-within:border-primary/40 focus-within:ring-2 focus-within:ring-primary/20",
          disabled && "opacity-60 bg-muted/20 cursor-not-allowed",
          className,
        )}
      >
        <Popover open={state.open} onOpenChange={state.setOpen}>
          <PopoverTrigger
            type="button"
            disabled={disabled}
            className="relative me-1.5 h-8 w-8 flex items-center justify-center hover:bg-muted/80 rounded-md text-muted-foreground group-focus-within:text-primary hover:text-foreground transition-colors disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 after:absolute after:start-1/2 after:top-1/2 after:h-11 after:w-11 after:-translate-x-1/2 rtl:after:translate-x-1/2 after:-translate-y-1/2 after:content-['']"
            aria-label={state.isYearMode ? t("datePicker.openYearAria") : t("datePicker.openAria")}
          >
            <CalendarIcon className="h-4 w-4 transition-colors opacity-80" />
          </PopoverTrigger>
          <PopoverContent
            id={dialogId}
            className="w-auto p-0 surface-overlay rounded-2xl overflow-hidden"
            align="start"
            onOpenAutoFocus={(e) => {
              if (keepInputFocusRef.current) e.preventDefault();
              keepInputFocusRef.current = false;
            }}
            onCloseAutoFocus={(e) => {
              if (rootRef.current?.contains(document.activeElement)) e.preventDefault();
            }}
            onInteractOutside={(e) => keepOpenForChrome(e, rootRef.current)}
            onFocusOutside={(e) => keepOpenForChrome(e, rootRef.current)}
          >
            <React.Suspense
              fallback={
                <div
                  className="h-72 w-72 animate-pulse rounded-xl bg-muted/40"
                  aria-hidden="true"
                />
              }
            >
              {state.isYearMode ? (
                <YearPickerGrid
                  selectedYear={state.selectedYear}
                  yearPageStart={state.yearPageStart}
                  minYear={state.resolvedMinYear}
                  maxYear={state.resolvedMaxYear}
                  onSelectYear={state.handleSelectYear}
                  onPreviousPage={state.goToPreviousYearPage}
                  onNextPage={state.goToNextYearPage}
                  onClear={state.handleClear}
                  onSelectThisYear={state.handleSelectThisYear}
                  isThisYearAllowed={state.isThisYearAllowed}
                  hasValue={Boolean(value)}
                  disabled={disabled}
                />
              ) : (
                <DatePickerCalendarContent
                  dateValue={state.dateValue}
                  displayMonth={state.displayMonth}
                  setDisplayMonth={state.setDisplayMonth}
                  disabledDays={state.disabledDays}
                  holidays={holidays}
                  startMonth={state.startMonth}
                  endMonth={state.endMonth}
                  handleSelect={state.handleSelect}
                  handleClear={state.handleClear}
                  handleSelectToday={state.handleSelectToday}
                  handleSelectYesterday={state.handleSelectYesterday}
                  isTodayAllowed={state.isTodayAllowed}
                  isYesterdayAllowed={state.isYesterdayAllowed}
                  hasValue={Boolean(value)}
                  disabled={disabled}
                  t={t}
                />
              )}
            </React.Suspense>
          </PopoverContent>
        </Popover>

        <input
          ref={ref}
          type="text"
          dir="ltr"
          inputMode={isCalendarOnly ? "none" : state.isYearMode ? "numeric" : "numeric"}
          maxLength={state.isYearMode ? 4 : undefined}
          id={resolvedId}
          name={resolvedName}
          value={state.inputValue}
          readOnly={isCalendarOnly}
          onChange={state.handleInputChange}
          onBlur={isCalendarOnly ? onBlur : state.handleBlur}
          onClick={() => {
            if (disabled) return;
            if (isCalendarOnly) {
              state.setOpen((prev) => !prev);
            } else if (!state.open) {
              keepInputFocusRef.current = true;
              state.setOpen(true);
            }
          }}
          autoComplete={autoComplete}
          onKeyDown={handleInputKeyDown}
          placeholder={resolvedPlaceholder}
          disabled={disabled}
          className={cn(
            "min-h-11 min-w-0 flex-1 border-0 bg-transparent p-0 text-start text-sm placeholder:text-muted-foreground/60 focus:outline-none focus:ring-0 disabled:cursor-not-allowed disabled:opacity-50",
            isCalendarOnly && !disabled && "cursor-pointer select-none",
          )}
          role="combobox"
          aria-haspopup="dialog"
          aria-expanded={state.open}
          aria-controls={dialogId}
          aria-required={required}
          aria-label={
            ariaLabel ||
            (state.isYearMode
              ? t("datePicker.enterYearAria")
              : t("datePicker.enterFormatAria", { format: state.dateFormat }))
          }
          aria-invalid={isInvalid || undefined}
          aria-describedby={mergedDescribedBy}
        />

        {(value || state.inputValue) && !disabled && (
          <button
            type="button"
            onClick={state.handleClear}
            className="relative h-7 w-7 flex items-center justify-center hover:bg-destructive/10 rounded-md text-muted-foreground hover:text-destructive transition-colors cursor-pointer shrink-0 ms-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 after:absolute after:start-1/2 after:top-1/2 after:h-11 after:w-11 after:-translate-x-1/2 rtl:after:translate-x-1/2 after:-translate-y-1/2 after:content-['']"
            aria-label={t("datePicker.clearAria")}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}

        {required && !value && (
          <input
            id={`${resolvedId}-required-helper`}
            name={`${resolvedName}-required-helper`}
            type="text"
            className="absolute inset-0 w-full h-full opacity-0 pointer-events-none"
            required
            value=""
            onChange={() => {}}
            tabIndex={-1}
            aria-hidden="true"
          />
        )}
        <input type="hidden" name={`${resolvedName}_hidden`} value={hiddenValue || ""} />
      </div>
      {state.invalidReason ? (
        <p id={invalidErrorId} role="alert" className="mt-1 text-xs text-destructive">
          {state.invalidReason === "out_of_range"
            ? t("common.datePicker.outOfRange")
            : t("common.datePicker.invalidDate")}
        </p>
      ) : null}
    </>
  );
}
DatePicker.displayName = "DatePicker";
