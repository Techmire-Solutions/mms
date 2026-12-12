import type { Student } from "@mms/contracts";
import type { useMessageComposerState } from "../host/useMessageComposerState";
import type {
  StudentsDeleteTarget,
  useStudentsPageOverlayState,
} from "./useStudentsPageOverlayState";

export type StudentsPageOverlaysProps = {
  showStudentForm: boolean;
  editStudent: Student | null;
  copyStudentDraft?: Partial<Student> | null;
  onCloseForm: () => void;
  onSave: (student: Student) => void | Promise<void>;
  viewStudent: Student | null;
  onCloseView: () => void;
  onEditFromDrawer: (student: Student) => void;
  onRestoreFromDrawer?: (studentId: string) => void | Promise<void>;
  messagingTarget: ReturnType<typeof useMessageComposerState>["messagingTarget"];
  onCloseComposer: () => void;
  openComposer: ReturnType<typeof useMessageComposerState>["openComposer"];
  canWriteMessaging: boolean;
  canWrite: boolean;
  canDelete: boolean;
  bulkDeleteOpen: boolean;
  onBulkDeleteOpenChange: (open: boolean) => void;
  selectedCount: number;
  onConfirmBulkDelete: (reason?: string) => void | Promise<void | boolean>;
  deleteTarget: StudentsDeleteTarget | null;
  onDeleteTargetOpenChange: (open: boolean) => void;
  onConfirmSingleDelete: (reason?: string) => void | Promise<void>;
  bulkRestoreOpen: boolean;
  onBulkRestoreOpenChange: (open: boolean) => void;
  onConfirmBulkRestore: () => void | Promise<void | boolean>;
  idCardStudents: Student[];
  onCloseIdCards: () => void;
  onPrintIdCard?: (student: Student) => void;
  onViewStudent?: (student: Student) => void;
  onViewContact?: (contactId: string | number) => void;
  importOpen?: boolean;
  onCloseImport?: () => void;
};

/** Work-tier interaction slice of page-owned overlays (list + bulk bar). */
export type StudentsWorkOverlayInteractions = Pick<
  ReturnType<typeof useStudentsPageOverlayState>,
  | "statusBadgeConfig"
  | "openComposer"
  | "openSelectionMessage"
  | "canWriteMessaging"
  | "setConfirmBulkDeleteOpen"
  | "setConfirmBulkRestoreOpen"
  | "setDeleteTarget"
  | "setViewStudent"
  | "openIdCards"
>;
