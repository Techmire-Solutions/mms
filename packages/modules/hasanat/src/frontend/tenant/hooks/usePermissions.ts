import { useHasanatDataHost } from "../host.js";

export function usePermissions() {
  return useHasanatDataHost().usePermissions() as {
    can: (permission: string) => boolean;
    permissions?: readonly string[];
  };
}

export function useModulePermissions(manifest: unknown) {
  return useHasanatDataHost().useModulePermissions(manifest) as Record<string, boolean>;
}
