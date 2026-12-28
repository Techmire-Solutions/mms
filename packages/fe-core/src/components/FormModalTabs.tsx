import React from "react";
import { AnimatePresence, m } from "framer-motion";
import type { SubTab } from "@mms/ui/app/SubTabBar";
import { useReducedMotion } from "../tenant/index.js";
import { isErrorFocusPending } from "../forms/formAutoScroll.js";
import { useDragScroll } from "@mms/ui/app/useDragScroll";
import { cn, Tabs, TabsContent, TabsList, TabsTrigger } from "@mms/ui";

interface FormModalTabsProps<K extends string = string> {
  tabs: readonly SubTab<K>[];
  activeTab: K;
  onTabChange: (key: K) => void;
  dir?: "ltr" | "rtl";
  children: React.ReactNode;
}

/**
 * Form tabs layout tracks the FormModal container width (`@container`), not the
 * viewport — so half-desktop and full-desktop keep the same chrome while the
 * dialog stays max-w-2xl. Narrow dialogs use one scrollable row: a wrapping grid grew
 * with the tab count and left the fields no height on phones.
 */
export const FormModalTabs = function FormModalTabs<K extends string = string>({
  tabs,
  activeTab,
  onTabChange,
  dir,
  children,
}: FormModalTabsProps<K>): React.JSX.Element {
  const reducedMotion = useReducedMotion();
  const tabContentRef = React.useRef<HTMLDivElement>(null);
  const attachDragScroll = useDragScroll<HTMLDivElement>();
  const tabListRef = React.useRef<HTMLDivElement | null>(null);
  const setTabListRef = React.useCallback(
    (node: HTMLDivElement | null) => {
      tabListRef.current = node;
      return attachDragScroll(node);
    },
    [attachDragScroll],
  );

  // On phones the tabs are one scrollable row: keep the active one in view, also when a
  // failed save (not a tap) switched to it. Scrolls the row only, never the page.
  React.useEffect(() => {
    const list = tabListRef.current;
    const active = list?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    if (!list || !active || list.scrollWidth <= list.clientWidth) return;
    const listBox = list.getBoundingClientRect();
    const tabBox = active.getBoundingClientRect();
    const offset = tabBox.left + tabBox.width / 2 - (listBox.left + listBox.width / 2);
    list.scrollBy?.({ left: offset });
  }, [activeTab]);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      if (!tabContentRef.current || isErrorFocusPending()) return;
      const firstInput = tabContentRef.current.querySelector<HTMLElement>(
        'input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), [role="combobox"]:not([aria-disabled="true"])',
      );
      if (firstInput && document.activeElement !== firstInput) {
        firstInput.focus({ preventScroll: true });
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [activeTab]);

  return (
    <Tabs
      value={activeTab}
      onValueChange={(val) => onTabChange(val as K)}
      // Manual activation: arrow keys move focus, Enter/Space/click select. Automatic
      // activation fires on mousedown *and* focus, which would run the async
      // save-on-tab-change twice for one click.
      activationMode="manual"
      orientation="vertical"
      dir={dir}
      className="flex h-full min-h-0 flex-1 flex-col items-stretch gap-4 md:flex-row md:gap-6 @md:flex-row @md:gap-6"
    >
      <TabsList
        ref={setTabListRef}
        className={cn(
          "flex h-auto w-full shrink-0 flex-row items-stretch justify-start gap-1 rounded-none border-b border-border/60 bg-transparent p-0 pe-10 text-foreground",
          "overflow-x-auto overscroll-x-contain @max-md:scroll-strip-x @max-md:mask-fade-inline-end",
          "md:w-56 md:min-w-56 md:flex-col md:overflow-x-visible md:overflow-y-auto md:border-b-0 md:border-e md:pe-4 md:space-y-1",
          "@md:w-56 @md:min-w-56 @md:flex-col @md:overflow-x-visible @md:overflow-y-auto @md:border-b-0 @md:border-e @md:pe-4 @md:space-y-1",
        )}
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.key;
          const Icon = tab.icon;
          const accessibleLabel =
            tab.badge !== undefined ? `${tab.label} (${tab.badge})` : tab.label;
          return (
            <TabsTrigger
              key={tab.key}
              value={tab.key}
              aria-label={accessibleLabel}
              title={tab.label}
              className={cn(
                "relative flex min-h-11 cursor-pointer items-center transition-all focus-visible:ring-2 focus-visible:ring-primary/40",
                "flex-none justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap",
                "md:w-full md:flex-initial md:justify-start md:gap-2.5 md:rounded-xl md:px-3.5 md:py-2.5 md:text-sm",
                "@md:w-full @md:flex-initial @md:justify-start @md:gap-2.5 @md:rounded-xl @md:px-3.5 @md:py-2.5 @md:text-sm",
                active
                  ? "border border-border/80 bg-card font-bold text-foreground shadow-xs dark:bg-card/80"
                  : "text-muted-foreground hover:bg-muted/50 hover:text-foreground border border-transparent",
              )}
            >
              {Icon && (
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0 transition-colors md:h-4 md:w-4",
                    active ? "text-primary" : "text-muted-foreground",
                  )}
                  aria-hidden="true"
                />
              )}
              <span className="min-w-0 truncate">{tab.label}</span>
              {tab.badge !== undefined && (
                <span
                  aria-hidden="true"
                  className={cn(
                    "inline-flex h-4 min-w-4 items-center justify-center rounded-xs px-1 text-2xs font-extrabold transition-colors ms-auto",
                    "md:static md:ms-auto md:h-auto md:min-w-0 md:px-1.5 md:py-0.5",
                    "@md:static @md:ms-auto @md:h-auto @md:min-w-0 @md:px-1.5 @md:py-0.5",
                    tab.tone === "destructive"
                      ? "bg-destructive text-destructive-foreground"
                      : active
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground",
                  )}
                >
                  {tab.badge}
                </span>
              )}
            </TabsTrigger>
          );
        })}
      </TabsList>

      <TabsContent
        value={activeTab}
        ref={tabContentRef}
        className="min-h-0 min-w-0 flex-1 overflow-y-auto pe-1"
      >
        <AnimatePresence mode="wait">
          <m.div
            key={String(activeTab)}
            initial={reducedMotion ? false : { opacity: 0, x: 6 }}
            animate={reducedMotion ? { opacity: 1 } : { opacity: 1, x: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -6 }}
            transition={reducedMotion ? { duration: 0 } : { duration: 0.12 }}
            className="h-full"
          >
            {children}
          </m.div>
        </AnimatePresence>
      </TabsContent>
    </Tabs>
  );
} as <K extends string = string>(props: FormModalTabsProps<K>) => React.JSX.Element;
