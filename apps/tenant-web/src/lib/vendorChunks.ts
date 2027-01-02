/**
 * Vendor chunk grouping — the single source of truth shared by Vite's two
 * bundler configs.
 *
 * `vite.config.ts` produces these groups twice: once as a Rollup `manualChunks`
 * function and once as a Rolldown `codeSplitting.groups` array. Keeping the two
 * hand-written tables in sync was error-prone (ordering had already diverged),
 * so both are DERIVED from {@link VENDOR_CHUNK_GROUPS} here.
 *
 * Build-only: nothing in the runtime app imports this module, so it is not part
 * of the client bundle.
 */

export interface VendorChunkGroup {
  /** Output chunk name (e.g. `vendor-react`). */
  name: string;
  /** Matches resolved module ids on both POSIX and Windows separators. */
  test: RegExp;
  /** Higher wins when two groups could match (they are kept disjoint). */
  priority: number;
}

export const VENDOR_CHUNK_GROUPS: readonly VendorChunkGroup[] = [
  {
    name: "vendor-react",
    // `use-sync-external-store` is a tiny React-adjacent primitive used by both
    // Recharts and TanStack Table. Grouping it here keeps table-only pages from
    // importing the whole charts vendor chunk just for this symbol.
    test: /node_modules[\\/](?:react|react-dom|scheduler|react-router|react-router-dom|use-sync-external-store)[\\/]/,
    priority: 50,
  },
  {
    name: "vendor-query",
    test: /node_modules[\\/]@tanstack[\\/]react-query[\\/]/,
    priority: 45,
  },
  {
    name: "vendor-virtual",
    test: /node_modules[\\/]@tanstack[\\/]react-virtual[\\/]/,
    priority: 44,
  },
  {
    name: "vendor-crop",
    test: /node_modules[\\/]react-easy-crop[\\/]/,
    priority: 42,
  },
  {
    name: "vendor-ui-core",
    test: /node_modules[\\/](?:@radix-ui[\\/]react-(?:slot|compose-refs)|lucide-react|clsx|tailwind-merge|class-variance-authority)[\\/]/,
    priority: 41,
  },
  {
    // Radix internals shared by every widget group below. A chunk group also captures
    // its modules' dependencies, so without this group they land in `vendor-ui-form`
    // and the authenticated shell downloads slider/checkbox/switch just to reach them.
    name: "vendor-ui-base",
    test: /node_modules[\\/]@radix-ui[\\/](?:utils|primitive|number|react-(?:primitive|context|presence|id|direction|collection|use-[^\\/]+))[\\/]/,
    priority: 40.5,
  },
  {
    // Shell overlays (avatar, tooltip, popover, dropdown-menu) and shared overlay
    // internals (popper, portal, dismissable-layer, focus-scope, roving-focus,
    // floating-ui, react-remove-scroll). Placed above `vendor-ui-form` and
    // `vendor-ui-dialog` so Rolldown's recursive dependency capture keeps those
    // shared internals here rather than pulling lazy form/select/dialog chunks
    // into the authenticated boot closure.
    name: "vendor-ui",
    test: /node_modules[\\/](?:@radix-ui[\\/](?!react-(?:checkbox|label|switch|slider|radio-group|select|dialog|alert-dialog)[\\/])[^\\/]+|@floating-ui|react-remove-scroll|aria-hidden)[\\/]/,
    priority: 40,
  },
  {
    // Lazily loaded form widgets — not used by the authenticated shell or Home.
    name: "vendor-ui-form",
    test: /node_modules[\\/]@radix-ui[\\/]react-(?:checkbox|label|switch|slider|radio-group|select)[\\/]/,
    priority: 39.5,
  },
  {
    // Dialog + alert-dialog are mounted only by interaction surfaces (session
    // timeout, confirm dialogs). A dedicated chunk lets those surfaces lazy-load
    // without dragging the shell's always-on overlay primitives (avatar, tooltip,
    // popover, dropdown) along with them — and vice versa.
    name: "vendor-ui-dialog",
    test: /node_modules[\\/]@radix-ui[\\/]react-(?:dialog|alert-dialog)[\\/]/,
    priority: 39,
  },
  {
    name: "vendor-motion",
    test: /node_modules[\\/]framer-motion[\\/]/,
    priority: 35,
  },
  {
    // Recharts 3 dropped its internal Redux dependency.
    // @reduxjs/toolkit removed — add it back if the app adopts Redux directly.
    // d3-[^\\/]+ matches full package names (d3-scale) not just the prefix.
    name: "vendor-charts",
    test: /node_modules[\\/](?:recharts|victory-vendor|d3-[^\\/]+)[\\/]/,
    priority: 30,
  },
  {
    name: "vendor-validation",
    test: /node_modules[\\/](?:zod|@ts-rest)[\\/]/,
    priority: 20,
  },
  {
    name: "mms-i18n-en",
    test: /packages[\\/]contracts[\\/]dist[\\/]i18n[\\/]appTranslationsEnCore\./,
    priority: 5,
  },
  {
    // The deferred half of the core dictionary (admin/settings strings). The
    // tenant app imports it dynamically on the first miss the route subsets
    // cannot answer, so it must not share the boot chunk.
    name: "mms-i18n-en-core-deferred",
    test: /packages[\\/]contracts[\\/]dist[\\/]i18n[\\/]appTranslationsEnCoreDeferred/,
    priority: 5,
  },
  {
    // Loaded after authentication; kept separate from the core chunk so the
    // login/entry payload never pays for tenant module strings.
    name: "mms-i18n-en-modules",
    test: /packages[\\/]contracts[\\/]dist[\\/]i18n[\\/]appTranslationsEnModules/,
    priority: 5,
  },
  {
    name: "mms-i18n-ar",
    test: /packages[\\/]contracts[\\/]dist[\\/]i18n[\\/]appTranslationsAr/,
    priority: 5,
  },
  {
    name: "mms-i18n-ur",
    test: /packages[\\/]contracts[\\/]dist[\\/]i18n[\\/]appTranslationsUr/,
    priority: 5,
  },
  {
    name: "mms-i18n-fa",
    test: /packages[\\/]contracts[\\/]dist[\\/]i18n[\\/]appTranslationsFa/,
    priority: 5,
  },
];

/** Groups in resolution precedence order (highest priority first). */
const PRIORITY_SORTED_GROUPS = [...VENDOR_CHUNK_GROUPS].sort((a, b) => b.priority - a.priority);

/**
 * Rollup `manualChunks(id)`: the highest-priority matching chunk, else
 * `undefined` (Vite then applies its default splitting).
 */
export function manualVendorChunk(id: string): string | undefined {
  for (const group of PRIORITY_SORTED_GROUPS) {
    if (group.test.test(id)) return group.name;
  }
  return undefined;
}

/** Rolldown `codeSplitting.groups` — same table, plain `{ name, test, priority }`. */
export function rolldownChunkGroups(): VendorChunkGroup[] {
  return VENDOR_CHUNK_GROUPS.map((group) => ({
    name: group.name,
    test: group.test,
    priority: group.priority,
  }));
}
