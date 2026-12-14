import { useTranslation } from "@mms/fe-core/i18n";
import { useAcademicTerms } from "../host/useAcademicTerms";

interface AcademicTermsShape {
  session?: { singular?: string; plural?: string };
}

/**
 * The tenant's singular and plural labels for a Session (Sessions → Setup →
 * Terminology). Falls back to the translated generic nouns when the host has no
 * terms yet.
 */
export function useSessionTerms(): { singular: string; plural: string } {
  const { t } = useTranslation();
  const terms = useAcademicTerms() as AcademicTermsShape | undefined;
  return {
    singular: terms?.session?.singular?.trim() || t("sessions.form.session"),
    plural: terms?.session?.plural?.trim() || t("academicTerms.session.plural"),
  };
}

/** The tenant's singular label for a Session. */
export function useSessionTerm(): string {
  return useSessionTerms().singular;
}
