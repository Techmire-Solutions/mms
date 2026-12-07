import { AsyncLocalStorage } from "node:async_hooks";

/** Access mode of the transaction currently executing on this async context. */
const readOnlyTxStorage = new AsyncLocalStorage<boolean>();

/** True when the active database transaction was opened with read-only access mode. */
export function isReadOnlyTransaction(): boolean {
  return readOnlyTxStorage.getStore() === true;
}

/** Resolves a nested access mode against the outer one (writes inside read-only throw). */
export function resolveReadOnlyScope(requested: boolean | undefined): boolean {
  const isOuter = isReadOnlyTransaction();
  if (isOuter && requested === false) {
    throw new Error(
      "[withTenant] cannot execute write transaction inside an active read-only transaction.",
    );
  }
  return requested !== undefined ? requested : isOuter;
}

export interface ActiveTenantScope {
  tenant: string;
  readOnly: boolean;
}

/** The RLS scope this process applied when it opened the active transaction. */
export const activeTenantScopeStorage = new AsyncLocalStorage<ActiveTenantScope>();

/**
 * True when a nested `withTenant` can reuse the active transaction as-is: same
 * tenant and access mode, and the caller did not request different timeouts.
 */
export function canReuseActiveTenantScope(
  active: ActiveTenantScope | undefined,
  tenant: string,
  readOnly: boolean,
  options: { statementTimeoutMs?: number; lockTimeoutMs?: number },
): boolean {
  return (
    active !== undefined &&
    active.tenant === tenant &&
    active.readOnly === readOnly &&
    options.statementTimeoutMs == null &&
    options.lockTimeoutMs == null
  );
}

export { readOnlyTxStorage };
