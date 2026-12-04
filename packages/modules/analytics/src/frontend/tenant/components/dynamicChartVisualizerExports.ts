import { formatDateTime, formatNumber } from "@mms/contracts";
import type { AggregatedItem, ChartOperation } from "./dynamicChartVisualizerTypes";
import { getPdfPageDimensions } from "./dynamicChartVisualizerHelpers";
import { exportReportExcel, sanitizeExportValue } from "@mms/fe-core/reporting/reportExportCore";

function slugifyTitle(title: string): string {
  return title.toLowerCase().replace(/\s+/g, "-");
}

async function renderChartToDataUrl(chartElement: HTMLElement): Promise<string> {
  const svg = chartElement.querySelector("svg");
  if (svg) {
    const rect = svg.getBoundingClientRect();
    const width = Math.max(Math.round(rect.width), 300);
    const height = Math.max(Math.round(rect.height), 200);
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    clone.setAttribute("width", String(width));
    clone.setAttribute("height", String(height));

    const svgData = new XMLSerializer().serializeToString(clone);
    const svgBlob = new Blob([svgData], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);

    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error("Failed to load serialized chart SVG"));
        image.src = url;
      });
      const scale = 2;
      const canvas = document.createElement("canvas");
      canvas.width = width * scale;
      canvas.height = height * scale;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas 2D context unavailable");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, width, height);
      return canvas.toDataURL("image/png");
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  const html2canvas = (await import("html2canvas")).default;
  const canvas = await html2canvas(chartElement, {
    backgroundColor: "rgba(255, 255, 255, 1)",
    scale: 2,
    logging: false,
  });
  return canvas.toDataURL("image/png");
}

export async function exportVisualizerPng(options: {
  chartElement: HTMLElement;
  title: string;
}): Promise<void> {
  const dataUrl = await renderChartToDataUrl(options.chartElement);
  const link = document.createElement("a");
  link.download = `${slugifyTitle(options.title)}-chart.png`;
  link.href = dataUrl;
  link.click();
}

export async function exportVisualizerExcel(options: {
  title: string;
  processedData: AggregatedItem[];
}): Promise<void> {
  if (options.processedData.length === 0) return;
  const sheetData = options.processedData.map((aggregatedItem: any) => ({
    "Grouping Key": sanitizeExportValue(aggregatedItem.name),
    "Aggregated Value": sanitizeExportValue(aggregatedItem.value),
    Count: sanitizeExportValue(aggregatedItem.count),
  }));
  await exportReportExcel({
    title: options.title,
    rows: sheetData as Record<string, unknown>[],
    filename: options.title,
  });
}

export async function exportVisualizerPdf(options: {
  chartElement: HTMLElement;
  title: string;
  processedData: AggregatedItem[];
  operation: ChartOperation;
  xAxisField: string;
  collectionLabel: string;
  pdfFormat: string;
  pdfOrientation: "p" | "l";
}): Promise<void> {
  const [jsPDFModule, autoTableModule, dataUrl] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    renderChartToDataUrl(options.chartElement),
  ]);
  const jsPDF = jsPDFModule.default;
  const autoTable = autoTableModule.default;
  const { formatWidth } = getPdfPageDimensions(options.pdfFormat, options.pdfOrientation);

  const doc = new jsPDF({
    orientation: options.pdfOrientation,
    unit: "mm",
    format: options.pdfFormat,
  });

  doc.setFont("Helvetica", "bold");
  doc.setFontSize(18);
  doc.text("MMS - Analytics Report", 14, 20);

  doc.setFont("Helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(100, 100, 100);
  doc.text(`Generated on: ${formatDateTime(new Date())}`, 14, 26);
  doc.text(
    `Subject Dataset: ${options.collectionLabel} (${options.operation.toUpperCase()} of ${options.xAxisField})`,
    14,
    31,
  );

  doc.line(14, 34, formatWidth - 14, 34);

  const margin = 14;
  const printableWidth = formatWidth - margin * 2;
  const chartWidth = printableWidth;
  const chartHeight = (canvas.height / canvas.width) * chartWidth;

  doc.addImage(dataUrl, "PNG", margin, 38, chartWidth, chartHeight);

  autoTable(doc, {
    head: [
      [
        "Grouping Key (X-Axis)",
        `Aggregated Value (${options.operation.toUpperCase()})`,
        "Record Count",
      ],
    ],
    body: options.processedData.map((row: any) => [
      sanitizeExportValue(row.name),
      sanitizeExportValue(formatNumber(row.value)),
      sanitizeExportValue(row.count),
    ]),
    startY: chartHeight + 48,
    styles: { fontSize: options.pdfOrientation === "l" ? 9 : 10 },
    headStyles: { fillColor: [16, 185, 129] },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  doc.save(`${slugifyTitle(options.title)}-report.pdf`);
}
