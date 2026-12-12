import React from "react";
import type { QuestionBankConfig } from "../hooks/useQuestionBankConfig";
import type { WorkDirectoryViewMode } from "@mms/fe-core/tenant";
import { ModuleWorkListStateShell } from "@mms/fe-core/components/ModuleWorkListStateShell";
import { Button, EmptyState } from "@mms/ui";
import { QuestionsList } from "./QuestionsList";
import type { useQuestionBankFilters } from "../hooks/useQuestionBankFilters";
import type { useQuestionBankWorkController } from "../hooks/useQuestionBankWorkController";
import type { TranslationFunction } from "@mms/fe-core/i18n";

interface QuestionBankListContentProps {
  viewMode: WorkDirectoryViewMode;
  config: QuestionBankConfig;
  filters: ReturnType<typeof useQuestionBankFilters>;
  controller: ReturnType<typeof useQuestionBankWorkController>;
  selectedIds: string[];
  canWrite: boolean;
  canDelete: boolean;
  showDeleted: boolean;
  onRestore?: (id: string) => void | Promise<void>;
  onDelete?: (id: string) => void | Promise<void>;
  getColumnWidth?: (key: string) => number | undefined;
  onColumnResize?: (key: string, width: number) => void;
  onToggleSelectedQuestion?: (id: string, checked: boolean) => void;
  onRowClick?: (id: string) => void;
  /** Opens the create-question form from the empty state. */
  onAddQuestion?: () => void;
  t: TranslationFunction;
}

export function QuestionBankListContent({
  viewMode,
  config,
  filters,
  controller,
  selectedIds,
  canWrite,
  canDelete,
  showDeleted,
  onRestore,
  onDelete,
  getColumnWidth,
  onColumnResize,
  onToggleSelectedQuestion,
  onRowClick,
  onAddQuestion,
  t,
}: QuestionBankListContentProps) {
  const {
    listPage: _listPage,
    setListPage,
    pageQuestions,
    pageQuery,
    serverTotal,
    serverPage,
    serverLimit,
    serverHasMore,
  } = filters;

  const {
    allVisibleSelected,
    someVisibleSelected,
    handleToggleSelectAll,
    setPendingTrashId,
    openEditQuestion,
    columnVisible,
    listMetaFields,
    showSourceCitation,
    difficultyConfig,
    typeConfig,
  } = controller;

  return (
    <ModuleWorkListStateShell
      isError={pageQuery.isError}
      isLoading={pageQuery.isPending}
      isFetching={pageQuery.isFetching}
      onRetry={() => {
        void pageQuery.refetch();
      }}
      errorTitle={t("questionBank.loadFailed")}
      errorHint={t("questionBank.loadFailedHint")}
      viewMode={viewMode}
      skeletonColumnCount={6}
      useServerWork={true}
      pageData={{
        page: serverPage,
        total: serverTotal,
        limit: serverLimit,
        hasMore: serverHasMore,
      }}
      onPageChange={setListPage}
      i18nNamespace="questionBank"
      showPagination={pageQuestions.length > 0}
      loadingLabel={t("common.loading")}
    >
      {pageQuestions.length === 0 ? (
        <EmptyState
          variant="dashed"
          title={t("questionBank.noQuestions")}
          className="py-14"
          action={
            canWrite && onAddQuestion ? (
              <Button variant="primary" onClick={onAddQuestion}>
                {t("questionBank.createQuestion")}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <QuestionsList
          viewMode={viewMode}
          questions={pageQuestions}
          config={config}
          difficultyConfig={difficultyConfig}
          typeConfig={typeConfig}
          listMetaFields={listMetaFields}
          selectedIds={selectedIds}
          allVisibleSelected={allVisibleSelected}
          someVisibleSelected={someVisibleSelected}
          canWrite={canWrite}
          canDelete={canDelete}
          canTrashRows={canDelete && Boolean(showDeleted ? onRestore : onDelete)}
          showDeleted={showDeleted}
          showSourceCitation={showSourceCitation}
          isColumnVisible={columnVisible}
          getColumnWidth={getColumnWidth}
          onColumnResize={onColumnResize}
          onEditQuestion={openEditQuestion}
          onCopyQuestion={controller.openCopyQuestion}
          onTrashAction={(id: any) => {
            if (showDeleted) void onRestore?.(id);
            else setPendingTrashId(id);
          }}
          onToggleSelectedQuestion={onToggleSelectedQuestion ?? (() => {})}
          onToggleSelectAll={handleToggleSelectAll}
          onRowClick={onRowClick}
        />
      )}
    </ModuleWorkListStateShell>
  );
}
