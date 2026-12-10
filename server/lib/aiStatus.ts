import { GoogleGenAI } from '@google/genai';

export type UnifiedAiMode = 'AI on: two readers' | 'Offline mode: one reader';

export interface AiStatusPayload {
  aiReady: boolean;
  ok: boolean;
  mode: UnifiedAiMode;
  readerBanner: string;
  detail: string;
  lastError?: string;
}

let runtimeFailure: { failedAt: string; message: string } | null = null;
let lastSuccessAt: string | null = null;

export function hasConfiguredGeminiKey(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key && key !== 'MY_GEMINI_API_KEY' && key.trim().length >= 10);
}

export function getGeminiClient(): GoogleGenAI | null {
  if (!hasConfiguredGeminiKey()) {
    return null;
  }
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY!.trim(),
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export function recordAiSuccess() {
  runtimeFailure = null;
  lastSuccessAt = new Date().toISOString();
}

export function recordAiFailure(err: unknown) {
  const msg = err instanceof Error ? err.message : String(err || 'Gemini request failed');
  runtimeFailure = {
    failedAt: new Date().toISOString(),
    message: msg.slice(0, 200),
  };
}

export function resetAiRuntimeStatusForTests() {
  runtimeFailure = null;
  lastSuccessAt = null;
}

export function getAiStatus(): AiStatusPayload {
  const hasKey = hasConfiguredGeminiKey();
  if (!hasKey) {
    return {
      aiReady: false,
      ok: false,
      mode: 'Offline mode: one reader',
      readerBanner: 'Reading mode: one reader (Offline mode)',
      detail: 'No GEMINI_API_KEY configured; deterministic parser & rule engine active.',
    };
  }
  if (runtimeFailure) {
    return {
      aiReady: false,
      ok: false,
      mode: 'Offline mode: one reader',
      readerBanner: 'Reading mode: one reader (Offline mode)',
      detail: `AI check failed (${runtimeFailure.message}); fell back to single deterministic reader.`,
      lastError: runtimeFailure.message,
    };
  }
  return {
    aiReady: true,
    ok: true,
    mode: 'AI on: two readers',
    readerBanner: 'Reading mode: two readers (AI on)',
    detail: lastSuccessAt
      ? `gemini-4-hydrogen verified (last call ${lastSuccessAt})`
      : 'gemini-4-hydrogen configured for second-reader & phrasing checks',
  };
}
