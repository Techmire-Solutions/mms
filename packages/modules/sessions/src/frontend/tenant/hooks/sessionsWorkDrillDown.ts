import { createModuleWorkDrillDown } from "@mms/fe-core/lib/createModuleWorkDrillDown";

export const SESSIONS_WORK_DRILLDOWN_EVENT = "sessions-work-drilldown";

export interface SessionsWorkDrillDown {
  /** Work status filter preset; omitted shows every status. */
  status?: string;
}

const { apply, consume } = createModuleWorkDrillDown<SessionsWorkDrillDown>({
  event: SESSIONS_WORK_DRILLDOWN_EVENT,
  storageKey: "mms_sessions_work_drilldown",
});

export const applySessionsWorkDrillDown = apply;
export const consumeSessionsWorkDrillDown = consume;
