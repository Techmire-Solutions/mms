import * as React from "react";
import { cn } from "../utils";

export const INPUT_CLASS =
  "w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-2.5 min-h-11 text-base sm:text-sm text-foreground shadow-xs dark:bg-input/30 placeholder:text-muted-foreground selection:bg-primary selection:text-primary-foreground file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 user-invalid:border-destructive user-invalid:focus-visible:ring-destructive/30 user-invalid:focus-visible:border-destructive disabled:cursor-not-allowed disabled:opacity-50 touch-manipulation";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  error?: boolean | string;
  showValidState?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  ref?: React.Ref<HTMLInputElement>;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      className,
      type,
      id,
      name,
      error,
      showValidState,
      leftIcon,
      rightIcon,
      onBlur,
      onInput,
      ...props
    },
    ref,
  ) => {
    const fallbackId = React.useId();
    const resolvedId = id || fallbackId;
    const resolvedName = name || fallbackId;
    const hasError = Boolean(error);

    const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
      onBlur?.(e);
      if (!hasError && e.currentTarget.checkValidity) {
        if (!e.currentTarget.checkValidity()) {
          e.currentTarget.setAttribute("aria-invalid", "true");
        } else if (e.currentTarget.getAttribute("aria-invalid") === "true") {
          e.currentTarget.removeAttribute("aria-invalid");
        }
      }
    };

    const handleInput = (
      e: Parameters<NonNullable<React.InputHTMLAttributes<HTMLInputElement>["onInput"]>>[0],
    ) => {
      onInput?.(e);
      if (
        !hasError &&
        e.currentTarget.checkValidity &&
        e.currentTarget.getAttribute("aria-invalid") === "true"
      ) {
        if (e.currentTarget.checkValidity()) {
          e.currentTarget.removeAttribute("aria-invalid");
        }
      }
    };

    const inputElement = (
      <input
        data-slot="input"
        type={type}
        id={resolvedId}
        name={resolvedName}
        className={cn(
          INPUT_CLASS,
          leftIcon && "ps-9",
          rightIcon && "pe-9",
          hasError &&
            "border-destructive focus-visible:ring-destructive focus-visible:border-destructive",
          showValidState &&
            "user-valid:border-success/60 user-valid:focus-visible:border-success user-valid:focus-visible:ring-success/20",
          className,
        )}
        ref={ref}
        aria-invalid={hasError || undefined}
        onBlur={handleBlur}
        onInput={handleInput}
        {...props}
      />
    );

    if (!leftIcon && !rightIcon) {
      return inputElement;
    }

    return (
      <div className="relative flex w-full items-center">
        {leftIcon && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute start-3 flex items-center justify-center text-muted-foreground [&_svg]:size-4"
          >
            {leftIcon}
          </div>
        )}
        {inputElement}
        {rightIcon && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute end-3 flex items-center justify-center text-muted-foreground [&_svg]:size-4"
          >
            {rightIcon}
          </div>
        )}
      </div>
    );
  },
);
Input.displayName = "Input";
