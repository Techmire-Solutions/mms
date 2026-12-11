# SSR-island spike (ADR-026): server-rendered first paint

Status: **spike complete, header-level SSR is neutral.** Kept in the repo as the
measured starting point for full dashboard SSR, not as a production server.

## What it does

`server.mjs` is a TLS/HTTP-2 edge for the built tenant app that behaves exactly like
the static edge, except one switch:

| `SSR_ISLAND_ENRICH` | document served                                                                                                                                                      |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `0` (default)       | the built `index.html`, untouched                                                                                                                                    |
| `1`                 | the same document with the boot island filled from `/api/auth/session` and `/api/workspace/by-subdomain/:tenant` — tenant name in the top bar, tagline in the banner |

It never hydrates: React replaces the island as it does today, and a painted node
keeps its LCP entry after removal (`perf/SCORE-MODEL.md` §18). **Fail-open is the
contract** — any timeout or error serves the untouched document, so the renderer can
never be slower or less available than the static edge.

```bash
SSR_ISLAND_ENRICH=1 \
SSR_ISLAND_CERT=/path/cert.pem SSR_ISLAND_KEY=/path/key.pem \
SSR_ISLAND_API=http://127.0.0.1:3000 \
node scripts/perf/ssr-island/server.mjs
```

| variable                | default                 | meaning                            |
| ----------------------- | ----------------------- | ---------------------------------- |
| `SSR_ISLAND_PORT`       | `4184`                  | listen port (127.0.0.1)            |
| `SSR_ISLAND_DIST`       | `apps/tenant-web/dist`  | built app                          |
| `SSR_ISLAND_API`        | `http://127.0.0.1:3000` | API upstream for data and proxying |
| `SSR_ISLAND_ENRICH`     | `0`                     | fill the island                    |
| `SSR_ISLAND_TIMEOUT_MS` | `400`                   | data budget before failing open    |

## Measured result (authenticated Home, devtools throttle, 2 runs/arm)

| arm                                      | perf        | FCP            | LCP                  | SI               |
| ---------------------------------------- | ----------- | -------------- | -------------------- | ---------------- |
| static document (plain)                  | 0.97 / 0.98 | 975 / 967 ms   | = FCP                | 4,230 / 3,890 ms |
| island enriched with **greeting**        | 0.94 / 0.93 | 1,117 / 958 ms | **2,668 / 2,831 ms** | 4,159 / 4,076 ms |
| island enriched with name + tagline only | 0.98 / 0.97 | 1,025 / 997 ms | = FCP                | 3,936 / 4,169 ms |

Two conclusions, both negative and both useful:

1. **Replacing the heading with the real greeting regresses LCP** (975 → ~2,700 ms).
   The generic copy is deliberately longer than the dashboard's greeting; a shorter
   real greeting lets the app's later content become the largest element again.
   `enrich.mjs` therefore only replaces the heading when the greeting is at least as
   long as the current text.
2. **Enriching the header does not move Speed Index.** Name and tagline are small
   text; Speedline progress is dominated by the skeleton cards and the dashboard
   that replaces them. Measured SI stayed at ~4,000 in both arms.

So header-level SSR is not the lever. Moving SI needs the **dashboard's own first
commit** (KPI values, real cards) rendered into the document so the client's first
commit adds nothing larger — i.e. full SSR of the authenticated landing view, which
requires session-scoped React rendering and its data queries.

## What full SSR would need (before any code)

- a Node renderer process behind Apache for the tenant host (`mod_proxy`), keeping
  static assets and `/api` on the current paths;
- a canary hostname (e.g. `perf.dq…`) so the spike never serves the live dashboard;
- acceptance of the maintenance surface: SSR-safe components, hydration parity and a
  new class of mismatch bugs;
- the ADR-026 go/no-go gate re-run on the canary: median of 3 devtools-throttled
  runs with **SI ≤ ~1,300 ms** (today ~4,000).

## Verification

`scripts/perf/ssr-island-enrich.test.cjs` covers replacement, HTML escaping, the
short-greeting guard, missing data/anchors, and that only header content leaves the
API payload (no email/role).
