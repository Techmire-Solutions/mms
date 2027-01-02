import { describe, expect, it } from "vitest";
import { formatCnic } from "./identityFormatUtils.js";

describe("formatCnic", () => {
  it("groups a CNIC typed with or without dashes the same way", () => {
    expect(formatCnic("35202-1234567-1")).toBe("35202 1234567 1");
    expect(formatCnic("3520212345671")).toBe("35202 1234567 1");
  });

  it("keeps a CNIC typed in Urdu or Arabic digits instead of blanking it", () => {
    expect(formatCnic("۳۵۲۰۲۱۲۳۴۵۶۷۱")).toBe("35202 1234567 1");
    expect(formatCnic("٣٥٢٠٢-١٢٣٤٥٦٧-١")).toBe("35202 1234567 1");
  });

  it("leaves a blank value blank", () => {
    expect(formatCnic("")).toBe("");
  });
});
