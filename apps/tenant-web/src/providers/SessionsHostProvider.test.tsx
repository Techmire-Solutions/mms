import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { getSessionsHost } from "@mms/mod-sessions/frontend/tenant/host";
import { useWorkDrillDownListener } from "@/lib/query/useWorkDrillDownListener";
import { SessionsHostBridge } from "./SessionsHostProvider";

describe("SessionsHostBridge", () => {
  it("binds the drill-down listener the Sessions directory filters through", () => {
    const html = renderToStaticMarkup(<SessionsHostBridge>directory</SessionsHostBridge>);

    expect(html).toBe("directory");
    expect(getSessionsHost().useWorkDrillDownListener).toBe(useWorkDrillDownListener);
  });
});
