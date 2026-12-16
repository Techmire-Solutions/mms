import React, { useState } from "react";
import { Input } from "@mms/ui";

export interface DecimalInputProps extends Omit<
  React.ComponentProps<typeof Input>,
  "type" | "inputMode" | "value" | "onChange"
> {
  value: number;
  max?: number;
  onValueChange: (next: number) => void;
}

function formatNumeric(value: number): string {
  return value === 0 ? "" : String(value);
}

/**
 * Controlled decimal input with a local string buffer so intermediate states like `"10."`
 * or `"10.50"` survive typing before committing `parseFloat(val) || 0`.
 */
export function DecimalInput({
  value,
  max,
  onValueChange,
  ...rest
}: DecimalInputProps): React.JSX.Element {
  const [text, setText] = useState<string>(() => formatNumeric(value));
  const [prevProp, setPrevProp] = useState<number>(value);

  if (prevProp !== value) {
    setPrevProp(value);
    if ((parseFloat(text) || 0) !== value) {
      setText(formatNumeric(value));
    }
  }

  return (
    <Input
      {...rest}
      type="text"
      inputMode="decimal"
      value={text}
      onChange={(event) => {
        const raw = event.target.value;
        if (raw !== "" && !/^\d*(\.\d{0,2})?$/.test(raw)) return;
        const numeric = parseFloat(raw) || 0;
        if (max !== undefined && numeric > max) return;
        setText(raw);
        setPrevProp(numeric);
        onValueChange(numeric);
      }}
    />
  );
}
