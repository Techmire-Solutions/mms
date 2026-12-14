import { useEffect, useRef, type Dispatch, type SetStateAction } from "react";
import type { Contact, ValidationError } from "@mms/contracts";
import { useIdentityReset } from "@mms/fe-core/forms/useIdentityReset";
import { buildInitialContactDraft, contactDraftSnapshot } from "./contactFormDraftUtils.js";
import type { useContactFormDraftOptions } from "./useContactFormDraftOptions.js";

export interface UseContactDraftResetParams {
  open: boolean;
  contact?: Contact;
  initialDraft?: Partial<Contact>;
  defaultCity: string;
  defaultProvince: string;
  defaultCountry: string;
  optionDefaults: ReturnType<typeof useContactFormDraftOptions>["optionDefaults"];
  socialPlatforms: string[];
  relationshipOptions: string[];
  lookupsLoading: boolean;
  isDirty: boolean;
  setContactDraft: Dispatch<SetStateAction<Partial<Contact>>>;
  setBaselineSnapshot: Dispatch<SetStateAction<string>>;
  setValidationErrors: (next: ValidationError[]) => void;
  clearFormError: () => void;
}

function countLoadedHeavyCollections(contact?: Contact): number {
  if (!contact) return 0;
  let count = 0;
  if ((contact.education?.length ?? 0) > 0) count += 1;
  if ((contact.experience?.length ?? 0) > 0) count += 1;
  if ((contact.skills?.length ?? 0) > 0) count += 1;
  if ((contact.bankDetails?.length ?? 0) > 0) count += 1;
  if ((contact.attachments?.length ?? 0) > 0) count += 1;
  if ((contact.activities?.length ?? 0) > 0) count += 1;
  return count;
}

export function useContactDraftReset({
  open,
  contact,
  initialDraft,
  defaultCity,
  defaultProvince,
  defaultCountry,
  optionDefaults,
  socialPlatforms,
  relationshipOptions,
  lookupsLoading,
  isDirty,
  setContactDraft,
  setBaselineSnapshot,
  setValidationErrors,
  clearFormError,
}: UseContactDraftResetParams): void {
  const buildDraft = () =>
    buildInitialContactDraft({
      contact,
      initialDraft,
      defaultCity,
      defaultProvince,
      defaultCountry,
      optionDefaults,
      socialPlatforms,
      relationshipOptions,
    });

  // Latest builder closure for the lookups effect below, which must read current
  // option values without re-firing (and clobbering edits) on every parent render.
  const buildDraftRef = useRef(buildDraft);
  useEffect(() => {
    buildDraftRef.current = buildDraft;
  });

  const loadedHeavyCountRef = useRef(0);

  // Reset during render when the modal opens or the record identity changes, so
  // the first paint after opening (or switching records) never shows the previous
  // draft. `contact` is intentionally not part of the identity: its object
  // identity changes on every server sync and a reset then would lose edits.
  useIdentityReset(`${open}:${contact?.id ?? "new"}`, () => {
    clearFormError();
    if (!open) return;
    loadedHeavyCountRef.current = countLoadedHeavyCollections(contact);
    const nextDraft = buildDraft();
    setContactDraft(nextDraft);
    setBaselineSnapshot(contactDraftSnapshot(nextDraft));
    setValidationErrors([]);
  });

  // Directory rows come from the lean summary projection (education/experience/
  // skills/bankDetails/attachments/activities omitted as `[]`). When useContactById
  // hydrates the full record for the open edit session, rebuild the draft +
  // baseline during render (not in an effect) so the first hydrated paint already
  // carries the full collections and saving can never send `[]` over stored rows.
  // The edit body is gated on hydration, so `isDirty` is false here.
  const currentHeavyCount = countLoadedHeavyCollections(contact);
  if (open && contact?.id && !isDirty && currentHeavyCount > loadedHeavyCountRef.current) {
    loadedHeavyCountRef.current = currentHeavyCount;
    const nextDraft = buildDraft();
    setContactDraft(nextDraft);
    setBaselineSnapshot(contactDraftSnapshot(nextDraft));
    setValidationErrors([]);
  }

  // If the form opened before lookups resolved, the draft was built with empty
  // option defaults. Rebuild it once lookups finish loading — but only if the
  // user hasn't started editing, so we never clobber in-progress changes.
  const prevLookupsLoading = useRef(lookupsLoading);
  useEffect(() => {
    if (!open) return;
    const justFinishedLoading = prevLookupsLoading.current && !lookupsLoading;
    prevLookupsLoading.current = lookupsLoading;
    if (!justFinishedLoading || isDirty) return;
    const nextDraft = buildDraftRef.current();
    setContactDraft(nextDraft);
    setBaselineSnapshot(contactDraftSnapshot(nextDraft));
    setValidationErrors([]);
  }, [open, lookupsLoading, isDirty, setContactDraft, setBaselineSnapshot, setValidationErrors]);
}
