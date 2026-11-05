import React, { createContext, useContext, type ReactNode } from "react";

/** Whether a subtree already draws its own card surface. */
export type NestedSurface = "card" | "plain";

const NestedSurfaceContext = createContext<NestedSurface>("card");

/**
 * Marks a content region as already surfaced (e.g. the mobile tier accordion body) so
 * nested toolbars can render flat instead of drawing a card inside a card.
 */
export function NestedSurfaceProvider({
  value,
  children,
}: {
  value: NestedSurface;
  children: ReactNode;
}): React.JSX.Element {
  return <NestedSurfaceContext.Provider value={value}>{children}</NestedSurfaceContext.Provider>;
}

export function useNestedSurface(): NestedSurface {
  return useContext(NestedSurfaceContext);
}
