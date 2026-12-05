import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { StudentCardTemplateEditor } from "./StudentCardTemplateEditor";
import { withQueryClient } from "../../test/queryClientTestUtils";
import { fetchDocumentTemplateServer } from "@mms/fe-core/documentTemplates/documentTemplatesApi";

vi.mock("@mms/fe-core/documentTemplates/documentTemplatesApi", () => ({
  fetchDocumentTemplateServer: vi.fn().mockResolvedValue(null),
  saveDocumentTemplateServer: vi.fn().mockImplementation(async (_key, template) => ({
    template,
    updatedAt: "2026-01-01T00:00:00.000Z",
  })),
}));

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock("../../host/useBranding", () => ({
  useBranding: () => ({
    madrasaName: "Test Madrasa",
    logoUrl: "https://example.com/logo.png",
    primaryColor: "#059669",
    secondaryColor: "#047857",
  }),
}));

vi.mock("@mms/fe-core/notify", () => ({
  notify: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe("StudentCardTemplateEditor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders the editor with title, side switcher, and presets", () => {
    const html = renderToStaticMarkup(
      withQueryClient(<StudentCardTemplateEditor onClose={vi.fn()} />),
    );

    expect(html).toContain("students.cardTemplate.title");
    expect(html).toContain("students.cardTemplate.side.front");
    const doc = new DOMParser().parseFromString(html, "text/html");
    expect(doc.querySelector('[data-testid="card-side-switcher-bar"]')?.textContent).not.toContain(
      "students.cardTemplate.title",
    );
    expect(html).toContain("students.cardTemplate.side.back");
    expect(html).toContain("students.cardTemplate.presetStandard");
    expect(html).toContain("students.cardTemplate.presetBadge");
    expect(html).toContain("students.cardTemplate.presetMinimal");
  });

  it("handles switching between front and back sides", async () => {
    const { createRoot } = await import("react-dom/client");
    const { act } = await import("react");

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(withQueryClient(<StudentCardTemplateEditor onClose={vi.fn()} />));
    });

    const buttons = container.querySelectorAll("button");
    const backButton = Array.from(buttons).find((b) =>
      b.textContent?.includes("students.cardTemplate.side.back"),
    );
    expect(backButton).toBeDefined();

    await act(async () => {
      backButton?.click();
    });

    expect(container.textContent).toContain("students.cardTemplate.side.back");

    const frontButton = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("students.cardTemplate.side.front"),
    );
    expect(frontButton).toBeDefined();

    await act(async () => {
      frontButton?.click();
    });

    expect(container.textContent).toContain("students.cardTemplate.side.front");

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it("adopts the server card layout when nothing has been edited", async () => {
    const { createRoot } = await import("react-dom/client");
    const { act } = await import("react");

    vi.mocked(fetchDocumentTemplateServer).mockResolvedValueOnce({
      template: {
        pageSize: "CR80",
        orientation: "landscape",
        elements: [
          { id: "srv_1", type: "static", label: "SERVER CARD", x: 10, y: 10, w: 120, h: 20 },
        ],
      },
      updatedAt: "2026-01-01T00:00:00.000Z",
    } as never);

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(withQueryClient(<StudentCardTemplateEditor onClose={vi.fn()} />));
    });

    await vi.waitFor(
      async () => {
        await act(async () => {});
        expect(container.textContent).toContain("SERVER CARD");
      },
      { timeout: 5000 },
    );

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it("safely handles undefined sessionNames and renders sample data without crashing", () => {
    const html = renderToStaticMarkup(
      withQueryClient(
        <StudentCardTemplateEditor
          onClose={vi.fn()}
          sampleStudent={{
            id: "std-test-1",
            contactId: "cnt-1",
            name: "Test Student",
            status: "active",
            createdAt: "2024-01-01T00:00:00Z",
            updatedAt: "2024-01-01T00:00:00Z",
          }}
          sessionNames={undefined}
        />,
      ),
    );

    expect(html).toContain("students.cardTemplate.title");
    expect(html).toContain("students.cardTemplate.side.front");
  });
});
