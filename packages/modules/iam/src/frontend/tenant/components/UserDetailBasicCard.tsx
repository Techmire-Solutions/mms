import React from "react";
import {
  Shield,
  AlertTriangle,
  CheckCircle2,
  Phone,
  Mail,
  Send,
  MessageCircle,
} from "lucide-react";
import type { SystemUser } from "@mms/contracts";
import { useTranslation } from "@mms/fe-core/i18n";
import { Button } from "@mms/ui";
import { DetailSectionCard } from "@mms/fe-core/components/DetailSectionCard";
import { DetailAttributeRow } from "@mms/fe-core/components/DetailAttributeRow";

export interface UserDetailBasicCardProps {
  user: SystemUser;
  canMutate: boolean;
  canMessage?: boolean;
  fmtDate: (ts: string) => string;
  onCompose: (channel: "sms" | "whatsapp" | "email") => void;
  onVerifyEmail: () => void;
  verifyEmailPending: boolean;
}

export function UserDetailBasicCard({
  user,
  canMutate,
  canMessage = canMutate,
  fmtDate,
  onCompose,
  onVerifyEmail,
  verifyEmailPending,
}: UserDetailBasicCardProps): React.JSX.Element {
  const { t } = useTranslation();
  const composeChannel = (channel: "sms" | "whatsapp" | "email") => () => onCompose(channel);

  return (
    <DetailSectionCard
      title={t("users.detailBasic")}
      accentColor="info"
      className="divide-y divide-border/50 p-0"
    >
      <DetailAttributeRow
        variant="inset"
        icon={Shield}
        label={t("users.fieldName")}
        value={user.name}
      />
      <DetailAttributeRow
        variant="inset"
        icon={Mail}
        label={t("users.fieldContactEmail")}
        value={
          canMessage ? (
            <div className="flex items-center gap-1.5 justify-end">
              <span>{user.email}</span>
              <Button
                variant="capsSecondary"
                type="button"
                size="icon"
                onClick={composeChannel("email")}
                title={t("users.sendEmail")}
                aria-label={t("users.sendEmail")}
              >
                <Mail className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          ) : (
            user.email
          )
        }
      />
      <DetailAttributeRow
        variant="inset"
        icon={Mail}
        label={t("users.fieldLoginEmail")}
        value={
          <div>
            <span>{user.loginEmail?.trim() || user.email}</span>
            {user.loginEmail && user.loginEmail.toLowerCase() !== user.email.toLowerCase() ? (
              <p className="mt-1 text-xs text-muted-foreground">{t("users.loginEmailNote")}</p>
            ) : null}
          </div>
        }
      />
      <DetailAttributeRow
        variant="inset"
        icon={Shield}
        label={t("users.fieldEmailStatus")}
        value={
          user.emailVerifiedAt ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-success font-medium">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {t("users.emailVerified")} ({fmtDate(user.emailVerifiedAt)})
            </span>
          ) : (
            <div className="flex items-center justify-end gap-2">
              <span className="inline-flex items-center gap-1 text-xs text-warning font-medium">
                <AlertTriangle className="h-3.5 w-3.5" />
                {t("users.emailUnverified")}
              </span>
              {canMutate && (
                <Button
                  variant="capsSuccess"
                  type="button"
                  size="sm"
                  disabled={verifyEmailPending}
                  className="h-7 px-2.5 touch-target-coarse"
                  onClick={onVerifyEmail}
                >
                  <CheckCircle2 className="h-3.5 w-3.5 me-1" />
                  {t("users.actionVerifyEmail")}
                </Button>
              )}
            </div>
          )
        }
      />
      <DetailAttributeRow
        variant="inset"
        icon={Phone}
        label={t("users.fieldPhone")}
        value={
          canMessage && user.phone ? (
            <div className="flex items-center gap-1.5 justify-end">
              <span>{user.phone}</span>
              <Button
                variant="capsSuccess"
                type="button"
                size="icon"
                onClick={composeChannel("whatsapp")}
                title={t("messaging.channel.whatsapp")}
                aria-label={t("messaging.channel.whatsapp")}
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button
                variant="capsAccent"
                type="button"
                size="icon"
                onClick={composeChannel("sms")}
                title={t("users.sendSms")}
                aria-label={t("users.sendSms")}
              >
                <Send className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          ) : (
            user.phone || "—"
          )
        }
      />
      <DetailAttributeRow
        variant="inset"
        icon={Shield}
        label={t("users.detailMemberSince")}
        value={user.createdDate}
      />
      <DetailAttributeRow
        variant="inset"
        icon={Shield}
        label={t("users.colLastLogin")}
        value={fmtDate(user.lastLogin)}
      />
    </DetailSectionCard>
  );
}
