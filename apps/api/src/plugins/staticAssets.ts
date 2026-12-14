import fastifyStatic from "@fastify/static";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { ensureUploadsRoot } from "../config/uploadConfig.js";
import { authenticateUploader } from "../middleware/authenticateUploader.js";
import { getRequestTenant } from "../lib/tenantContext.js";
import { sendForbidden } from "../lib/httpErrors.js";
import { canReadCollection, canReadContacts } from "../services/rbacService.js";
import { isQuestionMediaUploadPath } from "@mms/mod-question-bank/backend/domain";
import type { User } from "@mms/contracts";

export type HeaderTarget = {
  header: (name: string, value: string) => unknown;
};

/**
 * Upload categories rendered before a session exists: the apex/login chrome and
 * the workspace logo shown on the sign-in page (`tenants/<t>/branding/...`).
 * Avatars are personal staff/student photos and stay session-gated; everything
 * else under `/uploads/` — exports, attachments, general images — is too.
 */
const PUBLIC_UPLOAD_CATEGORIES = new Set(["branding"]);

/** `/uploads/tenants/<tenant>/…` — everything below this is tenant data. */
const TENANT_UPLOAD_PREFIX = "tenants/";

/**
 * Edge & browser caching strategy for MMS static and user-uploaded assets.
 * - Hashed assets (/assets/*.js, /assets/*.css): Cache-Control: public, max-age=31536000, immutable
 * - Brand & root assets (/favicon.ico, /favicon.svg, /platform-logo.*, /icon-*.png): Cache-Control: public, max-age=86400, must-revalidate
 * - Application shell entry files (index.html, site.webmanifest): Cache-Control: no-cache, no-store, must-revalidate
 * - Attachments: Content-Type: application/octet-stream, Content-Disposition: attachment
 */
/**
 * Attachment types a browser renders without executing markup. Anything else
 * (HTML, SVG, Office files) keeps the forced-download contract even when an
 * inline view is requested.
 */
const INLINE_VIEWABLE_ATTACHMENT_TYPES: Readonly<Record<string, string>> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  txt: "text/plain; charset=utf-8",
  csv: "text/plain; charset=utf-8",
};

function inlineAttachmentType(cleanPath: string): string | null {
  const extension = /\.([a-z0-9]+)$/i.exec(cleanPath)?.[1]?.toLowerCase() ?? "";
  return INLINE_VIEWABLE_ATTACHMENT_TYPES[extension] ?? null;
}

/** `?inline=1` on an `/uploads/` request asks to view rather than download. */
export function wantsInlineView(url: string): boolean {
  const query = url.split("?")[1];
  return query ? new URLSearchParams(query).get("inline") === "1" : false;
}

