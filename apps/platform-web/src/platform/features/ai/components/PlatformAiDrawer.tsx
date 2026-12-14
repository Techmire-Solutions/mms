import React, { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Sparkles, Trash2 } from "lucide-react";
import { useTranslation } from "@mms/fe-core/i18n";
import { DetailDrawerShell } from "@mms/fe-core/components/DetailDrawerShell";
import { Button } from "@mms/ui";
import { usePlatformAiDiagnostics } from "@/platform/features/ai/hooks/usePlatformAiDiagnostics";
import { PlatformAiMessageList } from "@/platform/features/ai/components/PlatformAiMessageList";
import { PlatformAiPromptBar } from "@/platform/features/ai/components/PlatformAiPromptBar";
import type { PlatformAiSuggestion } from "@mms/contracts";

export interface PlatformAiDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  className?: string;
}

export function PlatformAiDrawer({
  isOpen,
  onClose,
  className,
}: PlatformAiDrawerProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { messages, isAnalyzing, askCopilot, quickPrompts, clearHistory } =
    usePlatformAiDiagnostics();

  const handleSuggestionClick = useCallback(
    (suggestion: PlatformAiSuggestion) => {
      if (suggestion.target) {
        navigate(suggestion.target);
        onClose();
      } else if (suggestion.actionType === "refresh") {
        askCopilot("Refresh telemetry metrics");
      }
    },
    [navigate, onClose, askCopilot],
  );

  if (!isOpen) return null;

  return (
    <DetailDrawerShell
      open
      onClose={onClose}
      title={t("platform.aiCopilotTitle")}
      subtitle={t("platform.aiCopilotSubtitle")}
      icon={Sparkles}
      side="end"
      size="lg"
      ariaLabel={t("platform.aiCopilotTitle")}
      className={className}
      headerActions={
        messages.length > 0 ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={clearHistory}
            aria-label={t("common.delete")}
            className="min-h-11 min-w-11 h-11 w-11 rounded-xl text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <Trash2 className="h-4 w-4" aria-hidden />
          </Button>
        ) : undefined
      }
      footer={
        <div className="w-full">
          <PlatformAiPromptBar
            onSend={askCopilot}
            isAnalyzing={isAnalyzing}
            quickPrompts={messages.length === 0 ? quickPrompts : []}
          />
        </div>
      }
    >
      <PlatformAiMessageList
        messages={messages}
        isAnalyzing={isAnalyzing}
        onSuggestionClick={handleSuggestionClick}
      />
    </DetailDrawerShell>
  );
}
