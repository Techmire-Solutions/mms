import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { constants } from "node:zlib";
import react from "@vitejs/plugin-react";
import { defineConfig, type PluginOption } from "vite";
import { visualizer } from "rollup-plugin-visualizer";
import { compression } from "vite-plugin-compression2";
import { VitePWA } from "vite-plugin-pwa";
import { manualVendorChunk, rolldownChunkGroups } from "./src/lib/vendorChunks";
import { createDeferredStylesheetPlugin } from "./src/lib/deferredStylesheet";
import { createEntryClosureTransform } from "./src/lib/pwa/entryClosurePrecache";
import { createStaticAssetMimeGuardPlugin } from "./src/lib/pwa/staticAssetCacheGuard";

const rootDir = path.dirname(fileURLToPath(import.meta.url));

/**
 * Reads the Vite build manifest for the Workbox precache transform.
 * Called during service-worker generation (after `dist/.vite/manifest.json` is written).
 */
function readBuildManifest() {
  const manifestPath = path.resolve(rootDir, "dist/.vite/manifest.json");
  if (!fs.existsSync(manifestPath)) return null;
  return JSON.parse(fs.readFileSync(manifestPath, "utf8"));
}

// Backend origin the dev proxy forwards `/api`, `/health`, `/uploads` to.
// Override with MMS_BACKEND_PROXY or MMS_BACKEND_PORT when the backend runs on a non-default port.
const backendProxyTarget =
  process.env.MMS_BACKEND_PROXY ??
  `http://127.0.0.1:${process.env.MMS_BACKEND_PORT ?? (process.env.PORT || "3000")}`;

// React Compiler is opt-in (`@vitejs/plugin-react` v6 `compiler`, powered by
// oxc-transform-react). A devtools-throttled A/B of the authenticated Home showed
// TBT 117-195 → 60-112 ms and SI ~4,300 → ~4,050 ms for +21 KB br, but enabling it
// by default regressed the CI entry-shell lab beyond its TBT budget (685-814 ms vs
// 600 ms; ADR-027 deferred, perf/SCORE-MODEL.md §22). Enable per-build with
// MMS_REACT_COMPILER=1 until a CI-measured A/B clears the budget.
const reactCompilerEnabled = process.env.MMS_REACT_COMPILER === "1";

// Shared banner for vendor-validation chunk — injected by both Rollup and Rolldown.
// Disables Zod v4 JIT compilation globally to avoid boot-time cost in the browser.
const chunkBanner = (chunk: { name: string }): string =>
  chunk.name === "vendor-validation"
    ? "globalThis.__zod_globalConfig = Object.assign(globalThis.__zod_globalConfig || {}, { jitless: true });"
    : "";

