import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Student, ValidationError } from "@mms/contracts";
import { ApiError } from "@mms/fe-core/api/errors";
import * as formAutoScroll from "@mms/fe-core/forms/formAutoScroll";
import {
  checkStudentFormDuplicate,
  prepareStudentForSave,
  validateStudentDraft,
} from "./studentFormValidation";
import { confirmPendingStudentSave, runStudentSaveFlow } from "./studentFormSaveFlow";

vi.mock("@mms/fe-core/notify", () => ({
  notify: { error: vi.fn(), success: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

vi.mock("@mms/fe-core/reporting/clientErrorReporting", () => ({
  reportClientError: vi.fn(),
}));

vi.mock("./studentFormValidation", () => ({
  validateStudentDraft: vi.fn(),
  checkStudentFormDuplicate: vi.fn(),
  prepareStudentForSave: vi.fn(),
  DUPLICATE_ERROR_KEYS: {
    contact: "students.form.contactAlreadyStudent",
    email: "students.form.duplicateEmail",
    nameDob: "students.form.duplicateNameDob",
    grNumber: "students.form.duplicateGrNumber",
  },
}));

const { notify } = await import("@mms/fe-core/notify");

type FlowInput = Parameters<typeof runStudentSaveFlow>[0];

const GR_DUPLICATE_MESSAGE = "students.form.duplicateGrNumber";
const GENERIC_SAVE_FAILED = "students.saveFailed";

function baseInput(overrides: Partial<FlowInput> = {}): FlowInput {
  return {
    studentDraft: { contactId: "cnt-1", grNumber: "GR-001", status: "active" },
    student: null,
    linkedContact: { id: "cnt-1", name: "Zayd Harith", firstName: "Zayd" },
    linkedGenderRaw: "male",
    validationContext: {
      settings: {} as unknown as FlowInput["validationContext"]["settings"],
      fields: {},
      enabledTabs: new Set(["basic", "registration"]),
      requiredTabs: new Set(["basic"]),
      language: "en",
    },
    formInstanceId: "inst-1",
    t: ((key: string) => key) as unknown as FlowInput["t"],
    onSave: vi.fn(),
    onClose: vi.fn(),
    setValidationErrors: vi.fn(),
    setSaving: vi.fn(),
    setFormError: vi.fn(),
    setPendingSaveData: vi.fn(),
    setTypedDuplicateReason: vi.fn(),
    setDuplicateConfirmOpen: vi.fn(),
    ...overrides,
  };
}

describe("runStudentSaveFlow", () => {
  beforeEach(() => {
    vi.mocked(validateStudentDraft).mockReturnValue(null);
    vi.mocked(checkStudentFormDuplicate).mockResolvedValue(null);
    vi.mocked(prepareStudentForSave).mockImplementation(({ data }) => data as Student);
  });

  it("clears the saving flag after a zod validation error so a retry can save", async () => {
    const zodErrors: ValidationError[] = [
      { fieldId: "grNumber", tabId: "registration", message: "GR number required" },
    ];
    vi.mocked(validateStudentDraft).mockReturnValueOnce(zodErrors);

    const setSaving = vi.fn();
    const onSave = vi.fn().mockResolvedValue(undefined);
    const input = baseInput({ setSaving, onSave });

    const firstAttempt = await runStudentSaveFlow(input);

    expect(firstAttempt).toBe(false);
    expect(onSave).not.toHaveBeenCalled();
    expect(setSaving).toHaveBeenLastCalledWith(false);

    const retryAttempt = await runStudentSaveFlow(input);

    expect(retryAttempt).toBe(true);
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it("treats a 409 with field grNumber as a duplicate GR number", async () => {
    const scrollSpy = vi.spyOn(formAutoScroll, "scrollAndFocusFirstError");
    const setValidationErrors = vi.fn();
    const onSave = vi
      .fn()
      .mockRejectedValue(
        new ApiError(409, "Duplicate GR number", "conflict", undefined, [
          { field: "grNumber", message: "This GR number is already assigned" },
        ]),
      );

    const success = await runStudentSaveFlow(baseInput({ setValidationErrors, onSave }));

    expect(success).toBe(false);
    expect(setValidationErrors).toHaveBeenCalledWith([
      {
        fieldId: "grNumber",
        tabId: "registration",
        message: GR_DUPLICATE_MESSAGE,
      },
    ]);
    expect(notify.error).toHaveBeenCalledWith(GR_DUPLICATE_MESSAGE);
    expect(scrollSpy).toHaveBeenCalledWith(
      expect.arrayContaining(["sf-inst-1-grNumber", "grNumber"]),
      { behavior: "smooth", block: "center" },
    );
  });

  it("renders field-level messages from a 400 response", async () => {
    const setValidationErrors = vi.fn();
    const onSave = vi
      .fn()
      .mockRejectedValue(
        new ApiError(400, "Invalid student", "validation_error", undefined, [
          { field: "grNumber", message: "GR number has an invalid format" },
        ]),
      );

    const success = await runStudentSaveFlow(baseInput({ setValidationErrors, onSave }));

    expect(success).toBe(false);
    expect(setValidationErrors).toHaveBeenCalledWith([
      {
        fieldId: "grNumber",
        tabId: "registration",
        message: "GR number has an invalid format",
      },
    ]);
    expect(notify.error).toHaveBeenCalledWith(GENERIC_SAVE_FAILED, {
      description: "GR number has an invalid format",
    });
    expect(notify.error).not.toHaveBeenCalledWith(GR_DUPLICATE_MESSAGE);
  });

  it("does not claim a duplicate GR number for a non-GR 409", async () => {
    const setValidationErrors = vi.fn();
    const onSave = vi
      .fn()
      .mockRejectedValue(
        new ApiError(409, "Student id already in use", "conflict", undefined, [
          { field: "studentId", message: "Student id already in use" },
        ]),
      );

    const success = await runStudentSaveFlow(baseInput({ setValidationErrors, onSave }));

    expect(success).toBe(false);
    expect(notify.error).toHaveBeenCalledWith(GENERIC_SAVE_FAILED, {
      description: "Student id already in use",
    });
    expect(notify.error).not.toHaveBeenCalledWith(GR_DUPLICATE_MESSAGE);
    for (const call of setValidationErrors.mock.calls) {
      for (const error of call[0] as ValidationError[]) {
        expect(error.fieldId).not.toBe("grNumber");
      }
    }
  });

  it("surfaces a non-field 500 in the banner and keeps the draft open for retry", async () => {
    const setFormError = vi.fn();
    const setValidationErrors = vi.fn();
    const setPendingSaveData = vi.fn();
    const onClose = vi.fn();
    const onSave = vi
      .fn()
      .mockRejectedValue(
        new ApiError(500, "Database unavailable", "internal_error", undefined, undefined),
      );
    const studentDraft = { contactId: "cnt-1", grNumber: "GR-007", status: "active" as const };

    const success = await runStudentSaveFlow(
      baseInput({
        setFormError,
        setValidationErrors,
        setPendingSaveData,
        onClose,
        onSave,
        studentDraft,
      }),
    );

    expect(success).toBe(false);
    // Cleared at save start, then set from the mapped failure message.
    expect(setFormError.mock.calls).toEqual([[null], ["Database unavailable"]]);
    expect(setValidationErrors).toHaveBeenLastCalledWith([]);
    // Failure keeps the form (and therefore the draft) open for a retry.
    expect(onClose).not.toHaveBeenCalled();
    expect(setPendingSaveData).not.toHaveBeenCalled();
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ contactId: "cnt-1", grNumber: "GR-007" }),
    );
  });

  it("passes effectiveDob to validateStudentDraft and updates contact when changed", async () => {
    const updateContact = { mutateAsync: vi.fn().mockResolvedValue({ success: true }) };
    const onSave = vi.fn().mockResolvedValue(undefined);

    const input = baseInput({
      effectiveDob: "2015-08-20",
      linkedContact: { id: "cnt-1", name: "Zayd Harith", firstName: "Zayd", dob: "" },
      updateContact,
      onSave,
    });

    const success = await runStudentSaveFlow(input);

    expect(success).toBe(true);
    expect(validateStudentDraft).toHaveBeenCalledWith(
      input.studentDraft,
      expect.objectContaining({
        linkedDob: "2015-08-20",
      }),
    );
    expect(updateContact.mutateAsync).toHaveBeenCalledWith({
      id: "cnt-1",
      contact: expect.objectContaining({ id: "cnt-1", dob: "2015-08-20" }),
    });
  });

  it("removes the contact's DOB when an optional DOB was cleared", async () => {
    const updateContact = { mutateAsync: vi.fn().mockResolvedValue({ success: true }) };

    await runStudentSaveFlow(
      baseInput({
        effectiveDob: "",
        linkedContact: { id: "cnt-1", name: "Zayd Harith", firstName: "Zayd", dob: "2015-08-20" },
        updateContact,
      }),
    );

    expect(updateContact.mutateAsync).toHaveBeenCalledWith({
      id: "cnt-1",
      contact: expect.objectContaining({ dob: "" }),
    });
  });

  it("checks duplicates with the DOB being saved", async () => {
    await runStudentSaveFlow(
      baseInput({
        effectiveDob: "2015-08-20",
        linkedContact: { id: "cnt-1", name: "Zayd Harith", firstName: "Zayd", dob: "" },
        updateContact: { mutateAsync: vi.fn().mockResolvedValue({}) },
      }),
    );
    expect(checkStudentFormDuplicate).toHaveBeenCalledWith(
      expect.objectContaining({ dob: "2015-08-20" }),
    );
  });

  it("leaves the linked contact's DOB alone when a duplicate prompt stops the save", async () => {
    vi.mocked(checkStudentFormDuplicate).mockResolvedValueOnce({ reason: "nameDob" });
    const updateContact = { mutateAsync: vi.fn().mockResolvedValue({}) };
    const onSave = vi.fn();

    const success = await runStudentSaveFlow(
      baseInput({
        effectiveDob: "2015-08-20",
        linkedContact: { id: "cnt-1", name: "Zayd Harith", firstName: "Zayd", dob: "" },
        updateContact,
        onSave,
      }),
    );

    expect(success).toBe(false);
    expect(updateContact.mutateAsync).not.toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("leaves the linked contact's DOB alone when the GR number is taken", async () => {
    vi.mocked(checkStudentFormDuplicate).mockResolvedValueOnce({ reason: "grNumber" });
    const updateContact = { mutateAsync: vi.fn().mockResolvedValue({}) };

    await runStudentSaveFlow(
      baseInput({
        effectiveDob: "2015-08-20",
        linkedContact: { id: "cnt-1", name: "Zayd Harith", firstName: "Zayd", dob: "" },
        updateContact,
      }),
    );

    expect(updateContact.mutateAsync).not.toHaveBeenCalled();
  });
});

describe("confirmPendingStudentSave", () => {
  it("writes the new DOB to the linked contact when the user saves anyway", async () => {
    const updateContact = { mutateAsync: vi.fn().mockResolvedValue({}) };
    const onSave = vi.fn().mockResolvedValue(undefined);
    vi.mocked(prepareStudentForSave).mockImplementation(({ data }) => data as Student);

    await confirmPendingStudentSave({
      pendingSaveData: { contactId: "cnt-1", grNumber: "GR-001" },
      student: null,
      linkedContact: { id: "cnt-1", name: "Zayd Harith", firstName: "Zayd", dob: "" },
      effectiveDob: "2015-08-20",
      updateContact,
      t: ((key: string) => key) as unknown as FlowInput["t"],
      onSave,
      onClose: vi.fn(),
      setSaving: vi.fn(),
      setPendingSaveData: vi.fn(),
      setDuplicateConfirmOpen: vi.fn(),
    });

    expect(updateContact.mutateAsync).toHaveBeenCalledWith({
      id: "cnt-1",
      contact: expect.objectContaining({ dob: "2015-08-20" }),
    });
    expect(onSave).toHaveBeenCalled();
  });
});
