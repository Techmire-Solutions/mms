/**
 * Type-safe @ts-rest/react-query client bound to the shared rootContract.
 * All requests flow through the existing `apiFetch` transport — preserving
 * CSRF headers, auth-refresh, request-ID, and timeout behaviour.
 */
import { initTsrReactQuery } from "@ts-rest/react-query/v5";
import { initClient } from "@ts-rest/core";
import type { RootContract } from "@mms/contracts";
import { apiFetch, resolveApiUrl } from "./client";
import { apiContractError } from "./contractError";
import { runtimeRouter } from "./runtimeContract";

type TsrFetcherArgs = {
  path: string;
  method: string;
  body?: unknown;
  rawBody?: unknown;
  headers: Record<string, string>;
  route: unknown;
  signal?: AbortSignal | null;
};

async function tsrApiFetcher(args: TsrFetcherArgs): Promise<{
  status: number;
  body: unknown;
  headers: Headers;
}> {
  const { path, method, body, rawBody, headers } = args;
  const url = resolveApiUrl(path);

  const requestBody: BodyInit | undefined =
    rawBody instanceof FormData
      ? rawBody
      : typeof body === "string"
        ? body
        : body !== undefined
          ? JSON.stringify(body)
          : undefined;

  const res = await apiFetch(url, {
    method,
    body: requestBody,
    headers: headers as HeadersInit,
    signal: args.signal,
  });

  let parsed: unknown;
  const contentType = res.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    parsed = await res.json().catch(() => null);
  } else {
    parsed = await res.text().catch(() => "");
  }

  if (res.status === 401 || res.status === 403) {
    const isCredentialEndpoint =
      path.includes("/auth/change-password") || path.includes("/auth/login-email");
    if (!isCredentialEndpoint) {
      throw apiContractError(
        { status: res.status, body: parsed, headers: res.headers },
        `Authentication error (${res.status})`,
      );
    }
  }

  return { status: res.status, body: parsed, headers: res.headers };
}

/**
 * Structural view of the ts-rest react-query hooks container.
 *
 * WHY: @ts-rest 3.52.1's recursive `TsRestReactQueryHooksContainer` +
 * `ClientInferResponses` conditionals fail to instantiate against the 24-domain
 * root contract (and even a single heavy domain) under this TS toolchain, so
 * every `tsrClient.<domain>.<route>.useQuery/useMutation(...)` call degraded to
 * a non-callable union. That forced ~288 per-call
 * `@ts-expect-error - TS union discrimination limit with ts-rest` suppressions
 * across the feature hooks.
 *
 * Instead of 288 escapes, the container is widened ONCE here, in this reviewed
 * file. The requests are unchanged — the hooks still run through the same
 * `tsrApiFetcher` transport (CSRF / auth-refresh / request-id preserved) — and
 * feature code keeps reading the response envelope (`.data.{status,body,headers}`)
 * as before. Narrowing to domain types stays with the shared-contract SSOT.
 * See ADR-010.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- single documented ts-rest type escape (ADR-010)
type TsrHookOptions = Record<string, any>;
// The hooks' results are widened to `any` (not `unknown`): consumers spread the
// result object and read arbitrary envelope/result fields, exactly as they did
// when the per-call `@ts-expect-error` degraded the types. `unknown` would break
// spreads (index signatures do not spread) — see ADR-010.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- single documented ts-rest type escape (ADR-010)
type TsrHookResult = any;
/**
 * A hook entry also acts as a namespace: ts-rest contracts may nest routers
 * (e.g. `contacts.picker.search`), and `recursiveInit` in
 * `@ts-rest/react-query` builds matching nested hook containers at runtime.
 * The index signature keeps that depth expressible without per-call casts.
 */
interface TsrHookGroupNamespace {
  [routeOrGroup: string]: TsrHookGroup;
}
type TsrHookGroup = TsrHookGroupNamespace & {
  useQuery: (options: TsrHookOptions) => TsrHookResult;
  useMutation: (options?: TsrHookOptions) => TsrHookResult;
};
type TsrHooksContainer = Record<string, Record<string, TsrHookGroup>>;

/**
 * The router the ts-rest clients recurse over.
 *
 * WHY not `rootContract`: importing the contract barrel drags all ~48 domains'
 * Zod schemas into the initial payload (`tsRest-*.js`, ~60 KiB brotli). The
 * clients only read `method`, `path`, `Object.keys(responses)` and
 * `contentType`, so `runtimeRouter` supplies exactly those, generated from the
 * contract (`scripts/generate-runtime-contract.mjs`) and drift-guarded by
 * `packages/contracts/src/contracts/runtimeContract.test.ts`. The cast keeps the
 * generic argument identical to `rootContract`, so hook typing is unchanged.
 */
const clientRouter = runtimeRouter as unknown as RootContract;

export const tsrClient = initTsrReactQuery(clientRouter, {
  baseUrl: typeof window !== "undefined" ? window.location.origin : "",
  api: tsrApiFetcher,
}) as unknown as TsrHooksContainer;

/**
 * Typed structural view over the direct-call client.
 *
 * WHY not the contract-generic `Client` type: @ts-rest 3.52.1 route
 * classification fails under TS 5.9 instantiation (even single-route contracts
 * do not satisfy `AppRoute`), so contract-generic clients degrade to
 * non-callable unions. Instead of `any`, callers get `unknown` request bodies
 * and responses — narrowing against the shared-contract SSOT happens at the
 * call site with explicit casts (unknown + narrowing, never any).
 */
type ApiCallArgs = {
  query?: object;
  params?: object;
  body?: unknown;
  rawBody?: unknown;
  extraHeaders?: Record<string, string>;
  fetchOptions?: { signal?: AbortSignal };
  signal?: AbortSignal;
};
type ApiCallResponse = { status: number; body: unknown; headers: Headers };
type ApiContract = Record<string, Record<string, (args?: ApiCallArgs) => Promise<ApiCallResponse>>>;

export const apiContract = initClient(clientRouter, {
  baseUrl: typeof window !== "undefined" ? window.location.origin : "",
  api: tsrApiFetcher,
}) as unknown as ApiContract;
