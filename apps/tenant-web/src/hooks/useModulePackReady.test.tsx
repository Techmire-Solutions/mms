import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockEnsurePack = vi.fn<(pathname: string) => Promise<void>>();

vi.mock("@mms/fe-core/i18n", () => ({
  ensureEnglishModulePackForPath: (pathname: string) => mockEnsurePack(pathname),
}));

import { resetModulePackReadyCache, useModulePackReady } from "./useModulePackReady";

function Probe({
  pathname,
  enabled,
  onValue,
}: {
  pathname: string;
  enabled: boolean;
  onValue: (ready: boolean) => void;
}): null {
  onValue(useModulePackReady(pathname, enabled));
  return null;
}

describe("useModulePackReady", () => {
  let container: HTMLDivElement;
  let root: Root;
  const values: boolean[] = [];
  const record = (ready: boolean): void => {
    values.push(ready);
  };

  beforeEach(() => {
    resetModulePackReadyCache();
    mockEnsurePack.mockReset();
    values.length = 0;
    container = document.createElement("div");
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
  });

  it("is ready immediately when disabled and never loads a pack", () => {
    act(() => root.render(<Probe pathname="/students" enabled={false} onValue={record} />));
    expect(values.at(-1)).toBe(true);
    expect(mockEnsurePack).not.toHaveBeenCalled();
  });

  it("waits for the pack of the current path, then reports ready", async () => {
    mockEnsurePack.mockResolvedValue(undefined);
    act(() => root.render(<Probe pathname="/students" enabled onValue={record} />));
    expect(values.at(-1)).toBe(false);
    await act(async () => {});
    expect(mockEnsurePack).toHaveBeenCalledWith("/students");
    expect(values.at(-1)).toBe(true);
  });

  it("returning to an already-loaded path is ready on the first render", async () => {
    mockEnsurePack.mockResolvedValue(undefined);
    act(() => root.render(<Probe pathname="/students" enabled onValue={record} />));
    await act(async () => {});
    act(() => root.render(<Probe pathname="/faculty" enabled onValue={record} />));
    await act(async () => {});

    values.length = 0;
    act(() => root.render(<Probe pathname="/students" enabled onValue={record} />));
    expect(values[0]).toBe(true);
  });

  it("still unblocks when the pack fails, and retries it next time", async () => {
    mockEnsurePack.mockRejectedValueOnce(new Error("chunk failed"));
    act(() => root.render(<Probe pathname="/students" enabled onValue={record} />));
    await act(async () => {});
    expect(values.at(-1)).toBe(true);

    mockEnsurePack.mockResolvedValue(undefined);
    act(() => root.render(<Probe pathname="/faculty" enabled onValue={record} />));
    await act(async () => {});
    values.length = 0;
    act(() => root.render(<Probe pathname="/students" enabled onValue={record} />));
    expect(values[0]).toBe(false);
  });
});
