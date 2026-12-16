import React from "react";
import { Trash2 } from "lucide-react";
import { Button, FORM_INPUT_ERROR, Input, cn } from "@mms/ui";
import { FieldErrorMessage } from "@mms/fe-core/components/FormPrimitives";
import { DatePicker } from "@mms/fe-core/components/DatePicker";
import { useTranslation } from "@mms/fe-core/i18n";
import type { SessionClassRefreshment } from "../../../lib/sessionsData";
import { DecimalInput } from "./DecimalInput";

interface ClassDetailRefreshmentItemProps {
  refreshment: SessionClassRefreshment;
  error?: string;
  onUpdate: (id: string, patch: Partial<SessionClassRefreshment>) => void;
  onRemove: (id: string) => void;
  /** When true, omit trash (parent FormListFieldCard owns remove). */
  hideRemove?: boolean;
}

export function ClassDetailRefreshmentItem({
  refreshment: r,
  error,
  onUpdate,
  onRemove,
  hideRemove = false,
}: ClassDetailRefreshmentItemProps): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
        <DatePicker
          id={`refreshment-date-${r.id}`}
          name={`refreshment-date-${r.id}`}
          value={r.date.slice(0, 10)}
          onChange={(value) => onUpdate(r.id, { date: value })}
          aria-label={t("sessions.tabarruk.form.date")}
          className="w-32 text-xs"
        />
        <Input
          id={`refreshment-item-${r.id}`}
          name={`refreshment-item-${r.id}`}
          placeholder={t("sessions.classes.detail.refreshments.itemPlaceholder")}
          aria-label={t("sessions.classes.detail.refreshments.itemPlaceholder")}
          value={r.item}
          onChange={(e) => onUpdate(r.id, { item: e.target.value })}
          className="flex-1 text-xs"
        />
        <Input
          id={`refreshment-qty-${r.id}`}
          name={`refreshment-qty-${r.id}`}
          type="text"
          inputMode="numeric"
          placeholder={t("sessions.classes.detail.refreshments.qty")}
          aria-label={t("sessions.classes.detail.refreshments.qty")}
          value={r.quantity === 0 ? "" : String(r.quantity)}
          onChange={(e) => {
            const val = e.target.value;
            if (val === "" || /^\d+$/.test(val)) {
              onUpdate(r.id, { quantity: parseInt(val, 10) || 0 });
            }
          }}
          className="w-16 text-xs"
        />
        <div className="relative w-24">
          <DecimalInput
            id={`refreshment-price-${r.id}`}
            name={`refreshment-price-${r.id}`}
            placeholder={t("sessions.classes.detail.refreshments.price")}
            aria-label={t("sessions.classes.detail.refreshments.price")}
            aria-invalid={Boolean(error)}
            value={r.pricePerUnit}
            onValueChange={(pricePerUnit) => onUpdate(r.id, { pricePerUnit })}
            className={cn("text-xs", error && FORM_INPUT_ERROR)}
          />
        </div>
        <div className="relative w-24">
          <DecimalInput
            id={`refreshment-paid-${r.id}`}
            name={`refreshment-paid-${r.id}`}
            placeholder={t("sessions.classes.detail.refreshments.paid")}
            aria-label={t("sessions.classes.detail.refreshments.paid")}
            value={r.paidAmount}
            onValueChange={(paidAmount) => onUpdate(r.id, { paidAmount })}
            className="text-xs"
          />
        </div>
        {hideRemove ? null : (
          <Button
            size="icon"
            variant="ghost"
            aria-label={t("sessions.classes.detail.removeItem")}
            className="h-8 w-8 touch-target-coarse text-muted-foreground hover:text-destructive"
            onClick={() => onRemove(r.id)}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>
      <FieldErrorMessage message={error} />
    </div>
  );
}
