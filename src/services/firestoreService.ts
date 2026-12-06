import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getFirebaseDb } from '../lib/firebase';
import type {
  CollaborationInvite,
  ScholarshipMatch,
  StudentProfile,
  UserPreferences,
} from '../types/scholarship';

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  theme: 'system',
  defaultView: 'table',
  deadlineWarningDays: 14,
  selectedStudentId: null,
  preferredModel: 'gemini-2.5-flash',
  updatedAt: new Date(0).toISOString(),
};

function serializeUserPreferences(prefs: UserPreferences) {
  return {
    theme: prefs.theme,
    defaultView: prefs.defaultView,
    deadlineWarningDays: Math.min(90, Math.max(1, Math.round(prefs.deadlineWarningDays || 14))),
    selectedStudentId: prefs.selectedStudentId ?? null,
    preferredModel: (prefs.preferredModel || 'gemini-2.5-flash').slice(0, 100),
    updatedAt: new Date().toISOString(),
  };
}

function serializeStudentProfile(student: StudentProfile) {
  const displayName = (student.displayName || '').trim().slice(0, 120);
  if (!displayName) {
    throw new Error('Student name is required.');
  }
  const weights = student.weights ?? {
    eligibilityFit: 35,
    awardAmount: 20,
    winProbability: 20,
    effortScore: 15,
    deadlineFit: 10,
  };
  const searchPreferences = student.searchPreferences ?? {
    minAward: 500,
    excludeSweepstakes: true,
    focusLocal: true,
    maxResultsPerRun: 8,
  };
  return {
    displayName,
    graduationYear: Math.min(2045, Math.max(2020, Math.round(student.graduationYear || 2027))),
    educationLevel: (student.educationLevel || '').slice(0, 80),
    gpaUnweighted:
      student.gpaUnweighted !== null &&
      student.gpaUnweighted !== undefined &&
      Number.isFinite(student.gpaUnweighted)
        ? Math.min(5, Math.max(0, student.gpaUnweighted))
        : null,
    gpaWeighted:
      student.gpaWeighted !== null &&
      student.gpaWeighted !== undefined &&
      Number.isFinite(student.gpaWeighted)
        ? Math.min(6, Math.max(0, student.gpaWeighted))
        : null,
    testScores: (student.testScores || '').slice(0, 300),
    intendedMajors: (student.intendedMajors ?? []).slice(0, 20),
    careerInterests: (student.careerInterests || '').slice(0, 500),
    targetColleges: (student.targetColleges ?? []).slice(0, 30),
    state: (student.state || '').slice(0, 80),
    cityOrCounty: (student.cityOrCounty || '').slice(0, 120),
    citizenshipStatus: (student.citizenshipStatus || '').slice(0, 100),
    firstGeneration: Boolean(student.firstGeneration),
    financialNeed: (student.financialNeed || '').slice(0, 80),
    demographicsAndBackground: (student.demographicsAndBackground ?? []).slice(0, 30),
    activitiesAndLeadership: (student.activitiesAndLeadership ?? []).slice(0, 40),
    honorsAndAwards: (student.honorsAndAwards ?? []).slice(0, 40),
    communityServiceSummary: (student.communityServiceSummary || '').slice(0, 1500),
    existingEssayThemes: (student.existingEssayThemes ?? []).slice(0, 20),
    weights: {
      eligibilityFit: Math.min(100, Math.max(0, Math.round(weights.eligibilityFit ?? 35))),
      awardAmount: Math.min(100, Math.max(0, Math.round(weights.awardAmount ?? 20))),
      winProbability: Math.min(100, Math.max(0, Math.round(weights.winProbability ?? 20))),
      effortScore: Math.min(100, Math.max(0, Math.round(weights.effortScore ?? 15))),
      deadlineFit: Math.min(100, Math.max(0, Math.round(weights.deadlineFit ?? 10))),
    },
    searchPreferences: {
      minAward: Math.max(0, Math.round(searchPreferences.minAward || 0)),
      excludeSweepstakes: Boolean(searchPreferences.excludeSweepstakes),
      focusLocal: Boolean(searchPreferences.focusLocal),
      maxResultsPerRun: Math.min(
        20,
        Math.max(3, Math.round(searchPreferences.maxResultsPerRun || 8)),
      ),
    },
    exportedDoc: student.exportedDoc
      ? {
          fileId: student.exportedDoc.fileId,
          url: student.exportedDoc.url,
          lastSyncedAt: student.exportedDoc.lastSyncedAt,
        }
      : null,
    shareId: student.shareId ?? null,
    collaboratorEmails: Array.from(
      new Set(
        (student.collaboratorEmails ?? [])
          .map((e) => e.trim().toLowerCase())
          .filter(Boolean),
      ),
    ).slice(0, 20),
    createdAt: student.createdAt ? student.createdAt : new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

function serializeScholarship(item: ScholarshipMatch) {
  return {
    ...(item.catalogId ? { catalogId: item.catalogId.slice(0, 140) } : {}),
    title: item.title.trim().slice(0, 250) || 'Untitled Scholarship',
    provider: (item.provider || '').slice(0, 200),
    url: (item.url || '').slice(0, 2000),
    sourceUrls: item.sourceUrls.slice(0, 20),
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
    subScores: {
      eligibilityFit: Math.min(100, Math.max(0, Math.round(item.subScores.eligibilityFit))),
      awardAmount: Math.min(100, Math.max(0, Math.round(item.subScores.awardAmount))),
      winProbability: Math.min(100, Math.max(0, Math.round(item.subScores.winProbability))),
      effortScore: Math.min(100, Math.max(0, Math.round(item.subScores.effortScore))),
      deadlineFit: Math.min(100, Math.max(0, Math.round(item.subScores.deadlineFit))),
    },
    matchSummary: (item.matchSummary || '').slice(0, 2000),
    matchedCriteria: item.matchedCriteria.slice(0, 25),
    verifyCriteria: item.verifyCriteria.slice(0, 25),
    reusableEssayHint: item.reusableEssayHint
      ? item.reusableEssayHint.slice(0, 600)
      : null,
    groundingQueries: item.groundingQueries.slice(0, 20),
    groundingSources: item.groundingSources.slice(0, 30),
    searchEntryPointHtml: item.searchEntryPointHtml
      ? item.searchEntryPointHtml.slice(0, 20_000)
      : null,
    status: item.status,
    checklist: item.checklist.slice(0, 60).map((step) => ({
      id: step.id,
      category: step.category,
      title: step.title,
      ...(step.description ? { description: step.description } : {}),
      ...(step.targetDate ? { targetDate: step.targetDate } : {}),
      completed: Boolean(step.completed),
      ...(step.completedAt ? { completedAt: step.completedAt } : {}),
    })),
    notes: (item.notes || '').slice(0, 10_000),
    createdAt: item.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export function subscribeUserPreferences(
  userId: string,
  onChange: (prefs: UserPreferences) => void,
  onError?: (err: Error) => void,
): () => void {
  const db = getFirebaseDb();
  const ref = doc(db, 'users', userId);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onChange({ ...DEFAULT_USER_PREFERENCES });
        return;
      }
      const data = snap.data() as Partial<UserPreferences>;
      onChange({
        ...DEFAULT_USER_PREFERENCES,
        ...data,
      });
    },
    (err) => onError?.(err),
  );
}

export async function saveUserPreferences(
  userId: string,
  prefs: UserPreferences,
): Promise<void> {
  const db = getFirebaseDb();
  await setDoc(doc(db, 'users', userId), serializeUserPreferences(prefs), {
    merge: true,
  });
}

export function subscribeStudents(
  userId: string,
  onChange: (students: StudentProfile[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const db = getFirebaseDb();
  const colRef = collection(db, 'users', userId, 'students');
  return onSnapshot(
    colRef,
    (snapshot) => {
      const list: StudentProfile[] = snapshot.docs.map((d) => ({
        ...(d.data() as Omit<StudentProfile, 'id'>),
        id: d.id,
      }));
      list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      onChange(list);
    },
    (err) => onError?.(err),
  );
}

export async function saveStudentProfile(
  userId: string,
  student: StudentProfile,
): Promise<void> {
  const db = getFirebaseDb();
  await setDoc(
    doc(db, 'users', userId, 'students', student.id),
    serializeStudentProfile(student),
  );
}

export async function updateStudentShareId(
  userId: string,
  studentId: string,
  shareId: string | null,
): Promise<void> {
  const db = getFirebaseDb();
  await updateDoc(doc(db, 'users', userId, 'students', studentId), {
    shareId,
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteStudentProfile(
  userId: string,
  studentId: string,
): Promise<void> {
  const db = getFirebaseDb();
  await deleteDoc(doc(db, 'users', userId, 'students', studentId));
}

function makeCollabDocId(
  ownerUid: string,
  studentId: string,
  email: string,
): string {
  const safeEmail = email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
  return `${ownerUid}_${studentId}_${safeEmail}`.slice(0, 128);
}

export function subscribeCollaborationsForEmail(
  email: string,
  onChange: (invites: CollaborationInvite[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const normalized = email.trim().toLowerCase();
  if (!normalized) {
    onChange([]);
    return () => {};
  }
  const db = getFirebaseDb();
  const q = query(
    collection(db, 'collaborations'),
    where('collaboratorEmail', '==', normalized),
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: CollaborationInvite[] = snapshot.docs.map((d) => ({
        ...(d.data() as Omit<CollaborationInvite, 'id'>),
        id: d.id,
      }));
      onChange(list);
    },
    (err) => onError?.(err),
  );
}

export function subscribeSingleStudent(
  ownerUid: string,
  studentId: string,
  ownerEmail: string,
  onChange: (student: StudentProfile | null) => void,
  onError?: (err: Error) => void,
): () => void {
  const db = getFirebaseDb();
  const ref = doc(db, 'users', ownerUid, 'students', studentId);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onChange(null);
        return;
      }
      onChange({
        ...(snap.data() as Omit<StudentProfile, 'id'>),
        id: snap.id,
        ownerUid,
        ownerEmail,
      });
    },
    (err) => onError?.(err),
  );
}

export async function inviteCollaborator(
  ownerUid: string,
  ownerEmail: string,
  student: StudentProfile,
  rawCollaboratorEmail: string,
): Promise<StudentProfile> {
  const normalized = rawCollaboratorEmail.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    throw new Error('Please enter a valid email address.');
  }
  if (normalized === ownerEmail.trim().toLowerCase()) {
    throw new Error('You already own this student profile.');
  }

  const nextEmails = Array.from(
    new Set([...(student.collaboratorEmails ?? []), normalized]),
  ).slice(0, 20);

  const updatedStudent: StudentProfile = {
    ...student,
    collaboratorEmails: nextEmails,
    updatedAt: new Date().toISOString(),
  };

  const db = getFirebaseDb();
  const batch = writeBatch(db);
  batch.set(
    doc(db, 'users', ownerUid, 'students', student.id),
    serializeStudentProfile(updatedStudent),
  );
  const collabId = makeCollabDocId(ownerUid, student.id, normalized);
  batch.set(doc(db, 'collaborations', collabId), {
    ownerUid,
    ownerEmail: ownerEmail.trim().slice(0, 200),
    studentId: student.id,
    studentName: student.displayName.trim().slice(0, 120),
    graduationYear: student.graduationYear,
    collaboratorEmail: normalized,
    createdAt: new Date().toISOString(),
  });
  await batch.commit();
  return updatedStudent;
}

export async function removeCollaborator(
  ownerUid: string,
  student: StudentProfile,
  collaboratorEmail: string,
): Promise<StudentProfile> {
  const normalized = collaboratorEmail.trim().toLowerCase();
  const nextEmails = (student.collaboratorEmails ?? []).filter(
    (e) => e.trim().toLowerCase() !== normalized,
  );
  const updatedStudent: StudentProfile = {
    ...student,
    collaboratorEmails: nextEmails,
    updatedAt: new Date().toISOString(),
  };

  const db = getFirebaseDb();
  const batch = writeBatch(db);
  batch.set(
    doc(db, 'users', ownerUid, 'students', student.id),
    serializeStudentProfile(updatedStudent),
  );
  const collabId = makeCollabDocId(ownerUid, student.id, normalized);
  batch.delete(doc(db, 'collaborations', collabId));
  await batch.commit();
  return updatedStudent;
}

export function subscribeScholarships(
  userId: string,
  studentId: string,
  onChange: (scholarships: ScholarshipMatch[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const db = getFirebaseDb();
  const colRef = collection(
    db,
    'users',
    userId,
    'students',
    studentId,
    'scholarships',
  );
  return onSnapshot(
    colRef,
    (snapshot) => {
      const list: ScholarshipMatch[] = snapshot.docs.map((d) => ({
        ...(d.data() as Omit<ScholarshipMatch, 'id'>),
        id: d.id,
      }));
      onChange(list);
    },
    (err) => onError?.(err),
  );
}

export async function saveScholarship(
  userId: string,
  studentId: string,
  scholarship: ScholarshipMatch,
): Promise<void> {
  const db = getFirebaseDb();
  await setDoc(
    doc(
      db,
      'users',
      userId,
      'students',
      studentId,
      'scholarships',
      scholarship.id,
    ),
    serializeScholarship(scholarship),
  );
}

export async function saveScholarshipsBatch(
  userId: string,
  studentId: string,
  scholarships: ScholarshipMatch[],
): Promise<void> {
  if (scholarships.length === 0) return;
  const db = getFirebaseDb();
  const batch = writeBatch(db);
  for (const item of scholarships) {
    const ref = doc(
      db,
      'users',
      userId,
      'students',
      studentId,
      'scholarships',
      item.id,
    );
    batch.set(ref, serializeScholarship(item));
  }
  await batch.commit();
}

export async function deleteScholarship(
  userId: string,
  studentId: string,
  scholarshipId: string,
): Promise<void> {
  const db = getFirebaseDb();
  await deleteDoc(
    doc(
      db,
      'users',
      userId,
      'students',
      studentId,
      'scholarships',
      scholarshipId,
    ),
  );
}
