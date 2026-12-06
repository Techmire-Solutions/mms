import React, { useState, useEffect, useCallback } from "react";
import { m } from "framer-motion";
import { Database, Activity, Cpu, RefreshCw, CheckCircle2, Zap, Layers } from "lucide-react";
import { useTranslation } from "@mms/fe-core/i18n";
import { useReducedMotion } from "@mms/ui/app/useReducedMotion";
import { Button } from "@mms/ui";
import { StatCard } from "@mms/fe-core/components/StatCard";
import { apiFetch } from "@/lib/apiClient";
import { formatDateTime } from "@/lib/utils";
import {
  containerVariantsConsole as containerVariants,
  itemVariants as cardVariants,
} from "@/lib/motion";
import { PlatformMigrateRestartCard } from "@/platform/features/account/components/PlatformMigrateRestartCard";
import { PlatformLatencySparkline } from "@/platform/features/system/components/PlatformLatencySparkline";
import { usePlatformTelemetry } from "@/platform/features/system/hooks/usePlatformTelemetry";
import { PlatformDatabaseTelemetryCard } from "@/platform/features/system/components/PlatformDatabaseTelemetryCard";

export function PlatformSystemMaintenance(): React.JSX.Element {
  const { t } = useTranslation();
  const reducedMotion = useReducedMotion();
  const { data: telemetry, isLoading: telemetryLoading } = usePlatformTelemetry();
  // The mount effect always starts a probe, so the first render is already "probing".
  const [probing, setProbing] = useState(true);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [latencyHistory, setLatencyHistory] = useState<number[]>([]);
  const [redisStatus, setRedisStatus] = useState<string>("connected");
  const [lastChecked, setLastChecked] = useState<string | null>(null);

  const runHealthProbe = useCallback(async () => {
    const start = performance.now();
    try {
      // Fold transport/parse failures into a null body so the probe never throws and
      // every state update happens after the first await (it is started from an effect).
      const res = await apiFetch("/ready", { cache: "no-store" }).catch(() => null);
      const elapsed = Math.round(performance.now() - start);
      const body = res?.ok
        ? ((await res.json().catch(() => null)) as { redis?: string; database?: string } | null)
        : null;
      if (body !== null) {
        setRedisStatus(body.redis ?? "connected");
        setLatencyMs(elapsed);
        setLatencyHistory((prev) => [...prev.slice(-7), elapsed]);
      } else {
        setLatencyMs(null);
        setRedisStatus("disconnected");
      }
    } finally {
      setProbing(false);
      setLastChecked(formatDateTime(new Date().toISOString()));
    }
  }, []);

  useEffect(() => {
    void runHealthProbe();
  }, [runHealthProbe]);

  const avgLatency =
    latencyHistory.length > 0
      ? Math.round(latencyHistory.reduce((a, b) => a + b, 0) / latencyHistory.length)
      : null;

  return (
    <m.div
      variants={reducedMotion ? undefined : containerVariants}
      initial={reducedMotion ? false : "hidden"}
      animate={reducedMotion ? undefined : "visible"}
      className="space-y-6 text-start"
    >
      {/* System Maintenance Header Metrics */}
      <m.div
        variants={reducedMotion ? undefined : cardVariants}
        initial={reducedMotion ? false : undefined}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4"
      >
        <StatCard
          variant="compact"
          label={t("platform.dbEngine")}
          value="PostgreSQL 16"
          sub={t("platform.maintenance.rlsEnabled")}
          icon={Database}
          accent="primary"
        />
        <StatCard
          variant="compact"
          label={t("platform.wsBroadcaster")}
          value="Fastify WebSocket"
          sub={t("platform.maintenance.inProcess")}
          icon={Activity}
          accent="success"
        />
        <StatCard
          variant="compact"
          label={t("platform.contextStorage")}
          value="Node ALS"
          sub={t("platform.maintenance.asyncLocalStorage")}
          icon={Cpu}
          accent="warning"
        />
        <StatCard
          variant="compact"
          label={t("platform.maintenance.queueEngine")}
          value={
            redisStatus === "connected"
              ? t("platform.maintenance.bullmqActive")
              : redisStatus === "optional"
                ? t("platform.maintenance.bullmqStandalone")
                : t("platform.maintenance.bullmqOffline")
          }
          sub={t("platform.maintenance.queueEngineSub")}
          icon={Layers}
          accent={redisStatus === "connected" ? "success" : "warning"}
        />
        <StatCard
          variant="compact"
          label={t("platform.maintenance.ping")}
          value={latencyMs !== null ? `${latencyMs} ms` : t("platform.maintenance.probing")}
          sub={
            avgLatency !== null
              ? `${t("platform.maintenance.avgLatency")}: ${avgLatency} ms`
              : lastChecked
                ? t("platform.maintenance.lastChecked", { time: lastChecked })
                : t("platform.statusOperational")
          }
          icon={Zap}
          accent={latencyMs !== null && latencyMs < 200 ? "success" : "primary"}
        />
      </m.div>

      {/* Maintenance Action Cards */}
      <m.div
        variants={reducedMotion ? undefined : cardVariants}
        initial={reducedMotion ? false : undefined}
        className="space-y-6"
      >
        <div className="p-4 rounded-xl border border-border/60 bg-muted/30 flex flex-col gap-3 text-xs xl:flex-row xl:items-center xl:justify-between">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="flex h-2.5 w-2.5 rounded-xs bg-success animate-pulse shrink-0" />
            <span className="font-bold text-foreground">
              {t("platform.maintenance.preflightCheck")}
            </span>
            <span className="text-muted-foreground">{t("platform.maintenance.systemsReady")}</span>
          </div>

          <div className="flex items-center gap-2 font-mono text-3xs text-muted-foreground shrink-0 flex-wrap">
            <PlatformLatencySparkline
              history={latencyHistory}
              currentLatency={latencyMs}
              avgLatency={avgLatency}
            />
            <span className="bg-card px-2 py-0.5 rounded border border-border/50 flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3 text-success" />
              {t("platform.maintenance.dbConnsHealthy")}
            </span>
            <span className="bg-card px-2 py-0.5 rounded border border-border/50 flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3 text-success" />
              {redisStatus === "connected"
                ? t("platform.maintenance.bullmqRedis")
                : t("platform.maintenance.bullmqInMemory")}
            </span>
            <span className="bg-card px-2 py-0.5 rounded border border-border/50 flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3 text-success" />
              {t("platform.maintenance.pm2Active")}
            </span>
            <Button
              variant="outline"
              icon={RefreshCw}
              onClick={() => {
                setProbing(true);
                void runHealthProbe();
              }}
              loading={probing}
              title={t("platform.maintenance.runDiagnostics")}
              aria-label={t("platform.maintenance.runDiagnostics")}
            >
              {probing
                ? t("platform.maintenance.diagnosticsRunning")
                : t("platform.maintenance.runDiagnostics")}
            </Button>
          </div>
        </div>

        {/* Database Telemetry (Platform DB separated from Tenant DB) */}
        <PlatformDatabaseTelemetryCard telemetry={telemetry} isLoading={telemetryLoading} />

        <div className="grid grid-cols-1 max-w-xl gap-8 items-start">
          <PlatformMigrateRestartCard />
        </div>
      </m.div>
    </m.div>
  );
}
