import React from "react";
import { SettingsPanel } from "@mms/fe-core/components/SettingsShell";
import { PlatformRegionalSecuritySection } from "@/platform/features/settings/components/PlatformRegionalSecuritySection";
import { PlatformGlobalSettingsPanel } from "@/platform/features/settings/components/PlatformGlobalSettingsPanel";

/**
 * General — regional display defaults, enforced security policy, and TLS/certbot
 * settings. Notification delivery channels and gateways live under Platform
 * Messaging → Setup → Preferences (mirroring tenant GlobalSettings).
 */
export default function PlatformGeneralSettingsPanel(): React.JSX.Element {
  return (
    <SettingsPanel width="medium" introKey="platform.settings.introGlobal">
      <div className="space-y-8">
        <PlatformRegionalSecuritySection />
        <PlatformGlobalSettingsPanel />
      </div>
    </SettingsPanel>
  );
}
