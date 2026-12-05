import React from "react";
import { CircleCheck, Info, LoaderCircle, OctagonX, TriangleAlert } from "lucide-react";
import { Toaster as Sonner, type ToasterProps } from "sonner";

/**
 * shadcn/ui Sonner toaster themed with MMS tokens. Colours come from the CSS
 * variables (light/dark follow the active theme), the icon carries the status
 * tone, and the stack sits at the inline end (bottom-left in RTL).
 */
export function Toaster(props: ToasterProps): React.JSX.Element {
  const isRtl = typeof document !== "undefined" && document.documentElement.dir === "rtl";
  return (
    <Sonner
      className="toaster group"
      position={isRtl ? "bottom-left" : "bottom-right"}
      dir={isRtl ? "rtl" : "ltr"}
      containerAriaLabel="Notifications"
      icons={{
        success: <CircleCheck className="size-4 text-success" aria-hidden="true" />,
        info: <Info className="size-4 text-info" aria-hidden="true" />,
        warning: <TriangleAlert className="size-4 text-warning" aria-hidden="true" />,
        error: <OctagonX className="size-4 text-destructive" aria-hidden="true" />,
        loading: <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />,
      }}
      style={
        {
          "--normal-bg": "hsl(var(--popover))",
          "--normal-text": "hsl(var(--popover-foreground))",
          "--normal-border": "hsl(var(--border))",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          description: "!text-muted-foreground",
          actionButton: "!min-h-11 !bg-primary !px-3 !text-primary-foreground",
          cancelButton: "!min-h-11 !bg-muted !px-3 !text-foreground",
        },
      }}
      {...props}
    />
  );
}
