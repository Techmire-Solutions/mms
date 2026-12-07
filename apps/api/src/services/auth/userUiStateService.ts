import type { UserUiState, PatchUserUiStateBody } from "@mms/contracts";
import { loadUserUiState, saveUserUiState } from "../../db/ports/userUiStatePort.js";

/**
 * Per-user UI state. Storage access goes through `db/ports/userUiStatePort.ts`
 * (`mms-structure-naming.mdc` §1: services do not import Drizzle or repositories).
 */

export async function getUserUiState(subdomain: string, userId: string): Promise<UserUiState> {
  const state = await loadUserUiState(subdomain, userId);
  return state === null ? {} : (state as UserUiState);
}

export async function patchUserUiState(
  subdomain: string,
  userId: string,
  patch: PatchUserUiStateBody,
): Promise<UserUiState> {
  const currentState = await getUserUiState(subdomain, userId);

  const newState = {
    ...currentState,
    ...patch.state,
  };

  try {
    const updated = await saveUserUiState(subdomain, userId, newState as Record<string, unknown>);
    return (updated ?? newState) as UserUiState;
  } catch (err: unknown) {
    const pgError = err as { code?: string };
    // 23503: foreign_key_violation (e.g. user replaced by backup restore)
    if (pgError?.code === "23503") {
      return newState as UserUiState;
    }
    throw err;
  }
}
