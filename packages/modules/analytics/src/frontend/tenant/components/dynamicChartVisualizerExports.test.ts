import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  triggerFileDownload: vi.fn(),
  exportReportExcel: vi.fn(),
  printHtmlDocument: vi.fn(),
  html2canvas: vi.fn(),
  jsPdfSave: vi.fn(),
  jsPdfAddImage: vi.fn(),
  autoTable: vi.fn(),
}));

vi.mock("@mms/fe-core/api/download", () => ({
  triggerFileDownload: (...args: unknown[]) => mocks.triggerFileDownload(...args),
}));

vi.mock("@mms/fe-core/reporting/reportExportCore", () => ({
  exportReportExcel: (...args: unknown[]) => mocks.exportReportExcel(...args),
  sanitizeExportValue: (v: unknown) => v,
}));

vi.mock("@mms/fe-core/print/printHtmlDocument", () => ({
  printHtmlDocument: (...args: unknown[]) => mocks.printHtmlDocument(...args),
}));

vi.mock("html2canvas", () => ({
  default: (...args: unknown[]) => mocks.html2canvas(...args),
}));

vi.mock("jspdf", () => ({
  default: class MockJsPdf {
    setFont() {}
    setFontSize() {}
    setTextColor() {}
    text() {}
    line() {}
    addImage(...args: unknown[]) {
      mocks.jsPdfAddImage(...args);
    }
    save(...args: unknown[]) {
      mocks.jsPdfSave(...args);
    }
  },
}));

vi.mock("jspdf-autotable", () => ({
  default: (...args: unknown[]) => mocks.autoTable(...args),
}));

import {
  exportVisualizerPng,
  exportVisualizerPdf,
  printVisualizerReport,
} from "./dynamicChartVisualizerExports";

describe("dynamicChartVisualizerExports", () => {
  let chartEl: HTMLDivElement;

  afterEach(() => {
    vi.restoreAllMocks();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    chartEl = document.createElement("div");
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    rect.setAttribute("fill", "hsl(var(--primary))");
    rect.setAttribute("width", "100");
    rect.setAttribute("height", "50");
    svg.appendChild(rect);
    chartEl.appendChild(svg);

    // Simulate modern Tailwind v4 oklch() crash in html2canvas so the inline-resolved SVG rasterizer is exercised!
    mocks.html2canvas.mockRejectedValue(
      new Error('Attempting to parse an unsupported color function "oklch"'),
    );

    // Mock Image + Canvas in jsdom so renderSvgFallbackCanvas resolves cleanly
    const origImage = window.Image;
    vi.spyOn(window, "Image").mockImplementation(function MockImage() {
      const img = new origImage();
      queueMicrotask(() => {
        img.onload?.(new Event("load"));
      });
      return img;
    } as unknown as typeof Image);

    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      fillStyle: "",
      fillRect: vi.fn(),
      scale: vi.fn(),
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(
      "data:image/png;base64,iVBORw0KGgo=",
    );
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((cb) => {
      cb(new Blob(["png-bytes"], { type: "image/png" }));
    });
  });

  it("exports PNG via Blob + triggerFileDownload even when html2canvas throws on oklch CSS colors", async () => {
    await exportVisualizerPng({
      chartElement: chartEl,
      title: "Live Metrics Distribution",
    });

    expect(mocks.triggerFileDownload).toHaveBeenCalledTimes(1);
    const [blob, filename] = mocks.triggerFileDownload.mock.calls[0] as [Blob, string];
    expect(blob).toBeInstanceOf(Blob);
    expect(filename).toBe("live-metrics-distribution-chart.png");
  });

  it("exports PDF cleanly using the resolved SVG canvas when html2canvas fails on oklch", async () => {
    await exportVisualizerPdf({
      chartElement: chartEl,
      title: "Live Metrics Distribution",
      processedData: [{ name: "active", value: 13, count: 13 }],
      operation: "count",
      xAxisField: "status",
      collectionLabel: "Students",
      pdfFormat: "a4",
      pdfOrientation: "p",
    });

    expect(mocks.jsPdfAddImage).toHaveBeenCalledTimes(1);
    expect(mocks.jsPdfSave).toHaveBeenCalledWith("live-metrics-distribution-report.pdf");
  });

  it("prints a clean standalone chart + metrics table document instead of raw screen chrome", async () => {
    await printVisualizerReport({
      chartElement: chartEl,
      title: "Live Metrics Distribution",
      processedData: [{ name: "active", value: 13, count: 13 }],
      operation: "count",
      xAxisField: "status",
      collectionLabel: "Students",
    });

    expect(mocks.printHtmlDocument).toHaveBeenCalledTimes(1);
    const [docTitle, html] = mocks.printHtmlDocument.mock.calls[0] as [string, string];
    expect(docTitle).toBe("Live Metrics Distribution");
    expect(html).toContain("data:image/png;base64,");
    expect(html).toContain("active");
    expect(html).toContain("13");
  });

  it("given a pre-opened print window, should print into it instead of opening one after the await", async () => {
    // Arrange
    const targetWindow = { close: vi.fn() } as unknown as Window;

    // Act
    await printVisualizerReport({
      chartElement: chartEl,
      title: "Live Metrics Distribution",
      processedData: [{ name: "active", value: 13, count: 13 }],
      operation: "count",
      xAxisField: "status",
      collectionLabel: "Students",
      targetWindow,
    });

    // Assert
    const options = mocks.printHtmlDocument.mock.calls[0]?.[2] as { targetWindow?: Window };
    expect(options.targetWindow).toBe(targetWindow);
  });
});
