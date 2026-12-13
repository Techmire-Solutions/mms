import { useEffect, useRef } from "react";
import { AlertCircle } from "lucide-react";
import { cn } from "@mms/ui";

export interface FormErrorItem {
  message: string;
  /** Jumps to the offending control; omit for server-level messages. */
  onSelect?: () => void;
}

export type FormError = string | FormErrorItem;

/**
 * Form-level validation errors. Announced as an alert and focused the first
 * time errors appear; later updates do not steal focus from the field the user
 * is fixing.
 *
 * An item is a button only when it has its own `onSelect` action (or is a plain
 * string while the legacy `onSelectError` is supplied). Server-level messages
 * have no control to jump to, so they render as plain text rather than a dead
 * button. WCAG 2.2 / UI guidance: a summary complements inline errors only if
 * it is operable, not a visual-only list.
 */
export function FormErrorBanner({
  errors,
  onSelectError,
}: {
  errors: readonly FormError[];
  onSelectError?: (index: number) => void;
}): React.JSX.Element | null {
  const bannerRef = useRef<HTMLDivElement | null>(null);
  const hadErrorsRef = useRef(false);
  const hasErrors = errors.length > 0;

  useEffect(() => {
    if (hasErrors && !hadErrorsRef.current) {
      bannerRef.current?.focus();
    }
    hadErrorsRef.current = hasErrors;
  }, [hasErrors]);

  if (!hasErrors) return null;

  const items = errors.map((error, index) =>
    typeof error === "string"
      ? { message: error, onSelect: onSelectError ? () => onSelectError(index) : undefined }
      : error,
  );

  return (
    <div
      ref={bannerRef}
      role="alert"
      aria-atomic="true"
      tabIndex={-1}
      className="mb-3 space-y-1 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive outline-none"
    >
      {items.map(({ message, onSelect }, index) =>
        onSelect ? (
          <button
            key={`${message}-${index}`}
            type="button"
            onClick={onSelect}
            className={cn(
              "flex min-h-11 w-full items-start gap-1.5 rounded px-1 text-start font-semibold text-destructive",
              "underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive/50",
            )}
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>{message}</span>
          </button>
        ) : (
          <p key={`${message}-${index}`} className="flex items-start gap-1.5">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            {message}
          </p>
        ),
      )}
    </div>
  );
}
