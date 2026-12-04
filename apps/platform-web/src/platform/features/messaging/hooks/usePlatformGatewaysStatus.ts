import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchPlatformEmailIntegration } from "@/lib/platformEmailIntegrationApi";
import { fetchPlatformSmsIntegration } from "@/lib/platformSmsIntegrationApi";
import { fetchPlatformWhatsappIntegration } from "@/lib/platformWhatsappIntegrationApi";

export const PLATFORM_EMAIL_INTEGRATION_QUERY_KEY = ["platform", "email-integration"] as const;
export const PLATFORM_SMS_INTEGRATION_QUERY_KEY = ["platform", "sms-integration"] as const;
export const PLATFORM_WHATSAPP_INTEGRATION_QUERY_KEY = [
  "platform",
  "whatsapp-integration",
] as const;

export interface PlatformGatewayStatusItem {
  isConfigured: boolean;
  isConnected: boolean;
  provider?: string;
  sender?: string;
  lastError?: string | null;
  isLoading: boolean;
}

export interface PlatformGatewaysStatus {
  sms: PlatformGatewayStatusItem;
  whatsapp: PlatformGatewayStatusItem;
  email: PlatformGatewayStatusItem;
  isLoading: boolean;
}

export function usePlatformGatewaysStatus(): PlatformGatewaysStatus {
  const smsQuery = useQuery({
    queryKey: PLATFORM_SMS_INTEGRATION_QUERY_KEY,
    queryFn: ({ signal }) => fetchPlatformSmsIntegration(signal),
    staleTime: 60_000,
  });

  const emailQuery = useQuery({
    queryKey: PLATFORM_EMAIL_INTEGRATION_QUERY_KEY,
    queryFn: ({ signal }) => fetchPlatformEmailIntegration(signal),
    staleTime: 60_000,
  });

  const whatsappQuery = useQuery({
    queryKey: PLATFORM_WHATSAPP_INTEGRATION_QUERY_KEY,
    queryFn: ({ signal }) => fetchPlatformWhatsappIntegration(signal),
    staleTime: 60_000,
  });

  return useMemo<PlatformGatewaysStatus>(() => {
    const sms: PlatformGatewayStatusItem = {
      isConfigured: Boolean(smsQuery.data?.hasCredentials && smsQuery.data?.senderId),
      isConnected: Boolean(smsQuery.data?.connected),
      provider: smsQuery.data?.providerId,
      sender: smsQuery.data?.senderId,
      lastError: smsQuery.data?.lastError,
      isLoading: smsQuery.isLoading,
    };

    const email: PlatformGatewayStatusItem = {
      isConfigured: Boolean(emailQuery.data?.hasCredentials && emailQuery.data?.fromAddress),
      isConnected: Boolean(emailQuery.data?.connected),
      provider: emailQuery.data?.providerId,
      sender: emailQuery.data?.fromAddress,
      lastError: emailQuery.data?.lastError,
      isLoading: emailQuery.isLoading,
    };

    const whatsapp: PlatformGatewayStatusItem = {
      isConfigured: Boolean(
        whatsappQuery.data?.hasCredentials &&
        (whatsappQuery.data?.senderId ||
          whatsappQuery.data?.providerId === "custom" ||
          whatsappQuery.data?.providerId === "logiqueues"),
      ),
      isConnected: Boolean(whatsappQuery.data?.connected),
      provider: whatsappQuery.data?.providerId,
      sender: whatsappQuery.data?.senderId,
      lastError: whatsappQuery.data?.lastError,
      isLoading: whatsappQuery.isLoading,
    };

    return {
      sms,
      whatsapp,
      email,
      isLoading: smsQuery.isLoading || emailQuery.isLoading || whatsappQuery.isLoading,
    };
  }, [
    smsQuery.data,
    smsQuery.isLoading,
    emailQuery.data,
    emailQuery.isLoading,
    whatsappQuery.data,
    whatsappQuery.isLoading,
  ]);
}
