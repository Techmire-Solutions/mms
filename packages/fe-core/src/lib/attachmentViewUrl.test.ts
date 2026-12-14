import { describe, expect, it } from "vitest";
import { attachmentViewUrl } from "./attachmentUpload";

describe("attachmentViewUrl", () => {
  it("given a tenant upload path, should request an inline view", () => {
    // Arrange
    const url = "/uploads/tenants/dq/attachments/a.pdf";

    // Act
    const result = attachmentViewUrl(url);

    // Assert
    expect(result).toBe("/uploads/tenants/dq/attachments/a.pdf?inline=1");
  });

  it("given a path with a query, should append the flag", () => {
    // Arrange
    const url = "/uploads/tenants/dq/attachments/a.pdf?v=2";

    // Act
    const result = attachmentViewUrl(url);

    // Assert
    expect(result).toBe("/uploads/tenants/dq/attachments/a.pdf?v=2&inline=1");
  });

  it("given a legacy absolute URL, should leave it untouched", () => {
    // Arrange
    const url = "https://cdn.example.com/a.pdf";

    // Act
    const result = attachmentViewUrl(url);

    // Assert
    expect(result).toBe(url);
  });
});
