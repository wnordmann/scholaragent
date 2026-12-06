import { Schema, type GroundingMetadata } from 'firebase/ai';
import type {
  ChecklistCategory,
  ChecklistItem,
  GroundingSource,
  ScholarshipMatch,
  StudentProfile,
} from '../types/scholarship';
import {
  AISetupRequiredError,
  generateWithModelFallback,
  QuotaExhaustedError,
} from './geminiClient';
import { buildCatalogSlug } from './rankingEngine';

const checklistItemSchema = Schema.object({
  properties: {
    category: Schema.enumString({
      enum: [
        'eligibility',
        'transcript',
        'financial',
        'recommendation',
        'essay',
        'portal',
      ],
      description: 'Type of application task.',
    }),
    title: Schema.string({
      description: 'Short, actionable checklist step.',
    }),
    description: Schema.string({
      description: 'Concrete instructions, essay prompt/word count, or required documents.',
    }),
    targetDaysBeforeDeadline: Schema.integer({
      description: 'Recommended number of days before the scholarship deadline to finish this task (0-60).',
    }),
  },
  optionalProperties: ['description', 'targetDaysBeforeDeadline'],
});

const scholarshipItemSchema = Schema.object({
  properties: {
    title: Schema.string({ description: 'Official scholarship name.' }),
    provider: Schema.string({ description: 'Sponsoring organization or foundation.' }),
    url: Schema.string({ description: 'Direct official URL to learn more or apply.' }),
    awardAmountMin: Schema.number({
      description: 'Minimum dollar amount per year/award, or null if unspecified.',
      nullable: true,
    }),
    awardAmountMax: Schema.number({
      description: 'Maximum dollar amount per year/award, or null if unspecified.',
      nullable: true,
    }),
    awardDisplay: Schema.string({
      description: 'Human-readable award summary, e.g. "$2,500" or "$5,000/yr renewable".',
    }),
    isRenewable: Schema.boolean({
      description: 'Whether the scholarship can be renewed across multiple years.',
    }),
    deadline: Schema.string({
      description: 'Upcoming deadline in ISO YYYY-MM-DD format if known, or "Rolling".',
    }),
    subScores: Schema.object({
      properties: {
        eligibilityFit: Schema.integer({
          description: '0-100 score for how tightly this student meets eligibility requirements.',
        }),
        awardAmount: Schema.integer({
          description: '0-100 score for award value and renewability.',
        }),
        winProbability: Schema.integer({
          description: '0-100 score for realistic win odds (higher for local/major/niche vs massive national lotteries).',
        }),
        effortScore: Schema.integer({
          description: '0-100 score for ease of applying (higher when fewer essays or when existing student essays can be reused).',
        }),
        deadlineFit: Schema.integer({
          description: '0-100 score for comfortable runway before deadline (higher for 3+ weeks away, lower if imminent).',
        }),
      },
    }),
    matchSummary: Schema.string({
      description: '2-3 sentence explanation of why this scholarship fits the student.',
    }),
    matchedCriteria: Schema.array({
      description: 'Specific student strengths/attributes that qualify them.',
      items: Schema.string(),
    }),
    verifyCriteria: Schema.array({
      description: 'Eligibility rules the student must double-check on the official page.',
      items: Schema.string(),
    }),
    reusableEssayHint: Schema.string({
      description:
        'If the student has existing essay themes that can be adapted for this scholarship, explain how; otherwise null.',
      nullable: true,
    }),
    checklist: Schema.array({
      description: 'Concrete 4-8 item application checklist tailored to this scholarship.',
      items: checklistItemSchema,
    }),
  },
  optionalProperties: [
    'awardAmountMin',
    'awardAmountMax',
    'reusableEssayHint',
  ],
});

const discoveryBatchSchema = Schema.object({
  properties: {
    scholarships: Schema.array({
      description: 'List of verified, currently active/upcoming college scholarships matching the student.',
      items: scholarshipItemSchema,
    }),
  },
});

