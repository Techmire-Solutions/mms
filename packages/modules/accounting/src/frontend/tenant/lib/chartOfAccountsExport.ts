import { runGridCsvExportJob } from "@mms/fe-core/backgroundJobs";
import type { TranslationFunction } from "@mms/fe-core/i18n";
import type { AppTranslationKey } from "@mms/contracts";
import { ACCOUNT_TYPE_META, type Account } from "../index";

/**
 * Chart-of-accounts CSV export owned by the accounting PageHeader (single IO owner).
 * Previously a per-table button; the table header must never carry IO.
 */
export function exportChartOfAccountsCsv(
  accounts: readonly Account[],
  t: TranslationFunction,
): void {
  runGridCsvExportJob({
    moduleId: "accounting",
    label: t("accounting.coa.exportLabel"),
    filename: "chart_of_accounts.csv",
    columns: [
      { header: t("accounting.columns.account.code"), key: "code" },
      { header: t("accounting.columns.account.name"), key: "name" },
      { header: t("accounting.columns.account.type"), key: "type" },
      { header: t("accounting.columns.account.subtype"), key: "subtype" },
      { header: t("accounting.columns.account.normalBalance"), key: "normalBalance" },
      { header: t("accounting.columns.account.description"), key: "description" },
      { header: t("accounting.columns.account.active"), key: "active" },
    ],
    rows: accounts.map((account) => ({
      code: account.code,
      name: account.name,
      type: t(`accounting.type.${account.type}` as AppTranslationKey),
      subtype: account.subtype || "",
      normalBalance:
        ACCOUNT_TYPE_META[account.type]?.normalBalance === "debit"
          ? t("accounting.ledger.dr")
          : t("accounting.ledger.cr"),
      description: account.description || "",
      active: account.isActive !== false ? t("common.yes") : t("common.no"),
    })),
  });
}
