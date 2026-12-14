import { Loader2 } from "lucide-react";
import { OVERLAY_BACKDROP } from "@mms/ui";
import { cn } from "@mms/ui";
import { useTranslation } from "../i18n/index.js";

/**
 * Lightweight first-open fallback for overlays that are deliberately kept out of
 * the boot closure (command palette, forced session-timeout modal).
 *
 * It must stay free of `Modal`/`DetailDrawerShell`/`ModuleOverlayLoadingChrome`:
 * importing those would re-introduce the modal stack into the shell graph that
 * the lazy boundaries exist to defer. A brief full-screen busy state is enough
 * for these transient overlays.
 */
export function ModuleOverlayBusyFallback(): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <div
      data-overlay-backdrop
      className={cn("fixed inset-0 z-modal flex items-center justify-center", OVERLAY_BACKDROP)}
      role="status"
      aria-live="polite"
    >
      <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden />
      <span className="sr-only">{t("common.loading")}</span>
    </div>
  );
}
