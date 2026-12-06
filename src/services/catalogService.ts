import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { getFirebaseDb } from '../lib/firebase';
import type {
  CatalogScholarship,
  ChecklistItem,
  RankedScholarship,
  ScholarshipMatch,
  SharedScholarshipList,
  StudentProfile,
} from '../types/scholarship';
import {
  buildCatalogSlug,
  getDeadlineInfo,
} from './rankingEngine';

const US_STATES = [
  'Alabama', 'Alaska', 'Arizona', 'Arkansas', 'California', 'Colorado',
  'Connecticut', 'Delaware', 'Florida', 'Georgia', 'Hawaii', 'Idaho',
  'Illinois', 'Indiana', 'Iowa', 'Kansas', 'Kentucky', 'Louisiana',
  'Maine', 'Maryland', 'Massachusetts', 'Michigan', 'Minnesota',
  'Mississippi', 'Missouri', 'Montana', 'Nebraska', 'Nevada',
  'New Hampshire', 'New Jersey', 'New Mexico', 'New York',
  'North Carolina', 'North Dakota', 'Ohio', 'Oklahoma', 'Oregon',
  'Pennsylvania', 'Rhode Island', 'South Carolina', 'South Dakota',
  'Tennessee', 'Texas', 'Utah', 'Vermont', 'Virginia', 'Washington',
  'West Virginia', 'Wisconsin', 'Wyoming', 'District of Columbia',
];

function tokenize(values: string[]): string[] {
  const stopWords = new Set([
    'the', 'and', 'for', 'with', 'from', 'that', 'this', 'your', 'into',
    'scholarship', 'award', 'grant', 'program', 'foundation', 'student',
    'students', 'college', 'university', 'annual', 'national',
  ]);
  const tokens = new Set<string>();
  for (const val of values) {
    val
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 3 && !stopWords.has(t))
      .forEach((t) => tokens.add(t));
  }
  return Array.from(tokens);
}

function inferStates(item: ScholarshipMatch, studentHint?: StudentProfile): string[] {
  const haystack = `${item.title} ${item.provider} ${item.matchSummary} ${item.verifyCriteria.join(' ')}`.toLowerCase();
  const matched = US_STATES.filter((st) =>
    new RegExp(`\\b${st.toLowerCase()}\\b`).test(haystack),
  );
  if (matched.length > 0) return matched;
  if (
    studentHint?.state &&
    haystack.includes(studentHint.state.toLowerCase())
  ) {
    return [studentHint.state];
  }
  return [];
}

function resetChecklistTemplate(checklist: ChecklistItem[]): ChecklistItem[] {
  return checklist.slice(0, 40).map((step, idx) => ({
    id: `tpl_${idx + 1}`,
    category: step.category,
    title: step.title,
    ...(step.description ? { description: step.description } : {}),
    ...(step.targetDate ? { targetDate: step.targetDate } : {}),
    completed: false,
  }));
}

/**
 * Converts a discovered ScholarshipMatch into a clean, student-PII-free
 * shared CatalogScholarship entry stored at `/scholarshipCatalog/{catalogId}`.
 */
