import { useState, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiContract } from "@mms/fe-core/api/tsRest";
import {
  useContactsContractList,
  useStudentsContractList,
  useSessionsCollection,
  useFinanceInvoicesPaginated,
  useAttendanceRecordsCollection,
  useHasanatDistributionsCollection,
  useExaminationsResultsCollection,
} from "../../host/collections";
import { useTranslation } from "@mms/fe-core/i18n";
import { usePermissions } from "../../host/usePermissions";
import { useFinanceCurrency } from "../../host/useCurrency";
import { CONTACTS_MODULE_MANIFEST, STUDENTS_MODULE_MANIFEST } from "@mms/contracts";
import {
  buildContactsCustomReportFieldCatalog,
  buildCustomReportFieldCatalog,
  getInitialDataSource,
  getInitialSelectedFields,
  resolveCustomReportFieldLabel,
  type AggregateFn,
  type DataSource,
  type PreviewRow,
} from "../../components/customReportBuilderFields";
import { buildCustomReportPreviewRows } from "../../components/customReportBuilderPreview";

const MAX_REPORT_BUILDER_PAGES = 50;

async function fetchRemainingDirectoryPages(options: {
  total: number;
  limit: number;
  fetchPage: (page: number, limit: number) => Promise<Record<string, unknown>[]>;
}): Promise<Record<string, unknown>[]> {
  const totalPages = Math.min(MAX_REPORT_BUILDER_PAGES, Math.ceil(options.total / options.limit));
  const extra: Record<string, unknown>[] = [];
  for (let page = 2; page <= totalPages; page += 1) {
    const rows = await options.fetchPage(page, options.limit);
    if (rows.length === 0) break;
    extra.push(...rows);
  }
  return extra;
}

function mergeRowsById(
  firstPage: ReadonlyArray<Record<string, unknown>>,
  extraPages: ReadonlyArray<Record<string, unknown>>,
): Record<string, unknown>[] {
  if (extraPages.length === 0) return firstPage.map((row) => ({ ...row }));
  const byId = new Map<string, Record<string, unknown>>();
  let anonIdx = 0;
  for (const row of [...firstPage, ...extraPages]) {
    const key = row.id != null ? String(row.id) : `__idx_${(anonIdx += 1)}`;
    byId.set(key, { ...row });
  }
  return [...byId.values()];
}

