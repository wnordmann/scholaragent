import { describe, expect, it, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  getGenerativeModel: vi.fn(),
  getFirebaseAIByBackend: vi.fn((backend: string) => ({ __backend: backend })),
}));

vi.mock('firebase/ai', () => ({
  getGenerativeModel: mocks.getGenerativeModel,
}));

vi.mock('../../lib/firebase', () => ({
  FIREBASE_PROJECT_ID: 'college-scholarship-targeted',
  getConfiguredGeminiModel: vi.fn().mockResolvedValue('gemini-2.5-flash'),
  getFirebaseAIByBackend: mocks.getFirebaseAIByBackend,
}));

import {
  AISetupRequiredError,
  generateWithModelFallback,
  QuotaExhaustedError,
  resetGeminiSessionCache,
} from '../geminiClient';

describe('geminiClient multi-model & multi-backend 429 fallback', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetGeminiSessionCache();
  });

  it('falls back to gemini-2.5-flash when gemini-3.8-flash throws 429 containing "billing details"', async () => {
    mocks.getGenerativeModel.mockImplementation((_ai, params: { model: string }) => ({
      generateContent: vi.fn().mockImplementation(async () => {
        if (params.model === 'gemini-3.8-flash') {
          throw new Error(
            'AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/college-scholarship-targeted/models/gemini-3.8-flash:generateContent: [429 ] You exceeded your current quota, please check your plan and billing details.',
          );
        }
        return { response: { text: () => '{"ok":true}' } };
      }),
    }));

    const out = await generateWithModelFallback({
      contents: 'hello',
      preferredModel: 'gemini-3.8-flash',
    });

    expect(out.modelUsed).toBe('gemini-2.5-flash');
    expect(out.backendUsed).toBe('google');
    expect(out.result.response.text()).toBe('{"ok":true}');
  });

  it('falls back to AgentPlatformBackend (vertex_us) when all models on GoogleAIBackend return 429', async () => {
    mocks.getGenerativeModel.mockImplementation(
      (ai: { __backend: string }, params: { model: string }) => ({
        generateContent: vi.fn().mockImplementation(async () => {
          if (ai.__backend === 'google') {
            throw new Error(
              '[429 ] You exceeded your current quota, please check your plan and billing details.',
            );
          }
          return {
            response: { text: () => `ok:${ai.__backend}:${params.model}` },
          };
        }),
      }),
    );

    const out = await generateWithModelFallback({
      contents: 'search',
      preferredModel: 'gemini-3.8-flash',
    });

    expect(out.backendUsed).toBe('vertex_global');
    expect(out.result.response.text()).toContain('ok:vertex_global:');
  });

  it('prioritizes Vertex AI for googleSearch tool calls and does not misclassify firebasevertexai URL 404/400 as setup errors', async () => {
    mocks.getGenerativeModel.mockImplementation(
      (ai: { __backend: string }, params: { model: string }) => ({
        generateContent: vi.fn().mockImplementation(async () => {
          if (ai.__backend === 'vertex_global' && params.model === 'gemini-2.5-flash') {
            throw new Error(
              'AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/college-scholarship-targeted/locations/global/publishers/google/models/gemini-2.5-flash:generateContent: [404 Not Found] Publisher Model not found.',
            );
          }
          if (ai.__backend === 'vertex_global' && params.model === 'gemini-2.5-flash-lite') {
            return { response: { text: () => 'grounded-vertex-ok' } };
          }
          throw new Error('[429] quota exceeded');
        }),
      }),
    );

    const out = await generateWithModelFallback({
      contents: 'find scholarships',
      tools: [{ googleSearch: {} }],
      preferredModel: 'gemini-2.5-flash',
    });

    expect(out.backendUsed).toBe('vertex_global');
    expect(out.modelUsed).toBe('gemini-2.5-flash-lite');
    expect(out.result.response.text()).toBe('grounded-vertex-ok');
  });

  it('throws QuotaExhaustedError (not AISetupRequiredError) if every backend & model hits 429', async () => {
    mocks.getGenerativeModel.mockImplementation(() => ({
      generateContent: vi
        .fn()
        .mockRejectedValue(
          new Error(
            '[429 ] You exceeded your current quota, please check your plan and billing details.',
          ),
        ),
    }));

    await expect(
      generateWithModelFallback({
        contents: 'search',
        preferredModel: 'gemini-3.8-flash',
      }),
    ).rejects.toBeInstanceOf(QuotaExhaustedError);

    resetGeminiSessionCache();
    await expect(
      generateWithModelFallback({
        contents: 'search',
        preferredModel: 'gemini-3.8-flash',
      }),
    ).rejects.not.toBeInstanceOf(AISetupRequiredError);
  });
});
