import type {
  ChecklistItem,
  DeadlineUrgency,
  MatchTier,
  ParsedApplicationPreview,
  ProfileMergeMode,
  RankedScholarship,
  RankingWeights,
  ScholarshipMatch,
  ScholarshipSubScores,
  ScoreLevel,
  SearchPreferences,
  StudentProfile,
} from '../types/scholarship';

export const DEFAULT_WEIGHTS: RankingWeights = {
  eligibilityFit: 35,
  awardAmount: 20,
  winProbability: 20,
  effortScore: 15,
  deadlineFit: 10,
};

export const DEFAULT_SEARCH_PREFERENCES: SearchPreferences = {
  minAward: 500,
  excludeSweepstakes: true,
  focusLocal: true,
  maxResultsPerRun: 8,
};

export const DEFAULT_FINANCIAL_NEED = 'Moderate / FAFSA Eligible';

export function isStudentProfileSparse(student: StudentProfile): boolean {
  return (
    !student.state.trim() &&
    student.intendedMajors.length === 0 &&
    student.gpaUnweighted === null &&
    student.gpaWeighted === null &&
    student.activitiesAndLeadership.length === 0
  );
}

export function createBlankStudentProfile(
  id: string,
  displayName = 'New Student',
): StudentProfile {
  const now = new Date().toISOString();
  return {
    id,
    displayName,
    graduationYear: new Date().getFullYear() + 1,
    educationLevel: 'High School Senior',
    gpaUnweighted: null,
    gpaWeighted: null,
    testScores: '',
    intendedMajors: [],
    careerInterests: '',
    targetColleges: [],
    state: '',
    cityOrCounty: '',
    citizenshipStatus: 'US Citizen / Permanent Resident',
    firstGeneration: false,
    financialNeed: DEFAULT_FINANCIAL_NEED,
    demographicsAndBackground: [],
    activitiesAndLeadership: [],
    honorsAndAwards: [],
    communityServiceSummary: '',
    existingEssayThemes: [],
    weights: { ...DEFAULT_WEIGHTS },
    searchPreferences: { ...DEFAULT_SEARCH_PREFERENCES },
    exportedDoc: null,
    createdAt: now,
    updatedAt: now,
  };
}

export function normalizeWeights(weights: RankingWeights): RankingWeights {
  const safe: RankingWeights = {
    eligibilityFit: Math.max(0, Number(weights.eligibilityFit) || 0),
    awardAmount: Math.max(0, Number(weights.awardAmount) || 0),
    winProbability: Math.max(0, Number(weights.winProbability) || 0),
    effortScore: Math.max(0, Number(weights.effortScore) || 0),
    deadlineFit: Math.max(0, Number(weights.deadlineFit) || 0),
  };

  const sum =
    safe.eligibilityFit +
    safe.awardAmount +
    safe.winProbability +
    safe.effortScore +
    safe.deadlineFit;

  if (sum <= 0) {
    return {
      eligibilityFit: 0.2,
      awardAmount: 0.2,
      winProbability: 0.2,
      effortScore: 0.2,
      deadlineFit: 0.2,
    };
  }

  return {
    eligibilityFit: safe.eligibilityFit / sum,
    awardAmount: safe.awardAmount / sum,
    winProbability: safe.winProbability / sum,
    effortScore: safe.effortScore / sum,
    deadlineFit: safe.deadlineFit / sum,
  };
}

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

export function computeCompositeScore(
  subScores: ScholarshipSubScores,
  weights: RankingWeights,
): number {
  const w = normalizeWeights(weights);
  const raw =
    clampScore(subScores.eligibilityFit) * w.eligibilityFit +
    clampScore(subScores.awardAmount) * w.awardAmount +
    clampScore(subScores.winProbability) * w.winProbability +
    clampScore(subScores.effortScore) * w.effortScore +
    clampScore(subScores.deadlineFit) * w.deadlineFit;

  return Math.round(raw);
}

