import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PlatformBootGate, {
  PlatformFallbackRoute,
} from "@/platform/features/auth/components/PlatformBootGate";
import { ROUTES } from "@/lib/config/routes";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let mockAuthState = {
  platformUser: {
    id: "p-1",
    email: "admin@platform.test",
    name: "Operator",
    role: "admin" as const,
    permissions: {
      workspaces: true,
      onboard: false,
      settings: false,
      admins: false,
      system: false,
      contacts: false,
      messaging: false,
    },
    mustChangePassword: false,
  },
  isPlatformAuthenticated: true,
  isCheckingPlatformAuth: false,
  platformAuthChecked: true,
};

vi.mock("@/platform/features/auth/lib/PlatformAuthContext", () => ({
  usePlatformAuth: () => mockAuthState,
}));

describe("PlatformBootGate Component", () => {
  beforeEach(() => {
    mockAuthState = {
      platformUser: {
        id: "p-1",
        email: "admin@platform.test",
        name: "Operator",
        role: "admin",
        permissions: {
          workspaces: true,
          onboard: false,
          settings: false,
          admins: false,
          system: false,
          contacts: false,
          messaging: false,
        },
        mustChangePassword: false,
      },
      isPlatformAuthenticated: true,
      isCheckingPlatformAuth: false,
      platformAuthChecked: true,
    };
  });

  it("instantiates PlatformBootGate and PlatformFallbackRoute component definitions", () => {
    const gateElement = <PlatformBootGate requireAuth requireSuperUser />;
    const fallbackElement = <PlatformFallbackRoute />;
    expect(gateElement.type).toBe(PlatformBootGate);
    expect(fallbackElement.type).toBe(PlatformFallbackRoute);
  });

  it("redirects authenticated users with mustChangePassword=true to /platform/force-password-change", async () => {
    mockAuthState.platformUser.mustChangePassword = true;
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={[ROUTES.platformDashboard]}>
          <Routes>
            <Route element={<PlatformBootGate requireAuth />}>
              <Route path={ROUTES.platformDashboard} element={<div>Dashboard Content</div>} />
            </Route>
            <Route
              path={ROUTES.platformForcePasswordChange}
              element={<div>Force Password Change Screen</div>}
            />
          </Routes>
        </MemoryRouter>,
      );
    });

    expect(container.textContent).toBe("Force Password Change Screen");

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it("renders protected route normally once mustChangePassword is false", async () => {
    mockAuthState.platformUser.mustChangePassword = false;
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={[ROUTES.platformDashboard]}>
          <Routes>
            <Route element={<PlatformBootGate requireAuth />}>
              <Route path={ROUTES.platformDashboard} element={<div>Dashboard Content</div>} />
            </Route>
            <Route
              path={ROUTES.platformForcePasswordChange}
              element={<div>Force Password Change Screen</div>}
            />
          </Routes>
        </MemoryRouter>,
      );
    });

    expect(container.textContent).toBe("Dashboard Content");

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
