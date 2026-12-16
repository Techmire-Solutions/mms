import type { LucideIcon } from "lucide-react";
import type { AppTranslationKey } from "@mms/contracts";

export type ClassDetailTabId = "basics" | "people" | "fees" | "more";

export type ClassDetailDisclosureId = "admissionRules" | "schedule" | "budget" | "scholarship";

export interface ClassDetailTabItem {
  id: ClassDetailTabId;
  labelKey: AppTranslationKey;
  icon: LucideIcon;
}
