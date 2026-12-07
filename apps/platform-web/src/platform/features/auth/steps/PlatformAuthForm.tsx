import React from "react";
import { ensureEnglishModulePack } from "@mms/fe-core/i18n";

export interface PlatformAuthFormProps {
  onSubmit: (event: React.FormEvent) => void;
  busy: boolean;
  reducedMotion: boolean;
  children: React.ReactNode;
}

/**
 * Auth form wrapper for the public entry steps.
 *
 * Intentionally a plain `<form>` + CSS animation (`tw-animate-css`) rather than
 * `framer-motion`: the sign-in / 2FA routes are on the platform entry closure,
 * and importing the motion runtime there cost ~34 KiB gzip on every cold load
 * for a single fade. Console routes still mount `MotionPreferences`.
 */
export function PlatformAuthForm({
  onSubmit,
  busy,
  reducedMotion,
  children,
}: PlatformAuthFormProps): React.JSX.Element {
  // Warm the console module dictionary during typing so the post-login shell
  // does not wait for a cold module-pack fetch.
  const warmModulePack = React.useCallback(() => {
    void ensureEnglishModulePack().catch(() => undefined);
  }, []);

  return (
    <form
      onFocus={warmModulePack}
      onPointerDown={warmModulePack}
      onSubmit={onSubmit}
      className={
        "space-y-4 text-start" +
        (reducedMotion ? "" : " animate-in fade-in-0 slide-in-from-bottom-1 duration-300")
      }
      noValidate
      aria-busy={busy}
    >
      {children}
    </form>
  );
}