export function setStaticAssetHeaders(
  reply: HeaderTarget,
  filePath: string,
  options: { inlineView?: boolean } = {},
): void {
  const normalized = filePath.replace(/\\/g, "/");
  // Strip .br or .gz extension if preCompressed served a compressed artifact
  const cleanPath = normalized.replace(/\.(?:br|gz)$/i, "");

  // Question media is rendered inline (img/audio), so it must not be served as a forced download.
  // It stays private: the file is tenant + module gated and must never land in a shared proxy cache.
  if (cleanPath.includes("/question-media/")) {
    reply.header("Cache-Control", "private, no-store");
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("Vary", "Cookie, Accept-Encoding");
    return;
  }

  if (cleanPath.includes("/attachments/")) {
    const inlineType = options.inlineView ? inlineAttachmentType(cleanPath) : null;
    reply.header("Content-Type", inlineType ?? "application/octet-stream");
    reply.header("Content-Disposition", inlineType ? "inline" : "attachment");
    reply.header("X-Content-Type-Options", "nosniff");
    // Attachments are pupil/finance documents even at the root level (no
    // `tenants/<t>/` segment). This branch returns before the tenant rule, so
    // the private cache contract must be applied HERE explicitly — otherwise
    // @fastify/static/send leaves `Cache-Control: public, max-age=0` and a
    // shared proxy may store the file.
    reply.header("Cache-Control", "private, no-store");
    reply.header("Vary", "Authorization, Accept-Encoding");
    return;
  }

  // 1. Brand & Root Assets (/favicon.ico, /favicon.svg, /robots.txt, /llms.txt, /platform-logo.*, /icon-*.png, etc.)
  if (
    /(?:^|[\\/])(?:favicon\.(?:ico|svg|png)|robots\.txt|llms\.txt|platform-logo\.[a-z0-9]+|icon-[a-z0-9_-]+\.png|apple-touch-icon.*\.png)$/i.test(
      cleanPath,
    )
  ) {
    reply.header("Cache-Control", "public, max-age=86400, must-revalidate");
    reply.header("Vary", "Accept-Encoding");
    return;
  }

  // 2. Hashed Assets (/assets/*.[hash].js, /assets/*.[hash].css, etc.)
  if (
    /(?:^|[\\/])assets[\\/]/i.test(cleanPath) ||
    /[\\/]assets[\\/].*\.(?:js|css|woff2?|png|jpg|jpeg|gif|svg|webp|ico)$/i.test(cleanPath) ||
    /[-.][A-Za-z0-9_-]{8,}\.(?:js|css)$/i.test(cleanPath)
  ) {
    reply.header("Cache-Control", "public, max-age=31536000, immutable");
    reply.header("Vary", "Accept-Encoding");
    return;
  }

  // 3. Application shell entry & manifest files (index.html, site.webmanifest, manifest.json, sw.js)
  if (/(?:^|[\\/])(?:index\.html)$/i.test(cleanPath)) {
    reply.header("Cache-Control", "no-cache, must-revalidate");
    reply.header("Pragma", "no-cache");
    reply.header("Vary", "Accept-Encoding");
    return;
  }

  if (/(?:^|[\\/])(?:site\.webmanifest|manifest\.json|sw\.js)$/i.test(cleanPath)) {
    reply.header("Cache-Control", "no-cache, no-store, must-revalidate");
    reply.header("Pragma", "no-cache");
    reply.header("Vary", "Accept-Encoding");
    return;
  }

  // Every /uploads/** file except public branding is session-gated (see
  // authorizeUpload). The cache header must match that gate: a shared proxy must
  // never re-serve a personal photo, export or attachment to an unauthenticated
  // caller. Root-level uploads (legacy avatars/images) are included.
  if (/(?:^|[\\/])uploads[\\/]/i.test(cleanPath)) {
    const belowUploads = cleanPath.replace(/^.*?[\\/]uploads[\\/]/i, "");
    if (isPublicUploadPath(belowUploads)) {
      reply.header("Cache-Control", "public, max-age=86400, must-revalidate");
      reply.header("Vary", "Accept-Encoding");
    } else {
      reply.header("Cache-Control", "private, no-store");
      reply.header("Vary", "Authorization, Accept-Encoding");
    }
    return;
  }

  // Default for other non-hashed, non-entry static files (brand assets, images)
  reply.header("Cache-Control", "public, max-age=86400");
  reply.header("Vary", "Accept-Encoding");
}

/**
 * Path below `/uploads/`, URL-decoded and normalised. Returns `null` for a
 * traversal attempt so the caller can reject it.
 */
export function uploadPathFromUrl(url: string): string | null {
  const withoutQuery = url.split("?")[0] ?? "";
  const afterPrefix = withoutQuery.startsWith("/uploads/")
    ? withoutQuery.slice("/uploads/".length)
    : withoutQuery;
  let decoded: string;
  try {
    decoded = decodeURIComponent(afterPrefix);
  } catch {
    return null;
  }
  const normalized = decoded.replace(/^\/+/, "");
  if (!normalized || normalized.split("/").some((segment) => segment === ".." || segment === ".")) {
    return null;
  }
  return normalized;
}

/**
 * Branding is rendered before sign-in and stays public, whichever directory
 * layout it uses (`branding/x.png` or `tenants/<t>/branding/x.png`).
 */
export function isPublicUploadPath(pathBelowUploads: string): boolean {
  const segments = pathBelowUploads.split("/").filter(Boolean);
  if (segments.length < 2) return false;
  const category = segments[segments.length - 2]?.toLowerCase() ?? "";
  return PUBLIC_UPLOAD_CATEGORIES.has(category);
}

