import React, { useCallback, useRef } from "react";
import { m } from "framer-motion";
import { cn } from "../utils";
import { SubTabBarBadge } from "./SubTabBarBadge";
import { SubTabBarScrollCue } from "./SubTabBarScrollCue";
import { useDragScroll } from "./useDragScroll";
import { useInlineOverflow } from "./useInlineOverflow";
import {
  SubTabBarAccordionVariant,
  type SubTabBarAccordionVariantProps,
  type SubTabBarVariantProps,
} from "./SubTabBarAccordionVariant";

export { SubTabBarAccordionVariant };
export type { SubTabBarAccordionVariantProps, SubTabBarVariantProps };

export function SubTabBarUnderlineVariant<K extends string>({
  tabs,
  value,
  onChange,
  className,
  panelIdPrefix,
  linkPanels = false,
  children,
}: SubTabBarVariantProps<K> & { children?: React.ReactNode }): React.JSX.Element {
  const dragScrollRef = useDragScroll<HTMLDivElement>();
  const stripRef = useRef<HTMLDivElement | null>(null);
  const setStrip = useCallback(
    (node: HTMLDivElement | null) => {
      stripRef.current = node;
      return dragScrollRef(node);
    },
    [dragScrollRef],
  );
  const overflow = useInlineOverflow(stripRef, tabs.map((tab) => tab.label).join("|"));
  const scrollStrip = (edge: "start" | "end") => {
    const strip = stripRef.current;
    if (!strip) return;
    const towardsRight = (getComputedStyle(strip).direction === "rtl") === (edge === "start");
    strip.scrollBy({ left: strip.clientWidth * 0.75 * (towardsRight ? 1 : -1) });
  };
  return (
    <div className={cn("w-full space-y-3", className)}>
      <div className="relative">
        <div
          ref={setStrip}
          role="tablist"
          aria-orientation="horizontal"
          className={cn(
            "flex w-full items-center gap-1 border-b border-border/40 overflow-x-auto overscroll-x-contain scroll-strip-x",
            overflow.end && "mask-fade-inline-end",
          )}
          onKeyDown={(event) => {
            if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
            event.preventDefault();
            const currentIndex = Math.max(
              0,
              tabs.findIndex((tab) => tab.key === value),
            );
            const isRtl = getComputedStyle(event.currentTarget).direction === "rtl";
            const step = event.key === "ArrowRight" ? (isRtl ? -1 : 1) : isRtl ? 1 : -1;
            const nextIndex =
              event.key === "Home"
                ? 0
                : event.key === "End"
                  ? tabs.length - 1
                  : (currentIndex + step + tabs.length) % tabs.length;
            const nextTab = tabs[nextIndex];
            if (!nextTab) return;
            onChange(nextTab.key);
            event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[nextIndex]?.focus();
          }}
        >
          {tabs.map((tab) => {
            const active = value === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                id={linkPanels ? `${panelIdPrefix}-tab-${tab.key}` : undefined}
                aria-controls={linkPanels ? `${panelIdPrefix}-panel-${tab.key}` : undefined}
                aria-selected={active}
                tabIndex={active ? 0 : -1}
                onClick={() => onChange(tab.key)}
                className={cn(
                  "group relative flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-t-lg px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                  active
                    ? "text-primary font-semibold"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/40",
                )}
              >
                {tab.icon && (
                  <tab.icon
                    className={cn(
                      "h-4 w-4 shrink-0 transition-colors",
                      active ? "text-primary" : "text-muted-foreground group-hover:text-foreground",
                    )}
                    aria-hidden="true"
                  />
                )}
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <SubTabBarBadge badge={tab.badge} active={active} interactive />
                )}
                {active && (
                  <m.div
                    layoutId={`${panelIdPrefix}-underline`}
                    className="absolute -bottom-px inset-x-0 h-0.5 bg-primary rounded-xs"
                    transition={{ type: "spring", stiffness: 450, damping: 35 }}
                  />
                )}
              </button>
            );
          })}
        </div>
        {overflow.start ? (
          <SubTabBarScrollCue edge="start" onClick={() => scrollStrip("start")} />
        ) : null}
        {overflow.end ? <SubTabBarScrollCue edge="end" onClick={() => scrollStrip("end")} /> : null}
      </div>
      {children}
    </div>
  );
}

export function SubTabBarPillVariant<K extends string>({
  tabs,
  value,
  onChange,
  className,
}: SubTabBarVariantProps<K>): React.JSX.Element {
  const dragScrollRef = useDragScroll<HTMLDivElement>();
  return (
    <div className={cn("space-y-2", className)}>
      <div role="tablist" aria-orientation="vertical" className="space-y-1 lg:hidden">
        {tabs.map((tab) => {
          const active = value === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(tab.key)}
              className={cn(
                "flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-start text-xs font-semibold transition-colors cursor-pointer",
                active
                  ? "border-primary/20 bg-card text-primary shadow-xs font-bold"
                  : "border-border/60 bg-muted/20 text-muted-foreground hover:text-foreground",
              )}
            >
              <span className="flex min-w-0 items-center gap-1.5">
                {tab.icon && <tab.icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                <span className="truncate">{tab.label}</span>
              </span>
              {tab.badge !== undefined && <SubTabBarBadge badge={tab.badge} active={active} />}
            </button>
          );
        })}
      </div>
      <div
        ref={dragScrollRef}
        role="tablist"
        aria-orientation="horizontal"
        className="hidden w-fit max-w-full items-center gap-1 overflow-x-auto overscroll-x-contain scroll-strip-x rounded-xl bg-muted/60 p-1 border border-border/40 backdrop-blur-xs lg:flex"
      >
        {tabs.map((t) => {
          const active = value === t.key;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(t.key)}
              className={cn(
                "relative flex min-h-11 min-w-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs sm:text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 cursor-pointer",
                active
                  ? "bg-card text-foreground font-semibold shadow-xs border border-border/60"
                  : "text-muted-foreground hover:text-foreground hover:bg-card/40",
              )}
            >
              {t.icon && (
                <t.icon
                  className={cn(
                    "h-3.5 w-3.5 transition-colors",
                    active ? "text-primary" : "text-muted-foreground",
                  )}
                  aria-hidden="true"
                />
              )}
              <span>{t.label}</span>
              {t.badge !== undefined && <SubTabBarBadge badge={t.badge} active={active} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
