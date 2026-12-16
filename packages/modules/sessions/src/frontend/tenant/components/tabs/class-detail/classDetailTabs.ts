import { GraduationCap, SlidersHorizontal, UserCheck, Wallet } from "lucide-react";
import type { ClassDetailTabItem } from "./types";

/** Class detail FormModal tabs (navigation order is also the validation-jump priority). */
export const CLASS_DETAIL_TABS: readonly ClassDetailTabItem[] = [
  { id: "basics", labelKey: "sessions.classes.detail.tab.basics", icon: GraduationCap },
  { id: "people", labelKey: "sessions.classes.detail.tab.people", icon: UserCheck },
  { id: "fees", labelKey: "sessions.classes.detail.tab.fees", icon: Wallet },
  { id: "more", labelKey: "sessions.classes.detail.tab.more", icon: SlidersHorizontal },
];
