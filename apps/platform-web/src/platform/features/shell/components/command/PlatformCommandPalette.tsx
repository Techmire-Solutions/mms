import React, { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "@mms/fe-core/i18n";
import { CommandPaletteShell } from "@/components/app/CommandPaletteShell";
import { CommandResultsList, groupCommandResults } from "@mms/ui/app/CommandResultsList";
import type { PlatformCommandItem } from "@/platform/features/shell/lib/platformCommandItems";
import { useOmniCommandRegistry } from "@/platform/features/shell/components/command/useOmniCommandRegistry";

export interface PlatformCommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onOpenAi?: () => void;
}

/**
 * Platform command palette — thin adapter over shared CommandPaletteShell
 * and the shared CommandResultsList.
 */
export function PlatformCommandPalette({
  open,
  onClose,
  onOpenAi,
}: PlatformCommandPaletteProps): React.JSX.Element | null {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { filterItems, recordRecent } = useOmniCommandRegistry({ enabled: open });

  const handleSelect = useCallback(
    (item: PlatformCommandItem) => {
      onClose();
      if (item.id === "ai-copilot") {
        onOpenAi?.();
        return;
      }
      if (
        item.customSubtitle &&
        (item.category === "platform.manageMadrasas" ||
          item.category === "platform.commandCategory.recent")
      ) {
        recordRecent({
          subdomain: item.customSubtitle,
          madrasaName: item.customLabel ?? item.customSubtitle,
        });
      }
      if (item.perform) {
        void item.perform();
      } else {
        navigate(item.path);
      }
    },
    [navigate, onClose, onOpenAi, recordRecent],
  );

  return (
    <CommandPaletteShell
      open={open}
      onClose={onClose}
      filterItems={filterItems}
      onSelect={handleSelect}
      ariaLabel={t("platform.openSearchAria")}
      searchPlaceholder={t("platform.searchConsolePlaceholder")}
      getScreenReaderAnnouncement={(query, items) =>
        items.length === 0
          ? t("platform.noMatchingConsolePages", { query })
          : t("platform.searchResultsCount", { count: String(items.length) })
      }
      footerTitle={t("platform.consoleTitle")}
      dialogClassName="rounded-2xl text-start"
    >
      {({ query, filteredItems }) => (
        <CommandResultsList<PlatformCommandItem>
          listboxId="platform-command-listbox"
          sections={groupCommandResults(filteredItems, (item) => t(item.category))}
          getItemId={(item) => `platform-cmd-item-${item.id}`}
          onSelect={handleSelect}
          scrollClassName="max-h-80 p-2 pb-2 scroll-py-0"
          categoryHeaderClassName="[&_[cmdk-group-heading]]:px-3.5 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:font-black [&_[cmdk-group-heading]]:tracking-widest"
          rowClassName="rounded-xl px-3.5 py-2.5 font-semibold data-[selected=true]:font-bold active:scale-tap"
          emptyState={
            <div className="px-4 py-8 text-center text-sm font-semibold text-muted-foreground">
              {t("platform.noMatchingConsolePages", { query })}
            </div>
          }
          renderRow={(item) => {
            const Icon = item.icon;
            const translatedLabel = item.customLabel ?? (item.labelKey ? t(item.labelKey) : "");
            return (
              <>
                <Icon className="h-4.5 w-4.5 shrink-0 text-primary" aria-hidden="true" />
                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex items-center gap-2">
                    <span className="truncate">{translatedLabel}</span>
                    {item.badge && (
                      <span className="rounded-md border border-border/40 bg-muted px-1.5 py-0.5 text-3xs font-semibold uppercase tracking-wider text-muted-foreground rtl:tracking-normal">
                        {item.badge}
                      </span>
                    )}
                  </div>
                  {item.customSubtitle && (
                    <span className="truncate font-mono text-2xs text-muted-foreground">
                      {item.customSubtitle}
                    </span>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="hidden font-mono text-xs text-muted-foreground sm:inline">
                    {item.path}
                  </span>
                  {item.shortcut ? (
                    <kbd className="rounded border border-border/60 bg-muted px-1.5 py-0.5 font-mono text-3xs text-muted-foreground shadow-2xs">
                      {item.shortcut}
                    </kbd>
                  ) : null}
                </div>
              </>
            );
          }}
        />
      )}
    </CommandPaletteShell>
  );
}
