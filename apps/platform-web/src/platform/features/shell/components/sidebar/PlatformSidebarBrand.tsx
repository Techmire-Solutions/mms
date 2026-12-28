import React, { useState } from "react";
import { Link } from "react-router-dom";
import { ShieldAlert, X } from "lucide-react";
import { m, AnimatePresence } from "framer-motion";
import { useTranslation } from "@mms/fe-core/i18n";
import { Button } from "@mms/ui";
import { ROUTES } from "@/lib/config/routes";
import { usePlatformBranding } from "@/platform/features/settings/hooks/usePlatformBranding";

export interface PlatformSidebarBrandProps {
  isMobile?: boolean;
  collapsed: boolean;
  reducedMotion: boolean;
  onCloseMobile?: () => void;
}

export function PlatformSidebarBrand({
  isMobile = false,
  collapsed,
  reducedMotion,
  onCloseMobile,
}: PlatformSidebarBrandProps): React.JSX.Element {
  const { t } = useTranslation();
  const { logoUrl, productName } = usePlatformBranding();
  const [logoError, setLogoError] = useState(false);
  const logoSrc = logoUrl || "/platform-logo.webp";

  return (
    <div className="h-16 flex items-center justify-between px-4 border-b border-sidebar-border shrink-0">
      <Link
        to={ROUTES.home}
        onClick={() => isMobile && onCloseMobile?.()}
        className="flex min-h-11 items-center gap-3 overflow-hidden hover:opacity-90 transition-opacity"
      >
        <div className="w-9 h-9 rounded-xl bg-card border border-sidebar-primary/40 flex items-center justify-center shrink-0 shadow-xs p-1 overflow-hidden">
          {!logoError ? (
            <img
              key={logoSrc}
              src={logoSrc}
              alt={productName ? `${productName} logo` : "Platform Logo"}
              width={36}
              height={36}
              loading="eager"
              decoding="async"
              fetchPriority="high"
              className="h-full w-full object-contain"
              onError={() => setLogoError(true)}
            />
          ) : (
            <ShieldAlert className="w-5 h-5 text-sidebar-primary" />
          )}
        </div>
        <AnimatePresence>
          {(isMobile || !collapsed) && (
            <m.div
              initial={reducedMotion ? false : { opacity: 0, width: 0 }}
              animate={{ opacity: 1, width: "auto" }}
              exit={reducedMotion ? undefined : { opacity: 0, width: 0 }}
              className="overflow-hidden whitespace-nowrap flex flex-col text-start"
            >
              <span className="whitespace-normal text-balance text-sidebar-foreground font-semibold text-sm leading-tight">
                {t("entry.productName")}
              </span>
              <span className="text-2xs font-mono text-sidebar-muted-foreground uppercase tracking-wider leading-tight mt-0.5">
                {t("platform.consoleTitle")}
              </span>
            </m.div>
          )}
        </AnimatePresence>
      </Link>

      {isMobile && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          icon={X}
          onClick={onCloseMobile}
          className="min-w-11 text-sidebar-muted-foreground hover:text-sidebar-foreground shrink-0 rounded-lg"
          aria-label={t("nav.closeSidebar")}
        />
      )}
    </div>
  );
}
