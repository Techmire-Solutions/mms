import { registerLanguagePack } from "@mms/contracts";
import { APP_TRANSLATIONS_EN } from "@mms/contracts/translations/en";

// API document builders resolve English labels synchronously; register the full
// dictionary (production splits tenant module strings out of the entry pack).
registerLanguagePack("en", APP_TRANSLATIONS_EN);
