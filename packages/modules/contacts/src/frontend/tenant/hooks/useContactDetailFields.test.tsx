import { describe, expect, it } from "vitest";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { INITIAL_FIELD_SEED, type Contact } from "@mms/contracts";
import { useContactDetailFields } from "./useContactDetailFields.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("useContactDetailFields", () => {
  it("does not leak collection sub-field keys (like skills.name) into top-level contact.name under Extended Profiles", async () => {
    const contact: Contact = {
      id: "c-1",
      firstName: "Kausar",
      lastName: "Abbas Zaidi",
      name: "Kausar Abbas Zaidi",
      gender: "Male",
      isSyed: true,
      skills: [{ id: "s-1", name: "Tajweed", yearsOfExperience: "5" }],
    };

    const fieldsWithCustomBasic = {
      ...INITIAL_FIELD_SEED,
      basic: [
        ...(INITIAL_FIELD_SEED.basic ?? []),
        {
          key: "bloodGroup",
          label: "Blood Group",
          type: "text" as const,
          enabled: true,
          required: false,
          order: 99,
          permissions: [],
        },
      ],
    };

    const contactWithCustom: Contact = {
      ...contact,
      bloodGroup: "O+",
    };

    let result!: ReturnType<typeof useContactDetailFields>;
    function Harness({ c }: { c: Contact }) {
      result = useContactDetailFields({
        fields: fieldsWithCustomBasic,
        viewerRole: "admin",
        contactState: c,
        isTabFieldEnabled: () => true,
        t: ((key: string) => key) as unknown as Parameters<typeof useContactDetailFields>[0]["t"],
      });
      return null;
    }

    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => {
      root.render(<Harness c={contact} />);
    });

    // Without custom scalar fields, no collection sub-field (such as skills.name = "Skill")
    // may ever match contact["name"] ("Kausar Abbas Zaidi") and render under Extended Profiles!
    expect(result.grouped["contacts.detail.extendedProfiles"]).toBeUndefined();

    await act(async () => {
      root.render(<Harness c={contactWithCustom} />);
    });

    const extended = result.grouped["contacts.detail.extendedProfiles"] ?? [];
    expect(extended.map((f) => f.key)).toEqual(["bloodGroup"]);
    expect(extended.some((f) => f.tab === "skills")).toBe(false);

    await act(async () => root.unmount());
  });
});
