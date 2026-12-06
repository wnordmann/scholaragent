export type ThemePreference = 'system' | 'light' | 'dark';
export type DashboardView = 'table' | 'board';
export type ScoreLevel = 'High' | 'Medium' | 'Low';

export interface UserPreferences {
  theme: ThemePreference;
  defaultView: DashboardView;
  deadlineWarningDays: number;
  selectedStudentId: string | null;
  preferredModel: string;
  updatedAt: string;
}

export interface RankingWeights {
  eligibilityFit: number;
  awardAmount: number;
  winProbability: number;
  effortScore: number;
  deadlineFit: number;
}

export interface SearchPreferences {
  minAward: number;
  excludeSweepstakes: boolean;
  focusLocal: boolean;
  maxResultsPerRun: number;
}

export interface ExportedGoogleDoc {
  fileId: string;
  url: string;
  lastSyncedAt: string;
}

export interface StudentProfile {
  id: string;
  displayName: string;
  graduationYear: number;
  educationLevel: string;
  gpaUnweighted: number | null;
  gpaWeighted: number | null;
  testScores: string;
  intendedMajors: string[];
  careerInterests: string;
  targetColleges: string[];
  state: string;
  cityOrCounty: string;
  citizenshipStatus: string;
  firstGeneration: boolean;
  financialNeed: string;
  demographicsAndBackground: string[];
  activitiesAndLeadership: string[];
  honorsAndAwards: string[];
  communityServiceSummary: string;
  existingEssayThemes: string[];
  weights: RankingWeights;
  searchPreferences: SearchPreferences;
  exportedDoc: ExportedGoogleDoc | null;
  shareId?: string | null;
  collaboratorEmails?: string[];
  // Client-only runtime fields when viewing a student shared by another user
  ownerUid?: string;
  ownerEmail?: string;
  createdAt: string;
  updatedAt: string;
}

export type ChecklistCategory =
  | 'eligibility'
  | 'transcript'
  | 'financial'
  | 'recommendation'
  | 'essay'
  | 'portal';

export interface ChecklistItem {
  id: string;
  category: ChecklistCategory;
  title: string;
  description?: string;
  targetDate?: string;
  completed: boolean;
  completedAt?: string;
}

export interface ScholarshipSubScores {
  eligibilityFit: number;
  awardAmount: number;
  winProbability: number;
  effortScore: number;
  deadlineFit: number;
}

export type ApplicationStatus =
  | 'saved'
  | 'in_progress'
  | 'submitted'
  | 'won'
  | 'declined'
  | 'archived';

export interface GroundingSource {
  title: string;
  url: string;
}

export interface ScholarshipMatch {
  id: string;
  catalogId?: string;
  title: string;
  provider: string;
  url: string;
  sourceUrls: string[];
  awardAmountMin: number | null;
  awardAmountMax: number | null;
  awardDisplay: string;
  isRenewable: boolean;
  deadline: string; // ISO YYYY-MM-DD or "Rolling"
  subScores: ScholarshipSubScores;
  matchSummary: string;
  matchedCriteria: string[];
  verifyCriteria: string[];
  reusableEssayHint: string | null;
  groundingQueries: string[];
  groundingSources: GroundingSource[];
  searchEntryPointHtml: string | null;
  status: ApplicationStatus;
  checklist: ChecklistItem[];
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type MatchTier = 'best' | 'strong' | 'worth_checking';

export interface RankedScholarship extends ScholarshipMatch {
  compositeScore: number;
  tier: MatchTier;
  deadlineUrgency: DeadlineUrgency;
  daysUntilDeadline: number | null;
  checklistProgress: {
    completed: number;
    total: number;
    percent: number;
  };
}

export type DeadlineUrgency = 'expired' | 'due_soon' | 'upcoming' | 'rolling';

export interface ParsedApplicationPreview {
  displayName?: string;
  graduationYear?: number;
  educationLevel?: string;
  gpaUnweighted?: number | null;
  gpaWeighted?: number | null;
  testScores?: string;
  intendedMajors: string[];
  careerInterests?: string;
  targetColleges: string[];
  state?: string;
  cityOrCounty?: string;
  citizenshipStatus?: string;
  firstGeneration?: boolean;
  financialNeed?: string;
  demographicsAndBackground: string[];
  activitiesAndLeadership: string[];
  honorsAndAwards: string[];
  communityServiceSummary?: string;
  existingEssayThemes: string[];
  extractionNotes: string[];
}

export type ProfileMergeMode = 'fill_empty' | 'overwrite';

export interface CatalogScholarship {
  id: string;
  title: string;
  provider: string;
  url: string;
  sourceUrls: string[];
  awardAmountMin: number | null;
  awardAmountMax: number | null;
  awardDisplay: string;
  isRenewable: boolean;
  deadline: string;
  educationLevels: string[];
  states: string[];
  majors: string[];
  tags: string[];
  summary: string;
  verifyCriteria: string[];
  baseScores: {
    awardAmount: number;
    winProbability: number;
    effortScore: number;
    deadlineFit: number;
  };
  defaultChecklist: ChecklistItem[];
  updatedAt: string;
}

export interface SharedScholarshipListItem {
  catalogId: string;
  title: string;
  provider: string;
  url: string;
  awardDisplay: string;
  isRenewable: boolean;
  deadline: string;
  compositeScore: number;
  subScores: ScholarshipSubScores;
  status: ApplicationStatus;
  checklistCompleted: number;
  checklistTotal: number;
  matchSummary: string;
  checklist?: ChecklistItem[];
  notes?: string;
  verifyCriteria?: string[];
}

export interface CollaborationInvite {
  id: string;
  ownerUid: string;
  ownerEmail: string;
  studentId: string;
  studentName: string;
  graduationYear: number;
  collaboratorEmail: string;
  createdAt: string;
}

export interface SharedScholarshipList {
  id: string;
  ownerUid: string;
  studentName: string;
  educationLevel: string;
  graduationYear: number;
  weights: RankingWeights;
  items: SharedScholarshipListItem[];
  updatedAt: string;
}
