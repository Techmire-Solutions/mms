import { useEffect, useRef, type Dispatch, type SetStateAction } from "react";
import type { Contact, ValidationError } from "@mms/contracts";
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

  // Latest builder closure, refreshed after every commit. The reset effects below
  // depend only on their true triggers (modal open / contact identity / lookups
  // settle); the ref keeps them reading current option values without re-firing on
  // every parent render — which would clobber in-progress edits.
  const buildDraftRef = useRef(buildDraft);
  useEffect(() => {
    buildDraftRef.current = buildDraft;
  });

  // Reset only when the modal opens or the contact identity changes. `contact` is
  // intentionally not a dep: its object identity changes on every server sync and
  // a reset then would lose in-progress edits.
  const loadedHeavyCountRef = useRef(0);
  useEffect(() => {
    if (!open) return;
    loadedHeavyCountRef.current = countLoadedHeavyCollections(contact);
    const nextDraft = buildDraftRef.current();
    setContactDraft(nextDraft);
    setBaselineSnapshot(contactDraftSnapshot(nextDraft));
    setValidationErrors([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, contact?.id, setContactDraft, setBaselineSnapshot, setValidationErrors]);

  // Directory rows come from the lean summary projection (education/experience/
  // skills/bankDetails/attachments/activities omitted as `[]`). When `useContactById`
  // finishes hydrating the full record for the open edit session and the user has
  // not dirtied the form yet, rebuild the draft + baseline so saving never wipes
  // unhydrated child collections with `[]`.
  const currentHeavyCount = countLoadedHeavyCollections(contact);
  useEffect(() => {
    if (!open || !contact?.id || isDirty) return;
    if (currentHeavyCount <= loadedHeavyCountRef.current) return;
    loadedHeavyCountRef.current = currentHeavyCount;
    const nextDraft = buildDraftRef.current();
    setContactDraft(nextDraft);
    setBaselineSnapshot(contactDraftSnapshot(nextDraft));
    setValidationErrors([]);
  }, [
    open,
    contact?.id,
    currentHeavyCount,
    isDirty,
    setContactDraft,
    setBaselineSnapshot,
    setValidationErrors,
  ]);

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
