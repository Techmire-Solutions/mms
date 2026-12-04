import React from "react";
import { Badge, Button, Label, Switch, WidgetCard, cn } from "@mms/ui";
import { SEMANTIC_BADGE } from "@mms/fe-core/ui/semanticTone";
import { useTranslation } from "@mms/fe-core/i18n";
import type { PlatformGatewayStatusItem } from "@/platform/features/messaging/hooks/usePlatformGatewaysStatus";

export interface PlatformGatewayChannelCardProps {
  id: "sms" | "whatsapp" | "email";
  name: string;
  icon: React.ComponentType<{ className?: string }>;
  item: PlatformGatewayStatusItem;
  isEnabled: boolean;
  isSelected: boolean;
  canWrite: boolean;
  onSelect: () => void;
  onToggleDelivery: (enabled: boolean) => void;
}

export function PlatformGatewayChannelCard({
  id,
  name,
  icon: Icon,
  item,
  isEnabled,
  isSelected,
  canWrite,
  onSelect,
  onToggleDelivery,
}: PlatformGatewayChannelCardProps): React.JSX.Element {
  const { t } = useTranslation();

  const statusBadge = item.isConnected ? (
    <Badge variant="outline" className={`text-3xs font-medium ${SEMANTIC_BADGE.success}`}>
      {t("messaging.gateways.connected")}
    </Badge>
  ) : item.isConfigured ? (
    <Badge variant="outline" className={`text-3xs font-medium ${SEMANTIC_BADGE.warning}`}>
      {t("messaging.gateways.configured")}
    </Badge>
  ) : (
    <Badge variant="outline" className={`text-3xs font-medium ${SEMANTIC_BADGE.muted}`}>
      {t("messaging.gateways.notConfigured")}
    </Badge>
  );

  return (
    <WidgetCard
      className={cn(
        "flex flex-col justify-between space-y-3 transition-all",
        isSelected && "ring-2 ring-primary border-primary/50 shadow-sm",
      )}
      accentColor={item.isConnected ? "success" : item.isConfigured ? "warning" : undefined}
    >
      <div className="p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-muted text-muted-foreground">
              <Icon className="h-4 w-4" />
            </div>
            <span className="text-xs font-semibold">{name}</span>
          </div>
          {statusBadge}
        </div>

        <div className="text-2xs text-muted-foreground space-y-0.5">
          <div className="flex justify-between">
            <span className="opacity-70">{t("messaging.gateways.provider")}:</span>
            <span className="font-medium text-foreground capitalize">{item.provider || "—"}</span>
          </div>
          <div className="flex justify-between">
            <span className="opacity-70">{t("messaging.gateways.sender")}:</span>
            <span className="font-mono text-foreground truncate max-w-36">
              {item.sender || "—"}
            </span>
          </div>
          {item.lastError ? (
            <div className="truncate font-medium text-destructive" title={item.lastError}>
              {t("messaging.gateways.lastError")}: {item.lastError}
            </div>
          ) : null}
        </div>

        <div className="flex items-center justify-between pt-1 border-t border-border/50 text-2xs">
          <Label
            htmlFor={`platform-delivery-toggle-${id}`}
            className="text-2xs font-medium cursor-pointer"
          >
            {t("messaging.gateways.deliveryStatus")}
          </Label>
          <Switch
            id={`platform-delivery-toggle-${id}`}
            checked={isEnabled}
            onCheckedChange={onToggleDelivery}
            disabled={!canWrite}
          />
        </div>
      </div>

      <div className="px-3.5 pb-3.5">
        <Button
          type="button"
          variant={isSelected ? "secondary" : "outline"}
          size="sm"
          className="w-full min-h-11 text-xs justify-center cursor-pointer"
          onClick={onSelect}
        >
          {t("messaging.gateways.configureGateway")}
        </Button>
      </div>
    </WidgetCard>
  );
}
