import type {
  ObligationType,
  Mujtahid,
  MujtahidRep,
  WakalaType,
  ObligationDistribution,
  ObligationCollection,
  ObligationsCommandMetricsSnapshot,
  ObligationsReportAggregates,
  ObligationsReportQuery,
  ObligationContactCommission,
} from "@mms/contracts";
import type { CatalogueDependents } from "../repository/obligationCatalogueDependentsRepository.js";

/**
 * Sole storage gateway for the obligations module (types, mujtahids, reps,
 * wakala types, distributions, collections).
 *
 * Mirrors the `contacts`/`sessions`/`enrollments`/`finance`/`attendance`/`hasanat`/
 * `questionBank`/`examinations` reference pattern: routes and use-cases depend on
 * this interface (never on Drizzle directly), and the Drizzle-backed adapter is
 * the only implementation. Tests can inject a fake repository at the seam.
 */
export interface ObligationsRepository {
  // Types
  listObligationTypesByWorkspace(tenant: string): Promise<ObligationType[]>;
  findObligationTypeById(tenant: string, id: string): Promise<ObligationType | null>;
  findObligationTypesByIds(tenant: string, ids: string[]): Promise<ObligationType[]>;
  saveObligationType(tenant: string, record: ObligationType): Promise<void>;
  bulkSaveObligationTypes(tenant: string, records: ObligationType[]): Promise<void>;
  replaceObligationTypesForWorkspace(tenant: string, records: ObligationType[]): Promise<void>;

  // Mujtahids
  listMujtahidsByWorkspace(tenant: string): Promise<Mujtahid[]>;
  findMujtahidById(tenant: string, id: string): Promise<Mujtahid | null>;
  findMujtahidsByIds(tenant: string, ids: string[]): Promise<Mujtahid[]>;
  saveMujtahid(tenant: string, record: Mujtahid): Promise<void>;
  bulkSaveMujtahids(tenant: string, records: Mujtahid[]): Promise<void>;
  replaceMujtahidsForWorkspace(tenant: string, records: Mujtahid[]): Promise<void>;

  // Mujtahid reps
  listMujtahidRepsByWorkspace(tenant: string): Promise<MujtahidRep[]>;
  findMujtahidRepById(tenant: string, id: string): Promise<MujtahidRep | null>;
  findMujtahidRepsByIds(tenant: string, ids: string[]): Promise<MujtahidRep[]>;
  saveMujtahidRep(tenant: string, record: MujtahidRep): Promise<void>;
  bulkSaveMujtahidReps(tenant: string, records: MujtahidRep[]): Promise<void>;
  replaceMujtahidRepsForWorkspace(tenant: string, records: MujtahidRep[]): Promise<void>;

  // Wakala types
  listWakalaTypesByWorkspace(tenant: string): Promise<WakalaType[]>;
  findWakalaTypeById(tenant: string, id: string): Promise<WakalaType | null>;
  findWakalaTypesByIds(tenant: string, ids: string[]): Promise<WakalaType[]>;
  saveWakalaType(tenant: string, record: WakalaType): Promise<void>;
  bulkSaveWakalaTypes(tenant: string, records: WakalaType[]): Promise<void>;
  replaceWakalaTypesForWorkspace(tenant: string, records: WakalaType[]): Promise<void>;

  /**
   * Replaces a wakala and its distribution rules in one transaction: the pair is one aggregate,
   * and saving them through two endpoints left a wakala with no rules in between.
   */
  replaceWakalaAggregateForWorkspace(
    tenant: string,
    wakalaTypes: WakalaType[],
    distributions: ObligationDistribution[],
  ): Promise<void>;

  /**
   * Counts the catalogue rows a delete of `kind`/`ids` would cascade to, so the use case can
   * refuse the write instead of silently destroying the split rules.
   */
  countCatalogueDependents(
    tenant: string,
    kind: "mujtahid" | "representative" | "wakala" | "obligationType",
    ids: string[],
  ): Promise<CatalogueDependents>;

  // Distributions
  listObligationDistributionsByWorkspace(tenant: string): Promise<ObligationDistribution[]>;
  /** Ids of the workspace's active ledger accounts, for validating distribution mappings. */
  listLedgerAccountIds(tenant: string): Promise<string[]>;
  /** Active ledger accounts with type/subtype metadata, for validating debit accounts. */
  listLedgerAccounts?: (
    tenant: string,
  ) => Promise<
    Array<{ id: string; code: string; name: string; type: string; subtype?: string | null }>
  >;
  findObligationDistributionById(
    tenant: string,
    id: string,
  ): Promise<ObligationDistribution | null>;
  findObligationDistributionsByIds(
    tenant: string,
    ids: string[],
  ): Promise<ObligationDistribution[]>;
  saveObligationDistribution(tenant: string, record: ObligationDistribution): Promise<void>;
  bulkSaveObligationDistributions(tenant: string, records: ObligationDistribution[]): Promise<void>;
  replaceObligationDistributionsForWorkspace(
    tenant: string,
    records: ObligationDistribution[],
  ): Promise<void>;

  // Collections
  listObligationCollectionsByWorkspace(
    tenant: string,
    options?: {
      limit?: number;
      offset?: number;
      deleted?: "active" | "deleted" | "all";
      includeDeleted?: boolean;
    },
  ): Promise<ObligationCollection[]>;
  findObligationCollectionById(tenant: string, id: string): Promise<ObligationCollection | null>;
  findObligationCollectionsByIds(
    tenant: string,
    ids: string[],
    options?: { deleted?: "active" | "deleted" | "all"; includeDeleted?: boolean },
  ): Promise<ObligationCollection[]>;
  saveObligationCollection(tenant: string, record: ObligationCollection): Promise<void>;
  bulkSaveObligationCollections(tenant: string, records: ObligationCollection[]): Promise<void>;
  replaceObligationCollectionsForWorkspace(
    tenant: string,
    records: ObligationCollection[],
  ): Promise<void>;
  bulkSoftDeleteObligationCollections?(
    tenant: string,
    ids: string[],
    deletedBy?: string,
    deletionReason?: string,
  ): Promise<{ succeeded: number; failed: number }>;
  bulkRestoreObligationCollections?(
    tenant: string,
    ids: string[],
    userId?: string,
  ): Promise<{ succeeded: number; failed: number }>;
  /**
   * Issues receipt numbers for the period `date` falls in, or `null` when automatic
   * receipt numbering is off. Server-authoritative: callers assign the returned numbers
   * to records with a blank `receipt_no` inside the save transaction.
   */
  allocateReceiptNumbers?(
    tenant: string,
    options?: { date?: string; count?: number; reserved?: ReadonlySet<string> },
  ): Promise<string[] | null>;

  // Aggregates
  aggregateObligationsCommandMetrics(
    tenant: string,
    periodDays?: number,
  ): Promise<ObligationsCommandMetricsSnapshot>;
  aggregateObligationsReport(
    tenant: string,
    query?: ObligationsReportQuery,
  ): Promise<ObligationsReportAggregates>;

  // Contact-wise commission rates (Setup → Commission)
  listContactCommissions?(tenant: string): Promise<ObligationContactCommission[]>;
  upsertContactCommissions?(
    tenant: string,
    records: readonly ObligationContactCommission[],
  ): Promise<void>;
  deleteContactCommission?(tenant: string, id: string): Promise<boolean>;

  // Preferences
  getPreferences?(tenant: string): Promise<Record<string, unknown> | null>;
  setPreferences?(tenant: string, preferences: Record<string, unknown>): Promise<void>;
}
