import {
  getGenerativeModel,
  type GenerateContentResult,
  type GenerationConfig,
  type Part,
  type Tool,
} from 'firebase/ai';
import {
  FIREBASE_PROJECT_ID,
  getConfiguredGeminiModel,
  getFirebaseAIByBackend,
  type AIBackendKind,
} from '../lib/firebase';

const FALLBACK_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-4-hydrogen',
];

type ModeTag = 'tools' | 'plain';

const lastWorkingPairByMode: Partial<
  Record<ModeTag, { backend: AIBackendKind; model: string }>
> = {};
const sessionFailedPairs = new Set<string>();

export function resetGeminiSessionCache(): void {
  delete lastWorkingPairByMode.tools;
  delete lastWorkingPairByMode.plain;
  sessionFailedPairs.clear();
}

export class AISetupRequiredError extends Error {
  readonly consoleUrl: string;
  readonly billingUrl: string;

  constructor(message: string) {
    super(message);
    this.name = 'AISetupRequiredError';
    this.consoleUrl = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/ailogic`;
    this.billingUrl = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/usage/details`;
  }
}

export class QuotaExhaustedError extends Error {
  readonly aiLogicUrl: string;
  readonly vertexApiUrl: string;
  readonly aiStudioPlanUrl: string;
  readonly diagnostics: Record<string, string>;

  constructor(message: string, diagnostics: Record<string, string> = {}) {
    super(message);
    this.name = 'QuotaExhaustedError';
    this.aiLogicUrl = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/ailogic/settings`;
    this.vertexApiUrl = `https://console.cloud.google.com/apis/library/aiplatform.googleapis.com?project=${FIREBASE_PROJECT_ID}`;
    this.aiStudioPlanUrl = 'https://aistudio.google.com/app/plan_information';
    this.diagnostics = diagnostics;
  }
}

export interface GeminiCallOptions {
  contents: string | Part[];
  systemInstruction?: string;
  generationConfig?: GenerationConfig;
  tools?: Tool[];
  preferredModel?: string;
}

function classifyError(err: unknown): {
  isModelNotFound: boolean;
  isSetupError: boolean;
  isAppCheckError: boolean;
  isQuotaError: boolean;
  isToolJsonConflict: boolean;
  message: string;
} {
  const message =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : String(err);
  const lower = message.toLowerCase();

  const isToolJsonConflict =
    (lower.includes('response_mime_type') ||
      lower.includes('response mime type') ||
      lower.includes('response_schema') ||
      lower.includes('json mode') ||
      lower.includes('controlled generation') ||
      lower.includes('structured output')) &&
    (lower.includes('tool') ||
      lower.includes('search') ||
      lower.includes('grounding'));

  const isAppCheckError =
    lower.includes('app check') ||
    (lower.includes('401') && lower.includes('unauthenticated'));

  const isQuotaError =
    lower.includes('429') ||
    lower.includes('exceeded your current quota') ||
    lower.includes('resource_exhausted') ||
    lower.includes('rate-limit') ||
    lower.includes('too many requests');

  // NOTE: Do NOT match the generic endpoint domain `firebasevertexai.googleapis.com`,
  // because every `@firebase/ai` error message includes that URL prefix.
  const isSetupError =
    !isQuotaError &&
    !isAppCheckError &&
    !isToolJsonConflict &&
    (lower.includes('service_disabled') ||
      lower.includes('api_not_enabled') ||
      lower.includes('api has not been used') ||
      lower.includes('is disabled') ||
      lower.includes('permission_denied') ||
      lower.includes('ai/api-not-enabled'));

  const isModelNotFound =
    !isSetupError &&
    !isAppCheckError &&
    !isQuotaError &&
    (lower.includes('404') ||
      lower.includes('not found') ||
      lower.includes('publisher model') ||
      lower.includes('not supported for generatecontent') ||
      lower.includes('is not supported'));

  return {
    isModelNotFound,
    isSetupError,
    isAppCheckError,
    isQuotaError,
    isToolJsonConflict,
    message,
  };
}

