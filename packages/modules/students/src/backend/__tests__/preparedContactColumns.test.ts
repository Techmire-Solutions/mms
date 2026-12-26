import { describe, expect, it } from "vitest";
import { getTableColumns } from "drizzle-orm";
import { contacts } from "@mms/db/schema";
import { preparedContactColumns } from "../repository/db/preparedColumns.js";

describe("prepared contact-by-id projection", () => {
  // Opening one contact reads this list while the directory reads another. A column missing
  // here looks empty in the edit form, and saving that form then erases the stored value.
  it("reads every column of the contacts table", () => {
    expect(Object.keys(preparedContactColumns).sort()).toEqual(
      Object.keys(getTableColumns(contacts)).sort(),
    );
  });
});
