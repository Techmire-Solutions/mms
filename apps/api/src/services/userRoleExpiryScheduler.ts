import { expireTemporaryUserRoles } from "./userRoleExpiryService.js";

/**
 * Short interval on purpose: a temporary role also lives in a 15-minute access
 * token, so a long sweep would keep a withdrawn role usable between ticks.
 */
const DEFAULT_USER_ROLE_EXPIRY_SWEEP_MS = 5 * 60 * 1000;

type SweepLogger = {
  info: (obj: unknown, msg?: string) => void;
  warn: (obj: unknown, msg?: string) => void;
};

/**
 * Periodically withdraws expired temporary workspace roles. Cleared when the
 * Fastify app closes.
 */
export function startUserRoleExpiryScheduler(
  log: SweepLogger,
  intervalMs = DEFAULT_USER_ROLE_EXPIRY_SWEEP_MS,
): () => void {
  const tick = async (): Promise<void> => {
    try {
      const result = await expireTemporaryUserRoles();
      if (result.expired > 0) {
        log.info(result, "temporary user roles expired");
      }
    } catch (error) {
      log.warn({ err: error }, "temporary user role expiry sweep failed");
    }
  };

  void tick();
  const timer = setInterval(() => {
    void tick();
  }, intervalMs);
  timer.unref?.();

  log.info({ intervalMs }, "temporary user role expiry scheduler started");

  return () => {
    clearInterval(timer);
  };
}
