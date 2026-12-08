import {
  TENANT_PASSWORD_OTP_TTL_MINUTES,
  buildTenantUrl,
  canSendEmailNotifications,
  canSendSmsNotifications,
  canSendWhatsAppNotifications,
  resolveAppDomainForRequest,
  resolveNotificationChannel,
} from "@mms/contracts";
import { loadGlobalSettings } from "../globalSettingsService.js";
import { sendTenantEmail } from "../email/emailService.js";
import { sendPlatformEmail } from "@mms/mod-platform/backend/platform/services";
import { sendTenantSms } from "../sms/smsService.js";
import { sendTenantWhatsApp } from "../whatsapp/whatsappService.js";
import { getContactById } from "@mms/mod-contacts/backend/services";
import type { StoredUser } from "./userService.js";
import { logger } from "../../lib/logger.js";

const WELCOME_EMAIL_FAILURE_MESSAGES: Record<string, string> = {
  notifications_disabled: "Email notifications are turned off in Messaging → Setup → Preferences.",
  not_configured: "No outgoing mail server is configured in Messaging → Setup → Preferences.",
};

function escapeHtml(raw: string): string {
  return raw
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function buildTenantActivationLink(subdomain: string, origin: string, email?: string): string {
  const path = email
    ? `/forgot-password?activate=1&email=${encodeURIComponent(email)}`
    : "/forgot-password?activate=1";
  try {
    const raw =
      origin.startsWith("http://") || origin.startsWith("https://") ? origin : `http://${origin}`;
    const parsed = new URL(raw);
    const isLocalhost =
      parsed.hostname === "localhost" ||
      parsed.hostname.endsWith(".localhost") ||
      parsed.hostname === "127.0.0.1" ||
      /^127\.\d+\.\d+\.\d+$/.test(parsed.hostname);

    const appDomain = isLocalhost
      ? "localhost"
      : resolveAppDomainForRequest(parsed.hostname, process.env.MMS_APP_DOMAIN);

    return buildTenantUrl(subdomain, path, {
      appDomain,
      protocol: parsed.protocol,
      port: parsed.port || null,
    });
  } catch {
    return `${origin.replace(/\/$/, "")}${path}`;
  }
}

/**
 * Sends a plain, tokenless "welcome" link for a newly-created (invite-method) user.
 * Supports email, SMS, or both depending on workspace notification settings.
 * Never throws — reports `sent`.
 */
export async function sendTenantWelcomeEmail(input: {
  workspaceSubdomain: string;
  email: string;
  name: string;
  origin: string;
  phone?: string;
}): Promise<{ sent: boolean; error?: string }> {
  const link = buildTenantActivationLink(input.workspaceSubdomain, input.origin, input.email);
  const safeName = escapeHtml(input.name);
  const safeLink = escapeHtml(link);
  const htmlBody = `<p>Hi ${safeName},</p><p>You've been added as a user. Activate your account and set your password:</p><p><a href="${safeLink}">${safeLink}</a></p>`;
  const settings = await loadGlobalSettings();
  const channel = resolveNotificationChannel(settings);
  const text = `Hi ${input.name},\n\nYou've been added as a user on MMS. Activate your account and set your password:\n${link}`;

  let emailSent = false;
  let smsSent = false;
  let whatsappSent = false;
  let error: string | undefined;

  if (canSendEmailNotifications(settings) || channel === "none") {
    let result = await sendTenantEmail({
      to: input.email,
      subject: `You're invited to join ${input.workspaceSubdomain} on MMS`,
      text,
      html: htmlBody,
    });

    if (
      !result.sent &&
      (result.reason === "not_configured" || result.reason === "notifications_disabled")
    ) {
      const platformResult = await sendPlatformEmail({
        to: input.email,
        subject: `You're invited to join ${input.workspaceSubdomain} on MMS`,
        text,
        html: htmlBody,
      });
      if (platformResult.sent) {
        result = { sent: true };
      }
    }

    emailSent = Boolean(result.sent);
    if (!result.sent) {
      error =
        result.message ||
        (result.reason && WELCOME_EMAIL_FAILURE_MESSAGES[result.reason]) ||
        "The welcome email could not be sent.";
      logger.warn(
        { email: input.email, reason: result.reason, error },
        "Tenant welcome email failed to send",
      );
    }
  }

  if (canSendSmsNotifications(settings) && input.phone) {
    const result = await sendTenantSms({ to: input.phone, body: text }, settings);
    smsSent = Boolean(result.sent);
    if (!result.sent) {
      logger.warn(
        { phone: input.phone, reason: result.reason },
        "Tenant welcome SMS failed to send",
      );
    }
  }

  if (canSendWhatsAppNotifications(settings) && input.phone) {
    const result = await sendTenantWhatsApp({ to: input.phone, body: text }, settings);
    whatsappSent = Boolean(result.sent);
    if (!result.sent) {
      logger.warn(
        { phone: input.phone, reason: result.reason },
        "Tenant welcome WhatsApp failed to send",
      );
    }
  }

  const sent = emailSent || smsSent || whatsappSent;
  if (!sent && process.env.NODE_ENV !== "production") {
    logger.info({ email: input.email, link }, "Tenant welcome link (dev, not sent)");
  }

  return { sent, error: sent ? undefined : error };
}

/**
 * Dispatches one-time verification code for password reset via active notification channels
 * (email, SMS, WhatsApp, or any combination).
 */
export async function dispatchTenantPasswordOtp(
  email: string,
  user: StoredUser,
  code: string,
): Promise<void> {
  const settings = await loadGlobalSettings();
  const channel = resolveNotificationChannel(settings);
  const text = `Your verification code is ${code}. It expires in ${TENANT_PASSWORD_OTP_TTL_MINUTES} minutes.\n\nIf you didn't request this, you can ignore this message.`;

  let emailSent = false;
  let smsSent = false;
  let whatsappSent = false;

  const safeCode = escapeHtml(code);
  const codeHtml = `<p>Your verification code is <strong>${safeCode}</strong>.</p><p>It expires in ${TENANT_PASSWORD_OTP_TTL_MINUTES} minutes.</p><p>If you didn't request this, you can ignore this email.</p>`;

  if (canSendEmailNotifications(settings) || channel === "none") {
    let res = await sendTenantEmail({
      to: email,
      subject: "Your MMS verification code",
      text,
      html: codeHtml,
    });

    if (!res.sent && (res.reason === "not_configured" || res.reason === "notifications_disabled")) {
      const platformResult = await sendPlatformEmail({
        to: email,
        subject: "Your MMS verification code",
        text,
        html: codeHtml,
      });
      if (platformResult.sent) {
        res = { sent: true };
      }
    }

    emailSent = Boolean(res.sent);
  }

  const sendSms = canSendSmsNotifications(settings);
  const sendWhatsApp = canSendWhatsAppNotifications(settings);
  if (sendSms || sendWhatsApp) {
    const contact = user.contactId != null ? await getContactById(String(user.contactId)) : null;
    if (contact?.phone) {
      if (sendSms) {
        const res = await sendTenantSms({ to: contact.phone, body: text }, settings);
        smsSent = Boolean(res.sent);
        if (!res.sent) {
          logger.warn({ channel, reason: res.reason }, "Tenant password OTP SMS dispatch failed");
        }
      }
      if (sendWhatsApp) {
        const res = await sendTenantWhatsApp({ to: contact.phone, body: text }, settings);
        whatsappSent = Boolean(res.sent);
        if (!res.sent) {
          logger.warn(
            { channel, reason: res.reason },
            "Tenant password OTP WhatsApp dispatch failed",
          );
        }
      }
    } else {
      logger.warn({ channel }, "Tenant password OTP phone channel active but contact has no phone");
    }
  }

  if (!emailSent && !smsSent && !whatsappSent && isOtpDebugLoggingEnabled()) {
    logger.info({ email, code }, "Tenant password OTP (dev, not sent)");
  }
}

/**
 * Whether an undelivered OTP may be echoed to the log.
 *
 * Requires an explicit opt-in: gating only on `NODE_ENV !== "production"` let any
 * staging host that keeps `NODE_ENV=development` write reset codes into its logs.
 */
export function isOtpDebugLoggingEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.MMS_DEBUG_OTP === "1" && env.NODE_ENV !== "production";
}
