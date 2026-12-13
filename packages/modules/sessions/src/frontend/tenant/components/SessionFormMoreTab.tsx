import type React from "react";
import type { SessionFormDraft } from "../lib/sessionFormShared";
import { SessionCompletionCriteriaSection } from "./SessionCompletionCriteriaSection";
import { SessionFinancialSection, SessionOptionalDetailsSection } from "./SessionFormSections";
import { SessionScheduleSection } from "./SessionScheduleSection";

export interface SessionFormMoreTabProps {
  sessionDraft: SessionFormDraft;
  errors: Record<string, string>;
  canCreateCatalog: boolean;
  /** Started session without override rights: server-locked fields are disabled. */
  lockStructure: boolean;
  /** Terminal session without override rights: free-text edits are refused too. */
  readOnly: boolean;
  defaultCurrency: string;
  currencyOptions: string[];
  onDraftChange: (patch: Partial<SessionFormDraft>) => void;
}

/**
 * Optional half of the Session form. Nothing here is required to create a session;
 * defaults (no program, no fee, madrasa teaching days, no completion rules) apply.
 */
export function SessionFormMoreTab({
  sessionDraft,
  errors,
  canCreateCatalog,
  lockStructure,
  readOnly,
  defaultCurrency,
  currencyOptions,
  onDraftChange,
}: SessionFormMoreTabProps): React.JSX.Element {
  return (
    <div className="space-y-4 text-start">
      <SessionOptionalDetailsSection
        sessionDraft={sessionDraft}
        errors={errors}
        canCreateCatalog={canCreateCatalog}
        disabled={lockStructure}
        descriptionDisabled={readOnly && lockStructure}
        onDraftChange={onDraftChange}
      />
      <SessionFinancialSection
        sessionDraft={sessionDraft}
        errors={errors}
        currencyOptions={currencyOptions}
        defaultCurrency={defaultCurrency}
        disabled={lockStructure}
        onDraftChange={onDraftChange}
      />
      <SessionScheduleSection
        sessionDraft={sessionDraft}
        disabled={lockStructure}
        onDraftChange={onDraftChange}
      />
      <SessionCompletionCriteriaSection
        sessionDraft={sessionDraft}
        errors={errors}
        disabled={lockStructure}
        onDraftChange={onDraftChange}
      />
    </div>
  );
}
