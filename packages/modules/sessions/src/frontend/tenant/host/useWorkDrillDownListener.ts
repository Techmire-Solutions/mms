import { getSessionsHost } from "../host.js";

export function useWorkDrillDownListener<F extends object>(
  event: string,
  consume: () => F | null,
  onApply: (filter: F) => void,
): void {
  getSessionsHost().useWorkDrillDownListener(event, consume, onApply);
}
