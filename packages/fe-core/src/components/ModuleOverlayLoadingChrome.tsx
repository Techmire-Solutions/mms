import { Skeleton } from "@mms/ui";
import { useTranslation } from "../i18n/index.js";
import { DetailDrawerShell, type DrawerSide, type DrawerSize } from "./DetailDrawerShell";
import { Modal, type ModalProps } from "./Modal";

type ModalSize = NonNullable<ModalProps["size"]>;

/**
 * Suspense fallback for a lazy FormModal / MessageComposer overlay.
 *
 * Renders the real modal shell at the size the overlay will use, so the first
 * open never pops in from nothing and never jumps width once the chunk lands.
 * `size` defaults to the FormModal default (`lg`).
 */
export function ModuleOverlayLoadingFallback({
  size = "lg",
}: {
  size?: ModalSize;
}): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <>
      <span role="status" aria-live="polite" className="sr-only">
        {t("common.loading")}
      </span>
      <Modal
        open
        onClose={() => {}}
        ariaLabel={t("common.loading")}
        size={size}
        hideFooter
        dismissible={false}
      >
        <div role="status" aria-live="polite" aria-busy="true" className="space-y-3">
          <span className="sr-only">{t("common.loading")}</span>
          <div className="space-y-3" aria-hidden="true">
            <Skeleton className="h-5 w-2/3 rounded" />
            <Skeleton className="h-11 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-2xl" />
            <Skeleton className="h-11 w-full rounded-xl" />
          </div>
        </div>
      </Modal>
    </>
  );
}

/**
 * Suspense fallback for a lazy detail drawer. Uses `DetailDrawerShell` so the
 * panel side (end sheet vs mobile bottom sheet) and width match the drawer that
 * replaces it; callers pass the same `size`/`side` their real drawer uses.
 */
export function ModuleDrawerLoadingSkeleton({
  size = "md",
  side = "responsive",
}: {
  size?: DrawerSize;
  side?: DrawerSide;
} = {}): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <>
      <span role="status" aria-live="polite" className="sr-only">
        {t("common.loading")}
      </span>
      <DetailDrawerShell
        open
        onClose={() => {}}
        ariaLabel={t("common.loading")}
        size={size}
        side={side}
        contentClassName="space-y-3"
      >
        <div role="status" aria-live="polite" aria-busy="true" className="space-y-3">
          <span className="sr-only">{t("common.loading")}</span>
          <div className="space-y-3" aria-hidden="true">
            <Skeleton className="h-5 w-2/3 rounded" />
            <Skeleton className="h-11 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-2xl" />
            <Skeleton className="h-32 w-full rounded-2xl" />
          </div>
        </div>
      </DetailDrawerShell>
    </>
  );
}
