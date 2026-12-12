import { useState } from "react";
import type { Invoice } from "../lib/financeData";

export function useFinanceModalState() {
  const [viewInvoice, setViewInvoice] = useState<Invoice | null>(null);
  const [recordInvoice, setRecordInvoice] = useState<Invoice | null>(null);
  const [creatingInvoice, setCreatingInvoice] = useState(false);
  const [copyInvoiceDraft, setCopyInvoiceDraft] = useState<Partial<Invoice> | null>(null);
  const [generatingInvoices, setGeneratingInvoices] = useState(false);

  return {
    viewInvoice,
    setViewInvoice,
    recordInvoice,
    setRecordInvoice,
    creatingInvoice,
    setCreatingInvoice,
    copyInvoiceDraft,
    setCopyInvoiceDraft,
    generatingInvoices,
    setGeneratingInvoices,
  };
}
