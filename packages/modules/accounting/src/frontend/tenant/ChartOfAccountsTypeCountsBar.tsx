import React from "react";
import { type AppTranslationKey } from "@mms/contracts";
import { Badge } from "@mms/ui";
import { ACCOUNT_TYPES, ACCOUNT_TYPE_META, type Account } from "./index";
import type { TranslationFunction } from "@mms/fe-core/i18n";

export interface ChartOfAccountsTypeCountsBarProps {
  accounts: Account[];
  t: TranslationFunction;
}

export function ChartOfAccountsTypeCountsBar({
  accounts,
  t,
}: ChartOfAccountsTypeCountsBarProps): React.JSX.Element {
  return (
    <div className="flex flex-wrap gap-2" aria-label={t("accounting.coa.countsAria")}>
      {ACCOUNT_TYPES.map((type) => {
        const count = accounts.filter(
          (account) => account.type === type && account.isActive !== false,
        ).length;
        if (count === 0) return null;
        const meta = ACCOUNT_TYPE_META[type];
        const MetaIcon = meta.icon;
        return (
          <Badge
            key={type}
            pill
            variant="outline"
            className={`px-2.5 py-1 font-bold ${meta?.color}`}
          >
            <MetaIcon className="w-3.5 h-3.5" aria-hidden />{" "}
            {t(`accounting.type.${type}` as AppTranslationKey)}: {count}
          </Badge>
        );
      })}
    </div>
  );
}