export function toCatalogScholarship(
  item: ScholarshipMatch,
  studentHint?: StudentProfile,
): CatalogScholarship {
  const catalogId = item.catalogId || buildCatalogSlug(item.title, item.provider);
  const states = inferStates(item, studentHint);
  const majors = Array.from(
    new Set(
      (studentHint?.intendedMajors ?? []).filter((m) =>
        `${item.title} ${item.matchSummary} ${item.matchedCriteria.join(' ')}`
          .toLowerCase()
          .includes(m.toLowerCase()),
      ),
    ),
  ).slice(0, 30);

  const educationLevels = studentHint?.educationLevel
    ? [studentHint.educationLevel]
    : [];

  const tags = tokenize([
    item.title,
    item.provider,
    item.matchSummary,
    ...item.verifyCriteria,
    ...states,
    ...majors,
    item.isRenewable ? 'renewable' : '',
  ]).slice(0, 50);

  const cleanUrl = /^https?:\/\//i.test((item.url || '').trim())
    ? item.url.trim().slice(0, 2000)
    : '';

  return {
    id: catalogId,
    title: item.title.trim().slice(0, 250) || 'Untitled Scholarship',
    provider: (item.provider || '').slice(0, 200),
    url: cleanUrl,
    sourceUrls: item.sourceUrls
      .filter((u) => /^https?:\/\//i.test(u))
      .slice(0, 20),
    awardAmountMin:
      item.awardAmountMin !== null && Number.isFinite(item.awardAmountMin)
        ? Math.max(0, Math.min(10_000_000, item.awardAmountMin))
        : null,
    awardAmountMax:
      item.awardAmountMax !== null && Number.isFinite(item.awardAmountMax)
        ? Math.max(0, Math.min(10_000_000, item.awardAmountMax))
        : null,
    awardDisplay: (item.awardDisplay || 'Varies').slice(0, 120),
    isRenewable: Boolean(item.isRenewable),
    deadline: (item.deadline || 'Rolling').slice(0, 64),
    educationLevels: educationLevels.slice(0, 15),
    states: states.slice(0, 60),
    majors,
    tags,
    summary: (item.matchSummary || '').slice(0, 2000),
    verifyCriteria: item.verifyCriteria.slice(0, 25),
    baseScores: {
      awardAmount: Math.min(100, Math.max(0, Math.round(item.subScores.awardAmount))),
      winProbability: Math.min(100, Math.max(0, Math.round(item.subScores.winProbability))),
      effortScore: Math.min(100, Math.max(0, Math.round(item.subScores.effortScore))),
      deadlineFit: Math.min(100, Math.max(0, Math.round(item.subScores.deadlineFit))),
    },
    defaultChecklist: resetChecklistTemplate(item.checklist),
    updatedAt: new Date().toISOString(),
  };
}

function serializeCatalogDoc(cat: CatalogScholarship) {
  return {
    title: cat.title,
    provider: cat.provider,
    url: cat.url,
    sourceUrls: cat.sourceUrls,
    awardAmountMin: cat.awardAmountMin,
    awardAmountMax: cat.awardAmountMax,
    awardDisplay: cat.awardDisplay,
    isRenewable: cat.isRenewable,
    deadline: cat.deadline,
    educationLevels: cat.educationLevels,
    states: cat.states,
    majors: cat.majors,
    tags: cat.tags,
    summary: cat.summary,
    verifyCriteria: cat.verifyCriteria,
    baseScores: cat.baseScores,
    defaultChecklist: cat.defaultChecklist,
    updatedAt: cat.updatedAt,
  };
}

export async function upsertCatalogScholarships(
  items: ScholarshipMatch[],
  studentHint?: StudentProfile,
): Promise<ScholarshipMatch[]> {
  if (items.length === 0) return [];
  const db = getFirebaseDb();
  const batch = writeBatch(db);
  const updatedItems: ScholarshipMatch[] = [];

  for (const item of items) {
    const catalogEntry = toCatalogScholarship(item, studentHint);
    const ref = doc(db, 'scholarshipCatalog', catalogEntry.id);
    batch.set(ref, serializeCatalogDoc(catalogEntry));
    updatedItems.push({
      ...item,
      catalogId: catalogEntry.id,
    });
  }

  await batch.commit();
  return updatedItems;
}

export async function fetchCatalogScholarships(
  maxItems = 200,
): Promise<CatalogScholarship[]> {
  const db = getFirebaseDb();
  const q = query(collection(db, 'scholarshipCatalog'), limit(maxItems));
  const snap = await getDocs(q);
  const items: CatalogScholarship[] = snap.docs.map((d) => ({
    ...(d.data() as Omit<CatalogScholarship, 'id'>),
    id: d.id,
  }));
  return items.filter(
    (item) => getDeadlineInfo(item.deadline).urgency !== 'expired',
  );
}

export async function fetchCatalogScholarshipById(
  catalogId: string,
): Promise<CatalogScholarship | null> {
  const db = getFirebaseDb();
  const snap = await getDoc(doc(db, 'scholarshipCatalog', catalogId));
  if (!snap.exists()) return null;
  return {
    ...(snap.data() as Omit<CatalogScholarship, 'id'>),
    id: snap.id,
  };
}

/**
 * Matches scholarships already stored in the shared Firestore catalog against
 * a student's profile locally (0 AI API calls).
 */
export function matchCatalogToStudent(
  catalog: CatalogScholarship[],
  student: StudentProfile,
): ScholarshipMatch[] {
  const studentState = student.state.trim().toLowerCase();
  const studentMajors = student.intendedMajors.map((m) => m.toLowerCase());
  const studentProfileTokens = new Set(
    tokenize([
      student.state,
      student.cityOrCounty,
      student.educationLevel,
      student.careerInterests,
      student.communityServiceSummary,
      ...student.intendedMajors,
      ...student.demographicsAndBackground,
      ...student.activitiesAndLeadership,
      ...student.honorsAndAwards,
      student.firstGeneration ? 'first generation' : '',
    ]),
  );
  const essayTokens = new Set(tokenize(student.existingEssayThemes));
  const minAward = student.searchPreferences.minAward || 0;
  const now = new Date().toISOString();

  const matches: Array<{ score: number; match: ScholarshipMatch }> = [];

  for (const cat of catalog) {
    // Filter out expired deadlines
    if (getDeadlineInfo(cat.deadline).urgency === 'expired') continue;

    // Filter out scholarships restricted to a different state
    if (cat.states.length > 0 && studentState) {
      const lowerStates = cat.states.map((s) => s.toLowerCase());
      if (
        !lowerStates.includes('national') &&
        !lowerStates.includes(studentState)
      ) {
        continue;
      }
    }

    // Filter out awards strictly below student's minimum preference
    const maxAward = cat.awardAmountMax ?? cat.awardAmountMin;
    if (maxAward !== null && maxAward < minAward) {
      continue;
    }

    let eligibilityScore = 62;
    const matchedCriteria: string[] = [];

    if (
      studentState &&
      cat.states.some((s) => s.toLowerCase() === studentState)
    ) {
      eligibilityScore += 18;
      matchedCriteria.push(`${student.state} regional match`);
    }

    const catText = `${cat.title} ${cat.provider} ${cat.summary} ${cat.tags.join(' ')}`.toLowerCase();

    for (const major of studentMajors) {
      if (major && catText.includes(major)) {
        eligibilityScore += 14;
        matchedCriteria.push(`Major: ${major}`);
        break;
      }
    }

    if (
      student.firstGeneration &&
      (catText.includes('first-gen') || catText.includes('first generation'))
    ) {
      eligibilityScore += 12;
      matchedCriteria.push('First-generation fit');
    }

    const tagHits = cat.tags.filter((t) => studentProfileTokens.has(t));
    if (tagHits.length > 0) {
      eligibilityScore += Math.min(16, tagHits.length * 4);
      matchedCriteria.push(`Matched: ${tagHits.slice(0, 3).join(', ')}`);
    }

    if (
      cat.educationLevels.length > 0 &&
      cat.educationLevels.some(
        (lvl) => lvl.toLowerCase() === student.educationLevel.toLowerCase(),
      )
    ) {
      eligibilityScore += 6;
    }

    const essayHits = cat.tags.filter((t) => essayTokens.has(t));
    const reusableEssayHint =
      essayHits.length > 0 && student.existingEssayThemes.length > 0
        ? `Your existing essay themes overlap with "${essayHits.slice(0, 3).join(', ')}" — consider adapting your college essay.`
        : null;

    const clampedEligibility = Math.min(98, Math.max(45, eligibilityScore));

    const match: ScholarshipMatch = {
      id: `sch_${cat.id.slice(0, 24)}`,
      catalogId: cat.id,
      title: cat.title,
      provider: cat.provider,
      url: cat.url,
      sourceUrls: cat.sourceUrls,
      awardAmountMin: cat.awardAmountMin,
      awardAmountMax: cat.awardAmountMax,
      awardDisplay: cat.awardDisplay,
      isRenewable: cat.isRenewable,
      deadline: cat.deadline,
      subScores: {
        eligibilityFit: clampedEligibility,
        awardAmount: cat.baseScores.awardAmount,
        winProbability: cat.baseScores.winProbability,
        effortScore: reusableEssayHint
          ? Math.min(100, cat.baseScores.effortScore + 8)
          : cat.baseScores.effortScore,
        deadlineFit: cat.baseScores.deadlineFit,
      },
      matchSummary:
        cat.summary ||
        `Matched from shared scholarship database for ${student.displayName}.`,
      matchedCriteria:
        matchedCriteria.length > 0
          ? matchedCriteria
          : ['Available in shared scholarship database'],
      verifyCriteria: cat.verifyCriteria,
      reusableEssayHint,
      groundingQueries: [],
      groundingSources: cat.sourceUrls.map((u) => ({ title: cat.provider || cat.title, url: u })),
      searchEntryPointHtml: null,
      status: 'saved',
      checklist: cat.defaultChecklist.map((step, i) => ({
        ...step,
        id: `step_${cat.id.slice(0, 8)}_${i + 1}`,
        completed: false,
      })),
      notes: '',
      createdAt: now,
      updatedAt: now,
    };

    matches.push({ score: clampedEligibility, match });
  }

  return matches
    .sort((a, b) => b.score - a.score)
    .map((m) => m.match);
}

function makeShareToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `shr_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  }
  return `shr_${Math.random().toString(36).slice(2, 12)}${Date.now().toString(36)}`;
}

const SHARE_ID_STORAGE_PREFIX = 'scholar_share_id_';

export function getCachedStudentShareId(studentId: string): string | null {
  if (typeof window === 'undefined' || !studentId) return null;
  try {
    const val = (
      window.localStorage.getItem(`${SHARE_ID_STORAGE_PREFIX}${studentId}`) || ''
    ).trim();
    return val || null;
  } catch {
    return null;
  }
}

export function setCachedStudentShareId(
  studentId: string,
  shareId: string | null,
): void {
  if (typeof window === 'undefined' || !studentId) return;
  try {
    const key = `${SHARE_ID_STORAGE_PREFIX}${studentId}`;
    if (!shareId) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, shareId);
    }
  } catch {
    // Ignore storage access restrictions
  }
}

function clampScoreInt(value: unknown, fallback = 50): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(100, Math.max(0, Math.round(num)));
}

export async function publishSharedStudentList(
  userId: string,
  student: StudentProfile,
  ranked: RankedScholarship[],
): Promise<{ shareId: string; shareUrl: string }> {
  const db = getFirebaseDb();
  const shareId =
    student.shareId || getCachedStudentShareId(student.id) || makeShareToken();

  const rawWeights = student.weights ?? {
    eligibilityFit: 35,
    awardAmount: 20,
    winProbability: 20,
    effortScore: 15,
    deadlineFit: 10,
  };

  const payload = {
    ownerUid: userId,
    studentName: (student.displayName || 'Student').trim().slice(0, 120) || 'Student',
    educationLevel: (student.educationLevel || '').slice(0, 80),
    graduationYear: Math.min(
      2045,
      Math.max(2020, Math.round(Number(student.graduationYear) || 2027)),
    ),
    weights: {
      eligibilityFit: clampScoreInt(rawWeights.eligibilityFit, 35),
      awardAmount: clampScoreInt(rawWeights.awardAmount, 20),
      winProbability: clampScoreInt(rawWeights.winProbability, 20),
      effortScore: clampScoreInt(rawWeights.effortScore, 15),
      deadlineFit: clampScoreInt(rawWeights.deadlineFit, 10),
    },
    items: ranked
      .filter((s) => s.status !== 'archived')
      .slice(0, 150)
      .map((s) => ({
        catalogId: s.catalogId || buildCatalogSlug(s.title || '', s.provider || ''),
        title: (s.title || 'Untitled Scholarship').slice(0, 250),
        provider: (s.provider || '').slice(0, 200),
        url: (s.url || '').slice(0, 2000),
        awardDisplay: (s.awardDisplay || 'Varies').slice(0, 120),
        isRenewable: Boolean(s.isRenewable),
        deadline: (s.deadline || 'Rolling').slice(0, 64),
        compositeScore: clampScoreInt(s.compositeScore, 50),
        subScores: {
          eligibilityFit: clampScoreInt(s.subScores?.eligibilityFit, 50),
          awardAmount: clampScoreInt(s.subScores?.awardAmount, 50),
          winProbability: clampScoreInt(s.subScores?.winProbability, 50),
          effortScore: clampScoreInt(s.subScores?.effortScore, 50),
          deadlineFit: clampScoreInt(s.subScores?.deadlineFit, 50),
        },
        status: s.status || 'saved',
        checklistCompleted: Math.max(0, Math.round(s.checklistProgress?.completed ?? 0)),
        checklistTotal: Math.max(0, Math.round(s.checklistProgress?.total ?? 0)),
        matchSummary: (s.matchSummary || '').slice(0, 2000),
        checklist: (s.checklist ?? []).slice(0, 30).map((step, idx) => ({
          id: step.id || `step_${idx + 1}`,
          category: step.category || 'portal',
          title: (step.title || 'Application step').slice(0, 300),
          ...(step.description ? { description: step.description.slice(0, 800) } : {}),
          ...(step.targetDate ? { targetDate: step.targetDate.slice(0, 64) } : {}),
          completed: Boolean(step.completed),
        })),
        notes: (s.notes || '').slice(0, 2000),
        verifyCriteria: (s.verifyCriteria ?? []).slice(0, 15),
      })),
    updatedAt: new Date().toISOString(),
  };

  await setDoc(doc(db, 'sharedLists', shareId), payload);
  setCachedStudentShareId(student.id, shareId);

  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://college-scholarship-targeted.web.app';
  return {
    shareId,
    shareUrl: `${origin.replace(/\/+$/, '')}/list/${encodeURIComponent(shareId)}`,
  };
}

export async function fetchSharedStudentList(
  shareId: string,
): Promise<SharedScholarshipList | null> {
  const db = getFirebaseDb();
  const snap = await getDoc(doc(db, 'sharedLists', shareId));
  if (!snap.exists()) return null;
  return {
    ...(snap.data() as Omit<SharedScholarshipList, 'id'>),
    id: snap.id,
  };
}

export async function revokeSharedStudentList(
  shareId: string,
  studentId?: string,
): Promise<void> {
  const db = getFirebaseDb();
  await deleteDoc(doc(db, 'sharedLists', shareId));
  if (studentId) {
    setCachedStudentShareId(studentId, null);
  }
}
