import React, { Component, type ErrorInfo, type ReactNode } from "react";
import { WORK_SURFACE } from "@mms/ui/theme/formStyles";
import {
  CHUNK_RELOAD_STORAGE_KEY,
  CHUNK_RELOAD_THROTTLE_MS,
  forceRecoverFromStaleChunk,
  isStaleChunkLoadError,
} from "../lib/chunkLoadRecovery.js";
import { reportClientError } from "../reporting/clientErrorReporting.js";
import { useTranslation } from "../i18n/index.js";

const LazyErrorState = React.lazy(() =>
  import("./ErrorState").then((m) => ({ default: m.ErrorState })),
);

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

function ErrorBoundaryFallback({
  error,
  onRetry,
}: {
  error: Error | null;
  onRetry: () => void;
}): React.ReactElement {
  const { t } = useTranslation();
  return (
    <div className={`${WORK_SURFACE} p-6 my-4`}>
      <React.Suspense
        fallback={
          <div className="p-4 text-center text-muted-foreground">{t("common.loading")}</div>
        }
      >
        <LazyErrorState
          title={t("errors.boundary.title")}
          description={error?.message || t("errors.boundary.description")}
          onRetry={onRetry}
        />
      </React.Suspense>
    </div>
  );
}

/**
 * ErrorBoundary component that catches runtime errors in child components
 * and displays a fallback user interface instead of crashing the application.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public override state: ErrorBoundaryState = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  public override componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    reportClientError(error, { componentStack: errorInfo.componentStack });
    if (typeof window !== "undefined" && isStaleChunkLoadError(error)) {
      try {
        const raw = window.sessionStorage?.getItem(CHUNK_RELOAD_STORAGE_KEY);
        const last = raw ? Number(raw) : null;
        const now = Date.now();
        if (!last || !Number.isFinite(last) || now - last >= CHUNK_RELOAD_THROTTLE_MS) {
          window.sessionStorage?.setItem(CHUNK_RELOAD_STORAGE_KEY, String(now));
          void forceRecoverFromStaleChunk();
        }
      } catch {
        // Storage unavailable; manual retry still purges SW + caches below.
      }
    }
  }

  private handleRetry = (): void => {
    if (isStaleChunkLoadError(this.state.error)) {
      void forceRecoverFromStaleChunk();
      return;
    }
    this.setState({ hasError: false, error: null });
  };

  public override render(): ReactNode {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }
      return <ErrorBoundaryFallback error={this.state.error} onRetry={this.handleRetry} />;
    }

    return this.props.children;
  }
}
