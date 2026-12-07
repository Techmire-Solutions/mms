import React from "react";
import { Download, Plus, Upload } from "lucide-react";
import { Button } from "@mms/ui";
import { Badge } from "@mms/ui";
import { useTranslation } from "@mms/fe-core/i18n";
import type { FiscalYear } from "./index";

interface AccountingPageHeaderActionsProps {
  canWrite: boolean;
  canExport?: boolean;
  showDeleted: boolean;
  isExporting?: boolean;
  activeFiscalYear?: FiscalYear;
  /** Accounting Work sub-tab id; the chart of accounts owns its own primary action. */
  activeSubTab?: string;
  onAddAccount?: () => void;
  onExportAccounts?: () => void;
  onCreateJournal: () => void;
  onImport?: () => void;
  onExport?: () => void;
}

export function AccountingPageHeaderActions({
  canWrite,
  canExport = true,
  showDeleted,
  isExporting = false,
  activeFiscalYear,
  activeSubTab,
  onAddAccount,
  onExportAccounts,
  onCreateJournal,
  onImport,
  onExport,
}: AccountingPageHeaderActionsProps): React.JSX.Element {
  const { t } = useTranslation();
  const isChartOfAccounts = activeSubTab === "coa";

  return (
    <div className="flex flex-wrap items-center gap-2">
      {isChartOfAccounts ? (
        <>
          {!showDeleted && onExportAccounts ? (
            <Button variant="ghost" icon={Download} onClick={onExportAccounts}>
              {t("common.export")}
            </Button>
          ) : null}
          {canWrite && !showDeleted && onAddAccount ? (
            <Button variant="primary" icon={Plus} onClick={onAddAccount}>
              {t("accounting.coa.addAccount")}
            </Button>
          ) : null}
        </>
      ) : (
        <>
          {canExport && !showDeleted && onExport ? (
            <Button
              variant="ghost"
              icon={Download}
              onClick={onExport}
              loading={isExporting}
              disabled={isExporting}
            >
              {t("common.export")}
            </Button>
          ) : null}
          {canWrite && !showDeleted ? (
            <>
              {onImport ? (
                <Button variant="outline" icon={Upload} onClick={onImport}>
                  {t("common.import")}
                </Button>
              ) : null}
              <Button variant="primary" icon={Plus} onClick={onCreateJournal}>
                {t("accounting.journal.dashboard.newEntry")}
              </Button>
            </>
          ) : null}
        </>
      )}
      {activeFiscalYear && (
        <Badge pill tone="success" className="px-3 py-1 font-bold border-success/30">
          {t("page.accounting.activeBadge", { label: activeFiscalYear.label })}
        </Badge>
      )}
    </div>
  );
}