/** Tenant segment of `tenants/<tenant>/…`, or `null` for platform-level paths. */
export function tenantSegmentOf(pathBelowUploads: string): string | null {
  if (!pathBelowUploads.startsWith(TENANT_UPLOAD_PREFIX)) return null;
  const rest = pathBelowUploads.slice(TENANT_UPLOAD_PREFIX.length);
  const [segment] = rest.split("/");
  return segment ? segment.toLowerCase() : null;
}

/**
 * Contact attachments (`tenants/<t>/attachments/…`, and the legacy root
 * `attachments/…` layout) are contact documents: reading one requires the
 * contacts module's read grant, not merely a session in the tenant (R4-09).
 */
export function isContactAttachmentUploadPath(pathBelowUploads: string): boolean {
  const segments = pathBelowUploads.split("/").filter(Boolean);
  if (segments.length < 2) return false;
  return (segments[segments.length - 2]?.toLowerCase() ?? "") === "attachments";
}

/**
 * Module gate for a tenant session: contact attachments require `contacts.read`.
 *
 * Session + tenant match is not enough — an attendance-only or picker-only role
 * could otherwise download any contact document whose URL it learned (R4-09).
 */
export function isUploadModuleAccessDenied(
  pathBelowUploads: string,
  user: User | undefined,
): boolean {
  // Question media belongs to the Question Bank module, not to contacts (0242).
  if (isQuestionMediaUploadPath(pathBelowUploads)) {
    return !user || !canReadCollection(user, "questions");
  }
  if (!isContactAttachmentUploadPath(pathBelowUploads)) return false;
  return !user || !canReadContacts(user);
}

/**
 * A tenant-bound session must not read a non-public upload without a
 * `tenants/<t>/` segment. Root-level uploads are legacy/platform-scoped files
 * (e.g. pre-hardening attachments/avatars), and the tenant match has nothing to
 * compare against — allow only platform (apex) sessions (B-01).
 */
export function isCrossTenantRootUpload(
  pathBelowUploads: string,
  requestTenant: string | null | undefined,
): boolean {
  return (
    Boolean(requestTenant?.trim()) &&
    tenantSegmentOf(pathBelowUploads) === null &&
    !isPublicUploadPath(pathBelowUploads)
  );
}

/**
 * Authorizes a `/uploads/*` request.
 *
 * Uploads used to be served by a bare `@fastify/static` registration: no auth,
 * `Cache-Control: public`, and exempt from rate limiting — so any leaked export
 * URL was downloadable by anyone, and proxy-cached. Now only branding is
 * public; everything else needs a valid session, and tenant-scoped paths must
 * match the caller's tenant.
 */
async function authorizeUpload(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const path = uploadPathFromUrl(request.url);
  if (path === null) {
    await sendForbidden(reply, "Invalid upload path");
    return;
  }
  if (isPublicUploadPath(path)) return;

  await authenticateUploader(request, reply);
  if (reply.sent) return;

  const pathTenant = tenantSegmentOf(path);
  const requestTenant = getRequestTenant();
  if (isCrossTenantRootUpload(path, requestTenant)) {
    await sendForbidden(reply, "Upload path is not tenant-scoped");
    return;
  }
  if (!pathTenant) return;

  if (requestTenant && requestTenant.toLowerCase() !== pathTenant) {
    await sendForbidden(reply, "This file belongs to another workspace");
    return;
  }

  // Contact documents are module-owned: a tenant session without the contacts
  // read grant must not download them even when it knows the URL (R4-09).
  if (requestTenant && isUploadModuleAccessDenied(path, request.user as User | undefined)) {
    await sendForbidden(reply, "Contact attachments require contacts read permission");
  }
}

export async function registerStaticAssets(app: FastifyInstance): Promise<void> {
  const root = await ensureUploadsRoot();
  await app.register(async (scope) => {
    scope.addHook("onRequest", authorizeUpload);
    await scope.register(fastifyStatic, {
      root,
      prefix: "/uploads/",
      decorateReply: false,
      preCompressed: true,
      // Never serve dotfiles (.env, editor leftovers): a stray dotfile in the
      // uploads root must not become downloadable.
      dotfiles: "deny",
      setHeaders(reply, path) {
        setStaticAssetHeaders(reply, path, { inlineView: wantsInlineView(reply.request.url) });
      },
    });
  });
}
