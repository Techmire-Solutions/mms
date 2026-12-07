import crypto, { createCipheriv } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  decryptSubjectAuditStateWithKey,
  parseEncryptedSubjectState,
} from "./subjectKeyService.js";

const ALGORITHM = "aes-256-gcm";
const PREFIX = "enc:subject:";

function encryptForTest(subjectId: string, plaintext: string, key: Buffer): string {
  const iv = crypto.randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return `${PREFIX}${encodeURIComponent(subjectId)}:${iv.toString("hex")}:${cipher
    .getAuthTag()
    .toString("hex")}:${ciphertext.toString("hex")}`;
}

describe("subject audit state helpers", () => {
  it("parses the encoded subject id without touching the database", () => {
    expect(parseEncryptedSubjectState(`${PREFIX}user%201:aa:bb:cc`)).toEqual({
      subjectId: "user 1",
    });
    expect(parseEncryptedSubjectState("plain-json")).toBeNull();
    expect(parseEncryptedSubjectState(null)).toBeNull();
  });

  it("passes plaintext through and marks ciphertext without a key as shredded", () => {
    expect(decryptSubjectAuditStateWithKey("plain-json", null)).toBe("plain-json");
    expect(decryptSubjectAuditStateWithKey(`${PREFIX}u:aa:bb:cc`, null)).toBe("[DATA_SHREDDED]");
  });

  it("decrypts with a pre-loaded envelope key", () => {
    const key = crypto.randomBytes(32);
    const stored = encryptForTest("subject-1", '{"name":"Ayesha"}', key);
    expect(decryptSubjectAuditStateWithKey(stored, key)).toBe('{"name":"Ayesha"}');
  });
});
