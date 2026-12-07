import React from "react";
import { SkipToContentLink } from "./SkipToContentLink";
import { cn } from "@mms/ui";
import { useTranslation } from "../i18n/index.js";

export interface NavigationAdapter {
  sidebar?: React.ReactNode;
  mobileSidebar?: React.ReactNode;
  topBar?: React.ReactNode;
  mobileHeader?: React.ReactNode;
  commandPalette?: React.ReactNode;
  extraModals?: React.ReactNode;
  footer?: React.ReactNode;
  notifications?: React.ReactNode;
}

export interface AppShellProps extends NavigationAdapter {
  adapter?: NavigationAdapter;
  sidebarCollapsed?: boolean;
  contentPadding?: boolean;
  maxWidthClass?: string;
  className?: string;
  /** BiDi direction — forwarded to the outermost shell div. Defaults to undefined (browser/inherited). */
  dir?: "ltr" | "rtl";
  /** BCP 47 language tag — forwarded to the outermost shell div for screen-reader announcements. */
  lang?: string;
  children: React.ReactNode;
}

/**
 * Universal AppShell Layout Primitive.
 *
 * Unifies the outer page frame, skip-to-content navigation, responsive drawer triggers,
 * header bars, footer, and main content landmark across both tenant and platform domains.
 */
export function AppShell({
  adapter,
  sidebar: propSidebar,
  mobileSidebar: propMobileSidebar,
  topBar: propTopBar,
  mobileHeader: propMobileHeader,
  commandPalette: propCommandPalette,
  extraModals: propExtraModals,
  footer: propFooter,
  notifications: propNotifications,
  sidebarCollapsed = false,
  contentPadding = true,
  maxWidthClass,
  className,
  dir,
  lang,
  children,
}: AppShellProps): React.JSX.Element {
  const sidebar = adapter?.sidebar ?? propSidebar;
  const mobileSidebar = adapter?.mobileSidebar ?? propMobileSidebar;
  const topBar = adapter?.topBar ?? propTopBar;
  const mobileHeader = adapter?.mobileHeader ?? propMobileHeader;
  const commandPalette = adapter?.commandPalette ?? propCommandPalette;
  const extraModals = adapter?.extraModals ?? propExtraModals;
  const footer = adapter?.footer ?? propFooter;
  const notifications = adapter?.notifications ?? propNotifications;

  const { t } = useTranslation();
  // Reference equality: only hosts that intentionally pass one responsive
  // header element to both slots opt into the single-header render.
  const sharedHeader = topBar != null && topBar === mobileHeader;

  return (
    <div
      dir={dir}
      lang={lang}
      className="box-border min-h-dvh w-full max-w-full overflow-x-clip bg-background selection:bg-primary/10 selection:text-primary"
    >
      <SkipToContentLink />

      {/* Desktop Navigation Sidebar */}
      {sidebar ? (
        <aside
          aria-label={t("nav.desktopNavigation")}
          className="hidden lg:block fixed inset-y-0 start-0 z-sidebar"
        >
          {sidebar}
        </aside>
      ) : null}

      {/* Mobile Navigation Drawer */}
      {mobileSidebar}

      {/*
       * Hosts that pass the SAME responsive header element for both slots (the
       * platform console) render it once. Rendering it twice mounted two copies
       * of every header query/listener/timer (workspace list, health poll,
       * notifications) on every page, and only one copy is ever visible.
       */}
      {sharedHeader ? (
        <header
          role="banner"
          className={cn(
            "sticky top-0 z-header w-full lg:fixed lg:top-0 lg:end-0 lg:transition-[inset-inline-start] lg:duration-300",
            sidebar
              ? sidebarCollapsed
                ? "lg:start-sidebar-collapsed"
                : "lg:start-sidebar"
              : "lg:start-0",
          )}
        >
          {topBar}
        </header>
      ) : (
        <>
          {/* Desktop Top Header Bar */}
          {topBar ? (
            <header
              role="banner"
              className={cn(
                "hidden lg:block fixed top-0 end-0 z-header transition-[inset-inline-start] duration-300",
                sidebar
                  ? sidebarCollapsed
                    ? "start-sidebar-collapsed"
                    : "start-sidebar"
                  : "start-0",
              )}
            >
              {topBar}
            </header>
          ) : null}

          {/* Mobile Top Header Bar */}
          {mobileHeader ? (
            <header role="banner" className="lg:hidden sticky top-0 z-header">
              {mobileHeader}
            </header>
          ) : null}
        </>
      )}

      {/* Global Command Palette */}
      {commandPalette}

      {/* Context-Specific Modals (e.g., Session Timeout) */}
      {extraModals}

      {/* Global Notifications Center */}
      {notifications}

      {/* Main Content Area */}
      <main
        id="main-content"
        tabIndex={-1}
        className={cn(
          "flex min-h-dvh min-w-0 max-w-full flex-col outline-none transition-[padding] duration-150 ease-out",
          // The mobile header is `sticky` (in flow), so it already reserves its own
          // height; only the `fixed` desktop top bar needs a matching offset.
          topBar ? "lg:pt-16" : "",
          sidebar ? (sidebarCollapsed ? "lg:ps-sidebar-collapsed" : "lg:ps-sidebar") : "",
          className,
        )}
      >
        <div
          className={cn(
            "min-w-0 max-w-full flex-grow",
            contentPadding ? "p-4 md:p-6 lg:p-8" : "",
            maxWidthClass ? cn("mx-auto w-full", maxWidthClass) : "",
          )}
        >
          {children}
        </div>
        {footer}
      </main>
    </div>
  );
}
