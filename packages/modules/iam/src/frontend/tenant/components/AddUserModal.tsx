import React from "react";
import { AnimatePresence, m } from "framer-motion";
import { ChevronLeft, ChevronRight, UserPlus, X } from "lucide-react";
import type { SystemUser } from "@mms/contracts";
import { FormModal } from "@mms/fe-core/components/FormModal";
import { Button } from "@mms/ui";
import { ADD_USER_MODAL_STEP_DEFS, StepIndicator } from "./AddUserModalStepIndicator";
import { Step1 } from "./AddUserModalStep1";
import { Step2 } from "./AddUserModalStep2";
import { Step3 } from "./AddUserModalStep3";
import { useAddUserModalForm } from "../hooks/useAddUserModalForm";
import { AddUserSuccessView } from "./AddUserSuccessView";

export interface AddUserModalProps {
  onClose: () => void;
  onAdd: (user: SystemUser) => void | Promise<void>;
  existingEmails?: string[];
}

export function AddUserModal({
  onClose,
  onAdd,
  existingEmails = [],
}: AddUserModalProps): React.JSX.Element {
  const {
    t,
    step,
    submitting,
    success,
    isDirty,
    errors,
    formError,
    form,
    setForm,
    handleNext,
    handleBack,
    handleSubmit,
  } = useAddUserModalForm({ onAdd, existingEmails });

  return (
    <FormModal
      open
      onClose={onClose}
      title={t("users.addTitle")}
      subtitle={t("users.addSubtitle")}
      icon={UserPlus}
      size="lg"
      hideFooter
      saving={submitting}
      isDirty={isDirty && !success}
      discardUnsavedTitle={t("settings.unsavedChanges")}
      discardUnsavedDescription={t("common.discardUnsavedDescription")}
      discardConfirmLabel={t("common.yes")}
      discardCancelLabel={t("common.cancel")}
      error={formError ?? undefined}
    >
      {success ? (
        <>
          <AddUserSuccessView form={form} t={t} />
          <div className="mt-6 flex justify-end">
            <Button type="button" className="min-h-11" onClick={onClose}>
              {t("common.close")}
            </Button>
          </div>
        </>
      ) : (
        <>
          <StepIndicator step={step} />
          <form
            id="add-user-modal-form"
            noValidate
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing && event.key === "Enter") {
                event.preventDefault();
              }
            }}
            onSubmit={(event) => {
              event.preventDefault();
              if (submitting) return;
              if (step < 3) {
                handleNext();
              } else {
                void handleSubmit();
              }
            }}
          >
            <AnimatePresence mode="wait">
              <m.div
                key={step}
                // Physical X would slide backwards in RTL; a vertical fade reads the
                // same in every direction.
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.18 }}
              >
                {step === 1 && <Step1 form={form} setForm={setForm} errors={errors} />}
                {step === 2 && <Step2 form={form} setForm={setForm} errors={errors} />}
                {step === 3 && <Step3 form={form} setForm={setForm} errors={errors} />}
              </m.div>
            </AnimatePresence>
          </form>
          <div className="mt-6 flex w-full items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={step === 1 ? onClose : handleBack}
            >
              {step === 1 ? (
                <X className="h-3.5 w-3.5" />
              ) : (
                <ChevronLeft className="h-3.5 w-3.5 rtl:rotate-180" />
              )}
              {step === 1 ? t("users.cancel") : t("users.addBack")}
            </Button>
            <div className="flex items-center gap-1.5">
              {ADD_USER_MODAL_STEP_DEFS.map((stepDefinition) => (
                <div
                  key={stepDefinition.id}
                  className={`h-1.5 rounded-xs transition-all ${
                    step === stepDefinition.id
                      ? "w-3 bg-primary"
                      : step > stepDefinition.id
                        ? "w-1.5 bg-primary/40"
                        : "w-1.5 bg-border"
                  }`}
                />
              ))}
            </div>
            {step < 3 ? (
              <Button
                type="submit"
                form="add-user-modal-form"
                className="min-h-11"
                onClick={(event) => {
                  event.preventDefault();
                  handleNext();
                }}
              >
                {t("users.addNext")} <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />
              </Button>
            ) : (
              <Button
                type="submit"
                form="add-user-modal-form"
                className="min-h-11"
                onClick={(event) => {
                  event.preventDefault();
                  void handleSubmit();
                }}
                disabled={submitting}
                loading={submitting}
                loadingText={t("users.addCreating")}
              >
                <UserPlus className="h-3.5 w-3.5" />
                {t("users.addCreate")}
              </Button>
            )}
          </div>
        </>
      )}
    </FormModal>
  );
}
