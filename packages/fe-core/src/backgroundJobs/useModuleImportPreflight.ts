import { useCallback, useRef, useState } from "react";
import type { ImportExistingMatch } from "@mms/contracts";
import {
  runModuleImportPreflight,
  type ModuleImportPreflightBody,
} from "./moduleCsvImportPreflight";

interface PreflightInput<TRow> {
  rows: TRow[];
  rowNumbers: number[];
}

/**
 * Server dry run of a parsed import file: rows the server would reject and rows matching a saved
 * record. A failed run keeps the file and reports `unavailable` so the caller can block the
 * import and offer `retry`: without the check every row would be counted (and written) as new.
 */
export function useModuleImportPreflight<TRow>(options: {
  path?: string;
  buildBody?: ModuleImportPreflightBody<TRow>;
  failedMessage: string;
}) {
  const { path, buildBody, failedMessage } = options;
  const [errors, setErrors] = useState<Array<{ row: number; reason: string }>>([]);
  const [existingMatches, setExistingMatches] = useState<ImportExistingMatch[]>([]);
  const [isPreflighting, setIsPreflighting] = useState(false);
  const [unavailable, setUnavailable] = useState<string | null>(null);
  const lastInputRef = useRef<PreflightInput<TRow> | null>(null);
  // Monotonic run token: a slow run for an older file (or an older retry) must not win.
  const runTokenRef = useRef(0);

  const reset = useCallback(() => {
    runTokenRef.current += 1;
    lastInputRef.current = null;
    setErrors([]);
    setExistingMatches([]);
    setUnavailable(null);
    setIsPreflighting(false);
  }, []);

  const run = useCallback(
    async (input: PreflightInput<TRow>): Promise<void> => {
      if (!path || input.rows.length === 0) return;
      runTokenRef.current += 1;
      const token = runTokenRef.current;
      lastInputRef.current = input;
      setUnavailable(null);
      setErrors([]);
      setExistingMatches([]);
      setIsPreflighting(true);
      try {
        const result = await runModuleImportPreflight({
          path,
          rows: input.rows,
          rowNumbers: input.rowNumbers,
          ...(buildBody ? { buildBody } : {}),
        });
        if (token !== runTokenRef.current) return;
        setErrors(result.errors);
        setExistingMatches(result.existingMatches);
      } catch {
        if (token !== runTokenRef.current) return;
        setUnavailable(failedMessage);
      } finally {
        if (token === runTokenRef.current) setIsPreflighting(false);
      }
    },
    [buildBody, failedMessage, path],
  );

  const retry = useCallback(() => {
    const input = lastInputRef.current;
    if (input) void run(input);
  }, [run]);

  return { errors, existingMatches, isPreflighting, unavailable, run, retry, reset };
}
