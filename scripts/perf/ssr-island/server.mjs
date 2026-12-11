#!/usr/bin/env node
/**
 * SSR-island spike server (ADR-026).
 *
 * Serves the built tenant app exactly like the static edge, except that the HTML
 * document's boot island can be filled with the first-paint content the dashboard
 * will show (tenant name, greeting, tagline) from the session and public workspace
 * APIs. No hydration: React still replaces the island, and a painted node keeps its
 * LCP entry after removal (perf/SCORE-MODEL.md §18).
 *
 * One server, one switch (`SSR_ISLAND_ENRICH=1`), so an A/B is protocol-identical.
 *
 *   node scripts/perf/ssr-island/server.mjs
 *
 * Environment:
 *   SSR_ISLAND_PORT        default 4184
 *   SSR_ISLAND_DIST        default apps/tenant-web/dist
 *   SSR_ISLAND_API         default http://127.0.0.1:3000
 *   SSR_ISLAND_CERT/KEY    TLS certificate and key (required; HTTP/2 + HTTP/1.1)
 *   SSR_ISLAND_ENRICH      1 to enrich the island, 0 (default) for the static document
 *   SSR_ISLAND_TIMEOUT_MS  data-fetch budget before failing open, default 400
 *
 * Fail-open is the contract: any timeout/error serves the untouched document, so the
 * renderer can never make the page slower or unavailable than the static edge.
 */

import fs from "node:fs";
import http from "node:http";
import http2 from "node:http2";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { enrichIsland, islandDataFrom } from "./enrich.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "../../..");

const PORT = Number(process.env.SSR_ISLAND_PORT ?? 4184);
const DIST = path.resolve(process.env.SSR_ISLAND_DIST ?? path.join(REPO, "apps/tenant-web/dist"));
const API = new URL(process.env.SSR_ISLAND_API ?? "http://127.0.0.1:3000");
const ENRICH = process.env.SSR_ISLAND_ENRICH === "1";
const TIMEOUT_MS = Number(process.env.SSR_ISLAND_TIMEOUT_MS ?? 400);
const CERT = process.env.SSR_ISLAND_CERT;
const KEY = process.env.SSR_ISLAND_KEY;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

const PROXY_PREFIXES = ["/api", "/uploads", "/health"];

function tenantFromHost(host) {
  const hostname = String(host ?? "").split(":")[0];
  const [first] = hostname.split(".");
  if (!first || first === "localhost" || first === "127" || first === "www") return null;
  return first;
}

/** GET a JSON payload from the API, forwarding the browser's session context. */
function apiJson(pathname, headers) {
  return new Promise((resolve, reject) => {
    const request = http.request(
      {
        host: API.hostname,
        port: API.port || 80,
        path: pathname,
        method: "GET",
        headers: {
          accept: "application/json",
          host: headers.host,
          "x-forwarded-host": headers["x-forwarded-host"] ?? headers.host,
          ...(headers.cookie ? { cookie: headers.cookie } : {}),
        },
      },
      (response) => {
        let body = "";
        response.setEncoding("utf8");
        response.on("data", (chunk) => (body += chunk));
        response.on("end", () => {
          if ((response.statusCode ?? 500) >= 400) {
            reject(new Error(`${pathname} -> ${response.statusCode}`));
            return;
          }
          try {
            resolve(JSON.parse(body));
          } catch (error) {
            reject(error);
          }
        });
      },
    );
    request.setTimeout(TIMEOUT_MS, () => request.destroy(new Error("api timeout")));
    request.on("error", reject);
    request.end();
  });
}

async function islandData(headers) {
  // HTTP/2 sends the host as `:authority`, not `host`.
  const authority = headers[":authority"] ?? headers.host;
  const tenant = tenantFromHost(authority);
  if (!tenant) return null;
  const withHost = { ...headers, host: authority, "x-forwarded-host": authority };
  const [session, workspace] = await Promise.all([
    apiJson("/api/auth/session", withHost),
    apiJson(`/api/workspace/by-subdomain/${encodeURIComponent(tenant)}`, withHost),
  ]);
  return islandDataFrom(session, workspace);
}

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error("island budget")), ms)),
  ]);
}

function readDocument() {
  return fs.readFileSync(path.join(DIST, "index.html"), "utf8");
}

function encodeForRequest(headers, file) {
  const accepts = headers["accept-encoding"] ?? "";
  if (/\bbr\b/.test(accepts) && fs.existsSync(`${file}.br`))
    return { file: `${file}.br`, encoding: "br" };
  if (/\bgzip\b/.test(accepts) && fs.existsSync(`${file}.gz`))
    return { file: `${file}.gz`, encoding: "gzip" };
  return { file, encoding: null };
}

