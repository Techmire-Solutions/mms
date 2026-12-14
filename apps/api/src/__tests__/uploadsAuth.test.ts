import { describe, expect, it } from "vitest";
import type { User } from "@mms/contracts";
import {
  isContactAttachmentUploadPath,
  isCrossTenantRootUpload,
  isPublicUploadPath,
  isUploadModuleAccessDenied,
  setStaticAssetHeaders,
  tenantSegmentOf,
  uploadPathFromUrl,
} from "../plugins/staticAssets.js";

/**
 * `/uploads/*` used to be served by a bare `@fastify/static` registration —
 * no auth, `Cache-Control: public`, and exempt from rate limiting — so a leaked
 * export URL was downloadable by anyone. These tests pin the classification the
 * auth hook relies on.
 */
describe("upload path parsing", () => {
  it("strips the prefix, query string and leading slashes", () => {
    expect(uploadPathFromUrl("/uploads/tenants/demo/exports/a.csv?x=1")).toBe(
      "tenants/demo/exports/a.csv",
    );
    expect(uploadPathFromUrl("/uploads//branding/logo.webp")).toBe("branding/logo.webp");
  });

  it("decodes percent-encoding before classification", () => {
    expect(uploadPathFromUrl("/uploads/tenants/de%6Do/exports/a.csv")).toBe(
      "tenants/demo/exports/a.csv",
    );
  });

  it("rejects traversal attempts", () => {
    expect(uploadPathFromUrl("/uploads/../etc/passwd")).toBeNull();
    expect(uploadPathFromUrl("/uploads/tenants/demo/../../etc/passwd")).toBeNull();
    expect(uploadPathFromUrl("/uploads/%2e%2e/%2e%2e/etc/passwd")).toBeNull();
    expect(uploadPathFromUrl("/uploads/%E0%A4%A")).toBeNull();
  });

  it("rejects an empty path", () => {
    expect(uploadPathFromUrl("/uploads/")).toBeNull();
  });
});

describe("public vs session-gated uploads", () => {
  it("keeps pre-auth branding public in both layouts", () => {
    expect(isPublicUploadPath("branding/platform-logo.webp")).toBe(true);
    expect(isPublicUploadPath("tenants/demo/branding/logo.webp")).toBe(true);
  });

  it("requires a session for avatars and every other upload", () => {
    expect(isPublicUploadPath("avatars/user-1.webp")).toBe(false);
    expect(isPublicUploadPath("tenants/demo/avatars/u.webp")).toBe(false);
    expect(isPublicUploadPath("tenants/demo/exports/students.csv")).toBe(false);
    expect(isPublicUploadPath("tenants/demo/images/scan.webp")).toBe(false);
    expect(isPublicUploadPath("tenants/demo/attachments/report.pdf")).toBe(false);
    expect(isPublicUploadPath("images/anything.webp")).toBe(false);
    expect(isPublicUploadPath("branding")).toBe(false);
  });
});

describe("tenant segment", () => {
  it("returns the workspace for tenant-scoped paths", () => {
    expect(tenantSegmentOf("tenants/Demo/exports/a.csv")).toBe("demo");
    expect(tenantSegmentOf("tenants/demo")).toBe("demo");
  });

  it("returns null for platform-level paths", () => {
    expect(tenantSegmentOf("branding/x.webp")).toBeNull();
    expect(tenantSegmentOf("images/x.webp")).toBeNull();
    expect(tenantSegmentOf("tenants/")).toBeNull();
  });
});

describe("root-level upload tenant isolation (B-01)", () => {
  it("blocks a tenant session from non-public root-level paths", () => {
    expect(isCrossTenantRootUpload("images/scan.webp", "demo")).toBe(true);
    expect(isCrossTenantRootUpload("attachments/legacy.pdf", "demo")).toBe(true);
    expect(isCrossTenantRootUpload("avatars/u.webp", "demo")).toBe(true);
  });

  it("allows tenant-scoped paths and platform (apex) sessions", () => {
    expect(isCrossTenantRootUpload("tenants/demo/attachments/x.pdf", "demo")).toBe(false);
    expect(isCrossTenantRootUpload("images/scan.webp", null)).toBe(false);
    expect(isCrossTenantRootUpload("images/scan.webp", "")).toBe(false);
  });

  it("leaves public branding public for every caller", () => {
    expect(isCrossTenantRootUpload("branding/logo.webp", "demo")).toBe(false);
  });
});

