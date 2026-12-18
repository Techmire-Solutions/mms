import React, { useCallback, useState } from "react";
import { Landmark } from "lucide-react";
import type { AppTranslationKey, ObligationPaymentMode } from "@mms/contracts";
import { CheckboxField, ErrorState, SectionCard } from "@mms/ui";
import { ModuleSetupContent } from "@mms/ui/app/ModuleSetupContent";
import { ModuleSetupSaveFooter } from "@mms/fe-core/components/ModuleSetupSaveFooter";
import { ModulePanelSuspenseFallback } from "@mms/fe-core/components/ModulePanelSuspenseFallback";
import { useTranslation } from "@mms/fe-core/i18n";
import { notify } from "@mms/fe-core/notify";
import { useObligationDebitAccountsSetup } from "../../hooks/useObligationDebitAccountsSetup";

const MODE_LABEL_KEYS: Record<ObligationPaymentMode, AppTranslationKey> = {
  Cash: "obligations.debitAccounts.cashTitle",
  Online: "obligations.debitAccounts.bankTitle",
};

/**
 * Obligations → Setup → Debit Accounts: the Cash and Bank accounts a receipt may debit.
 * The receipt form lists only the accounts selected here for its payment mode.
 */
export function ObligationsDebitAccountsSection(): React.JSX.Element {
  const { t } = useTranslation();
  const setup = useObligationDebitAccountsSetup();
  const [saved, setSaved] = useState(false);
  const { toggle } = setup;

  const handleToggle = useCallback(
    (mode: ObligationPaymentMode, accountId: string, checked: boolean) => {
      toggle(mode, accountId, checked);
      setSaved(false);
    },
    [toggle],
  );

  const handleSave = async (): Promise<void> => {
    try {
      await setup.save();
      setSaved(true);
      notify.success(t("settings.savedBadge"));
    } catch (error: unknown) {
      notify.error(t("settings.serverSaveFailed"), {
        description: error instanceof Error ? error.message : String(error),
      });
    }
  };

  const renderMode = (mode: ObligationPaymentMode) => {
    const choices = setup.choices[mode];
    const selected = setup.draft[mode];
    const title = t(MODE_LABEL_KEYS[mode]);
    return (
      <fieldset key={mode} className="m-0 min-w-0 space-y-2 border-0 p-0">
        <legend className="text-sm font-semibold text-foreground">{title}</legend>
        <p className="m-0 text-xs text-muted-foreground">
          {selected.length === 0
            ? t("obligations.debitAccounts.allowAllHint")
            : t("common.selectedCount", { count: selected.length })}
        </p>
        {choices.length === 0 ? (
          <p className="m-0 text-sm text-muted-foreground">
            {t("obligations.debitAccounts.noAccounts")}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
            {choices.map((choice) => (
              <CheckboxField
                key={choice.id}
                id={`obligation-debit-${mode}-${choice.id}`}
                name={`eligibleDebitAccountIds.${mode}`}
                checked={selected.includes(choice.id)}
                onCheckedChange={(checked) => handleToggle(mode, choice.id, checked)}
                label={choice.label}
              />
            ))}
          </div>
        )}
      </fieldset>
    );
  };

  return (
    <ModuleSetupContent>
      <SectionCard
        accentColor="primary"
        icon={Landmark}
        title={t("obligations.debitAccounts.title")}
        subtitle={t("obligations.debitAccounts.description")}
      >
        {setup.isError ? (
          <ErrorState
            title={t("obligations.debitAccounts.loadFailed")}
            description={t("obligations.loadFailedHint")}
            onRetry={setup.refetch}
          />
        ) : setup.isLoading ? (
          <ModulePanelSuspenseFallback />
        ) : (
          <div className="space-y-6">
            {renderMode("Cash")}
            {renderMode("Online")}
            <ModuleSetupSaveFooter
              dirty={setup.isDirty}
              saving={setup.saving}
              saved={saved}
              saveLabel={t("common.save")}
              savedLabel={t("settings.savedBadge")}
              onSave={handleSave}
              footerClassName="mt-4 pt-3"
            />
          </div>
        )}
      </SectionCard>
    </ModuleSetupContent>
  );
}

export default ObligationsDebitAccountsSection;
