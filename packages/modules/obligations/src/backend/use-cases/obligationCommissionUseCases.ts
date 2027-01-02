/**
 * @file obligationCommissionUseCases.ts
 * @description Contact-wise commission: the Setup rates (list / upsert / remove) and the
 * server-side snapshot applied to a receipt before it is saved and posted.
 */
import {
  findObligationContactCommission,
  type ObligationCollection,
  type ObligationContactCommission,
} from "@mms/contracts";
import { getRequestTenant, getRequestUserId } from "@mms/be-core/http";
import { recordModernAuditEvent } from "@mms/be-core/audit";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
  isForeignKeyViolation,
  isUniqueViolation,
} from "@mms/be-core/http/errors";
import { withTenant } from "@mms/db/context";
import type { ObligationsRepository } from "../repository/obligationsRepository.js";

const COMMISSION_TABLE = "obligation_contact_commissions";

type CommissionSnapshot = Pick<
  ObligationCollection,
  "commission_applied" | "commission_percentage" | "commission_account_id"
>;

const NO_COMMISSION: CommissionSnapshot = {
  commission_applied: false,
  commission_percentage: null,
  commission_account_id: null,
};

/**
 * Resolves the commission snapshot for one receipt about to be written.
 *
 * The client only decides **whether** commission applies; the rate and account always come from
 * the server. An edit that keeps the same reference contact and keeps commission applied retains
 * the snapshot it was posted with, so changing a contact's rate in Setup never re-splits (and
 * reposts) receipts that were already on the books.
 */
export function resolveCommissionSnapshot(
  record: Pick<ObligationCollection, "commission_applied" | "reference_id">,
  previous: ObligationCollection | null,
  commissions: readonly ObligationContactCommission[],
): CommissionSnapshot | null {
  // A payload that says nothing about commission (legacy client, CSV import) keeps what the
  // stored row already has unless the reference contact changed, in which case the old contact's
  // snapshot must not leak onto the new contact's receipt.
  if (record.commission_applied === undefined) {
    if (!previous?.commission_applied) return null;
    if ((previous.reference_id ?? "").trim() !== (record.reference_id ?? "").trim()) {
      return NO_COMMISSION;
    }
    return {
      commission_applied: true,
      commission_percentage: previous.commission_percentage ?? null,
      commission_account_id: previous.commission_account_id ?? null,
    };
  }
  if (record.commission_applied !== true) return NO_COMMISSION;
  const referenceId = (record.reference_id ?? "").trim();
  if (
    previous?.commission_applied &&
    (previous.reference_id ?? "").trim() === referenceId &&
    previous.commission_percentage != null &&
    previous.commission_account_id
  ) {
    return {
      commission_applied: true,
      commission_percentage: previous.commission_percentage,
      commission_account_id: previous.commission_account_id,
    };
  }
  const configured = findObligationContactCommission(commissions, referenceId);
  if (!configured) {
    throw new ValidationError(
      "Commission cannot be applied: the reference contact has no commission rate configured",
      "obligation_commission_not_configured",
    );
  }
  return {
    commission_applied: true,
    commission_percentage: configured.percentage,
    commission_account_id: configured.account_id,
  };
}

/** Applies {@link resolveCommissionSnapshot} to a batch, loading the rates once. */
export async function applyCommissionSnapshots<T extends ObligationCollection>(
  repo: ObligationsRepository,
  tenant: string,
  records: readonly T[],
  previousById: ReadonlyMap<string, ObligationCollection>,
): Promise<T[]> {
  const needsRates = records.some((record) => record.commission_applied === true);
  const commissions =
    needsRates && repo.listContactCommissions ? await repo.listContactCommissions(tenant) : [];
  return records.map((record) => {
    const snapshot = resolveCommissionSnapshot(
      record,
      previousById.get(record.id) ?? null,
      commissions,
    );
    return snapshot ? { ...record, ...snapshot } : record;
  });
}

function mapCommissionWriteError(error: unknown): never {
  if (isUniqueViolation(error)) {
    throw new ConflictError(
      "This contact already has a commission rate — edit the existing one instead",
      "obligation_commission_duplicate_contact",
    );
  }
  if (isForeignKeyViolation(error)) {
    throw new ValidationError(
      "The contact or ledger account for this commission no longer exists",
      "obligation_commission_reference_invalid",
    );
  }
  throw error;
}

/** Resolves a partial update against the stored row so the commission snapshot stays consistent. */
export async function applyCommissionSnapshotToPatch<T extends Partial<ObligationCollection>>(
  repo: ObligationsRepository,
  tenant: string,
  previous: ObligationCollection | null,
  patch: T,
): Promise<T> {
  if (!previous) return patch;
  const [merged] = await applyCommissionSnapshots(
    repo,
    tenant,
    [{ ...previous, ...patch }],
    new Map([[previous.id, previous]]),
  );
  return {
    ...patch,
    commission_applied: merged.commission_applied,
    commission_percentage: merged.commission_percentage,
    commission_account_id: merged.commission_account_id,
  };
}

export function createObligationCommissionUseCases(repo: ObligationsRepository) {
  const requireTenant = (): string => {
    const tenant = getRequestTenant();
    if (!tenant) throw new ValidationError("Workspace context is required");
    return tenant;
  };

  return {
    loadContactCommissions: async (): Promise<ObligationContactCommission[]> => {
      const tenant = getRequestTenant();
      if (!tenant || !repo.listContactCommissions) return [];
      return repo.listContactCommissions(tenant);
    },

    /** Upserts rates by id (never wipes rows missing from the payload) and audits each change. */
    saveContactCommissions: async (
      records: ObligationContactCommission[],
    ): Promise<ObligationContactCommission[]> => {
      const tenant = requireTenant();
      if (!repo.listContactCommissions || !repo.upsertContactCommissions) return [];
      const knownAccountIds = new Set(await repo.listLedgerAccountIds(tenant));
      const unknown = records.find((record) => !knownAccountIds.has(record.account_id.trim()));
      if (unknown) {
        throw new ValidationError(
          "Choose an active ledger account for the commission",
          "obligation_commission_account_invalid",
        );
      }
      return withTenant(tenant, async () => {
        const before = new Map(
          (await repo.listContactCommissions!(tenant)).map((row) => [row.id, row]),
        );
        try {
          await repo.upsertContactCommissions!(tenant, records);
        } catch (error: unknown) {
          mapCommissionWriteError(error);
        }
        for (const record of records) {
          const previous = before.get(record.id) ?? null;
          await recordModernAuditEvent({
            workspaceSubdomain: tenant,
            tableName: COMMISSION_TABLE,
            recordId: record.id,
            actionType: previous ? "UPDATE" : "CREATE",
            realUserId: getRequestUserId(),
            oldState: previous,
            newState: record,
          });
        }
        return repo.listContactCommissions!(tenant);
      });
    },

    deleteContactCommission: async (id: string): Promise<void> => {
      const tenant = requireTenant();
      if (!repo.listContactCommissions || !repo.deleteContactCommission) {
        throw new NotFoundError("Commission rate not found");
      }
      await withTenant(tenant, async () => {
        const existing = (await repo.listContactCommissions!(tenant)).find((row) => row.id === id);
        const deleted = await repo.deleteContactCommission!(tenant, id);
        if (!deleted || !existing) throw new NotFoundError("Commission rate not found");
        await recordModernAuditEvent({
          workspaceSubdomain: tenant,
          tableName: COMMISSION_TABLE,
          recordId: id,
          actionType: "DELETE",
          realUserId: getRequestUserId(),
          oldState: existing,
          newState: null,
        });
      });
    },
  };
}
