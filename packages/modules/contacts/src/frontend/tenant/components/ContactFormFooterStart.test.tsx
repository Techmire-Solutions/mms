import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ContactFormFooterStart } from "./ContactFormFooterStart.js";

describe("ContactFormFooterStart Component", () => {
  const emptyCounts = {
    filledPhones: 0,
    filledEmails: 0,
    filledAddresses: 0,
    filledSocials: 0,
    filledEducation: 0,
    filledExperience: 0,
    filledSkills: 0,
    filledRelationships: 0,
    filledBankDetails: 0,
  };

  it("says nothing on an untouched form instead of warning before the user typed", () => {
    const render = (firstName?: string): string =>
      renderToStaticMarkup(
        <ContactFormFooterStart
          contactDraft={{ firstName }}
          collectionCounts={emptyCounts}
          t={(k) => k}
        />,
      );

    expect(render()).toBe("");
    expect(render("   ")).toBe("");
  });

  it("explains the disabled Save on an unchanged contact, on phones too", () => {
    const html = renderToStaticMarkup(
      <ContactFormFooterStart
        contactDraft={{ firstName: "Zayd" }}
        collectionCounts={emptyCounts}
        noChanges
        t={(k) => k}
      />,
    );

    expect(html).toContain("contacts.form.noChanges");
    expect(html).toMatch(/^<div class="[^"]*\bflex\b(?![^"]*\bhidden\b)/);
  });

  it("renders chips and properly pluralized badges when draft is populated", () => {
    const html = renderToStaticMarkup(
      <ContactFormFooterStart
        contactDraft={{ firstName: "Zayd", lastName: "Harith", gender: "Male" }}
        collectionCounts={{
          filledPhones: 2,
          filledEmails: 1,
          filledAddresses: 0,
          filledSocials: 0,
          filledEducation: 0,
          filledExperience: 0,
          filledSkills: 0,
          filledRelationships: 0,
          filledBankDetails: 1,
        }}
        t={(k) => k}
      />,
    );

    expect(html).toContain("Zayd Harith");
    expect(html).toContain("2 contacts.form.tabPhones");
    expect(html).toContain("1 contacts.form.countEmailOne");
    expect(html).toContain("1 contacts.form.countBankDetailOne");
  });
});
