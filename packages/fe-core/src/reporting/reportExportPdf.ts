import { formatDate, todayISO } from "@mms/contracts";
import { extractExportTable, type ExportColumn } from "./reportExportCore";

export interface PdfExportOptions {
  title: string;
  columns?: ExportColumn[];
  rows: Record<string, unknown>[];
  filename: string;
  orientation?: "p" | "l" | "portrait" | "landscape";
  formatSize?: string;
  variant?: "default" | "compact";
  sourceColumns?: ExportColumn[];
  sourceHeaders?: string[];
}

/**
 * Exports data to a formatted PDF document using jsPDF and autoTable.
 */
export async function exportReportPdf({
  title,
  columns,
  rows,
  filename,
  orientation = "p",
  formatSize = "a4",
  variant = "default",
  sourceColumns,
  sourceHeaders,
}: PdfExportOptions): Promise<void> {
  if (rows.length === 0) return;

  const [jsPDFModule, autoTableModule] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const jsPDF = jsPDFModule.default;
  const autoTable = autoTableModule.default;
  const { headers: tableHeaders, data: tableData } = extractExportTable(
    columns || sourceColumns,
    rows,
    sourceHeaders,
  );

  // Automatically widen to landscape when many columns would otherwise squeeze/clip in portrait.
  const resolvedOrientation =
    variant === "compact" || (orientation === "p" && tableHeaders.length > 5)
      ? "landscape"
      : orientation;

  const doc = new jsPDF({
    orientation: resolvedOrientation as "p" | "l" | "portrait" | "landscape",
    unit: "mm",
    format: formatSize,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const safeTitle = (title || "Report").trim();
  const wrappedTitle = doc.splitTextToSize(safeTitle, Math.max(pageWidth - 28, 60));

  // Top accent bar
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 2.5, "F");
  doc.setFillColor(16, 185, 129);
  doc.rect(0, 2.5, pageWidth, 0.8, "F");

  doc.setFontSize(16);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(15, 23, 42);
  doc.text(wrappedTitle, 12, 13);

  const metaY = 13 + wrappedTitle.length * 6.5;
  doc.setFontSize(8.5);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Generated: ${formatDate(new Date())}  •  ${rows.length} record${rows.length !== 1 ? "s" : ""}`,
    12,
    metaY,
  );

  const dividerY = metaY + 3.5;
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.line(12, dividerY, pageWidth - 12, dividerY);
  doc.setTextColor(30, 41, 59);

  autoTable(doc, {
    head: [tableHeaders],
    body: tableData as (string | number)[][],
    startY: dividerY + 4.5,
    margin: { top: 18, left: 12, right: 12, bottom: 16 },
    tableWidth: "auto",
    horizontalPageBreak: true,
    styles: {
      fontSize: tableHeaders.length > 6 ? 7.5 : 8.5,
      cellPadding: { top: 2.6, right: 3, bottom: 2.6, left: 3 },
      overflow: "linebreak",
      valign: "middle",
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: "bold",
      cellPadding: { top: 3.2, right: 3, bottom: 3.2, left: 3 },
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    didDrawPage: (data) => {
      const pageCount = doc.getNumberOfPages();
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.2);
      doc.line(12, pageHeight - 11, pageWidth - 12, pageHeight - 11);
      doc.setFontSize(7.5);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(148, 163, 184);
      doc.text(safeTitle, 12, pageHeight - 7);
      doc.text(`Page ${data.pageNumber} of ${pageCount}`, pageWidth - 12, pageHeight - 7, {
        align: "right",
      });
    },
  });

  const cleanFilename =
    (filename || "report")
      .trim()
      .replace(/[^\w\s-]/g, "")
      .replace(/\s+/g, "_") || "report";
  doc.save(`${cleanFilename}_${todayISO()}.pdf`);
}