const checklistOnlySchema = Schema.object({
  properties: {
    deadline: Schema.string({
      description: 'Confirmed upcoming deadline in YYYY-MM-DD format or "Rolling".',
    }),
    verifyCriteria: Schema.array({
      description: 'Key eligibility criteria to verify.',
      items: Schema.string(),
    }),
    reusableEssayHint: Schema.string({
      description: 'Advice on adapting one of the student existing essays if applicable, or null.',
      nullable: true,
    }),
    checklist: Schema.array({
      description: 'Detailed 5-10 step application checklist based on official requirements.',
      items: checklistItemSchema,
    }),
  },
  optionalProperties: ['deadline', 'reusableEssayHint'],
});

interface RawChecklistDraft {
  category?: string;
  title?: string;
  description?: string;
  targetDaysBeforeDeadline?: number;
}

interface RawScholarshipDraft {
  title?: string;
  provider?: string;
  url?: string;
  awardAmountMin?: number | null;
  awardAmountMax?: number | null;
  awardDisplay?: string;
  isRenewable?: boolean;
  deadline?: string;
  subScores?: {
    eligibilityFit?: number;
    awardAmount?: number;
    winProbability?: number;
    effortScore?: number;
    deadlineFit?: number;
  };
  matchSummary?: string;
  matchedCriteria?: string[];
  verifyCriteria?: string[];
  reusableEssayHint?: string | null;
  checklist?: RawChecklistDraft[];
}

