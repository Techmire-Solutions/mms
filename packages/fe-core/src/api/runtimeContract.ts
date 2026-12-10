/**
 * @file runtimeContract.ts
 * @description Runtime ts-rest router built from the generated route table.
 *
 * WHY: `initClient` / `initTsrReactQuery` read only `route.method`,
 * `route.path`, `Object.keys(route.responses)` and `route.contentType`. Passing
 * the real `rootContract` therefore pulls all ~48 domains' Zod schemas into the
 * boot chunk. `runtimeContractRoutes` carries just those fields, so the contract
 * barrel (and Zod with it) leaves the initial payload. Types are unaffected —
 * `@mms/fe-core/api/tsRest` still types the clients from `RootContract`.
 *
 * Regenerate the table with
 * `pnpm --filter @mms/contracts generate:runtime-contract`.
 */
import { runtimeContractRoutes } from "@mms/contracts/runtime-contract";

/** One ts-rest route node, narrowed to the fields the clients actually read. */
export type RuntimeRouteNode = {
  method: string;
  path: string;
  responses: Record<string, unknown>;
  contentType?: string;
};

/**
 * `responses` values are never read by the client (response validation is off
 * and `throwOnUnknownStatus` is false), only its keys. Routes sharing a status
 * signature therefore share one frozen map instead of one object each.
 */
const responseMaps = new Map<string, Record<string, unknown>>();

function responsesFor(statusSignature: string): Record<string, unknown> {
  const cached = responseMaps.get(statusSignature);
  if (cached) return cached;
  const map = Object.freeze(
    Object.fromEntries(
      statusSignature
        .split(",")
        .filter(Boolean)
        .map((status) => [status, Object.freeze({ status: Number(status) })]),
    ),
  );
  responseMaps.set(statusSignature, map);
  return map;
}

/**
 * Expands the flat `"group.route": "<METHOD> <path> <statuses>[ <contentType>]"`
 * table back into the nested router shape ts-rest recurses over.
 */
export function buildRuntimeRouter(
  table: Readonly<Record<string, string>> = runtimeContractRoutes,
): Record<string, unknown> {
  const root: Record<string, unknown> = {};
  const groups = new Map<string, Record<string, unknown>>([["", root]]);

  const groupFor = (dottedPath: string): Record<string, unknown> => {
    const cached = groups.get(dottedPath);
    if (cached) return cached;
    const cut = dottedPath.lastIndexOf(".");
    const parent = groupFor(cut === -1 ? "" : dottedPath.slice(0, cut));
    const node: Record<string, unknown> = {};
    parent[dottedPath.slice(cut + 1)] = node;
    groups.set(dottedPath, node);
    return node;
  };

  for (const [key, spec] of Object.entries(table)) {
    const [method, path, statuses, contentType] = spec.split(" ");
    const node: RuntimeRouteNode = { method, path, responses: responsesFor(statuses) };
    if (contentType) node.contentType = contentType;
    const cut = key.lastIndexOf(".");
    groupFor(cut === -1 ? "" : key.slice(0, cut))[key.slice(cut + 1)] = node;
  }

  return root;
}

/** The router handed to `initTsRestReactQuery` / `initClient`. */
export const runtimeRouter: Record<string, unknown> = buildRuntimeRouter();
