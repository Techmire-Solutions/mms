import { formatDateTime, formatNumber } from "@mms/contracts";
import { triggerFileDownload } from "@mms/fe-core/api/download";
import { escapeHtml } from "@mms/fe-core/print/escapeHtml";
import { printHtmlDocument } from "@mms/fe-core/print/printHtmlDocument";
import type { AggregatedItem, ChartOperation } from "./dynamicChartVisualizerTypes";
import { getPdfPageDimensions } from "./dynamicChartVisualizerHelpers";
import { exportReportExcel, sanitizeExportValue } from "@mms/fe-core/reporting/reportExportCore";

function slugifyTitle(title: string): string {
  return (
    title
      .trim()
      .toLowerCase()
      .replace(/[^\w\s-]/g, "")
      .replace(/\s+/g, "-") || "chart"
  );
}

const SVG_STYLE_PROPS = [
  "fill",
  "stroke",
  "color",
  "opacity",
  "fill-opacity",
  "stroke-opacity",
  "stroke-width",
  "stroke-dasharray",
  "font-family",
  "font-size",
  "font-weight",
] as const;

function inlineComputedSvgStyles(source: Element, target: Element): void {
  if (typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
    const computed = window.getComputedStyle(source);
    const targetEl = target as SVGElement | HTMLElement;
    for (const prop of SVG_STYLE_PROPS) {
      const val = computed.getPropertyValue(prop);
      if (val && !val.includes("var(")) {
        targetEl.style?.setProperty?.(prop, val);
      }
    }
  }
  const sourceChildren = Array.from(source.children);
  const targetChildren = Array.from(target.children);
  for (let i = 0; i < sourceChildren.length && i < targetChildren.length; i += 1) {
    inlineComputedSvgStyles(sourceChildren[i]!, targetChildren[i]!);
  }
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    if (typeof canvas.toBlob === "function") {
      canvas.toBlob((blob) => {
        if (blob) {
          resolve(blob);
          return;
        }
        reject(new Error("Canvas PNG encoding returned empty blob"));
      }, "image/png");
      return;
    }
    try {
      const dataUrl = canvas.toDataURL("image/png");
      const base64 = dataUrl.split(",")[1] ?? "";
      const bin = atob(base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
      resolve(new Blob([bytes], { type: "image/png" }));
    } catch (err) {
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
}

async function renderSvgFallbackCanvas(chartElement: HTMLElement): Promise<HTMLCanvasElement> {
  const svg = chartElement.querySelector("svg");
  if (!svg) {
    throw new Error("No chart SVG found to export");
  }
  const rect = svg.getBoundingClientRect();
  const width = Math.max(Math.round(rect.width || 800), 400);
  const height = Math.max(Math.round(rect.height || 400), 250);
  const clonedSvg = svg.cloneNode(true) as SVGSVGElement;
  inlineComputedSvgStyles(svg, clonedSvg);
  clonedSvg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clonedSvg.setAttribute("width", String(width));
  clonedSvg.setAttribute("height", String(height));

  const svgData = new XMLSerializer().serializeToString(clonedSvg);
  const svgBlob = new Blob([svgData], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new window.Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Failed to render chart SVG"));
      image.src = url;
    });
    const canvas = document.createElement("canvas");
    const scale = 2;
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, width, height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function renderChartToCanvas(chartElement: HTMLElement): Promise<HTMLCanvasElement> {
  try {
    const html2canvas = (await import("html2canvas")).default;
    return await html2canvas(chartElement, {
      backgroundColor: "rgba(255, 255, 255, 1)",
      scale: 2,
      logging: false,
    });
  } catch {
    return renderSvgFallbackCanvas(chartElement);
  }
}

export async function exportVisualizerPng(options: {
  chartElement: HTMLElement;
  title: string;
}): Promise<void> {
  const canvas = await renderChartToCanvas(options.chartElement);
  const blob = await canvasToPngBlob(canvas);
  triggerFileDownload(blob, `${slugifyTitle(options.title)}-chart.png`);
}

export async function printVisualizerReport(options: {
  chartElement: HTMLElement;
  title: string;
  processedData: AggregatedItem[];
  operation: ChartOperation;
  xAxisField: string;
  collectionLabel: string;
  /** Popup opened synchronously by the click handler (see `openPrintWindow`). */
  targetWindow?: Window | null;
}): Promise<void> {
  let dataUrl: string;
  try {
    const canvas = await renderChartToCanvas(options.chartElement);
    dataUrl = canvas.toDataURL("image/png");
  } catch (error) {
    options.targetWindow?.close();
    throw error;
  }
  const rowsHtml = options.processedData
    .map(
      (row) => `
      <tr>
        <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(String(row.name ?? "—"))}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;text-align:end;font-weight:600;">${escapeHtml(String(formatNumber(row.value)))}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;text-align:end;">${escapeHtml(String(row.count ?? 0))}</td>
      </tr>`,
    )
    .join("");

  const html = `
    <div style="padding:32px;color:#0f172a;">
      <h1 style="font-size:20px;font-weight:700;margin-bottom:4px;">${escapeHtml(options.title)}</h1>
      <p style="font-size:12px;color:#64748b;margin-bottom:16px;">
        ${escapeHtml(options.collectionLabel)} • ${escapeHtml(options.operation.toUpperCase())} (${escapeHtml(options.xAxisField)}) • ${escapeHtml(formatDateTime(new Date()))}
      </p>
      <div style="border:1px solid #e2e8f0;border-radius:12px;padding:16px;margin-bottom:20px;text-align:center;">
        <img src="${dataUrl}" alt="${escapeHtml(options.title)}" style="max-width:100%;height:auto;" />
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:12px;">
        <thead>
          <tr style="background:#f8fafc;text-align:start;">
            <th style="padding:10px 12px;border-bottom:2px solid #cbd5e1;text-align:start;">Group (${escapeHtml(options.xAxisField)})</th>
            <th style="padding:10px 12px;border-bottom:2px solid #cbd5e1;text-align:end;">Value (${escapeHtml(options.operation.toUpperCase())})</th>
            <th style="padding:10px 12px;border-bottom:2px solid #cbd5e1;text-align:end;">Records</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;
  printHtmlDocument(options.title, html, { targetWindow: options.targetWindow });
}

export async function exportVisualizerExcel(options: {
  title: string;
  processedData: AggregatedItem[];
}): Promise<void> {
  if (options.processedData.length === 0) return;
  const sheetData = options.processedData.map((aggregatedItem) => ({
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
  const [canvas, jsPDFModule, autoTableModule] = await Promise.all([
    renderChartToCanvas(options.chartElement),
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const jsPDF = jsPDFModule.default;
  const autoTable = autoTableModule.default;
  const dataUrl = canvas.toDataURL("image/png");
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
    body: options.processedData.map((row) => [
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
