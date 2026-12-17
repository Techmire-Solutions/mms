import React, { act } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { formatDate, type DocumentTemplate } from "@mms/contracts";
import { createRoot } from "react-dom/client";
import type { Denomination, Distribution } from "../lib/hasanatData";
import { DistributionDetail } from "./DistributionDetail.js";
import { fetchDocumentTemplateServer } from "@mms/fe-core/documentTemplates/documentTemplatesApi";
import { writeCachedDocumentTemplate } from "@mms/fe-core/documentTemplates/documentTemplateCache";
import { HASANAT_TEMPLATE_STORAGE_KEY } from "../lib/hasanatTemplateData";
import { notify } from "@mms/fe-core/notify";
import { withQueryClient } from "../test/queryClientTestUtils";

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key, language: "en", isRtl: false }),
}));

vi.mock("../hooks/useBranding", () => ({
  useBranding: () => ({ madrasaName: "Test Madrasa", logoUrl: null }),
}));

vi.mock("@mms/fe-core/notify", () => ({
  notify: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

vi.mock("@mms/fe-core/documentTemplates/documentTemplatesApi", () => ({
  fetchDocumentTemplateServer: vi.fn().mockResolvedValue(null),
  saveDocumentTemplateServer: vi.fn().mockImplementation(async (_key, template) => ({
    template,
    updatedAt: "2026-01-01T00:00:00.000Z",
  })),
  deleteDocumentTemplateServer: vi.fn().mockResolvedValue(true),
}));

vi.mock("@mms/fe-core/components/DetailDrawerShell", () => {
  // Stands in for DetailDrawerShell.RestoreOrEditAction (a real compound export);
  // without it the drawer's header action resolves to `undefined` and React throws.
  const RestoreOrEditAction = ({
    isArchived,
    canRestore,
    canEdit,
    onRestore,
    onEdit,
    restoreLabel,
    editLabel,
  }: {
    isArchived: boolean;
    canRestore?: boolean;
    canEdit?: boolean;
    onRestore?: () => void;
    onEdit?: () => void;
    restoreLabel?: string;
    editLabel?: string;
  }) => {
    if (isArchived) {
      if (!canRestore || !onRestore) return null;
      return (
        <button type="button" aria-label={restoreLabel ?? "common.restore"} onClick={onRestore} />
      );
    }
    if (!canEdit || !onEdit) return null;
    return <button type="button" aria-label={editLabel ?? "common.edit"} onClick={onEdit} />;
  };

  const DetailDrawerShell = ({
    children,
    headerActions,
    title,
    subtitle,
  }: {
    children?: React.ReactNode;
    headerActions?: React.ReactNode;
    title?: React.ReactNode;
    subtitle?: React.ReactNode;
  }) => (
    <div data-testid="drawer">
      <div data-testid="drawer-title">{title}</div>
      <div data-testid="drawer-subtitle">{subtitle}</div>
      {headerActions}
      {children}
    </div>
  );
  DetailDrawerShell.RestoreOrEditAction = RestoreOrEditAction;

  return { DetailDrawerShell };
});

const distribution = {
  id: "dist-1",
  batchId: "batch-1",
  denominationId: "denom-1",
  denominationName: "Silver Deed (10 Pts)",
  recipientType: "student",
  recipientName: "Zaid bin Harith",
  recipientClass: "Class 2",
  quantity: 2,
  reason: "Quranic Excellence Reward",
  issuedDate: "2026-09-12",
  issuedBy: "Admin Office",
  status: "active",
} as Distribution;

const denomination = { id: "denom-1", name: "Silver Deed", points: 10 } as Denomination;

const customTemplate: DocumentTemplate = {
  pageSize: "A6",
  orientation: "landscape",
  elements: [
    { id: "v", type: "static", label: "VOUCHER", x: 10, y: 10, w: 200, h: 20 },
    {
      id: "to",
      type: "field",
      field: "recipientName",
      label: "Recipient",
      x: 10,
      y: 40,
      w: 300,
      h: 20,
    },
    {
      id: "pts",
      type: "field",
      field: "totalPoints",
      label: "Points",
      x: 10,
      y: 70,
      w: 300,
      h: 20,
    },
  ],
};

function fakePrintWindow() {
  return {
    opener: null as unknown,
    document: { write: vi.fn(), close: vi.fn() },
    addEventListener: vi.fn(),
    focus: vi.fn(),
    print: vi.fn(),
  };
}

async function renderDetail(
  denom: Denomination | null,
  record: Distribution = distribution,
): Promise<HTMLDivElement> {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(
      withQueryClient(
        <DistributionDetail distribution={record} denomination={denom} onClose={vi.fn()} />,
      ),
    );
  });
  return container;
}

describe("DistributionDetail voucher printing", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    vi.mocked(fetchDocumentTemplateServer).mockResolvedValue({
      template: customTemplate,
      updatedAt: "2026-01-01T00:00:00.000Z",
    } as never);
    writeCachedDocumentTemplate(HASANAT_TEMPLATE_STORAGE_KEY, {
      template: customTemplate,
      updatedAt: "2026-01-01T00:00:00.000Z",
    });
  });

  it("prints the saved voucher layout with the recipient and points", async () => {
    const win = fakePrintWindow();
    const openSpy = vi.spyOn(window, "open").mockReturnValue(win as unknown as Window);
    const container = await renderDetail(denomination);

    const printButton = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("hasanat.detail.printVoucher"),
    );
    expect(printButton).toBeTruthy();

    await act(async () => {
      printButton!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(openSpy).toHaveBeenCalledTimes(1);
    const written = win.document.write.mock.calls[0]?.[0] as string;
    expect(written).toContain("VOUCHER");
    expect(written).toContain("Zaid bin Harith");
    expect(written).toContain("20 Hasanat");
    openSpy.mockRestore();
  });

  it("reports a blocked popup", async () => {
    const openSpy = vi.spyOn(window, "open").mockReturnValue(null);
    const container = await renderDetail(null);

    const printButton = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("hasanat.detail.printVoucher"),
    );
    await act(async () => {
      printButton!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(notify.error).toHaveBeenCalledWith("templateEditor.exportFailed");
    openSpy.mockRestore();
  });

  it("renders a translated status and formatted issue date with a dash for a missing recipient", async () => {
    const container = await renderDetail(denomination, {
      ...distribution,
      recipientName: "",
      issuedDate: "2026-09-12",
    });

    expect(container.textContent).toContain("hasanat.status.active");
    expect(container.textContent).toContain(formatDate("2026-09-12"));
    expect(container.textContent).not.toContain("2026-09-12");
    expect(container.querySelector('[data-testid="drawer-subtitle"]')?.textContent).toBe("—");
  });
});