export function getMatchTier(compositeScore: number): MatchTier {
  if (compositeScore >= 82) return 'best';
  if (compositeScore >= 68) return 'strong';
  return 'worth_checking';
}

export function scoreToLevel(score: number): ScoreLevel {
  if (!Number.isFinite(score)) return 'Low';
  if (score >= 75) return 'High';
  if (score >= 50) return 'Medium';
  return 'Low';
}

export function levelToBadgeTone(level: ScoreLevel): 'success' | 'brand' | 'warning' {
  if (level === 'High') return 'success';
  if (level === 'Medium') return 'brand';
  return 'warning';
}

/**
 * Converts internal `effortScore` (0-100 where higher = easier / less work)
 * into human-friendly Application Effort levels (`Low` = easy/quick, `High` = heavy work).
 */
export function effortScoreToLevel(effortScore: number): ScoreLevel {
  if (!Number.isFinite(effortScore)) return 'High';
  if (effortScore >= 75) return 'Low';
  if (effortScore >= 50) return 'Medium';
  return 'High';
}

export function effortLevelToBadgeTone(
  effortLevel: ScoreLevel,
): 'success' | 'brand' | 'warning' {
  if (effortLevel === 'Low') return 'success';
  if (effortLevel === 'Medium') return 'brand';
  return 'warning';
}

export function buildCatalogSlug(title: string, provider: string): string {
  const combined = `${title} ${provider}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100)
    .replace(/-+$/g, '');
  return combined.length >= 3 ? combined : 'scholarship-item';
}

export function getOfficialOrSearchUrl(item: {
  url?: string;
  title: string;
  provider: string;
}): { href: string; isDirect: boolean } {
  const trimmed = (item.url || '').trim();
  if (/^https?:\/\//i.test(trimmed)) {
    return { href: trimmed, isDirect: true };
  }
  const query = encodeURIComponent(
    `${item.title} ${item.provider} scholarship official application`.trim(),
  );
  return {
    href: `https://www.google.com/search?q=${query}`,
    isDirect: false,
  };
}

export function getScholarshipPermalink(
  catalogId: string,
  origin?: string,
): string {
  const base =
    origin ??
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://college-scholarship-targeted.web.app');
  return `${base.replace(/\/+$/, '')}/s/${encodeURIComponent(catalogId)}`;
}

export function getDeadlineInfo(
  deadline: string,
  warningDays = 14,
  now = new Date(),
): { urgency: DeadlineUrgency; daysUntilDeadline: number | null } {
  const trimmed = (deadline ?? '').trim();
  if (!trimmed || /^rolling|varies|ongoing|tbd/i.test(trimmed)) {
    return { urgency: 'rolling', daysUntilDeadline: null };
  }

  const parsed = Date.parse(trimmed);
  if (Number.isNaN(parsed)) {
    return { urgency: 'rolling', daysUntilDeadline: null };
  }

  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();
  const target = new Date(parsed);
  const startOfTarget = new Date(
    target.getUTCFullYear(),
    target.getUTCMonth(),
    target.getUTCDate(),
  ).getTime();

  const diffDays = Math.round((startOfTarget - startOfToday) / 86_400_000);
  if (diffDays < 0) {
    return { urgency: 'expired', daysUntilDeadline: diffDays };
  }
  if (diffDays <= warningDays) {
    return { urgency: 'due_soon', daysUntilDeadline: diffDays };
  }
  return { urgency: 'upcoming', daysUntilDeadline: diffDays };
}

export function getChecklistProgress(checklist: ChecklistItem[]): {
  completed: number;
  total: number;
  percent: number;
} {
  const total = checklist.length;
  if (total === 0) {
    return { completed: 0, total: 0, percent: 0 };
  }
  const completed = checklist.filter((item) => item.completed).length;
  return {
    completed,
    total,
    percent: Math.round((completed / total) * 100),
  };
}