export async function generateWithModelFallback(
  options: GeminiCallOptions,
): Promise<{
  result: GenerateContentResult;
  modelUsed: string;
  backendUsed: AIBackendKind;
}> {
  const configured =
    options.preferredModel?.trim() || (await getConfiguredGeminiModel());
  const hasTools = Boolean(options.tools && options.tools.length > 0);
  const modeTag: ModeTag = hasTools ? 'tools' : 'plain';
  const lastPair = lastWorkingPairByMode[modeTag];

  // Prioritize Blaze-native Vertex AI (AgentPlatformBackend) first for live Google Search Grounding
  // so we avoid AI Studio Free Tier 429s when Vertex AI is enabled.
  const defaultBackendOrder: AIBackendKind[] = hasTools
    ? ['vertex_global', 'vertex_us', 'google']
    : ['google', 'vertex_global', 'vertex_us'];

  const modelCandidates = Array.from(
    new Set(
      [lastPair?.model, configured, ...FALLBACK_MODELS].filter(
        Boolean,
      ) as string[],
    ),
  );

  const backendCandidates = Array.from(
    new Set(
      [lastPair?.backend, ...defaultBackendOrder].filter(
        Boolean,
      ) as AIBackendKind[],
    ),
  );

  let lastError: unknown;
  let sawQuotaError = false;
  let sawVertexDisabled = false;
  let sawPrimarySetupError = false;
  const diagnostics: Record<string, string> = {};

  for (const backend of backendCandidates) {
    const ai = getFirebaseAIByBackend(backend);

    for (const modelName of modelCandidates) {
      const pairKey = `${backend}:${modelName}:${modeTag}`;
      if (sessionFailedPairs.has(pairKey)) {
        continue;
      }

      try {
        const model = getGenerativeModel(ai, {
          model: modelName,
          ...(options.systemInstruction
            ? { systemInstruction: options.systemInstruction }
            : {}),
          ...(options.generationConfig
            ? { generationConfig: options.generationConfig }
            : {}),
          ...(options.tools ? { tools: options.tools } : {}),
        });

        const result = await model.generateContent(options.contents);
        lastWorkingPairByMode[modeTag] = { backend, model: modelName };
        return { result, modelUsed: modelName, backendUsed: backend };
      } catch (err) {
        lastError = err;
        const info = classifyError(err);
        diagnostics[backend] = info.message.slice(0, 220);

        if (info.isToolJsonConflict) {
          throw err;
        }
        if (info.isAppCheckError) {
          throw new AISetupRequiredError(
            `Firebase AI Logic automatically enforces App Check on ${FIREBASE_PROJECT_ID}. Open the Firebase Setup Guide to either paste a reCAPTCHA Site Key (production) or click "Unenforce" on Firebase AI Logic under App Check -> APIs while testing.`,
          );
        }
        if (info.isQuotaError) {
          sawQuotaError = true;
          sessionFailedPairs.add(pairKey);
          continue;
        }
        if (info.isModelNotFound) {
          sessionFailedPairs.add(pairKey);
          continue;
        }
        if (info.isSetupError) {
          if (backend === 'google') {
            sawPrimarySetupError = true;
          } else {
            sawVertexDisabled = true;
          }
          // Skip remaining models on a disabled backend and try the next backend
          break;
        }
        // Any other model-specific 400 error: try next model/backend rather than aborting prematurely
        sessionFailedPairs.add(pairKey);
        continue;
      }
    }
  }

  if (sawQuotaError) {
    const detail = sawVertexDisabled
      ? `Google AI Studio returned 429 on live search, and Vertex AI API (aiplatform.googleapis.com) is not enabled yet on "${FIREBASE_PROJECT_ID}". Click "Enable Vertex AI API" below (takes 1 click on your Blaze plan) to unlock live grounded web search.`
      : `All available Gemini models returned a 429 quota limit on "${FIREBASE_PROJECT_ID}". Check Vertex AI / AI Logic quotas or Google AI Studio Tier 1 billing.`;
    throw new QuotaExhaustedError(detail, diagnostics);
  }

  if (sawPrimarySetupError) {
    throw new AISetupRequiredError(
      `Firebase AI Logic needs to be enabled on your Firebase project (${FIREBASE_PROJECT_ID}). Open the Firebase Setup Guide for one-click links.`,
    );
  }

  throw lastError instanceof Error
    ? lastError
    : new Error(
        'Unable to reach any supported Gemini model via Firebase AI Logic.',
      );
}

export function isToolJsonConflictError(err: unknown): boolean {
  return classifyError(err).isToolJsonConflict;
}
