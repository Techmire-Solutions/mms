import React from "react";
import { translateAppParams } from "@mms/contracts";
import { ErrorBoundary } from "@mms/fe-core/components/ErrorBoundary";
import { forceRecoverFromStaleChunk } from "@mms/fe-core/lib/chunkLoadRecovery";

import { Button } from "@mms/ui/button/Button";

export default function RootErrorBoundary({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <ErrorBoundary
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-background p-6">
          <div className="text-center max-w-md space-y-4">
            <h2 className="text-xl font-bold text-foreground">
              {translateAppParams("errors.boundary.title", "en")}
            </h2>
            <p className="text-sm text-muted-foreground">
              {translateAppParams("errors.boundary.description", "en")}
            </p>
            <Button onClick={() => void forceRecoverFromStaleChunk()}>
              {translateAppParams("common.retry", "en")}
            </Button>
          </div>
        </div>
      }
    >
      {children}
    </ErrorBoundary>
  );
}
