import { genkit } from "genkit";
import { googleAI } from "@genkit-ai/google-genai";

// Dashboard agents and the standalone Accountant control share this selection.
// Extraction and the browser chat have their own model settings.
export const TAX_AGENT_MODEL = "googleai/gemini-4-carbon";

let _ai: ReturnType<typeof genkit> | null = null;

export function getAI(): ReturnType<typeof genkit> {
  if (!_ai) {
    _ai = genkit({ plugins: [googleAI()] });
  }
  return _ai;
}