export function useCustomReportBuilderState(initialSource?: string) {
  const { t } = useTranslation();
  const { role: viewerRole } = usePermissions();
  const { activeCurrency } = useFinanceCurrency();

  const [source, setSource] = useState<DataSource>(() => getInitialDataSource(initialSource));
  const [selectedFields, setSelectedFields] = useState<string[]>(() =>
    getInitialSelectedFields(initialSource),
  );
  const [aggregate, setAggregate] = useState<AggregateFn>("None");
  const [groupBy, setGroupBy] = useState<string>("");
  const [orientation, setOrientation] = useState<"p" | "l">("p");
  const [pageSize, setPageSize] = useState<string>("a4");
  const [reportName, setReportName] = useState<string>(() => t("reports.builder.defaultName"));

  const contactsPageLimit = CONTACTS_MODULE_MANIFEST.maxPageSize;
  const studentsPageLimit = STUDENTS_MODULE_MANIFEST.maxPageSize;

  const { data: contactsPreviewPage } = useContactsContractList(
    { page: 1, limit: contactsPageLimit },
    source === "contacts",
  );
  const { data: studentsPreviewPage } = useStudentsContractList(
    { page: 1, limit: studentsPageLimit },
    source === "students",
  );

  const contactsPage1 = (contactsPreviewPage?.body?.contacts ?? []) as Record<string, unknown>[];
  const contactsTotal = Number(contactsPreviewPage?.body?.total ?? contactsPage1.length);
  const { data: extraContacts = [] } = useQuery({
    queryKey: ["analytics", "report-builder-contacts-all", contactsTotal, contactsPage1.length],
    enabled:
      source === "contacts" && contactsPage1.length > 0 && contactsTotal > contactsPage1.length,
    staleTime: 15_000,
    queryFn: () =>
      fetchRemainingDirectoryPages({
        total: contactsTotal,
        limit: contactsPageLimit,
        fetchPage: async (page, limit) => {
          const res = await apiContract.contacts.list({ query: { page, limit } });
          return (res.body as { contacts?: Record<string, unknown>[] } | undefined)?.contacts ?? [];
        },
      }),
  });

  const studentsPage1 = (studentsPreviewPage?.body?.students ?? []) as Record<string, unknown>[];
  const studentsTotal = Number(studentsPreviewPage?.body?.total ?? studentsPage1.length);
  const { data: extraStudents = [] } = useQuery({
    queryKey: ["analytics", "report-builder-students-all", studentsTotal, studentsPage1.length],
    enabled:
      source === "students" && studentsPage1.length > 0 && studentsTotal > studentsPage1.length,
    staleTime: 15_000,
    queryFn: () =>
      fetchRemainingDirectoryPages({
        total: studentsTotal,
        limit: studentsPageLimit,
        fetchPage: async (page, limit) => {
          const res = await apiContract.students.list({ query: { page, limit } });
          return (res.body as { students?: Record<string, unknown>[] } | undefined)?.students ?? [];
        },
      }),
  });

  const contactsColl = mergeRowsById(contactsPage1, extraContacts);
  const studentsColl = mergeRowsById(studentsPage1, extraStudents);

  const sessionsData = useSessionsCollection({ enabled: source === "sessions" });
  const sessionsColl = (() =>
    ((sessionsData ?? []) as Record<string, unknown>[]).map((row) => ({ ...row })))();

  const financialResult = useFinanceInvoicesPaginated(
    { page: 1, limit: 100 },
    { enabled: source === "financial" },
  );
  const financialData = financialResult.data?.invoices;
  const financialColl = (() =>
    ((financialData ?? []) as Record<string, unknown>[]).map((row) => ({ ...row })))();

  const attendanceData = useAttendanceRecordsCollection({ enabled: source === "attendance" });
  const attendanceColl = (() =>
    ((attendanceData ?? []) as Record<string, unknown>[]).map((row) => ({ ...row })))();

  const hasanatData = useHasanatDistributionsCollection({ enabled: source === "hasanat" });
  const hasanatColl = (() =>
    ((hasanatData ?? []) as Record<string, unknown>[]).map((row) => ({ ...row })))();

  const academicData = useExaminationsResultsCollection({ enabled: source === "academic" });
  const academicColl = (() =>
    ((academicData ?? []) as Record<string, unknown>[]).map((row) => ({ ...row })))();

  const resolveFieldLabel = useCallback(
    (field: string): string => resolveCustomReportFieldLabel(source, field, {}, (key) => t(key)),
    [source, t],
  );

  const contactsFieldCatalog = (() => {
    if (source !== "contacts") return [];
    return buildContactsCustomReportFieldCatalog({}, [], viewerRole);
  })();

  const available = (() =>
    buildCustomReportFieldCatalog(source, selectedFields, contactsFieldCatalog))();

  if (groupBy && !selectedFields.includes(groupBy)) {
    setGroupBy("");
  }

  const previewData: PreviewRow[] =
    selectedFields.length === 0
      ? []
      : buildCustomReportPreviewRows({
          source,
          selectedFields,
          aggregate,
          groupBy,
          collections: {
            contacts: contactsColl,
            students: studentsColl,
            sessions: sessionsColl,
            financial: financialColl,
            attendance: attendanceColl,
            hasanat: hasanatColl,
            academic: academicColl,
          },
          currencyCode: activeCurrency.code,
          translate: (key) => t(key),
          resolveFieldLabel,
        });

  const addField = (field: string): void => {
    setSelectedFields((currentFields) => [...currentFields, field]);
  };

  const removeField = (field: string): void => {
    setSelectedFields((currentFields) => currentFields.filter((candidate) => candidate !== field));
  };

  const moveUp = (index: number): void => {
    setSelectedFields((currentFields) => {
      if (index <= 0 || index >= currentFields.length) return currentFields;
      const nextFields = [...currentFields];
      [nextFields[index - 1], nextFields[index]] = [nextFields[index], nextFields[index - 1]];
      return nextFields;
    });
  };

  const moveDown = (index: number): void => {
    setSelectedFields((currentFields) => {
      if (index < 0 || index >= currentFields.length - 1) return currentFields;
      const nextFields = [...currentFields];
      [nextFields[index + 1], nextFields[index]] = [nextFields[index], nextFields[index + 1]];
      return nextFields;
    });
  };

  return {
    reportName,
    setReportName,
    source,
    setSource,
    selectedFields,
    setSelectedFields,
    aggregate,
    setAggregate,
    groupBy,
    setGroupBy,
    orientation,
    setOrientation,
    pageSize,
    setPageSize,
    previewData,
    available,
    resolveFieldLabel,
    addField,
    removeField,
    moveUp,
    moveDown,
  };
}
