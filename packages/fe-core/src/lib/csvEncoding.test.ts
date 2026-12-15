import { describe, expect, it } from "vitest";
import { decodeCsvBuffer } from "./csvEncoding";

function bytes(...values: number[]): ArrayBuffer {
  return new Uint8Array(values).buffer;
}

describe("decodeCsvBuffer", () => {
  it("decodes UTF-8 with and without a BOM", () => {
    const withoutBom = new TextEncoder().encode("Name,Age").buffer;
    expect(decodeCsvBuffer(withoutBom)).toMatchObject({ ok: true, text: "Name,Age" });

    const withBom = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode("Name,Age")]);
    expect(decodeCsvBuffer(withBom.buffer)).toMatchObject({ ok: true, text: "Name,Age" });
  });

  it("decodes BOM-marked UTF-16LE and UTF-16BE", () => {
    const le = bytes(0xff, 0xfe, 0x41, 0x00, 0x2c, 0x00, 0x42, 0x00);
    expect(decodeCsvBuffer(le)).toMatchObject({ ok: true, text: "A,B", encoding: "utf-16le" });

    const be = bytes(0xfe, 0xff, 0x00, 0x41, 0x00, 0x2c, 0x00, 0x42);
    expect(decodeCsvBuffer(be)).toMatchObject({ ok: true, text: "A,B", encoding: "utf-16be" });
  });

  it("rejects invalid UTF-8 byte sequences instead of replacing them", () => {
    expect(decodeCsvBuffer(bytes(0x41, 0xc3, 0x28, 0x42))).toEqual({
      ok: false,
      reason: "invalid_encoding",
    });
  });
});
