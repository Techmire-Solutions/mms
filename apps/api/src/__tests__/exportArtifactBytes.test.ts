import { describe, expect, it } from "vitest";
import { inlineArtifactBytes } from "../services/exportArtifactBytes.js";

describe("inlineArtifactBytes", () => {
  it("decodes a base64 (Excel) artifact back to its exact bytes", () => {
    const bytes = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0xff, 0x00]);
    expect(
      inlineArtifactBytes({ content: bytes.toString("base64"), contentEncoding: "base64" }),
    ).toEqual(bytes);
  });

  it("serves a text artifact as UTF-8", () => {
    expect(inlineArtifactBytes({ content: "id,name\n1,علی\n" })?.toString("utf8")).toBe(
      "id,name\n1,علی\n",
    );
  });

  it("returns null when the artifact has no inline content", () => {
    expect(inlineArtifactBytes({})).toBeNull();
  });
});
