import { getLlmProviderDefaultModel, type LlmConfig, type LlmProviderType } from "@mms/contracts";

export type PlatformLlmHealthStatus = "verified" | "failed" | "testing" | "untested";

export interface PlatformLlmModalForm {
  name: string;
  provider: LlmProviderType;
  model: string;
  baseUrl: string;
  apiKey: string;
  isDefaultText: boolean;
  temperature: number;
  maxTokens: number;
  topP: number;
}

export const EMPTY_PLATFORM_LLM_FORM: PlatformLlmModalForm = {
  name: "",
  provider: "gemini",
  model: getLlmProviderDefaultModel("gemini"),
  baseUrl: "",
  apiKey: "",
  isDefaultText: true,
  temperature: 0.7,
  maxTokens: 2048,
  topP: 0.9,
};

/** Seed modal form state from an existing LLM config, stripping masked secrets. */
export function toPlatformLlmModalForm(config: LlmConfig): PlatformLlmModalForm {
  return {
    name: config.name,
    provider: config.provider,
    model: config.model,
    baseUrl: config.baseUrl ?? "",
    // The server sends a masked key; never seed the mask as an editable value
    // (it would mark the dialog dirty and be sent back as the real key).
    apiKey: config.apiKey.startsWith("****") ? "" : config.apiKey,
    isDefaultText: config.isDefaultText,
    temperature: config.temperature ?? 0.7,
    maxTokens: config.maxTokens ?? 2048,
    topP: config.topP ?? 0.9,
  };
}
