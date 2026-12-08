import { useCallback, useState } from "react";
import { fetchUserRowVersion } from "./useUsersMutations";

export interface EditUserConcurrency {
  /** A 409 was returned: the stale-write alert is showing. */
  conflictOpen: boolean;
  /** Row version to send, resolved on demand and cached for retries. */
  resolveVersion: () => Promise<string | undefined>;
  /** Called by the 409 branch. */
  markConflict: () => void;
  /** Re-reads the version so the operator can retry without losing the draft. */
  reload: () => Promise<void>;
}

/**
 * Optimistic-concurrency state for the Users edit modal.
 *
 * Kept out of the component so the 409 path is one testable unit: a failed
 * version lookup must never be reported as a failed save, and a reload must keep
 * the draft while refreshing only the row version.
 */
export function useEditUserConcurrency(params: {
  userId: string;
  initialVersion?: string;
  onReloadUser?: (id: string) => void;
}): EditUserConcurrency {
  const { userId, initialVersion, onReloadUser } = params;
  const [rowVersion, setRowVersion] = useState<string | undefined>(initialVersion);
  const [conflictOpen, setConflictOpen] = useState(false);

  const resolveVersion = useCallback(async (): Promise<string | undefined> => {
    if (rowVersion) return rowVersion;
    try {
      const fresh = await fetchUserRowVersion(userId);
      if (fresh) setRowVersion(fresh);
      return fresh;
    } catch {
      // Auxiliary read: its failure must not surface as a failed save.
      return undefined;
    }
  }, [rowVersion, userId]);

  const markConflict = useCallback(() => setConflictOpen(true), []);

  const reload = useCallback(async (): Promise<void> => {
    onReloadUser?.(userId);
    try {
      const fresh = await fetchUserRowVersion(userId);
      if (fresh) setRowVersion(fresh);
    } catch {
      // Keep the previous version: the operator can still retry.
    }
    setConflictOpen(false);
  }, [onReloadUser, userId]);

  return { conflictOpen, resolveVersion, markConflict, reload };
}
