import { describe, expect, it } from "vitest";
import { resolveDefaultDialCode } from "./resolveCountryDialCode.js";

const codes = [
  { country: "India", code: "+91" },
  { country: "Pakistan", code: "+92" },
];

describe("resolveDefaultDialCode", () => {
  it("given no Contacts preference, should use the workspace country instead of the first code", () => {
    // Arrange
    const options = { workspaceCountry: "Pakistan", countryCodes: codes };

    // Act
    const code = resolveDefaultDialCode(options);

    // Assert
    expect(code).toBe("+92");
  });

  it("given a differently cased country, should still match", () => {
    // Arrange
    const options = { preferredCountry: "pakistan ", countryCodes: codes };

    // Act
    const code = resolveDefaultDialCode(options);

    // Assert
    expect(code).toBe("+92");
  });

  it("given a country missing from the tenant list, should use the dial-code catalog", () => {
    // Arrange
    const options = { workspaceCountry: "Pakistan", countryCodes: [codes[0]!] };

    // Act
    const code = resolveDefaultDialCode(options);

    // Assert
    expect(code).toBe("+92");
  });

  it("given a preference, should win over the workspace country", () => {
    // Arrange
    const options = {
      preferredCountry: "India",
      workspaceCountry: "Pakistan",
      countryCodes: codes,
    };

    // Act
    const code = resolveDefaultDialCode(options);

    // Assert
    expect(code).toBe("+91");
  });

  it("given no country at all, should fall back to the first configured code", () => {
    // Arrange
    const options = { countryCodes: codes };

    // Act
    const code = resolveDefaultDialCode(options);

    // Assert
    expect(code).toBe("+91");
  });

  it("given nothing configured, should return an empty code", () => {
    // Arrange
    const options = {};

    // Act
    const code = resolveDefaultDialCode(options);

    // Assert
    expect(code).toBe("");
  });
});
