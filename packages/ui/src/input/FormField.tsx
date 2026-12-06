import * as React from "react";
import { AlertCircle, Sparkles } from "lucide-react";
import { Label } from "./Label";
import { cn } from "../utils";
import { FORM_LABEL, FORM_ERROR } from "../theme/formStyles";

export interface FormFieldProps {
  id?: string;
  label?: React.ReactNode;
  required?: boolean;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

/**
 * Presentational compound wrapper for form inputs providing accessible
 * label association, error messages, and hint text.
 */
export function FormField({
  id,
  label,
  required,
  hint,
  error,
  className,
  children,
}: FormFieldProps): React.JSX.Element {
  const generatedId = React.useId();
  const fieldId = id ?? generatedId;
  const errorId = error ? `${fieldId}-error` : undefined;
  const hintId = hint ? `${fieldId}-hint` : undefined;

  // Modern Web Guidance: accessible-error-announcement
  const enhancedChildren = React.Children.map(children, (child) => {
    if (!React.isValidElement(child)) return child;
    const childProps = child.props as Record<string, unknown>;
    return React.cloneElement(child, {
      id: (childProps.id as string | undefined) ?? fieldId,
      "aria-invalid": childProps["aria-invalid"] ?? (error ? true : undefined),
      "aria-errormessage": childProps["aria-errormessage"] ?? errorId,
      "aria-describedby": childProps["aria-describedby"] ?? (error ? errorId : hintId),
    } as Record<string, unknown>);
  });

  return (
    <div className={cn("group/form-field flex flex-col gap-1.5", className)}>
      {label && (
        <Label
          htmlFor={fieldId}
          required={required}
          className="group-has-[:user-invalid]/form-field:text-destructive transition-colors cursor-pointer"
        >
          {label}
        </Label>
      )}
      <div>{enhancedChildren}</div>
      {hint && !error && (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-xs font-medium text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

interface FieldBaseProps {
  label: React.ReactNode;
  required?: boolean;
  hint?: string;
  error?: string;
  id?: string;
  errorId?: string;
  children: React.ReactNode;
}

/**
 * Optional AI-generated context hint. When provided, a sparkle icon button
 * appears beside the label that reveals the hint in an inline disclosure.
 * Label: always shown as plain text — never represents AI as authoritative.
 * `aiHintLabel` is required with `aiHint` so the icon-only trigger always has a
 * localized accessible name (`mms-ui-ux-design` §3 — no hardcoded English).
 */
type FieldAiHintProps =
  | { aiHint: React.ReactNode; aiHintLabel: string }
  | { aiHint?: undefined; aiHintLabel?: undefined };

export type FieldProps = FieldBaseProps & FieldAiHintProps;

export function RequiredMark(): React.JSX.Element {
  return (
    <span className="text-destructive ms-0.5" aria-hidden="true">
      *
    </span>
  );
}

export interface FieldErrorMessageProps {
  message?: string;
  id?: string;
  className?: string;
}

/** Inline field validation message — use for errors outside `<Field>`. */
export function FieldErrorMessage({
  message,
  id,
  className,
}: FieldErrorMessageProps): React.JSX.Element | null {
  if (!message) return null;
  return (
    <p
      id={id}
      role="alert"
      aria-live="polite"
      className={cn(FORM_ERROR, "font-medium flex items-center gap-1", className)}
    >
      <AlertCircle className="w-3 h-3 flex-shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}

interface InputLikeProps {
  id?: string;
  name?: string;
  children?: React.ReactNode;
  onChange?: unknown;
  onCheckedChange?: unknown;
}

function findFirstInputLike(node: React.ReactNode): InputLikeProps | undefined {
  if (!React.isValidElement(node)) return undefined;

  const props = node.props as InputLikeProps;
  const isNativeInput =
    typeof node.type === "string" && ["input", "textarea", "select"].includes(node.type);
  const isCustomControl =
    typeof node.type !== "string" &&
    (props.id !== undefined ||
      props.name !== undefined ||
      "onChange" in props ||
      "onCheckedChange" in props);
  const isInputLike = isNativeInput || isCustomControl;

  if (isInputLike) return props;

  for (const child of React.Children.toArray(props.children)) {
    const inputLike = findFirstInputLike(child);
    if (inputLike) return inputLike;
  }

  return undefined;
}

export function Field({
  label,
  required = false,
  hint = undefined,
  error = undefined,
  id,
  errorId: customErrorId,
  aiHint,
  aiHintLabel,
  children,
}: FieldProps): React.JSX.Element {
  const [aiOpen, setAiOpen] = React.useState(false);
  const fallbackId = React.useId();
  const instanceIdSuffix = React.useId().replace(/:/g, "");
  const slugified =
    typeof label === "string"
      ? label
          .toLowerCase()
          .replace(/[^\w\s-]/g, "")
          .trim()
          .replace(/[-\s]+/g, "-")
      : "";
  const baseId = id || slugified || fallbackId;
  const existingControl = React.Children.toArray(children).map(findFirstInputLike).find(Boolean);
  const resolvedId = id || existingControl?.id || `${baseId}-${instanceIdSuffix}`;
  const resolvedName = existingControl?.name || id || baseId;
  const errorId = customErrorId || `${resolvedId}-error`;
  const hintId = `${resolvedId}-hint`;
  const describedBy = error ? errorId : hint ? hintId : undefined;

  let injectedCount = 0;
  const injectIdAndName = (node: React.ReactNode): React.ReactNode => {
    if (!React.isValidElement(node)) return node;

    const props = node.props as {
      id?: string;
      name?: string;
      children?: React.ReactNode;
      "aria-invalid"?: boolean;
      "aria-describedby"?: string;
      "aria-errormessage"?: string;
    };
    const isNativeInput =
      typeof node.type === "string" && ["input", "textarea", "select"].includes(node.type);
    const isInputLike = isNativeInput || "onChange" in props || "onCheckedChange" in props;

    const element = node as React.ReactElement<{
      id?: string;
      name?: string;
      children?: React.ReactNode;
      "aria-invalid"?: boolean;
      "aria-describedby"?: string;
      "aria-errormessage"?: string;
    }>;

    if (isInputLike) {
      const assignedId =
        props.id || (injectedCount === 0 ? resolvedId : `${resolvedId}-${injectedCount}`);
      const assignedName =
        props.name || (injectedCount === 0 ? resolvedName : `${resolvedName}-${injectedCount}`);
      injectedCount++;
      return React.cloneElement(element, {
        id: assignedId,
        name: assignedName,
        "aria-invalid": props["aria-invalid"] ?? Boolean(error),
        "aria-describedby": props["aria-describedby"] || describedBy,
        "aria-errormessage": props["aria-errormessage"] || (error ? errorId : undefined),
      });
    }

    if (props.children) {
      return React.cloneElement(element, {}, React.Children.map(props.children, injectIdAndName));
    }

    return node;
  };

  const enhancedChildren = React.Children.map(children, injectIdAndName);

  return (
    <div id={id ? `${id}-container` : undefined} data-field-key={id} className="group/field">
      {aiHint ? (
        <div
          className={cn(
            FORM_LABEL,
            "flex items-center gap-1.5 group-has-[:user-invalid]/field:text-destructive transition-colors",
          )}
        >
          <label htmlFor={resolvedId} className="cursor-pointer">
            <span>{label}</span>
            {required && <RequiredMark />}
          </label>
          <button
            type="button"
            aria-label={aiHintLabel}
            aria-expanded={aiOpen}
            onClick={() => setAiOpen((o) => !o)}
            className="relative ms-auto inline-flex items-center justify-center w-5 h-5 rounded text-primary/60 hover:text-primary hover:bg-primary/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer before:absolute before:-inset-3 before:content-['']"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <label
          htmlFor={resolvedId}
          className={cn(
            FORM_LABEL,
            "group-has-[:user-invalid]/field:text-destructive transition-colors",
          )}
        >
          <span>{label}</span>
          {required && <RequiredMark />}
        </label>
      )}
      {aiHint && aiOpen && (
        <p
          className="mb-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-xs text-primary/80 leading-relaxed"
          aria-description="AI-generated"
        >
          {aiHint}
        </p>
      )}
      {enhancedChildren}
      {error ? (
        <FieldErrorMessage message={error} id={errorId} />
      ) : (
        hint && (
          <p id={hintId} className="text-xs text-muted-foreground mt-1">
            {hint}
          </p>
        )
      )}
    </div>
  );
}