export interface AgentDiscoveryResult {
  scholarships: ScholarshipMatch[];
  queriesExecuted: string[];
  sources: GroundingSource[];
  searchEntryPointHtml: string | null;
  modelUsed: string;
  quotaWarning?: string;
}

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 12)}`;
}

function computeTargetDate(
  deadline: string,
  daysBefore?: number,
): string | undefined {
  if (!deadline || /^rolling|varies|tbd/i.test(deadline)) return undefined;
  const parsed = Date.parse(deadline);
  if (Number.isNaN(parsed)) return undefined;
  const offset = typeof daysBefore === 'number' && daysBefore >= 0 ? daysBefore : 7;
  const target = new Date(parsed - offset * 86_400_000);
  return target.toISOString().slice(0, 10);
}

const VALID_CATEGORIES = new Set<ChecklistCategory>([
  'eligibility',
  'transcript',
  'financial',
  'recommendation',
  'essay',
  'portal',
]);

function normalizeChecklist(
  rawList: RawChecklistDraft[] | undefined,
  deadline: string,
): ChecklistItem[] {
  if (!Array.isArray(rawList) || rawList.length === 0) {
    return [
      {
        id: makeId('step'),
        category: 'eligibility',
        title: 'Confirm official eligibility and current deadline on sponsor site',
        targetDate: computeTargetDate(deadline, 21),
        completed: false,
      },
      {
        id: makeId('step'),
        category: 'transcript',
        title: 'Prepare unofficial/official academic transcript',
        targetDate: computeTargetDate(deadline, 14),
        completed: false,
      },
      {
        id: makeId('step'),
        category: 'portal',
        title: 'Complete and submit online scholarship application',
        targetDate: computeTargetDate(deadline, 2),
        completed: false,
      },
    ];
  }

  return rawList.slice(0, 12).map((step) => {
    const category = VALID_CATEGORIES.has(step.category as ChecklistCategory)
      ? (step.category as ChecklistCategory)
      : 'portal';
    return {
      id: makeId('step'),
      category,
      title: (step.title || 'Complete application requirement').trim(),
      ...(step.description ? { description: step.description.trim() } : {}),
      ...(computeTargetDate(deadline, step.targetDaysBeforeDeadline)
        ? { targetDate: computeTargetDate(deadline, step.targetDaysBeforeDeadline) }
        : {}),
      completed: false,
    };
  });
}

function extractGroundingInfo(metadata?: GroundingMetadata): {
  queries: string[];
  sources: GroundingSource[];
  searchEntryPointHtml: string | null;
} {
  if (!metadata) {
    return { queries: [], sources: [], searchEntryPointHtml: null };
  }
  const queries = (metadata.webSearchQueries ?? []).filter(Boolean);
  const sources: GroundingSource[] = [];
  const seenUrls = new Set<string>();

  for (const chunk of metadata.groundingChunks ?? []) {
    const uri = chunk.web?.uri;
    if (uri && !seenUrls.has(uri)) {
      seenUrls.add(uri);
      sources.push({
        title: chunk.web?.title || uri,
        url: uri,
      });
    }
  }

  return {
    queries,
    sources,
    searchEntryPointHtml: metadata.searchEntryPoint?.renderedContent ?? null,
  };
}

function formatStudentContext(student: StudentProfile): string {
  const today = new Date().toISOString().slice(0, 10);
  return [
    `Current Date: ${today} (ONLY return scholarships with deadlines AFTER ${today} or Rolling/upcoming cycles).`,
    `Student Name: ${student.displayName}`,
    `Education Level & Grad Year: ${student.educationLevel} (Class of ${student.graduationYear})`,
    `GPA: Unweighted ${student.gpaUnweighted ?? 'N/A'}, Weighted ${student.gpaWeighted ?? 'N/A'}`,
    `Test Scores: ${student.testScores || 'Not specified'}`,
    `Intended Majors: ${student.intendedMajors.join(', ') || 'Undecided'}`,
    `Career Interests: ${student.careerInterests || 'Not specified'}`,
    `Target Colleges: ${student.targetColleges.join(', ') || 'Open'}`,
    `Location: ${[student.cityOrCounty, student.state].filter(Boolean).join(', ') || 'US'}`,
    `Citizenship / Residency: ${student.citizenshipStatus || 'US Citizen'}`,
    `First-Generation Student: ${student.firstGeneration ? 'Yes' : 'No'}`,
    `Financial Need: ${student.financialNeed || 'Not specified'}`,
    `Background Tags: ${student.demographicsAndBackground.join(', ') || 'None specified'}`,
    `Activities & Leadership: ${student.activitiesAndLeadership.join('; ') || 'Not specified'}`,
    `Honors & Awards: ${student.honorsAndAwards.join('; ') || 'Not specified'}`,
    `Community Service: ${student.communityServiceSummary || 'Not specified'}`,
    `Existing College App Essay Themes (for reuse): ${student.existingEssayThemes.join('; ') || 'None uploaded yet'}`,
    `Search Preferences: Min Award $${student.searchPreferences.minAward}, Exclude Sweepstakes/No-Essay Lotteries: ${student.searchPreferences.excludeSweepstakes ? 'Yes' : 'No'}, Prioritize Local/Regional/Niche: ${student.searchPreferences.focusLocal ? 'Yes' : 'No'}`,
  ].join('\n');
}

function toScholarshipMatch(
  raw: RawScholarshipDraft,
  grounding: {
    queries: string[];
    sources: GroundingSource[];
    searchEntryPointHtml: string | null;
  },
): ScholarshipMatch {
  const now = new Date().toISOString();
  const deadline = (raw.deadline || 'Rolling').trim();
  const url =
    raw.url && /^https?:\/\//i.test(raw.url.trim())
      ? raw.url.trim()
      : grounding.sources[0]?.url || '';

  const title = (raw.title || 'Unnamed Scholarship').trim();
  const provider = (raw.provider || 'Scholarship Sponsor').trim();
  return {
    id: makeId('sch'),
    catalogId: buildCatalogSlug(title, provider),
    title,
    provider,
    url,
    sourceUrls: Array.from(
      new Set([url, ...grounding.sources.map((s) => s.url)].filter(Boolean)),
    ).slice(0, 10),
    awardAmountMin:
      typeof raw.awardAmountMin === 'number' ? raw.awardAmountMin : null,
    awardAmountMax:
      typeof raw.awardAmountMax === 'number' ? raw.awardAmountMax : null,
    awardDisplay: (raw.awardDisplay || 'Varies').trim(),
    isRenewable: Boolean(raw.isRenewable),
    deadline,
    subScores: {
      eligibilityFit: raw.subScores?.eligibilityFit ?? 75,
      awardAmount: raw.subScores?.awardAmount ?? 65,
      winProbability: raw.subScores?.winProbability ?? 65,
      effortScore: raw.subScores?.effortScore ?? 70,
      deadlineFit: raw.subScores?.deadlineFit ?? 75,
    },
    matchSummary: (
      raw.matchSummary || 'Matched based on student profile and search criteria.'
    ).trim(),
    matchedCriteria: Array.isArray(raw.matchedCriteria)
      ? raw.matchedCriteria.filter(Boolean)
      : [],
    verifyCriteria: Array.isArray(raw.verifyCriteria)
      ? raw.verifyCriteria.filter(Boolean)
      : [],
    reusableEssayHint: raw.reusableEssayHint?.trim() || null,
    groundingQueries: grounding.queries,
    groundingSources: grounding.sources,
    searchEntryPointHtml: grounding.searchEntryPointHtml,
    status: 'saved',
    checklist: normalizeChecklist(raw.checklist, deadline),
    notes: '',
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Executes a 2-pass Google-Search-grounded Gemini pipeline:
 * - Pass 1: Pure Google Search Grounding (`tools: [{ googleSearch: {} }]`, NO `responseSchema`)
 *   so Vertex AI (`AgentPlatformBackend`) and `GoogleAIBackend` both execute rich web search
 *   without any controlled-generation + tool 400 conflicts.
 * - Pass 2: Pure structured JSON synthesis (`responseMimeType: 'application/json'`, NO `tools`)
 *   converting Pass 1's live web facts into strict JSON while preserving Pass 1's citations.
 */
async function runGroundedStructuredCall<T>(
  prompt: string,
  responseSchema: ReturnType<typeof Schema.object>,
  preferredModel?: string,
): Promise<{
  data: T;
  grounding: {
    queries: string[];
    sources: GroundingSource[];
    searchEntryPointHtml: string | null;
  };
  modelUsed: string;
  quotaWarning?: string;
}> {
  try {
    const pass1 = await generateWithModelFallback({
      contents: [
        prompt,
        '',
        'Use Google Search right now to find real, verified, currently active scholarships. Respond with a thorough, factual markdown list containing each scholarship name, official sponsor, exact https:// application URL, award amount, upcoming deadline, eligibility requirements, why it matches, and concrete application checklist steps.',
      ].join('\n'),
      preferredModel,
      tools: [{ googleSearch: {} }],
      generationConfig: { temperature: 0.2 },
    });

    const groundedText = pass1.result.response.text();
    const metadata = pass1.result.response.candidates?.[0]?.groundingMetadata;
    const grounding = extractGroundingInfo(metadata);

    const pass2 = await generateWithModelFallback({
      contents: [
        'Convert the following live web search findings into the required JSON schema. Preserve exact scholarship names, sponsors, direct https:// URLs, award amounts, deadlines, and checklist steps from the findings without inventing nonexistent scholarships.',
        '',
        '--- ORIGINAL TASK CONTEXT ---',
        prompt,
        '',
        '--- LIVE WEB RESEARCH FINDINGS ---',
        groundedText,
        '',
        '--- VERIFIED SOURCE URLS ---',
        grounding.sources.map((s) => `- ${s.title}: ${s.url}`).join('\n') ||
          '(Use direct URLs found in the research findings above)',
      ].join('\n'),
      preferredModel: pass1.modelUsed,
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
        responseSchema,
      },
    });

    const data = JSON.parse(pass2.result.response.text()) as T;
    return {
      data,
      grounding,
      modelUsed: `${pass1.modelUsed} (${pass1.backendUsed})`,
    };
  } catch (err) {
    if (err instanceof QuotaExhaustedError || err instanceof AISetupRequiredError) {
      if (err instanceof AISetupRequiredError && err.message.includes('App Check')) {
        throw err;
      }
      // Graceful fallback when live Google Search Grounding is unavailable on both backends:
      // still produce structured candidate matches while surfacing the exact diagnostic reason.
      const fallback = await generateWithModelFallback({
        contents: `${prompt}\n\nIMPORTANT: Live web search grounding is temporarily unavailable. Suggest well-known, established, legitimate scholarships from your knowledge that match this student and include "Confirm current cycle deadline and official URL on sponsor website" in verifyCriteria.`,
        preferredModel,
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
          responseSchema,
        },
      });
      const data = JSON.parse(fallback.result.response.text()) as T;
      return {
        data,
        grounding: { queries: [], sources: [], searchEntryPointHtml: null },
        modelUsed: fallback.modelUsed,
        quotaWarning: `${err.message} (Candidate matches below were generated from Gemini knowledge—please verify deadlines and links.)`,
      };
    }
    throw err;
  }
}

export async function runScholarshipDiscoveryAgent(
  student: StudentProfile,
  options?: {
    preferredModel?: string;
    customFocus?: string;
    excludeTitles?: string[];
    onProgress?: (status: string, percent: number) => void;
  },
): Promise<AgentDiscoveryResult> {
  const onProgress = options?.onProgress;
  const studentContext = formatStudentContext(student);
  const targetCount = Math.min(
    12,
    Math.max(4, student.searchPreferences.maxResultsPerRun || 8),
  );

  const regionalDirective = student.state
    ? `Include ${student.state}${student.cityOrCounty ? ` / ${student.cityOrCounty}` : ''} local, regional, and community foundation scholarships with strong win odds.`
    : 'Include regional, community service, first-gen, and leadership scholarships with strong win odds.';

  const majorDirective = `Include major-specific (${student.intendedMajors.join(', ') || 'undergraduate'}), academic merit, renewable, and essay-aligned scholarships.${options?.customFocus ? ` Extra focus requested by user: ${options.customFocus}` : ''}`;

  onProgress?.(
    student.state
      ? `Searching live web for ${student.state}, major-specific & niche scholarships...`
      : 'Searching live web for matching scholarships & building checklists...',
    35,
  );

  const excludeList = (options?.excludeTitles ?? []).slice(0, 40);
  const excludeDirective =
    excludeList.length > 0
      ? `\nDO NOT REPEAT THESE ALREADY-SAVED SCHOLARSHIPS (find net-new ones instead): ${excludeList.join('; ')}`
      : '';

  const prompt = [
    'You are ScholarAgent, an autonomous college scholarship discovery, ranking, and application-planning agent.',
    'Use Google Search to find REAL, legitimate, currently open or upcoming college scholarships (NO scams, NO expired deadlines, NO pay-to-apply sites, and avoid generic lottery sweepstakes if excluded).',
    '',
    'SEARCH STRATEGY (cover both angles cleanly in one balanced list):',
    `- Regional / Local & Niche: ${regionalDirective}`,
    `- Major / Academic & Essay Fit: ${majorDirective}`,
    `TARGET COUNT: Return ${targetCount} distinct, high-quality scholarships.${excludeDirective}`,
    '',
    'STUDENT PROFILE:',
    studentContext,
    '',
    'INSTRUCTIONS:',
    '1. Verify each scholarship exists via live Google Search and include a real direct URL.',
    '2. Score each scholarship honestly from 0 to 100 across eligibilityFit, awardAmount, winProbability, effortScore, and deadlineFit.',
    '3. If the student has Existing College App Essay Themes that overlap with a scholarship prompt, write a concrete reusableEssayHint and boost effortScore.',
    '4. Build a practical 4-7 item application checklist (eligibility check, transcript, recommendations, essay prompt/word count, FAFSA/financial docs, portal submission).',
  ].join('\n');

  const response = await runGroundedStructuredCall<{
    scholarships?: RawScholarshipDraft[];
  }>(prompt, discoveryBatchSchema, options?.preferredModel);

  const scholarships = (response.data.scholarships ?? []).map((raw) =>
    toScholarshipMatch(raw, response.grounding),
  );

  onProgress?.(
    `Found ${scholarships.length} scholarship matches and generated checklists!`,
    100,
  );

  return {
    scholarships,
    queriesExecuted: response.grounding.queries,
    sources: response.grounding.sources,
    searchEntryPointHtml: response.grounding.searchEntryPointHtml,
    modelUsed: response.modelUsed,
    ...(response.quotaWarning ? { quotaWarning: response.quotaWarning } : {}),
  };
}

export async function researchSingleScholarship(
  student: StudentProfile,
  urlOrName: string,
  preferredModel?: string,
): Promise<ScholarshipMatch> {
  const prompt = [
    'You are ScholarAgent. Research the following specific college scholarship using Google Search, evaluate its exact fit for this student, score it across all 5 criteria, and build a complete application checklist.',
    '',
    `TARGET SCHOLARSHIP (URL or Name): ${urlOrName.trim()}`,
    '',
    'STUDENT PROFILE:',
    formatStudentContext(student),
    '',
    'Return exactly 1 scholarship entry in the scholarships array with verified official details, URL, upcoming deadline, match explanation, verifyCriteria, reusableEssayHint, and a 5-8 step checklist.',
  ].join('\n');

  const response = await runGroundedStructuredCall<{
    scholarships?: RawScholarshipDraft[];
  }>(prompt, discoveryBatchSchema, preferredModel);

  const first = response.data.scholarships?.[0];
  if (!first) {
    throw new Error(
      `Could not find verified details for "${urlOrName}". Try pasting the scholarship's full name or official website URL.`,
    );
  }
  return toScholarshipMatch(first, response.grounding);
}

