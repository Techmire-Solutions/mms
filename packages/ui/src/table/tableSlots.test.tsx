import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "./Table";

describe("shadcn data-table slots", () => {
  it("tags every table part with its shadcn data-slot", () => {
    const html = renderToStaticMarkup(
      <Table>
        <TableCaption>Students</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell>Amina</TableCell>
          </TableRow>
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell>1</TableCell>
          </TableRow>
        </TableFooter>
      </Table>,
    );
    for (const slot of [
      "table-container",
      "table",
      "table-caption",
      "table-header",
      "table-body",
      "table-footer",
      "table-row",
      "table-head",
      "table-cell",
    ]) {
      expect(html, slot).toContain(`data-slot="${slot}"`);
    }
  });

  it("never fades the idle sort affordance with alpha", () => {
    const html = renderToStaticMarkup(
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead sortable onSort={() => {}}>
              Name
            </TableHead>
          </TableRow>
        </TableHeader>
      </Table>,
    );
    expect(html).not.toMatch(/text-muted-foreground\/\d/);
  });
});