// https://vite.dev/config/
export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(rootDir, "./src"),
      "@mms/ui": path.resolve(rootDir, "../../packages/ui/src"),
      react: path.resolve(rootDir, "./node_modules/react"),
      "react-dom": path.resolve(rootDir, "./node_modules/react-dom"),
      clsx: path.resolve(rootDir, "./node_modules/clsx"),
      "tailwind-merge": path.resolve(rootDir, "./node_modules/tailwind-merge"),
      "class-variance-authority": path.resolve(rootDir, "./node_modules/class-variance-authority"),
      "lucide-react": path.resolve(rootDir, "./node_modules/lucide-react"),
      "@radix-ui/react-slot": path.resolve(rootDir, "./node_modules/@radix-ui/react-slot"),
      "@radix-ui/react-alert-dialog": path.resolve(
        rootDir,
        "./node_modules/@radix-ui/react-alert-dialog",
      ),
      "@radix-ui/react-checkbox": path.resolve(rootDir, "./node_modules/@radix-ui/react-checkbox"),
      "@radix-ui/react-select": path.resolve(rootDir, "./node_modules/@radix-ui/react-select"),
      "@radix-ui/react-switch": path.resolve(rootDir, "./node_modules/@radix-ui/react-switch"),
      "@radix-ui/react-tooltip": path.resolve(rootDir, "./node_modules/@radix-ui/react-tooltip"),
      "@radix-ui/react-popover": path.resolve(rootDir, "./node_modules/@radix-ui/react-popover"),
      "@radix-ui/react-dropdown-menu": path.resolve(
        rootDir,
        "./node_modules/@radix-ui/react-dropdown-menu",
      ),
      "@radix-ui/react-avatar": path.resolve(rootDir, "./node_modules/@radix-ui/react-avatar"),
      "@radix-ui/react-slider": path.resolve(rootDir, "./node_modules/@radix-ui/react-slider"),
      "@radix-ui/react-label": path.resolve(rootDir, "./node_modules/@radix-ui/react-label"),
    },
  },
  server: {
    host: true,
    allowedHosts: true,
    proxy: {
      "/api": {
        target: backendProxyTarget,
        changeOrigin: true,
        ws: true,
        timeout: 600_000,
        proxyTimeout: 600_000,
        configure: (proxy) => {
          proxy.on("proxyReq", (proxyReq, req) => {
            const host = req.headers.host;
            if (host) {
              proxyReq.setHeader("x-forwarded-host", host);
            }
          });
          proxy.on("proxyReqWs", (proxyReq, req) => {
            const host = req.headers.host;
            if (host) {
              proxyReq.setHeader("x-forwarded-host", host);
            }
          });
        },
      },
      "/health": {
        target: backendProxyTarget,
        changeOrigin: true,
      },
      "/uploads": {
        target: backendProxyTarget,
        changeOrigin: true,
      },
    },
  },
  build: {
    target: "es2022",
    // 'hidden' maps are written to disk but not linked in the bundle —
    // safe to upload to Sentry without exposing them publicly.
    sourcemap: process.env.CI === "true" ? "hidden" : false,
    manifest: true,
    minify: "esbuild",
    cssMinify: true,
    // Skip Vite's built-in in-memory gzip sizing pass; vite-plugin-compression2
    // already produces the real on-disk artefacts.
    reportCompressedSize: false,
    chunkSizeWarningLimit: 500,
    esbuild: {
      // Remove preserved licence comment blocks from vendor bundles.
      // OSS licences don't require in-binary comment preservation for web bundles.
      legalComments: "none",
    },
    // Enabled, matching apps/platform-web. Vite emits one `<link rel="modulepreload">`
    // per static dependency of a lazy route before it fetches that route's chunk, so
    // the browser discovers the graph in parallel instead of paying one round-trip per
    // nesting level. The measured Home dashboard graph is ten levels deep; at the
    // throttled 562 ms request latency Lighthouse models, that chain alone is ~4.5 s
    // of the 8.9 s LCP (network-dependency-tree-insight).
    //
    // The previous `false` traded those hints away because the Workbox SW answers
    // `/assets/` from cache and the preload response is then discarded once, per chunk,
    // on repeat visits. That trade only pays off while assets are still cold over
    // latency-bound HTTP/1.1; with HTTP/2 multiplexing on the edge (see
    // docs/perf/production-edge-remediation.md) the hints win, and a repeat visit's
    // discarded preload is re-served by the same SW cache in microseconds.
    // `polyfill: false` because the build targets es2022 evergreen browsers.
    modulePreload: { polyfill: false },
    rollupOptions: {
      output: {
        banner: chunkBanner,
        // Derives the vendor chunks from the shared SSOT (see src/lib/vendorChunks.ts).
        manualChunks: manualVendorChunk,
      },
    },
    rolldownOptions: {
      output: {
        banner: chunkBanner,
        codeSplitting: {
          minSize: 20000,
          groups: rolldownChunkGroups(),
        },
      },
    },
  },
  plugins: [
    react({ compiler: reactCompilerEnabled }),
    compression({
      algorithm: "brotliCompress",
      threshold: 1024,
      deleteOriginalAssets: false,
      // html added: index.html is on the critical first-visit path and benefits from compression.
      include: /\.(html|js|mjs|cjs|css|svg|json|webmanifest)$/i,
      compressionOptions: {
        params: {
          [constants.BROTLI_PARAM_QUALITY]: 11,
        },
      },
    }),
    compression({
      algorithm: "gzip",
      threshold: 1024,
      deleteOriginalAssets: false,
      include: /\.(html|js|mjs|cjs|css|svg|json|webmanifest)$/i,
      compressionOptions: {
        level: 9,
      },
    }),
    ...(process.env.ANALYZE === "1"
      ? [
          visualizer({
            filename: path.resolve(rootDir, "dist/stats.html"),
            title: "MMS Frontend Bundle Analysis",
            template: "treemap",
            projectRoot: rootDir,
            gzipSize: true,
            brotliSize: true,
            open: false,
          }) as PluginOption,
        ]
      : []),
    // Critical-CSS-first boot (ADR-026): the compiled stylesheet loads
    // non-blocking so the inline-styled boot skeleton paints at FCP — measured
    // 0.88 → 0.975 on a real devtools throttle (FCP 2,520 → 1,163 ms). The boot
    // island carries its own inline CSS, and `main.tsx` flips the link to
    // `media="all"` before the app renders. `MMS_CRITICAL_CSS=0` is the kill-switch.
    ...(process.env.MMS_CRITICAL_CSS === "0" ? [] : [createDeferredStylesheetPlugin()]),
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: false,
      manifest: false,
      workbox: {
        // Precache the shell only (plus the app-shell entry closure added by the
        // transform below). The previous `**/*.js` glob precached every emitted
        // chunk — 647 entries / ~16 MB, including mermaid's elk (1.4 MB), xlsx,
        // jspdf, all four locale packs, and an unused 1.2 MB logo — which
        // defeated route-level lazy loading for every first visit.
        globPatterns: [
          "index.html",
          "site.webmanifest",
          "favicon.*",
          "icon-*.png",
          "apple-touch-icon.png",
        ],
        globIgnores: ["**/stats.html", "**/*.map", "**/*.gz", "**/*.br"],
        // Belt and braces: nothing above the budget can sneak back into precache.
        maximumFileSizeToCacheInBytes: 1.5 * 1024 * 1024,
        // Adds the static import closure of `index.html` (~2 MB raw) so a cold
        // offline start still boots; route chunks stay lazy and are captured by
        // the `/assets/` CacheFirst runtime rule once a user visits them.
        manifestTransforms: [createEntryClosureTransform({ readManifest: readBuildManifest })],
        cleanupOutdatedCaches: true,
        skipWaiting: true,
        clientsClaim: true,
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api\//, /^\/uploads\//, /^\/health/],
        runtimeCaching: [
          {
            // Non-GET check is first so it short-circuits cheaply for mutations.
            // Order matters: this rule must remain before all caching rules.
            urlPattern: ({ url, request }) =>
              request.method !== "GET" ||
              url.pathname.startsWith("/api/") ||
              url.pathname.startsWith("/uploads/") ||
              url.pathname.startsWith("/health"),
            handler: "NetworkOnly",
          },
          // Google Fonts — pass through; browser caches them natively
          // and SW fetch would violate connect-src CSP
          {
            urlPattern: ({ url }) =>
              url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com",
            handler: "NetworkOnly",
          },
          {
            urlPattern: ({ url, request }) =>
              request.method === "GET" &&
              (url.pathname.startsWith("/assets/") ||
                /\.(?:js|css|woff2|woff|ttf|png|jpg|jpeg|svg|ico)$/i.test(url.pathname)),
            handler: "CacheFirst",
            options: {
              cacheName: "mms-static-assets",
              expiration: {
                maxEntries: 200,
                maxAgeSeconds: 30 * 24 * 60 * 60, // 30 days
              },
              cacheableResponse: {
                statuses: [200],
              },
              plugins: [createStaticAssetMimeGuardPlugin()],
            },
          },
          {
            urlPattern: ({ url, request }) =>
              request.method === "GET" &&
              (url.pathname === "/" ||
                url.pathname.endsWith(".html") ||
                url.pathname.endsWith(".webmanifest") ||
                url.pathname.endsWith("manifest.json")),
            handler: "StaleWhileRevalidate",
            options: {
              cacheName: "mms-html-manifest",
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 24 * 60 * 60, // 24 hours
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
    }),
  ],
});
