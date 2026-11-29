import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { Button } from "./button/Button";
import { Badge } from "./button/Badge";
import { Input } from "./input/Input";
import { Textarea } from "./input/Textarea";
import { Checkbox } from "./input/Checkbox";
import { Switch } from "./input/Switch";
import { Slider } from "./input/Slider";
import { Label } from "./input/Label";
import { Select, SelectTrigger, SelectValue } from "./input/Select";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "./card/Card";
import { Avatar, AvatarFallback } from "./data-display/Avatar";
import { Popover, PopoverContent, PopoverTrigger } from "./popover/Popover";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./tooltip/Tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "./dropdown-menu/DropdownMenu";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

/**
 * Pins the shadcn/ui (new-york, Tailwind v4) contract on the @mms/ui primitives:
 * every part carries its `data-slot`, form controls style `aria-invalid`, and the
 * MMS-specific guarantees (44px targets, no alpha on muted text) still hold.
 */
describe("shadcn primitive contract", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    document.body.innerHTML = "";
  });

  const render = async (node: React.ReactNode) => {
    await act(async () => root.render(node));
  };
  const slot = (name: string) => document.querySelector<HTMLElement>(`[data-slot="${name}"]`);

  it("tags the basic controls with their shadcn data-slot", async () => {
    await render(
      <>
        <Button>Go</Button>
        <Badge>New</Badge>
        <Input aria-label="Name" />
        <Textarea aria-label="Notes" />
        <Checkbox aria-label="Agree" />
        <Switch aria-label="On" />
        <Label htmlFor="x">Label</Label>
        <Slider aria-label="Volume" defaultValue={[20]} />
        <Select>
          <SelectTrigger aria-label="Pick">
            <SelectValue placeholder="Pick" />
          </SelectTrigger>
        </Select>
        <Avatar>
          <AvatarFallback>AB</AvatarFallback>
        </Avatar>
      </>,
    );
    for (const name of [
      "button",
      "badge",
      "input",
      "textarea",
      "checkbox",
      "switch",
      "switch-thumb",
      "label",
      "slider",
      "slider-track",
      "slider-range",
      "slider-thumb",
      "select-trigger",
      "avatar",
      "avatar-fallback",
    ]) {
      expect(slot(name), name).not.toBeNull();
    }
  });

  it("tags every card part", async () => {
    await render(
      <Card>
        <CardHeader>
          <CardTitle>Title</CardTitle>
          <CardDescription>Desc</CardDescription>
        </CardHeader>
        <CardContent>Body</CardContent>
        <CardFooter>Foot</CardFooter>
      </Card>,
    );
    for (const name of [
      "card",
      "card-header",
      "card-title",
      "card-description",
      "card-content",
      "card-footer",
    ]) {
      expect(slot(name), name).not.toBeNull();
    }
  });

  it("styles aria-invalid on text and choice controls", async () => {
    await render(
      <>
        <Input aria-label="Name" />
        <Textarea aria-label="Notes" />
        <Checkbox aria-label="Agree" />
        <Select>
          <SelectTrigger aria-label="Pick">
            <SelectValue placeholder="Pick" />
          </SelectTrigger>
        </Select>
      </>,
    );
    for (const name of ["input", "textarea", "checkbox", "select-trigger"]) {
      expect(slot(name)?.className, name).toContain("aria-invalid:border-destructive");
    }
  });

  it("keeps the 44px touch floor on the controls", async () => {
    await render(
      <>
        <Button>Go</Button>
        <Input aria-label="Name" />
        <Select>
          <SelectTrigger aria-label="Pick">
            <SelectValue placeholder="Pick" />
          </SelectTrigger>
        </Select>
        <Switch aria-label="On" />
      </>,
    );
    expect(slot("button")?.className).toContain("min-h-11");
    expect(slot("input")?.className).toContain("min-h-11");
    expect(slot("select-trigger")?.className).toContain("min-h-11");
    expect(slot("switch")?.className).toContain("after:h-11");
  });

  it("renders the open overlays with slots, origin and no translucent muted text", async () => {
    await render(
      <TooltipProvider>
        <Tooltip open>
          <TooltipTrigger>Hint</TooltipTrigger>
          <TooltipContent>Tip</TooltipContent>
        </Tooltip>
        <Popover open>
          <PopoverTrigger>Open</PopoverTrigger>
          <PopoverContent>Pop</PopoverContent>
        </Popover>
        <DropdownMenu open>
          <DropdownMenuTrigger>Menu</DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuLabel>Actions</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive">
              Delete <DropdownMenuShortcut>⌘D</DropdownMenuShortcut>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </TooltipProvider>,
    );
    expect(slot("tooltip-content")?.className).toContain("bg-foreground");
    expect(slot("popover-content")?.className).toContain(
      "origin-(--radix-popover-content-transform-origin)",
    );
    expect(slot("dropdown-menu-content")?.className).toContain(
      "origin-(--radix-dropdown-menu-content-transform-origin)",
    );
    const item = slot("dropdown-menu-item");
    expect(item?.getAttribute("data-variant")).toBe("destructive");
    expect(item?.className).toContain("min-h-11");
    expect(slot("dropdown-menu-separator")?.className).toContain("bg-border");
    const shortcut = slot("dropdown-menu-shortcut");
    expect(shortcut?.className).toContain("text-muted-foreground");
    expect(shortcut?.className).not.toMatch(/opacity-\d|text-muted-foreground\/\d/);
  });
});