export async function deepRefreshChecklist(
  student: StudentProfile,
  scholarship: ScholarshipMatch,
  preferredModel?: string,
): Promise<{
  deadline: string;
  verifyCriteria: string[];
  reusableEssayHint: string | null;
  checklist: ChecklistItem[];
  sources: GroundingSource[];
}> {
  const prompt = [
    'Use Google Search to inspect the official requirements, essay prompts, recommendation letter count, transcript rules, and current deadline for this scholarship:',
    `Scholarship: ${scholarship.title} by ${scholarship.provider}`,
    `URL: ${scholarship.url}`,
    '',
    'Student Existing Essay Themes:',
    student.existingEssayThemes.join('; ') || 'None listed',
    '',
    'Produce a detailed, actionable 5-10 step application checklist tailored to this specific scholarship.',
  ].join('\n');

  const response = await runGroundedStructuredCall<{
    deadline?: string;
    verifyCriteria?: string[];
    reusableEssayHint?: string | null;
    checklist?: RawChecklistDraft[];
  }>(prompt, checklistOnlySchema, preferredModel);

  const confirmedDeadline = response.data.deadline?.trim() || scholarship.deadline;
  return {
    deadline: confirmedDeadline,
    verifyCriteria:
      response.data.verifyCriteria && response.data.verifyCriteria.length > 0
        ? response.data.verifyCriteria
        : scholarship.verifyCriteria,
    reusableEssayHint:
      response.data.reusableEssayHint ?? scholarship.reusableEssayHint,
    checklist: normalizeChecklist(response.data.checklist, confirmedDeadline),
    sources: response.grounding.sources,
  };
}
