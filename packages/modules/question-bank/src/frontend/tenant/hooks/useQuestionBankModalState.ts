import { useCallback, useState } from "react";
import type { QuestionBankQuestion } from "@mms/contracts";
import type { PaperBuilderTab } from "../components/PaperBuilder";

export function useQuestionBankModalState() {
  const [showQuestionModal, setShowQuestionModal] = useState(false);
  const [editQuestion, setEditQuestion] = useState<QuestionBankQuestion | null>(null);
  const [copyQuestionDraft, setCopyQuestionDraft] = useState<Partial<QuestionBankQuestion> | null>(
    null,
  );
  const [activeQuestion, setActiveQuestion] = useState<QuestionBankQuestion | null>(null);
  const [paperBuilderSession, setPaperBuilderSession] = useState(0);
  const [paperBuilderOpen, setPaperBuilderOpen] = useState(false);
  const [paperBuilderTab, setPaperBuilderTab] = useState<PaperBuilderTab>("details");

  const openAddQuestion = useCallback(
    (setActiveTab: (tab: string) => void, setActiveSubTab: (subTab: string) => void): void => {
      setActiveTab("work");
      setActiveSubTab("questions");
      setEditQuestion(null);
      setCopyQuestionDraft(null);
      setShowQuestionModal(true);
    },
    [],
  );

  const closeQuestionModal = useCallback((): void => {
    setShowQuestionModal(false);
    setEditQuestion(null);
    setCopyQuestionDraft(null);
  }, []);

  const openCreatePaper = useCallback(
    (setActiveTab: (tab: string) => void, setActiveSubTab: (subTab: string) => void): void => {
      setActiveTab("work");
      setActiveSubTab("generate");
      setPaperBuilderTab("details");
      setPaperBuilderSession((session: any) => session + 1);
      setPaperBuilderOpen(true);
    },
    [],
  );

  return {
    showQuestionModal,
    setShowQuestionModal,
    editQuestion,
    setEditQuestion,
    copyQuestionDraft,
    setCopyQuestionDraft,
    activeQuestion,
    setActiveQuestion,
    paperBuilderSession,
    paperBuilderOpen,
    setPaperBuilderOpen,
    paperBuilderTab,
    setPaperBuilderTab,
    openAddQuestion,
    closeQuestionModal,
    openCreatePaper,
  };
}
