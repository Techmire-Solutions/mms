import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import type { Contact } from "@mms/contracts";
import { useContactDraftReset } from "./useContactDraftReset.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("useContactDraftReset — full contact hydration on edit", () => {
  it("hydrates Education, Experience, Skills, and Bank Details when fullContact arrives after opening with a summary row", async () => {
    const summaryContact: Contact = {
      id: "c-64",
      firstName: "Kausar",
      lastName: "Abbas Zaidi",
      name: "Kausar Abbas Zaidi",
      gender: "Male",
      phones: [{ label: "Mobile", countryCode: "+92", number: "3333934543", isPrimary: true }],
      emails: [],
      addresses: [],
      socials: [],
      // Summary list projection leaves these empty:
      education: [],
      experience: [],
      skills: [],
      bankDetails: [],
      relationshipContacts: [],
    };

    const hydratedContact: Contact = {
      ...summaryContact,
      education: [
        {
          id: "edu-1",
          degree: "Masters / M.A / M.Sc",
          institution: "Karachi University",
          fieldOfStudy: "Islamic Studies",
          year: "2020",
          grade: "A+",
        },
      ],
      experience: [
        {
          id: "exp-1",
          title: "Senior Teacher",
          organization: "Dar Ul Quran",
          employmentType: "Full-time",
          startDate: "2021-01-01",
          isCurrent: true,
        },
      ],
      skills: [
        {
          id: "skl-1",
          name: "Tajweed",
          category: "Islamic Studies",
          proficiency: "Expert",
          yearsOfExperience: "6",
        },
      ],
      bankDetails: [
        {
          id: "bnk-1",
          bankName: "Meezan Bank",
          accountTitle: "Kausar Abbas Zaidi",
          accountNumber: "PK36MEZN0001234567890123",
        },
      ],
    };

    let currentDraft: Partial<Contact> = {};
    const setContactDraft = vi.fn((updater) => {
      currentDraft = typeof updater === "function" ? updater(currentDraft) : updater;
    });
    const setBaselineSnapshot = vi.fn();
    const setValidationErrors = vi.fn();

    function Harness({ contact, isDirty }: { contact: Contact; isDirty: boolean }) {
      useContactDraftReset({
        open: true,
        contact,
        initialDraft: undefined,
        defaultCity: "Karachi",
        defaultProvince: "Sindh",
        defaultCountry: "Pakistan",
        optionDefaults: { defaultPhoneCountryCode: "+92" },
        socialPlatforms: ["Facebook"],
        relationshipOptions: ["Father"],
        lookupsLoading: false,
        isDirty,
        setContactDraft,
        setBaselineSnapshot,
        setValidationErrors,
        clearFormError: vi.fn(),
      });
      return null;
    }

    const container = document.createElement("div");
    const root = createRoot(container);

    // 1. Form opens with summary row (only blank placeholder rows synthesized)
    await act(async () => {
      root.render(<Harness contact={summaryContact} isDirty={false} />);
    });
    expect(currentDraft.education?.[0]?.institution).toBe("");
    expect(currentDraft.skills?.[0]?.name).toBe("");
    expect(currentDraft.bankDetails?.[0]?.bankName).toBe("");

    // 2. Full contact detail query resolves with hydrated Education, Experience, Skills, Bank Details
    await act(async () => {
      root.render(<Harness contact={hydratedContact} isDirty={false} />);
    });

    expect(currentDraft.education).toHaveLength(1);
    expect(currentDraft.education?.[0]).toMatchObject({
      institution: "Karachi University",
      year: "2020",
    });
    expect(currentDraft.experience).toHaveLength(1);
    expect(currentDraft.experience?.[0]).toMatchObject({
      title: "Senior Teacher",
      organization: "Dar Ul Quran",
    });
    expect(currentDraft.skills).toHaveLength(1);
    expect(currentDraft.skills?.[0]).toMatchObject({
      name: "Tajweed",
      yearsOfExperience: "6",
    });
    expect(currentDraft.bankDetails).toHaveLength(1);
    expect(currentDraft.bankDetails?.[0]).toMatchObject({
      bankName: "Meezan Bank",
      accountNumber: "PK36MEZN0001234567890123",
    });

    await act(async () => root.unmount());
  });
});