export function rankScholarships(
  scholarships: ScholarshipMatch[],
  weights: RankingWeights,
  warningDays = 14,
  now = new Date(),
): RankedScholarship[] {
  return scholarships
    .map((item) => {
      const compositeScore = computeCompositeScore(item.subScores, weights);
      const { urgency, daysUntilDeadline } = getDeadlineInfo(
        item.deadline,
        warningDays,
        now,
      );
      return {
        ...item,
        compositeScore,
        tier: getMatchTier(compositeScore),
        deadlineUrgency: urgency,
        daysUntilDeadline,
        checklistProgress: getChecklistProgress(item.checklist),
      };
    })
    .sort((a, b) => {
      if (b.compositeScore !== a.compositeScore) {
        return b.compositeScore - a.compositeScore;
      }
      const aAward = a.awardAmountMax ?? a.awardAmountMin ?? 0;
      const bAward = b.awardAmountMax ?? b.awardAmountMin ?? 0;
      if (bAward !== aAward) {
        return bAward - aAward;
      }
      if (a.daysUntilDeadline !== null && b.daysUntilDeadline !== null) {
        return a.daysUntilDeadline - b.daysUntilDeadline;
      }
      return a.title.localeCompare(b.title);
    });
}

function normalizeKeyPart(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function canonicalizeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.hostname.replace(/^www\./, '')}${parsed.pathname.replace(/\/+$/, '')}`.toLowerCase();
  } catch {
    return '';
  }
}

export function getScholarshipDedupKeys(item: Pick<ScholarshipMatch, 'title' | 'provider' | 'url'>): string[] {
  const keys: string[] = [];
  const titleKey = `${normalizeKeyPart(item.title)}::${normalizeKeyPart(item.provider)}`;
  if (titleKey !== '::') keys.push(`tp:${titleKey}`);
  const urlKey = canonicalizeUrl(item.url);
  if (urlKey) keys.push(`url:${urlKey}`);
  return keys;
}

/**
 * Merges newly discovered scholarships into existing ones without overwriting
 * user progress (status, notes, or completed checklist items).
 */
export function mergeDiscoveredScholarships(
  existing: ScholarshipMatch[],
  incoming: ScholarshipMatch[],
): { merged: ScholarshipMatch[]; addedCount: number; updatedCount: number } {
  const result = existing.map((s) => ({ ...s }));
  const keyToIndex = new Map<string, number>();

  result.forEach((item, idx) => {
    for (const key of getScholarshipDedupKeys(item)) {
      keyToIndex.set(key, idx);
    }
  });

  let addedCount = 0;
  let updatedCount = 0;

  for (const candidate of incoming) {
    const candidateKeys = getScholarshipDedupKeys(candidate);
    let matchIdx: number | undefined;
    for (const key of candidateKeys) {
      if (keyToIndex.has(key)) {
        matchIdx = keyToIndex.get(key);
        break;
      }
    }

    if (matchIdx !== undefined) {
      const current = result[matchIdx];
      const mergedSources = Array.from(
        new Set([...current.sourceUrls, ...candidate.sourceUrls]),
      ).slice(0, 20);

      result[matchIdx] = {
        ...candidate,
        id: current.id,
        status: current.status,
        notes: current.notes,
        checklist:
          current.checklist.length > 0 ? current.checklist : candidate.checklist,
        sourceUrls: mergedSources,
        createdAt: current.createdAt,
        updatedAt: new Date().toISOString(),
      };
      updatedCount += 1;
    } else {
      const newIndex = result.length;
      result.push(candidate);
      for (const key of candidateKeys) {
        keyToIndex.set(key, newIndex);
      }
      addedCount += 1;
    }
  }

  return { merged: result, addedCount, updatedCount };
}

function mergeStringArrays(
  existing: string[],
  incoming: string[],
  mode: ProfileMergeMode,
): string[] {
  if (mode === 'overwrite') {
    return incoming.length > 0 ? Array.from(new Set(incoming)) : existing;
  }
  return Array.from(new Set([...existing, ...incoming]));
}

export function applyParsedApplicationToProfile(
  profile: StudentProfile,
  parsed: ParsedApplicationPreview,
  mode: ProfileMergeMode,
): StudentProfile {
  const pickString = (current: string, incoming?: string): string => {
    if (!incoming || !incoming.trim()) return current;
    if (mode === 'overwrite') return incoming.trim();
    return current.trim() ? current : incoming.trim();
  };

  const pickNumber = (
    current: number | null,
    incoming?: number | null,
  ): number | null => {
    if (incoming === undefined || incoming === null || !Number.isFinite(incoming)) {
      return current;
    }
    if (mode === 'overwrite') return incoming;
    return current !== null ? current : incoming;
  };

  const isDefaultName =
    !profile.displayName.trim() ||
    profile.displayName.trim().toLowerCase() === 'new student';
  const profileIsSparse = isStudentProfileSparse(profile);

  const nextEducationLevel =
    parsed.educationLevel?.trim() &&
    (mode === 'overwrite' || profileIsSparse || !profile.educationLevel.trim())
      ? parsed.educationLevel.trim()
      : profile.educationLevel;

  const nextFinancialNeed =
    parsed.financialNeed?.trim() &&
    (mode === 'overwrite' ||
      !profile.financialNeed.trim() ||
      profile.financialNeed === DEFAULT_FINANCIAL_NEED)
      ? parsed.financialNeed.trim()
      : profile.financialNeed;

  return {
    ...profile,
    displayName:
      parsed.displayName && (mode === 'overwrite' || isDefaultName)
        ? parsed.displayName.trim()
        : profile.displayName,
    graduationYear:
      parsed.graduationYear &&
      parsed.graduationYear >= 2020 &&
      parsed.graduationYear <= 2045 &&
      mode === 'overwrite'
        ? parsed.graduationYear
        : parsed.graduationYear &&
            parsed.graduationYear >= 2020 &&
            parsed.graduationYear <= 2045
          ? parsed.graduationYear
          : profile.graduationYear,
    educationLevel: nextEducationLevel,
    gpaUnweighted: pickNumber(profile.gpaUnweighted, parsed.gpaUnweighted),
    gpaWeighted: pickNumber(profile.gpaWeighted, parsed.gpaWeighted),
    testScores: pickString(profile.testScores, parsed.testScores),
    intendedMajors: mergeStringArrays(
      profile.intendedMajors,
      parsed.intendedMajors,
      mode,
    ),
    careerInterests: pickString(profile.careerInterests, parsed.careerInterests),
    targetColleges: mergeStringArrays(
      profile.targetColleges,
      parsed.targetColleges,
      mode,
    ),
    state: pickString(profile.state, parsed.state),
    cityOrCounty: pickString(profile.cityOrCounty, parsed.cityOrCounty),
    citizenshipStatus: pickString(
      profile.citizenshipStatus,
      parsed.citizenshipStatus,
    ),
    firstGeneration:
      typeof parsed.firstGeneration === 'boolean'
        ? mode === 'overwrite'
          ? parsed.firstGeneration
          : profile.firstGeneration || parsed.firstGeneration
        : profile.firstGeneration,
    financialNeed: nextFinancialNeed,
    demographicsAndBackground: mergeStringArrays(
      profile.demographicsAndBackground,
      parsed.demographicsAndBackground,
      mode,
    ),
    activitiesAndLeadership: mergeStringArrays(
      profile.activitiesAndLeadership,
      parsed.activitiesAndLeadership,
      mode,
    ),
    honorsAndAwards: mergeStringArrays(
      profile.honorsAndAwards,
      parsed.honorsAndAwards,
      mode,
    ),
    communityServiceSummary: pickString(
      profile.communityServiceSummary,
      parsed.communityServiceSummary,
    ),
    existingEssayThemes: mergeStringArrays(
      profile.existingEssayThemes,
      parsed.existingEssayThemes,
      mode,
    ),
    updatedAt: new Date().toISOString(),
  };
}
