import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { useForm } from "react-hook-form";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "./Form";

function NameForm({ withError }: { withError: boolean }) {
  const form = useForm<{ name: string }>({ defaultValues: { name: "" } });
  React.useEffect(() => {
    if (withError) form.setError("name", { message: "Name is required" });
  }, [form, withError]);
  return (
    <Form {...form}>
      <FormField
        control={form.control}
        name="name"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Name</FormLabel>
            <FormControl>
              <input {...field} />
            </FormControl>
            <FormDescription>Full legal name</FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />
    </Form>
  );
}

describe("shadcn Form", () => {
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
  });

  it("tags each part and links the control to its description", async () => {
    await act(async () => root.render(<NameForm withError={false} />));
    for (const name of ["form-item", "form-label", "form-control", "form-description"]) {
      expect(container.querySelector(`[data-slot="${name}"]`), name).not.toBeNull();
    }
    const control = container.querySelector('[data-slot="form-control"]');
    const description = container.querySelector('[data-slot="form-description"]');
    expect(control?.getAttribute("aria-describedby")).toBe(description?.id);
    expect(control?.getAttribute("aria-invalid")).toBe("false");
    expect(container.querySelector('[data-slot="form-message"]')).toBeNull();
  });

  it("marks the label and control invalid and renders the message", async () => {
    await act(async () => root.render(<NameForm withError />));
    const label = container.querySelector('[data-slot="form-label"]');
    expect(label?.getAttribute("data-error")).toBe("true");
    const message = container.querySelector('[data-slot="form-message"]');
    expect(message?.textContent).toBe("Name is required");
    const control = container.querySelector('[data-slot="form-control"]');
    expect(control?.getAttribute("aria-invalid")).toBe("true");
    expect(control?.getAttribute("aria-describedby")).toContain(message?.id ?? "missing");
  });
});
