# MMS Encrypted Backup & Restore Specification

This document details the cryptographic envelope format, KDF key derivation, safety pre-wipe validation protocol, and restore rollback procedures.

---

## 1. Cryptographic Envelope Specification

Backup archives in MMS are encrypted client-side using industry-standard authenticated encryption:

- **Cipher:** AES-256-GCM (Galois/Counter Mode with 128-bit authentication tag).
- **Key Derivation Function (KDF):** PBKDF2 with SHA-256 (minimum 100,000 iterations).
- **Core Library:** `packages/contracts/src/backup/backupCrypto.ts` (`ENCRYPTED_BACKUP_FORMAT_ID = "mms-encrypted-workspace-backup"`)

### Envelope Structure
```json
{
  "format": "mms-encrypted-workspace-backup",
  "version": 1,
  "subdomain": "ws-demo",
  "tenantLabel": "Al-Noor Madrasa",
  "adminEmail": "admin@example.com",
  "kdf": "PBKDF2",
  "hash": "SHA-256",
  "cipher": "AES-GCM",
  "iterations": 100000,
  "salt": "<hex-encoded-salt>",
  "iv": "<hex-encoded-iv>",
  "ciphertext": "<base64-encoded-ciphertext-and-tag>"
}
```

---

## 2. Safety Pre-Wipe Validation Protocol

Before any database wipe or restore sequence begins:

1. **Safety Backup:** `createSafetyBackup` downloads a fresh encrypted snapshot to the operator's browser before the wipe (`useBackupRestoreImportActions.ts` → `useBackupRestoreExport.ts`). No server-side `safety_backup_*.enc` is persisted.
2. **Envelope Parse & Subdomain Check:** `processBackupImportFile.ts` parses the envelope and rejects a subdomain that does not match the active workspace before decryption.
3. **Decryption Probe:** `useBackupRestoreDecryptActions.ts` test-decrypts with the supplied passphrase, so a GCM tag mismatch fails before any table is modified.
4. **Restore Mutex Lock:** `packages/be-core/src/db-sync/restoreLock.ts` acquires an exclusive tenant lock; `apps/api/src/services/dbSyncRestoreService.ts` performs the wipe only for the validated payload.

---

## 3. Transactional Restore & Rollback

- **Single Transaction:** Restore executes inside `withTenant` within a top-level `runInTransaction`.
- **Topological Ingestion:** Records are inserted topologically (workspaces → users → contacts → faculty/students → sessions → enrollments).
- **Timeout Rollback:** If the restore process exceeds `PG_STATEMENT_TIMEOUT_MS` or connection drops, the transaction aborts automatically, leaving the prior workspace state completely untouched.

---

## 4. Verification

```bash
# Test backup crypto and envelope serialization
pnpm --filter @mms/contracts test src/backup/backupCrypto.test.ts

# Test backend restore service
pnpm --filter mms-api test src/__tests__/backupAssetService.test.ts
```
