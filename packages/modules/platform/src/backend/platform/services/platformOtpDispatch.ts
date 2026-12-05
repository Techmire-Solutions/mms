import { resolvePlatformNotificationChannel } from "@mms/contracts";
import { logger } from "@mms/be-core/logger";
import { dispatchPlatformOtp, type PlatformOtpDispatchResult } from "./platformOtpService.js";
import { sendPlatformSms } from "./platformSmsService.js";
import { sendPlatformWhatsApp } from "./platformWhatsappService.js";
import { getPlatformSettings } from "./platformSettingsService.js";

/**
 * Shared platform OTP dispatch-channel fallback (mms-dry §2).
 *
 * Platform 2FA and platform password reset used to each carry a copy of this
 * block: SMS when the resolved channel allows it and the admin has a phone on
 * file, then email as the fallback (and for the `none` channel, which still
 * emails so local/dev flows stay usable). Callers only supply the per-flow
 * copy (body/subject/log label).
 */
export interface DispatchPlatformOtpAcrossChannelsInput {
  email: string;
  /** Admin phone; SMS is skipped when absent. */
  phone?: string | null;
  code: string;
  ttlMinutes: number;
  /** Log label for OTP email dispatch warnings. */
  logLabel: string;
  /** Full SMS body (flow-specific wording). */
  smsBody: string;
  /** Pino warn message when the SMS leg fails (flow-specific wording). */
  smsFailWarnMessage: string;
  /** Email subject (flow-specific wording). */
  emailSubject: string;
  /** Email body lines (flow-specific wording). */
  emailBodyLines: string[];
  /** Optional log label for the SMS-failure warning (2FA includes one). */
  smsFailLogLabel?: string;
}

export async function dispatchPlatformOtpAcrossChannels(
  input: DispatchPlatformOtpAcrossChannelsInput,
): Promise<PlatformOtpDispatchResult> {
  const channel = resolvePlatformNotificationChannel(getPlatformSettings());
  const smsAllowed = channel === "all" || channel === "both" || channel === "sms";
  const whatsappAllowed = channel === "all" || channel === "whatsapp";
  const emailAllowed =
    channel === "all" || channel === "both" || channel === "email" || channel === "none";
  let smsResult: { sent: boolean; reason?: string } = { sent: false };
  let whatsappResult: { sent: boolean; reason?: string } = { sent: false };
  let emailResult: PlatformOtpDispatchResult = { sent: false };

  if (smsAllowed && input.phone) {
    smsResult = await sendPlatformSms({
      to: input.phone,
      body: input.smsBody,
    });
    if (!smsResult.sent) {
      logger.warn(
        {
          channel,
          reason: smsResult.reason,
          ...(input.smsFailLogLabel ? { label: input.smsFailLogLabel } : {}),
        },
        input.smsFailWarnMessage,
      );
    }
  }

  if (whatsappAllowed && input.phone) {
    whatsappResult = await sendPlatformWhatsApp({
      to: input.phone,
      body: input.smsBody,
    });
    if (!whatsappResult.sent) {
      logger.warn(
        {
          channel,
          reason: whatsappResult.reason,
          ...(input.smsFailLogLabel ? { label: input.smsFailLogLabel } : {}),
        },
        input.smsFailWarnMessage,
      );
    }
  }

  if (
    emailAllowed ||
    (smsAllowed && !smsResult.sent) ||
    (whatsappAllowed && !whatsappResult.sent)
  ) {
    emailResult = await dispatchPlatformOtp({
      email: input.email,
      code: input.code,
      subject: input.emailSubject,
      bodyLines: input.emailBodyLines,
      ttlMinutes: input.ttlMinutes,
      logLabel: input.logLabel,
    });
  }

  return {
    sent: smsResult.sent || whatsappResult.sent || emailResult.sent,
    devCode: emailResult.devCode,
  };
}