describe("contact attachment module gate (R4-09)", () => {
  const user = (role: string): User => ({ id: "u-1", role }) as User;

  it("recognises contact attachments in both layouts", () => {
    expect(isContactAttachmentUploadPath("tenants/demo/attachments/a.pdf")).toBe(true);
    expect(isContactAttachmentUploadPath("attachments/legacy.pdf")).toBe(true);
    expect(isContactAttachmentUploadPath("tenants/demo/exports/a.csv")).toBe(false);
    expect(isContactAttachmentUploadPath("tenants/demo/avatars/u.webp")).toBe(false);
    expect(isContactAttachmentUploadPath("branding")).toBe(false);
  });

  it("denies a session without contacts.read and allows one with it", () => {
    const path = "tenants/demo/attachments/report.pdf";
    // Attachments are rendered only inside the contacts drawer, which already
    // requires contacts.read; the gate makes the file match that boundary.
    expect(isUploadModuleAccessDenied(path, user("attendance_only"))).toBe(true);
    // Teacher/assistant/librarian hold students/faculty/workshops but no contacts
    // grant (they use the lean picker, which exposes no attachments).
    expect(isUploadModuleAccessDenied(path, user("teacher"))).toBe(true);
    expect(isUploadModuleAccessDenied(path, user("admin"))).toBe(false);
    expect(isUploadModuleAccessDenied(path, undefined)).toBe(true);
  });

  it("does not gate non-contact uploads on the contacts module", () => {
    expect(isUploadModuleAccessDenied("tenants/demo/exports/a.csv", user("librarian"))).toBe(false);
    expect(isUploadModuleAccessDenied("tenants/demo/avatars/u.webp", user("librarian"))).toBe(
      false,
    );
  });
});

describe("cache headers", () => {
  const headerSink = () => {
    const headers: Record<string, string> = {};
    return { headers, reply: { header: (n: string, v: string) => (headers[n] = v) } };
  };

  it("never lets a tenant upload be cached by shared proxies", () => {
    const { headers, reply } = headerSink();
    setStaticAssetHeaders(reply, "/srv/uploads/tenants/demo/exports/students.csv");
    expect(headers["Cache-Control"]).toBe("private, no-store");
    expect(headers["Vary"]).toContain("Authorization");
  });

  it("keeps root-level avatars and images private (legacy layout)", () => {
    for (const path of ["/srv/uploads/avatars/u1.webp", "/srv/uploads/images/scan.webp"]) {
      const { headers, reply } = headerSink();
      setStaticAssetHeaders(reply, path);
      expect(headers["Cache-Control"]).toBe("private, no-store");
      expect(headers["Vary"]).toContain("Authorization");
    }
  });

  it("keeps tenant branding publicly cacheable", () => {
    const { headers, reply } = headerSink();
    setStaticAssetHeaders(reply, "/srv/uploads/tenants/demo/branding/logo.webp");
    expect(headers["Cache-Control"]).toContain("public");
    expect(headers["Vary"]).not.toContain("Authorization");
  });

  it("sets the private cache contract on tenant and root-level attachments", () => {
    for (const path of [
      "/srv/uploads/tenants/demo/attachments/report.pdf",
      "/srv/uploads/attachments/legacy.pdf",
    ]) {
      const { headers, reply } = headerSink();
      setStaticAssetHeaders(reply, path);
      expect(headers["Cache-Control"]).toBe("private, no-store");
      expect(headers["Vary"]).toContain("Authorization");
      expect(headers["Content-Type"]).toBe("application/octet-stream");
      expect(headers["Content-Disposition"]).toBe("attachment");
    }
  });

  it("given an inline view request, should serve viewable attachments inline with their real type", () => {
    // Arrange
    const cases: Array<[string, string]> = [
      ["/srv/uploads/tenants/demo/attachments/report.pdf", "application/pdf"],
      ["/srv/uploads/tenants/demo/attachments/scan.JPG", "image/jpeg"],
      ["/srv/uploads/tenants/demo/attachments/notes.txt", "text/plain; charset=utf-8"],
    ];

    for (const [path, type] of cases) {
      const { headers, reply } = headerSink();

      // Act
      setStaticAssetHeaders(reply, path, { inlineView: true });

      // Assert
      expect(headers["Content-Type"]).toBe(type);
      expect(headers["Content-Disposition"]).toBe("inline");
      expect(headers["X-Content-Type-Options"]).toBe("nosniff");
      expect(headers["Cache-Control"]).toBe("private, no-store");
    }
  });

  it("given an inline view request for a non-viewable type, should still force a download", () => {
    // Arrange
    const { headers, reply } = headerSink();

    // Act
    setStaticAssetHeaders(reply, "/srv/uploads/tenants/demo/attachments/page.html", {
      inlineView: true,
    });

    // Assert
    expect(headers["Content-Type"]).toBe("application/octet-stream");
    expect(headers["Content-Disposition"]).toBe("attachment");
  });

  it("still allows public caching for branding", () => {
    const { headers, reply } = headerSink();
    setStaticAssetHeaders(reply, "/srv/uploads/branding/logo.webp");
    expect(headers["Cache-Control"]).toContain("public");
  });
});
