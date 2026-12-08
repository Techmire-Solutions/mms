import type React from "react";
import { useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import { Check, Info } from "lucide-react";
import {
  isRbacModuleEnabled,
  rbacModuleLabel,
  workspaceRoleDescription,
  workspaceRoleLabel,
  type WorkspaceRole,
} from "@mms/contracts";
import { Button } from "@mms/ui";
import { Badge } from "@mms/ui";
import { useTranslation } from "@mms/fe-core/i18n";
import { useReducedMotion } from "@mms/fe-core/tenant";
import { useGlobalSettings } from "../host/useGlobalSettings";
import { cn } from "@mms/ui";
import { CARD_STRIPE_BASE, CARD_STRIPE_INSET } from "@mms/fe-core/ui/semanticTone";

interface RoleCardProps {
  role: WorkspaceRole;
  selected: boolean;
  onSelect: (id: string) => void;
  /**
   * Roving tab stop: only the checked radio (or the first when none is checked)
   * belongs to the Tab order, and arrow keys move between options.
   */
  tabbable?: boolean;
  onArrowNavigate?: (direction: "next" | "prev") => void;
}

export function RoleCard({
  role,
  selected,
  onSelect,
  tabbable = true,
  onArrowNavigate,
}: RoleCardProps): React.JSX.Element {
  const { t } = useTranslation();
  const globalSettings = useGlobalSettings();
  const reducedMotion = useReducedMotion();
  const [showPerms, setShowPerms] = useState(false);
  const permsId = `role-perms-${role.id}`;

  return (
    <div
      className={cn(
        "relative overflow-hidden group/card rounded-xl border-2 transition-all select-none",
        CARD_STRIPE_INSET,
        selected
          ? "border-primary bg-primary/5 shadow-xs"
          : "border-border bg-card hover:border-primary/40 hover:bg-muted/20",
      )}
    >
      <div
        aria-hidden="true"
        className={cn(
          CARD_STRIPE_BASE,
          selected ? "bg-primary" : "bg-primary/30 group-hover/card:bg-primary/50",
          "transition-colors duration-150 ease-out",
        )}
      />
      <div className="p-3 flex items-start gap-3">
        <Button
          type="button"
          variant="ghost"
          role="radio"
          aria-checked={selected}
          data-role-id={role.id}
          tabIndex={tabbable ? 0 : -1}
          onClick={() => onSelect(role.id)}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" || event.key === "ArrowRight") {
              event.preventDefault();
              onArrowNavigate?.("next");
            } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
              event.preventDefault();
              onArrowNavigate?.("prev");
            }
          }}
          className="h-auto min-w-0 flex-1 cursor-pointer select-none justify-start gap-3 whitespace-normal rounded-lg p-0 text-start font-normal shadow-none hover:bg-transparent active:scale-100 active:bg-transparent focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-0"
        >
          <span
            className={cn(
              "w-4 h-4 mt-0.5 rounded border-2 flex items-center justify-center flex-shrink-0 transition-all",
              selected ? "bg-primary border-primary" : "border-border",
            )}
            aria-hidden="true"
          >
            {selected && <Check className="w-2.5 h-2.5 text-primary-foreground" />}
          </span>
          <span className="flex-1 min-w-0">
            <Badge pill tone="primary" className="px-2 font-bold bg-primary/15 border-primary/30">
              {workspaceRoleLabel(role, t)}
            </Badge>
            <span className="block text-xs text-muted-foreground mt-1">
              {workspaceRoleDescription(role, t)}
            </span>
          </span>
        </Button>
        <Button
          type="button"
          variant="link"
          aria-expanded={showPerms}
          aria-controls={permsId}
          onClick={() => setShowPerms((visible) => !visible)}
          className="shrink-0 text-xs text-primary font-semibold flex items-center gap-0.5 hover:underline min-h-11 px-2 shadow-none"
        >
          <Info className="w-3.5 h-3.5" aria-hidden />{" "}
          {showPerms ? t("users.addHidePermissions") : t("users.addShowPermissions")}
        </Button>
      </div>

      <AnimatePresence>
        {showPerms && (
          <m.div
            id={permsId}
            initial={reducedMotion ? false : { height: 0 }}
            animate={{ height: "auto" }}
            exit={reducedMotion ? { opacity: 0 } : { height: 0 }}
            transition={reducedMotion ? { duration: 0 } : { duration: 0.2 }}
            className="overflow-hidden border-t border-border"
          >
            <div className="p-3 grid grid-cols-1 gap-1 sm:grid-cols-2">
              {Object.entries(role.permissions || {})
                .filter(([moduleId]) =>
                  isRbacModuleEnabled(moduleId, globalSettings.enabledModules),
                )
                .map(([moduleId, permissions]) => (
                  <div key={moduleId} className="text-xs text-muted-foreground">
                    <span className="font-semibold text-foreground">
                      {rbacModuleLabel(moduleId, t)}:
                    </span>{" "}
                    {permissions
                      .map((permissionAction) => t(`users.permission.${permissionAction}`))
                      .join(", ")}
                  </div>
                ))}
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
