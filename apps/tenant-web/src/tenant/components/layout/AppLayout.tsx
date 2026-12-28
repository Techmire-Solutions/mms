import React, { useState, useCallback, Suspense } from "react";
import { Outlet } from "react-router-dom";
// Import the skeleton from the primitive itself: `fe-core/components/ModuleScaffold`
// also owns the full scaffold, whose accordion tabs pull framer-motion into the
// shell closure for a placeholder that never animates.
import { AppPageShellSkeleton } from "@mms/ui";
import { AppShell } from "@mms/fe-core/components/AppShell";
import { DeferredAfterPaint } from "@mms/ui/app/DeferredAfterPaint";
import { Menu } from "lucide-react";
import { Button } from "@mms/ui";
import { AppFooter } from "@mms/fe-core/components/AppFooter";
import Sidebar from "@/tenant/components/layout/Sidebar";
import TopBar from "@/tenant/components/layout/TopBar";
import TopBarActions from "@/tenant/components/layout/TopBarActions";
import MobileSidebar from "@/tenant/components/layout/MobileSidebar";
import { ModulePackGate } from "@/tenant/components/layout/ModulePackGate";
import { ModuleOverlayBusyFallback } from "@mms/fe-core/components/ModuleOverlayBusyFallback";
const CommandPalette = React.lazy(() =>
  import("@/components/app/CommandPalette").then((m) => ({ default: m.CommandPalette })),
);
import { useBranding } from "@/tenant/hooks/useBranding";
import { getInitials } from "@mms/contracts";
import { useSessionTimeout } from "@/tenant/hooks/useSessionTimeout";
import { LOGO_IMAGE } from "@mms/fe-core/ui/semanticTone";
import { useTranslation } from "@mms/fe-core/i18n";
import { useGlobalShortcut } from "@mms/fe-core/hooks/useGlobalShortcut";
import { useNavigationState } from "@mms/fe-core/hooks/useNavigationState";
import { useInitializeUiState } from "@/tenant/hooks/useInitializeUiState";
import { useModuleAccess } from "@/tenant/hooks/useModuleAccess";
import { useIndustryTerminology } from "@/tenant/hooks/useIndustryTerminology";
import { canShowRoute } from "@/lib/config/routeAccess";
import { MotionPreferences } from "@mms/fe-core/components/MotionPreferences";
import { ContactConfigProvider } from "@mms/mod-contacts/frontend/tenant/components/ContactConfigContext";
import { GlobalHostScope, ModuleHostScope } from "@/providers/ModuleHostScope";

/**
 * Main authenticated application shell layout. Orchestrates the primary sidebar,
 * top navigation bar, mobile-responsive layouts, and wraps nested router views.
 */
export default function AppLayout(): React.JSX.Element {
  const {
    collapsed: sidebarCollapsed,
    toggleCollapsed,
    mobileOpen,
    openMobileSidebar,
    closeMobileSidebar,
    commandPaletteOpen,
    openCommandPalette,
    closeCommandPalette,
    toggleCommandPalette,
  } = useNavigationState();
  const branding = useBranding();
  const { evaluate } = useModuleAccess();
  const isCommandPathVisible = useCallback(
    (path: string) => canShowRoute(new URL(path, "http://app.local").pathname, evaluate),
    [evaluate],
  );
  const { t } = useTranslation();
  const sessionTimeoutModal = useSessionTimeout();
  const terminology = useIndustryTerminology();
  useInitializeUiState();

  useGlobalShortcut("k", toggleCommandPalette);

  const [logoError, setLogoError] = useState<boolean>(false);
  const [previousLogoUrl, setPreviousLogoUrl] = useState(branding.logoUrl);

  // Reset the broken-image flag during render when the branding logo changes.
  if (previousLogoUrl !== branding.logoUrl) {
    setPreviousLogoUrl(branding.logoUrl);
    setLogoError(false);
  }

  return (
    <GlobalHostScope>
      <ContactConfigProvider>
        <MotionPreferences>
          <AppShell
            // The desktop rail is `hidden lg:block`: on a phone it would render
            // ~25 nav items, the rail branding and a second `TopBarActions` (with
            // its sync/notifications/background-job queries) for pixels that never
            // paint. Mounting it from an effect keeps that work out of the commit
            // that paints the dashboard, and it cannot shift layout when it arrives
            // because the shell reserves the rail width (`lg:ps-sidebar`) in CSS.
            // The header bar is deliberately NOT deferred: it is first-paint
            // content, and deferring it moved FCP 2,331 → 3,004 ms.
            sidebar={
              <DeferredAfterPaint>
                <Sidebar collapsed={sidebarCollapsed} onToggle={toggleCollapsed} />
              </DeferredAfterPaint>
            }
            mobileSidebar={<MobileSidebar open={mobileOpen} onClose={closeMobileSidebar} />}
            topBar={<TopBar onOpenCommandPalette={openCommandPalette} />}
            mobileHeader={
              <div className="flex h-14 w-full items-center gap-1 border-b border-border bg-card/80 px-2 backdrop-blur-md sm:gap-3 sm:px-4">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t("nav.openMenu")}
                  onClick={(event) => {
                    event.stopPropagation();
                    openMobileSidebar();
                  }}
                  className="shrink-0 rounded-lg transition-colors hover:bg-muted"
                >
                  <Menu className="h-5 w-5 text-foreground" />
                </Button>
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  {branding.logoUrl && !logoError ? (
                    <img
                      src={branding.logoUrl}
                      alt=""
                      className={`h-7 w-7 max-w-full shrink-0 rounded-md ${LOGO_IMAGE}`}
                      width={28}
                      height={28}
                      loading="eager"
                      decoding="async"
                      fetchPriority="high"
                      onError={() => setLogoError(true)}
                    />
                  ) : (
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10">
                      <span className="font-display text-sm font-bold text-primary">
                        {branding.madrasaName ? getInitials(branding.madrasaName, 1) : "م"}
                      </span>
                    </div>
                  )}
                  <span
                    className="min-w-0 truncate text-sm font-semibold"
                    title={branding.madrasaName || t("entry.productName")}
                  >
                    {branding.madrasaName || t("entry.productName")}
                  </span>
                </div>
                <TopBarActions compact onOpenCommandPalette={openCommandPalette} />
              </div>
            }
            commandPalette={
              commandPaletteOpen ? (
                <Suspense fallback={<ModuleOverlayBusyFallback />}>
                  <CommandPalette
                    open={commandPaletteOpen}
                    onClose={closeCommandPalette}
                    isPathVisible={isCommandPathVisible}
                    terminology={terminology}
                  />
                </Suspense>
              ) : null
            }
            extraModals={sessionTimeoutModal}
            sidebarCollapsed={sidebarCollapsed}
            footer={
              <AppFooter
                text={branding.footerText || undefined}
                name={branding.madrasaName || undefined}
              />
            }
          >
            <Suspense fallback={<AppPageShellSkeleton />}>
              <ModuleHostScope>
                <ModulePackGate>
                  <Outlet />
                </ModulePackGate>
              </ModuleHostScope>
            </Suspense>
          </AppShell>
        </MotionPreferences>
      </ContactConfigProvider>
    </GlobalHostScope>
  );
}
