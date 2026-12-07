import { getWorkshopsHost } from "../host.js";

export function printTemplateDocument(...args: any[]): any {
  return (getWorkshopsHost() as any).printTemplateDocument(...args);
}

export function printHtmlDocument(...args: any[]): any {
  return (getWorkshopsHost() as any).printHtmlDocument(...args);
}

export { PRINT_NEUTRAL } from "@mms/fe-core/print/printBrandingTokens";
