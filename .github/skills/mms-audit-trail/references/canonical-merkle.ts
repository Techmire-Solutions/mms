/**
 * Audit implementation pointers — no standalone cryptographic recipe.
 *
 * Use packages/contracts/src/audit/auditTypes.ts for
 * formatAuditEventHashInput; canonicalizeJson lives in
 * packages/contracts/src/core/rfc8785CanonicalJson.ts. Verify behavior with
 * packages/contracts/src/audit/auditTypes.test.ts.
 * The writer is packages/be-core/src/audit/auditTrailService.ts.
 * Verification and checkpoint construction are in
 * packages/modules/audit/src/backend/services/auditVerificationService.ts.
 *
 * Advisory: preserve deployed framing, ordering, shard identity and algorithm
 * version. A new serializer or Merkle algorithm requires compatibility evidence
 * and a migration plan; do not paste an illustrative hash-concatenation recipe.
 * RFC 8785 conformance requires validating supported inputs and canonicalization
 * edge cases; sorted object keys alone do not establish conformance.
 */