function resolveFile(urlPath) {
  const clean = decodeURIComponent((urlPath ?? "/").split("?")[0] ?? "/");
  const candidate = path.join(DIST, clean);
  if (candidate.startsWith(DIST) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    return candidate;
  }
  return path.join(DIST, "index.html");
}

function proxy(stream, headers, method) {
  const upstreamHeaders = {};
  for (const [key, value] of Object.entries(headers)) {
    if (["host", ":method", ":path", ":scheme", ":authority"].includes(key)) continue;
    upstreamHeaders[key] = value;
  }
  upstreamHeaders.host = headers.host ?? headers[":authority"];
  upstreamHeaders["x-forwarded-host"] = headers[":authority"] ?? headers.host;
  const upstream = http.request(
    {
      host: API.hostname,
      port: API.port || 80,
      method,
      path: headers[":path"] ?? headers.path,
      headers: upstreamHeaders,
    },
    (response) => {
      const responseHeaders = { ...response.headers };
      for (const key of [
        "connection",
        "keep-alive",
        "transfer-encoding",
        "upgrade",
        "proxy-connection",
        "te",
      ]) {
        delete responseHeaders[key];
      }
      stream.respond({ ":status": response.statusCode ?? 502, ...responseHeaders });
      response.pipe(stream);
    },
  );
  upstream.on("error", () => {
    stream.respond({ ":status": 502, "content-type": "text/plain" });
    stream.end("api unavailable");
  });
  stream.pipe(upstream);
}

async function serveDocument(stream, headers, method) {
  let html = readDocument();
  let note = "plain";
  const started = performance.now();
  if (ENRICH) {
    try {
      const data = await withTimeout(islandData(headers), TIMEOUT_MS);
      if (data) {
        const enriched = enrichIsland(html, data);
        if (enriched.replacements.length > 0) {
          html = enriched.html;
          note = `enriched:${enriched.replacements.join(",")}`;
        }
      }
    } catch (error) {
      note = `plain:${error.message}`;
    }
  }
  const duration = Math.round(performance.now() - started);
  stream.respond({
    ":status": 200,
    "content-type": MIME[".html"],
    "cache-control": "no-store",
    vary: "accept-encoding",
  });
  if (method === "HEAD") {
    stream.end();
  } else {
    stream.end(html);
  }
  console.log(`[ssr-island] ${note} ${duration}ms ${headers[":path"] ?? ""}`);
}

function serveStatic(stream, headers, method) {
  const file = resolveFile(headers[":path"] ?? "/");
  const { file: payload, encoding } = encodeForRequest(headers, file);
  if (method === "HEAD") {
    stream.respond({ ":status": 200 }, { endStream: true });
    return;
  }
  const responseHeaders = {
    ":status": 200,
    "content-type": MIME[path.extname(file)] ?? "application/octet-stream",
    "cache-control": file.endsWith("index.html")
      ? "no-cache"
      : "public, max-age=31536000, immutable",
    vary: "accept-encoding",
  };
  if (encoding) responseHeaders["content-encoding"] = encoding;
  stream.respond(responseHeaders);
  const body = fs.createReadStream(payload);
  body.on("error", () => stream.destroy());
  body.pipe(stream).on("error", () => undefined);
}

if (!CERT || !KEY) {
  console.error("SSR_ISLAND_CERT and SSR_ISLAND_KEY are required (TLS edge).");
  process.exit(1);
}

const server = http2.createSecureServer({
  key: fs.readFileSync(KEY),
  cert: fs.readFileSync(CERT),
  allowHTTP1: false,
});

server.on("stream", (stream, headers) => {
  if (!headers[":method"]) return;
  const requestPath = headers[":path"] ?? "/";
  const method = headers[":method"] ?? "GET";
  if (
    PROXY_PREFIXES.some(
      (prefix) =>
        requestPath === prefix ||
        requestPath.startsWith(`${prefix}/`) ||
        requestPath.startsWith(`${prefix}?`),
    )
  ) {
    proxy(stream, headers, method);
    return;
  }
  if (/\.[a-z0-9]+$/i.test(requestPath.split("?")[0] ?? "")) {
    serveStatic(stream, headers, method);
    return;
  }
  void serveDocument(stream, headers, method);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(
    `[ssr-island] listening on https://127.0.0.1:${PORT} (enrich=${ENRICH ? "on" : "off"})`,
  );
});
