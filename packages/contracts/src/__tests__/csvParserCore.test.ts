import { describe, expect, it } from "vitest";
import {
  CSV_PARSER_MAX_COLUMNS,
  detectCsvDelimiter,
  parseCsvRowsDetailed,
} from "../core/csvParserCore.js";

describe("csvParserCore detailed import parser", () => {
  it("detects semicolon and tab delimiters, ignoring delimiters inside quotes", () => {
    expect(detectCsvDelimiter('"Name, First";Age\n"a,b";10')).toBe(";");
    expect(detectCsvDelimiter("Name\tAge\nAli\t10")).toBe("\t");
    expect(detectCsvDelimiter("Name;Age\nAli;10")).toBe(";");
    expect(detectCsvDelimiter("Name,Age\nAli,10")).toBe(",");
  });

  it("parses with the detected dialect", () => {
    const result = parseCsvRowsDetailed('"Name; First";Age\n"Ali";10');
    expect(result.delimiter).toBe(";");
    expect(result.rows).toEqual([
      ["Name; First", "Age"],
      ["Ali", "10"],
    ]);
    expect(result.errors).toEqual([]);
  });

  it("reports an unclosed quote instead of silently accepting the file", () => {
    const result = parseCsvRowsDetailed('Name,Age\n"Ali,10');
    expect(result.rows).toEqual([]);
    expect(result.errors[0]).toMatchObject({ code: "unclosed_quote", row: 2 });
  });

  it("enforces row, column, and field ceilings", () => {
    const tooManyRows = parseCsvRowsDetailed("Name\nA\nB\nC", { maxRows: 3 });
    expect(tooManyRows.rows).toEqual([]);
    expect(tooManyRows.errors[0]?.code).toBe("max_rows");

    const tooManyColumns = parseCsvRowsDetailed(
      Array.from({ length: CSV_PARSER_MAX_COLUMNS + 1 }, (_, i) => `c${i}`).join(","),
      {},
    );
    expect(tooManyColumns.errors[0]?.code).toBe("max_columns");

    const tooLongField = parseCsvRowsDetailed("Name\n" + "x".repeat(20), { maxFieldLength: 10 });
    expect(tooLongField.errors[0]?.code).toBe("max_field_length");
  });
});
