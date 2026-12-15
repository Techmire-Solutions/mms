export type CsvEncodingInput = ArrayBuffer | ArrayBufferView;

export type CsvEncodingResult =
  | { ok: true; text: string; encoding: "utf-8" | "utf-16le" | "utf-16be" }
  | { ok: false; reason: "invalid_encoding" };

function toBytes(input: CsvEncodingInput): Uint8Array {
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
}

/**
 * Decodes a CSV byte buffer using its BOM when present, defaulting to UTF-8.
 *
 * Excel on Windows commonly writes UTF-16LE with a BOM; plain UTF-8 is the default for all
 * other files. Invalid byte sequences are rejected instead of being silently replaced, so the
 * user gets an actionable "save as UTF-8" error rather than garbled values passing validation.
 */
export function decodeCsvBuffer(input: CsvEncodingInput): CsvEncodingResult {
  const bytes = toBytes(input);
  let encoding: "utf-8" | "utf-16le" | "utf-16be" = "utf-8";
  let offset = 0;

  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    encoding = "utf-8";
    offset = 3;
  } else if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    encoding = "utf-16le";
    offset = 2;
  } else if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    encoding = "utf-16be";
    offset = 2;
  }

  try {
    const view = bytes.subarray(offset);
    const text = new TextDecoder(encoding, { fatal: true }).decode(view);
    return { ok: true, text, encoding };
  } catch {
    return { ok: false, reason: "invalid_encoding" };
  }
}
