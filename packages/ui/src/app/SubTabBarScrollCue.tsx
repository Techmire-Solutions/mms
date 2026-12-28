import React from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "../utils";

/**
 * Arrow over the edge of an overflowing tab strip. Pointer-only: keyboard and screen-reader
 * users already reach every tab through the tablist, so it stays out of both.
 */
export function SubTabBarScrollCue({
  edge,
  onClick,
}: {
  edge: "start" | "end";
  onClick: () => void;
}): React.JSX.Element {
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-hidden="true"
      data-slot="tab-scroll-cue"
      data-edge={edge}
      onClick={onClick}
      className={cn(
        "absolute top-0 z-10 flex h-11 w-11 cursor-pointer items-center",
        edge === "end" ? "end-0 justify-end" : "start-0 justify-start",
      )}
    >
      <span className="flex size-7 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-xs">
        <ChevronRight
          className={cn("size-4", edge === "end" ? "rtl:rotate-180" : "rotate-180 rtl:rotate-0")}
        />
      </span>
    </button>
  );
}
