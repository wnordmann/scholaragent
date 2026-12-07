import { useEffect, useId, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  MessageSquareText,
  Save,
  Search,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import {
  EDUCATION_LEVELS,
  FINANCIAL_NEED_LEVELS,
  parseCollegeApplication,
} from '../services/applicationParserAgent';
import {
  applyParsedApplicationToProfile,
  DEFAULT_WEIGHTS,
  isStudentProfileSparse,
} from '../services/rankingEngine';
import type { RankingWeights, StudentProfile } from '../types/scholarship';
import { CommonAppGuide } from './CommonAppGuide';

const US_STATES = [
  'Alabama', 'Alaska', 'Arizona', 'Arkansas', 'California', 'Colorado',
  'Connecticut', 'Delaware', 'District of Columbia', 'Florida', 'Georgia',
  'Hawaii', 'Idaho', 'Illinois', 'Indiana', 'Iowa', 'Kansas', 'Kentucky',
  'Louisiana', 'Maine', 'Maryland', 'Massachusetts', 'Michigan', 'Minnesota',
  'Mississippi', 'Missouri', 'Montana', 'Nebraska', 'Nevada', 'New Hampshire',
  'New Jersey', 'New Mexico', 'New York', 'North Carolina', 'North Dakota',
  'Ohio', 'Oklahoma', 'Oregon', 'Pennsylvania', 'Rhode Island',
  'South Carolina', 'South Dakota', 'Tennessee', 'Texas', 'Utah', 'Vermont',
  'Virginia', 'Washington', 'West Virginia', 'Wisconsin', 'Wyoming',
];

const CITIZENSHIP_OPTIONS = [
  'US Citizen / Permanent Resident',
  'DACA / Undocumented',
  'International / Visa Student',
];

const GPA_QUICK_ESTIMATES = [
  { label: '3.8 – 4.0', value: 3.9 },
  { label: '3.5 – 3.79', value: 3.65 },
  { label: '3.0 – 3.49', value: 3.25 },
  { label: '2.5 – 2.99', value: 2.75 },
];

const RIGOR_CHIPS = [
  'AP Courses',
  'IB Program',
  'Dual Enrollment',
  'Honors Classes',
  'Test-Optional',
];

const MAJOR_CHIPS = [
  'Computer Science & Tech',
  'Engineering',
  'Nursing & Healthcare',
  'Biology / Pre-Med',
  'Business & Finance',
  'Education / Teaching',
  'Arts, Design & Media',
  'Psychology & Social Sciences',
  'Law / Political Science',
  'Skilled Trades / Vocational',
  'Undecided',
];

const ACTIVITY_CHIPS = [
  'Varsity / Club Athletics',
  'Student Government / Leadership',
  'Robotics / Coding / STEM Club',
  'Band / Choir / Theater / Art',
  'Part-Time Job / Working Student',
  'Community Volunteering',
  'Debate / Speech / Journalism',
  'DECA / FBLA / HOSA / FFA',
  'Tutoring / Mentoring',
  'Eagle Scout / Girl Scout Gold',
  'Family Caregiving',
];

const HONOR_CHIPS = [
  'National Honor Society',
  'AP Scholar',
  "Honor Roll / Dean's List",
  'National Merit / Recognition',
];

const ELIGIBILITY_CHIPS = [
  'Women in STEM',
  'Military / Veteran Family',
  'Bilingual / Multilingual',
  'Rural / Small Town',
  'LGBTQ+',
  'Disability / Neurodivergent',
  'First Responder / Educator Family',
  'Union / Credit Union Member',
  'Student Athlete',
  'Entrepreneur / Small Business',
];

const ESSAY_HOOK_CHIPS = [
  'Overcoming a personal or family challenge',
  'Leadership or mentoring younger students',
  'Community service project impact',
  'Why I chose my intended major / career',
  'Working a job or supporting family',
  'Cultural identity, heritage, or background',
  'Creative, athletic, or STEM passion project',
];

const PRIORITY_PRESETS: Array<{
  id: string;
  label: string;
  description: string;
  weights: RankingWeights;
}> = [
  {
    id: 'balanced',
    label: 'Balanced (Recommended)',
    description: 'Strong fit, solid award size & realistic odds',
    weights: { ...DEFAULT_WEIGHTS },
  },
  {
    id: 'win_odds',
    label: 'Highest Win Odds & Local',
    description: 'Prioritize local, niche & less competitive awards',
    weights: {
      eligibilityFit: 35,
      awardAmount: 10,
      winProbability: 35,
      effortScore: 10,
      deadlineFit: 10,
    },
  },
  {
    id: 'low_effort',
    label: 'Lowest Effort (Reuse Essays)',
    description: 'Boost quick apps & scholarships matching existing essays',
    weights: {
      eligibilityFit: 30,
      awardAmount: 15,
      winProbability: 15,
      effortScore: 30,
      deadlineFit: 10,
    },
  },
  {
    id: 'big_awards',
    label: 'Biggest Dollar Awards',
    description: 'Prioritize high-dollar & multi-year renewable scholarships',
    weights: {
      eligibilityFit: 30,
      awardAmount: 40,
      winProbability: 10,
      effortScore: 10,
      deadlineFit: 10,
    },
  },
];

const WIZARD_STEPS = [
  { id: 'upload', shortLabel: 'Upload (Optional)', title: 'Optional: Upload a File First' },
  { id: 'basics', shortLabel: 'Location', title: 'Where & When Are You Studying?' },
  { id: 'academics', shortLabel: 'Academics', title: 'Academics & Future Major' },
  { id: 'activities', shortLabel: 'Activities', title: 'Activities, Service & Honors' },
  { id: 'eligibility', shortLabel: 'Boosters', title: 'Scholarship Eligibility Boosters' },
  { id: 'essays', shortLabel: 'Essays & Goals', title: 'Essay Story Hooks & Priorities' },
] as const;

export function getWizardStepCompletion(student: StudentProfile): boolean[] {
  const hasUploadData = !isStudentProfileSparse(student);
  const hasBasics = Boolean(student.state.trim());
  const hasAcademics =
    (student.gpaUnweighted !== null || student.gpaWeighted !== null) &&
    student.intendedMajors.length > 0;
  const hasActivities = student.activitiesAndLeadership.length > 0;
  const hasBoosters =
    student.firstGeneration ||
    student.demographicsAndBackground.length > 0 ||
    student.financialNeed !== 'Moderate / FAFSA Eligible';
  const hasEssays = student.existingEssayThemes.length > 0;
  return [
    hasUploadData,
    hasBasics,
    hasAcademics,
    hasActivities,
    hasBoosters,
    hasEssays,
  ];
}

export function getFirstIncompleteWizardStep(
  student: StudentProfile,
  skipUploadStep: boolean,
): number {
  if (!skipUploadStep && isStudentProfileSparse(student)) {
    return 0;
  }
  const done = getWizardStepCompletion(student);
  for (let i = 1; i < done.length; i += 1) {
    if (!done[i]) {
      return i;
    }
  }
  return 1;
}

function toggleListItem(list: string[], item: string): string[] {
  const lower = item.toLowerCase();
  const exists = list.some((entry) => entry.toLowerCase() === lower);
  if (exists) {
    return list.filter((entry) => entry.toLowerCase() !== lower);
  }
  return [...list, item];
}

export function hasCommaToken(currentText: string, token: string): boolean {
  const target = token.trim().toLowerCase();
  if (!target) return false;
  return currentText
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .includes(target);
}

export function toggleCommaToken(currentText: string, token: string): string {
  const target = token.trim().toLowerCase();
  const parts = currentText
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  const exists = parts.some((part) => part.toLowerCase() === target);
  if (exists) {
    return parts.filter((part) => part.toLowerCase() !== target).join(', ');
  }
  return [...parts, token.trim()].join(', ');
}

function splitCsv(value: string): string[] {
  return value
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function splitLines(value: string): string[] {
  return value
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
}

function mergeUnique(base: string[], extras: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of [...base, ...extras]) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(trimmed);
    }
  }
  return out;
}

interface StudentInterviewWizardProps {
  student: StudentProfile;
  preferredModel: string;
  launchRequest: { key: number; skipUploadStep: boolean } | null;
  onComplete: (
    updated: StudentProfile,
    options: { goToSearch: boolean },
  ) => Promise<void>;
  onSetupError?: (message: string) => void;
}

export function StudentInterviewWizard({
  student,
  preferredModel,
  launchRequest,
  onComplete,
  onSetupError,
}: StudentInterviewWizardProps) {
  const stateListId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const stepHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const lastLaunchKeyRef = useRef<number | null>(null);
  const didUserNavigateRef = useRef(false);

  const [isExpanded, setIsExpanded] = useState<boolean>(() =>
    Boolean(launchRequest || isStudentProfileSparse(student)),
  );
  const [step, setStep] = useState<number>(() =>
    getFirstIncompleteWizardStep(
      student,
      Boolean(launchRequest?.skipUploadStep),
    ),
  );
  const [draft, setDraft] = useState<StudentProfile>(student);

  // Freeform text companions synced with draft
  const [customMajorsInput, setCustomMajorsInput] = useState('');
  const [targetCollegesInput, setTargetCollegesInput] = useState(
    student.targetColleges.join(', '),
  );
  const [customActivitiesInput, setCustomActivitiesInput] = useState('');
  const [customHonorsInput, setCustomHonorsInput] = useState('');
  const [customBoostersInput, setCustomBoostersInput] = useState('');
  const [customEssaysInput, setCustomEssaysInput] = useState('');

  // Step 0 Optional Upload state
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [parseProgressText, setParseProgressText] = useState('');
  const [parseProgressPercent, setParseProgressPercent] = useState(0);
  const [parseError, setParseError] = useState<string | null>(null);
  const [uploadSummary, setUploadSummary] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Sync draft when switching students or when student profile updates externally
  useEffect(() => {
    setDraft(student);
    setTargetCollegesInput(student.targetColleges.join(', '));
    setCustomMajorsInput(
      student.intendedMajors
        .filter(
          (m) =>
            !MAJOR_CHIPS.some((chip) => chip.toLowerCase() === m.toLowerCase()),
        )
        .join(', '),
    );
    setCustomActivitiesInput(
      student.activitiesAndLeadership
        .filter(
          (a) =>
            !ACTIVITY_CHIPS.some(
              (chip) => chip.toLowerCase() === a.toLowerCase(),
            ),
        )
        .join('\n'),
    );
    setCustomHonorsInput(
      student.honorsAndAwards
        .filter(
          (h) =>
            !HONOR_CHIPS.some((chip) => chip.toLowerCase() === h.toLowerCase()),
        )
        .join('\n'),
    );
    setCustomBoostersInput(
      student.demographicsAndBackground
        .filter(
          (b) =>
            !ELIGIBILITY_CHIPS.some(
              (chip) => chip.toLowerCase() === b.toLowerCase(),
            ),
        )
        .join(', '),
    );
    setCustomEssaysInput(
      student.existingEssayThemes
        .filter(
          (e) =>
            !ESSAY_HOOK_CHIPS.some(
              (chip) => chip.toLowerCase() === e.toLowerCase(),
            ),
        )
        .join('\n'),
    );
    setUploadSummary(null);
    setParseError(null);
  }, [student.id, student.updatedAt]);

  // Honor explicit launch requests (from Create Student, Dashboard CTA, or Upload Preview)
  useEffect(() => {
    if (!launchRequest || launchRequest.key === lastLaunchKeyRef.current) {
      return;
    }
    lastLaunchKeyRef.current = launchRequest.key;
    setIsExpanded(true);
    setStep(
      getFirstIncompleteWizardStep(student, launchRequest.skipUploadStep),
    );
  }, [launchRequest, student]);

  // Route keyboard/screen-reader focus to the step heading when user moves between steps
  useEffect(() => {
    if (!didUserNavigateRef.current) return;
    didUserNavigateRef.current = false;
    stepHeadingRef.current?.focus();
  }, [step]);

  const goToStep = (nextStep: number) => {
    didUserNavigateRef.current = true;
    setStep(Math.max(0, Math.min(WIZARD_STEPS.length - 1, nextStep)));
  };

  const buildMergedProfile = (): StudentProfile => {
    const selectedMajorChips = draft.intendedMajors.filter((m) =>
      MAJOR_CHIPS.some((chip) => chip.toLowerCase() === m.toLowerCase()),
    );
    const selectedActivityChips = draft.activitiesAndLeadership.filter((a) =>
      ACTIVITY_CHIPS.some((chip) => chip.toLowerCase() === a.toLowerCase()),
    );
    const selectedHonorChips = draft.honorsAndAwards.filter((h) =>
      HONOR_CHIPS.some((chip) => chip.toLowerCase() === h.toLowerCase()),
    );
    const selectedBoosterChips = draft.demographicsAndBackground.filter((b) =>
      ELIGIBILITY_CHIPS.some((chip) => chip.toLowerCase() === b.toLowerCase()),
    );
    const selectedEssayChips = draft.existingEssayThemes.filter((e) =>
      ESSAY_HOOK_CHIPS.some((chip) => chip.toLowerCase() === e.toLowerCase()),
    );

    return {
      ...draft,
      intendedMajors: mergeUnique(selectedMajorChips, splitCsv(customMajorsInput)),
      targetColleges: splitCsv(targetCollegesInput),
      activitiesAndLeadership: mergeUnique(
        selectedActivityChips,
        splitLines(customActivitiesInput),
      ),
      honorsAndAwards: mergeUnique(
        selectedHonorChips,
        splitLines(customHonorsInput),
      ),
      demographicsAndBackground: mergeUnique(
        selectedBoosterChips,
        splitCsv(customBoostersInput),
      ),
      existingEssayThemes: mergeUnique(
        selectedEssayChips,
        splitLines(customEssaysInput),
      ),
      updatedAt: new Date().toISOString(),
    };
  };

  const handleStep0Upload = async (incoming: FileList | File[]) => {
    const fileList = Array.from(incoming);
    if (fileList.length === 0 || isParsing) return;

    setParseError(null);
    setUploadSummary(null);
    setIsParsing(true);
    setParseProgressPercent(15);
    setParseProgressText(`Reading ${fileList[0].name}...`);
    try {
      const preview = await parseCollegeApplication(
        { files: fileList, preferredModel },
        (status, pct) => {
          setParseProgressText(status);
          setParseProgressPercent(pct);
        },
      );
      const currentMerged = buildMergedProfile();
      const nextDraft = applyParsedApplicationToProfile(
        currentMerged,
        preview,
        'fill_empty',
      );
      setDraft(nextDraft);
      setTargetCollegesInput(nextDraft.targetColleges.join(', '));
      setCustomMajorsInput(
        nextDraft.intendedMajors
          .filter(
            (m) =>
              !MAJOR_CHIPS.some((c) => c.toLowerCase() === m.toLowerCase()),
          )
          .join(', '),
      );
      setCustomActivitiesInput(
        nextDraft.activitiesAndLeadership
          .filter(
            (a) =>
              !ACTIVITY_CHIPS.some((c) => c.toLowerCase() === a.toLowerCase()),
          )
          .join('\n'),
      );
      setCustomHonorsInput(
        nextDraft.honorsAndAwards
          .filter(
            (h) =>
              !HONOR_CHIPS.some((c) => c.toLowerCase() === h.toLowerCase()),
          )
          .join('\n'),
      );
      setCustomBoostersInput(
        nextDraft.demographicsAndBackground
          .filter(
            (b) =>
              !ELIGIBILITY_CHIPS.some(
                (c) => c.toLowerCase() === b.toLowerCase(),
              ),
          )
          .join(', '),
      );
      setCustomEssaysInput(
        nextDraft.existingEssayThemes
          .filter(
            (e) =>
              !ESSAY_HOOK_CHIPS.some(
                (c) => c.toLowerCase() === e.toLowerCase(),
              ),
          )
          .join('\n'),
      );

      const extractedBits = [
        nextDraft.state ? `Location (${nextDraft.state})` : null,
        nextDraft.gpaUnweighted !== null
          ? `GPA ${nextDraft.gpaUnweighted}`
          : nextDraft.gpaWeighted !== null
            ? `Weighted GPA ${nextDraft.gpaWeighted}`
            : null,
        nextDraft.intendedMajors.length > 0
          ? `${nextDraft.intendedMajors.length} major(s)`
          : null,
        nextDraft.activitiesAndLeadership.length > 0
          ? `${nextDraft.activitiesAndLeadership.length} activity/activities`
          : null,
        nextDraft.existingEssayThemes.length > 0
          ? `${nextDraft.existingEssayThemes.length} essay theme(s)`
          : null,
      ].filter(Boolean);

      setUploadSummary(
        extractedBits.length > 0
          ? `Extracted from ${fileList[0].name}: ${extractedBits.join(' · ')}. We pre-filled those steps—click Continue to answer only the remaining questions!`
          : `Processed ${fileList[0].name}. Click Continue to fill in any remaining details below.`,
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not extract profile details from that file.';
      setParseError(msg);
      if (err instanceof Error && err.name === 'AISetupRequiredError') {
        onSetupError?.(msg);
      }
    } finally {
      setIsParsing(false);
    }
  };

  const handleSaveWizard = async (goToSearch: boolean) => {
    setSaveError(null);
    setSaving(true);
    try {
      const finalProfile = buildMergedProfile();
      await onComplete(finalProfile, { goToSearch });
      if (!goToSearch) {
        setIsExpanded(false);
      }
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Could not save interview answers.',
      );
    } finally {
      setSaving(false);
    }
  };

  const liveDraft = buildMergedProfile();
  const completionFlags = getWizardStepCompletion(liveDraft);
  const completedQASteps = completionFlags.slice(1).filter(Boolean).length;

  const activePresetId =
    PRIORITY_PRESETS.find(
      (p) =>
        p.weights.eligibilityFit === draft.weights.eligibilityFit &&
        p.weights.awardAmount === draft.weights.awardAmount &&
        p.weights.winProbability === draft.weights.winProbability &&
        p.weights.effortScore === draft.weights.effortScore &&
        p.weights.deadlineFit === draft.weights.deadlineFit,
    )?.id ?? 'custom';

  const handleToggleRigorChip = (chip: string) => {
    setDraft((prev) => ({
      ...prev,
      testScores: toggleCommaToken(prev.testScores, chip),
    }));
  };

  return (
    <section
      className="card"
      aria-labelledby="student-interview-heading"
    >
      <div className="card-header" style={{ marginBottom: isExpanded ? '1rem' : 0 }}>
        <div>
          <h2 id="student-interview-heading" className="card-title">
            <MessageSquareText size={20} color="var(--brand)" aria-hidden="true" />
            2-Minute Student Interview (Guided Q&amp;A Wizard)
          </h2>
          <p className="muted small" style={{ margin: '0.25rem 0 0' }}>
            No Common App PDF yet, or only have a High School Transcript? Start
            with an optional upload (or skip it) and tap through 5 quick
            questions to build <strong>{student.displayName}</strong>&apos;s
            profile.
          </p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
          <span
            className={
              completedQASteps >= 4 ? 'chip chip-success' : 'chip chip-brand'
            }
          >
            {completedQASteps}/5 Q&amp;A steps filled
          </span>
          <button
            type="button"
            className={isExpanded ? 'btn btn-sm' : 'btn btn-primary btn-sm'}
            onClick={() => setIsExpanded((v) => !v)}
            aria-expanded={isExpanded}
          >
            {isExpanded ? (
              <>
                <ChevronUp size={15} aria-hidden="true" />
                Hide Wizard
              </>
            ) : (
              <>
                <ChevronDown size={15} aria-hidden="true" />
                Launch 2-Minute Interview
              </>
            )}
          </button>
        </div>
      </div>

      {isExpanded && (
        <div>
          <nav
            aria-label="2-Minute Student Interview progress"
            style={{ marginBottom: '0.85rem' }}
          >
            <ol className="wizard-stepper">
              {WIZARD_STEPS.map((s, idx) => {
                const isActive = idx === step;
                const isDone = completionFlags[idx];
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      className={`wizard-step-btn ${isActive ? 'is-active' : ''} ${isDone ? 'is-done' : ''}`}
                      aria-current={isActive ? 'step' : undefined}
                      onClick={() => goToStep(idx)}
                    >
                      {isDone ? (
                        <CheckCircle2 size={14} aria-hidden="true" />
                      ) : (
                        <span className="wizard-step-num" aria-hidden="true">
                          {idx + 1}
                        </span>
                      )}
                      <span>{s.shortLabel}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
            <progress
              aria-label="Interview step progress"
              max={WIZARD_STEPS.length}
              value={step + 1}
              style={{ marginTop: '0.5rem' }}
            />
          </nav>

          <div className="wizard-stage">
            <h3
              ref={stepHeadingRef}
              tabIndex={-1}
              style={{ margin: '0 0 0.25rem', fontSize: '1.08rem' }}
            >
              Step {step + 1} of {WIZARD_STEPS.length}: {WIZARD_STEPS[step].title}
            </h3>

            {/* STEP 0: OPTIONAL UPLOAD */}
            {step === 0 && (
              <div>
                <p className="muted small" style={{ marginTop: 0 }}>
                  Already have a <strong>Common App Preview PDF</strong>,{' '}
                  <strong>High School Unofficial Transcript</strong>, or{' '}
                  <strong>activity resume</strong>? Upload it to pre-fill
                  matching steps automatically—or skip straight to the 5 quick
                  questions!
                </p>

                <div
                  className={`dropzone ${isDragging ? 'is-dragging' : ''}`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    if (e.dataTransfer.files?.length) {
                      void handleStep0Upload(e.dataTransfer.files);
                    }
                  }}
                >
                  <input
                    ref={fileInputRef}
                    id="wizard-file-input"
                    type="file"
                    multiple
                    accept=".pdf,.docx,.txt,.md,.html,.htm,image/png,image/jpeg,image/webp"
                    className="visually-hidden"
                    onChange={(e) => {
                      if (e.target.files?.length) {
                        void handleStep0Upload(e.target.files);
                      }
                      e.target.value = '';
                    }}
                  />
                  <p style={{ margin: '0 0 0.7rem', fontWeight: 600 }}>
                    Drop a Common App PDF, High School Transcript, or Resume
                    (Optional)
                  </p>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'center',
                      gap: '0.6rem',
                    }}
                  >
                    <button
                      type="button"
                      className="btn"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isParsing}
                    >
                      <Upload size={16} aria-hidden="true" />
                      {isParsing
                        ? 'Extracting...'
                        : 'Upload File (Optional)'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => goToStep(1)}
                      disabled={isParsing}
                    >
                      Skip Upload — Start 2-Minute Q&amp;A
                      <ArrowRight size={16} aria-hidden="true" />
                    </button>
                  </div>
                  <p
                    className="small muted"
                    style={{
                      margin: '0.65rem 0 0',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                    }}
                  >
                    <ShieldCheck size={14} color="var(--success)" aria-hidden="true" />
                    Files are parsed in memory only and never stored; SSNs,
                    CAIDs, addresses &amp; phones are scrubbed.
                  </p>
                  <div style={{ textAlign: 'left' }}>
                    <CommonAppGuide compact defaultOpen />
                  </div>
                </div>

                {isParsing && (
                  <div style={{ marginTop: '0.85rem' }}>
                    <label htmlFor="wizard-upload-progress" className="small muted">
                      {parseProgressText}
                    </label>
                    <progress
                      id="wizard-upload-progress"
                      max={100}
                      value={parseProgressPercent}
                      style={{ marginTop: '0.3rem' }}
                    />
                  </div>
                )}

                {parseError && (
                  <div
                    className="banner banner-error small"
                    role="alert"
                    style={{ marginTop: '0.85rem' }}
                  >
                    <span>{parseError}</span>
                  </div>
                )}

                {uploadSummary && (
                  <div
                    className="banner banner-success small"
                    role="status"
                    style={{ marginTop: '0.85rem' }}
                  >
                    <span>{uploadSummary}</span>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() =>
                        goToStep(getFirstIncompleteWizardStep(liveDraft, true))
                      }
                    >
                      Continue to Remaining Questions
                      <ArrowRight size={14} aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* STEP 1: LOCATION & CLASS YEAR */}
            {step === 1 && (
              <div>
                <p className="muted small" style={{ marginTop: 0 }}>
                  Local city, county, and state community foundations often have
                  5–10&times; higher win odds than massive national lotteries.
                </p>

                <div className="wizard-grid-2">
                  <div className="field">
                    <label htmlFor="wiz-level">Current Education Level</label>
                    <select
                      id="wiz-level"
                      name="educationLevel"
                      value={draft.educationLevel}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          educationLevel: e.target.value,
                        }))
                      }
                    >
                      {EDUCATION_LEVELS.map((lvl) => (
                        <option key={lvl} value={lvl}>
                          {lvl}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="field">
                    <label htmlFor="wiz-grad-year">Graduation Year</label>
                    <input
                      id="wiz-grad-year"
                      name="graduationYear"
                      type="number"
                      min={2020}
                      max={2045}
                      enterKeyHint="next"
                      value={draft.graduationYear}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          graduationYear:
                            Number(e.target.value) || new Date().getFullYear() + 1,
                        }))
                      }
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="wiz-state">State / Region</label>
                    <input
                      id="wiz-state"
                      name="state"
                      type="text"
                      list={stateListId}
                      enterKeyHint="next"
                      placeholder="e.g. Texas"
                      value={draft.state}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, state: e.target.value }))
                      }
                    />
                    <datalist id={stateListId}>
                      {US_STATES.map((st) => (
                        <option key={st} value={st} />
                      ))}
                    </datalist>
                  </div>

                  <div className="field">
                    <label htmlFor="wiz-city">
                      City or County (for local awards)
                    </label>
                    <input
                      id="wiz-city"
                      name="cityOrCounty"
                      type="text"
                      enterKeyHint="next"
                      placeholder="e.g. Travis County / Austin"
                      value={draft.cityOrCounty}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          cityOrCounty: e.target.value,
                        }))
                      }
                    />
                  </div>
                </div>

                <fieldset className="form-section" style={{ marginTop: '1rem', marginBottom: 0 }}>
                  <legend>Citizenship / Residency</legend>
                  <div className="wizard-chip-grid">
                    {CITIZENSHIP_OPTIONS.map((opt) => {
                      const active =
                        draft.citizenshipStatus.toLowerCase() ===
                        opt.toLowerCase();
                      return (
                        <button
                          key={opt}
                          type="button"
                          className={`wizard-chip ${active ? 'is-selected' : ''}`}
                          aria-pressed={active}
                          onClick={() =>
                            setDraft((p) => ({ ...p, citizenshipStatus: opt }))
                          }
                        >
                          {active && <Check size={14} aria-hidden="true" />}
                          <span>{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              </div>
            )}

            {/* STEP 2: ACADEMICS & INTENDED MAJOR */}
            {step === 2 && (
              <div>
                <p className="muted small" style={{ marginTop: 0 }}>
                  Unlocks academic merit thresholds and department or
                  career-specific scholarships (STEM, Healthcare, Business,
                  Trades, Education, Arts).
                </p>

                <div className="wizard-grid-2">
                  <div className="field">
                    <label htmlFor="wiz-gpa-uw">
                      Unweighted GPA (4.0 scale)
                    </label>
                    <input
                      id="wiz-gpa-uw"
                      name="gpaUnweighted"
                      type="number"
                      step="0.01"
                      min={0}
                      max={5}
                      enterKeyHint="next"
                      placeholder="e.g. 3.85 (or tap an estimate below)"
                      value={draft.gpaUnweighted ?? ''}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          gpaUnweighted:
                            e.target.value === ''
                              ? null
                              : Number(e.target.value),
                        }))
                      }
                    />
                    <div className="chip-list">
                      {GPA_QUICK_ESTIMATES.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          className={`wizard-chip wizard-chip-sm ${
                            draft.gpaUnweighted === preset.value
                              ? 'is-selected'
                              : ''
                          }`}
                          aria-pressed={draft.gpaUnweighted === preset.value}
                          onClick={() =>
                            setDraft((p) => ({
                              ...p,
                              gpaUnweighted:
                                p.gpaUnweighted === preset.value
                                  ? null
                                  : preset.value,
                            }))
                          }
                        >
                          {draft.gpaUnweighted === preset.value && (
                            <Check size={12} aria-hidden="true" />
                          )}
                          <span>{preset.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="field">
                    <label htmlFor="wiz-gpa-w">Weighted GPA (optional)</label>
                    <input
                      id="wiz-gpa-w"
                      name="gpaWeighted"
                      type="number"
                      step="0.01"
                      min={0}
                      max={6}
                      enterKeyHint="next"
                      placeholder="e.g. 4.35"
                      value={draft.gpaWeighted ?? ''}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          gpaWeighted:
                            e.target.value === ''
                              ? null
                              : Number(e.target.value),
                        }))
                      }
                    />
                    <span className="field-hint">
                      Leave blank if your school only reports unweighted GPA.
                    </span>
                  </div>

                  <div className="field">
                    <label htmlFor="wiz-tests">
                      Test Scores &amp; Course Rigor (optional)
                    </label>
                    <input
                      id="wiz-tests"
                      name="testScores"
                      type="text"
                      enterKeyHint="next"
                      placeholder="e.g. SAT 1380, ACT 30, 5 AP classes"
                      value={draft.testScores}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, testScores: e.target.value }))
                      }
                    />
                    <div className="chip-list">
                      {RIGOR_CHIPS.map((chip) => {
                        const included = hasCommaToken(draft.testScores, chip);
                        return (
                          <button
                            key={chip}
                            type="button"
                            className={`wizard-chip wizard-chip-sm ${included ? 'is-selected' : ''}`}
                            aria-pressed={included}
                            onClick={() => handleToggleRigorChip(chip)}
                          >
                            {included && <Check size={12} aria-hidden="true" />}
                            <span>{chip}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="field">
                    <label htmlFor="wiz-colleges">
                      Target Colleges (optional)
                    </label>
                    <input
                      id="wiz-colleges"
                      name="targetColleges"
                      type="text"
                      aria-describedby="wiz-colleges-hint"
                      enterKeyHint="next"
                      placeholder="e.g. UT Austin, Purdue, Community College"
                      value={targetCollegesInput}
                      onChange={(e) => setTargetCollegesInput(e.target.value)}
                    />
                    <span id="wiz-colleges-hint" className="field-hint">
                      Comma-separated list of schools you&apos;re considering.
                    </span>
                  </div>
                </div>

                <fieldset className="form-section" style={{ marginTop: '1rem', marginBottom: 0 }}>
                  <legend>Intended Majors or Fields of Interest (tap all that apply)</legend>
                  <div className="wizard-chip-grid">
                    {MAJOR_CHIPS.map((major) => {
                      const active = draft.intendedMajors.some(
                        (m) => m.toLowerCase() === major.toLowerCase(),
                      );
                      return (
                        <button
                          key={major}
                          type="button"
                          className={`wizard-chip ${active ? 'is-selected' : ''}`}
                          aria-pressed={active}
                          onClick={() =>
                            setDraft((p) => ({
                              ...p,
                              intendedMajors: toggleListItem(
                                p.intendedMajors,
                                major,
                              ),
                            }))
                          }
                        >
                          {active && <Check size={14} aria-hidden="true" />}
                          <span>{major}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="field" style={{ marginTop: '0.85rem' }}>
                    <label htmlFor="wiz-custom-majors">
                      Specific Major or Career Goal (optional)
                    </label>
                    <input
                      id="wiz-custom-majors"
                      type="text"
                      enterKeyHint="next"
                      placeholder="e.g. Aerospace Engineering, Cybersecurity, Pediatric Nursing"
                      value={customMajorsInput}
                      onChange={(e) => setCustomMajorsInput(e.target.value)}
                    />
                  </div>
                </fieldset>
              </div>
            )}

            {/* STEP 3: ACTIVITIES, SERVICE & HONORS */}
            {step === 3 && (
              <div>
                <p className="muted small" style={{ marginTop: 0 }}>
                  Many $1,000–$10,000 scholarships target specific activities
                  like sports, robotics, music, scouting, volunteering, or
                  working a part-time job.
                </p>

                <fieldset className="form-section">
                  <legend>Activities &amp; Involvement (tap all that apply)</legend>
                  <div className="wizard-chip-grid">
                    {ACTIVITY_CHIPS.map((act) => {
                      const active = draft.activitiesAndLeadership.some(
                        (a) => a.toLowerCase() === act.toLowerCase(),
                      );
                      return (
                        <button
                          key={act}
                          type="button"
                          className={`wizard-chip ${active ? 'is-selected' : ''}`}
                          aria-pressed={active}
                          onClick={() =>
                            setDraft((p) => ({
                              ...p,
                              activitiesAndLeadership: toggleListItem(
                                p.activitiesAndLeadership,
                                act,
                              ),
                            }))
                          }
                        >
                          {active && <Check size={14} aria-hidden="true" />}
                          <span>{act}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="field" style={{ marginTop: '0.85rem' }}>
                    <label htmlFor="wiz-custom-activities">
                      Specific Leadership Roles, Clubs, or Jobs (optional, one per line)
                    </label>
                    <textarea
                      id="wiz-custom-activities"
                      value={customActivitiesInput}
                      onChange={(e) => setCustomActivitiesInput(e.target.value)}
                      placeholder="e.g. Robotics Team Captain (10 hrs/wk)&#10;Barista at local coffee shop&#10;Hospital Volunteer (120 hrs)"
                    />
                  </div>
                </fieldset>

                <div className="wizard-grid-2">
                  <div className="field">
                    <label htmlFor="wiz-honors">
                      Honors &amp; Awards (tap or type)
                    </label>
                    <textarea
                      id="wiz-honors"
                      value={customHonorsInput}
                      onChange={(e) => setCustomHonorsInput(e.target.value)}
                      placeholder="Any other awards, certifications, or competitions..."
                    />
                    <div className="chip-list">
                      {HONOR_CHIPS.map((honor) => {
                        const active = draft.honorsAndAwards.some(
                          (h) => h.toLowerCase() === honor.toLowerCase(),
                        );
                        return (
                          <button
                            key={honor}
                            type="button"
                            className={`wizard-chip wizard-chip-sm ${active ? 'is-selected' : ''}`}
                            aria-pressed={active}
                            onClick={() =>
                              setDraft((p) => ({
                                ...p,
                                honorsAndAwards: toggleListItem(
                                  p.honorsAndAwards,
                                  honor,
                                ),
                              }))
                            }
                          >
                            {active && <Check size={12} aria-hidden="true" />}
                            <span>{honor}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="field">
                    <label htmlFor="wiz-service">
                      Community Service or Career Passion (optional)
                    </label>
                    <textarea
                      id="wiz-service"
                      value={draft.communityServiceSummary}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          communityServiceSummary: e.target.value,
                        }))
                      }
                      placeholder="e.g. Organized neighborhood food drives (80+ hrs) and tutor elementary math"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* STEP 4: ELIGIBILITY BOOSTERS */}
            {step === 4 && (
              <div>
                <p className="muted small" style={{ marginTop: 0 }}>
                  Optional—select anything that applies. These specialized
                  eligibility hooks unlock lower-competition scholarships most
                  students overlook.
                </p>

                <div style={{ marginBottom: '1rem' }}>
                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={draft.firstGeneration}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          firstGeneration: e.target.checked,
                        }))
                      }
                    />
                    <span>
                      First-Generation College Student{' '}
                      <span className="muted small">
                        (neither parent holds a 4-year Bachelor&apos;s degree)
                      </span>
                    </span>
                  </label>
                </div>

                <fieldset className="form-section">
                  <legend>Financial Need / FAFSA Plan</legend>
                  <div className="wizard-radio-grid">
                    {FINANCIAL_NEED_LEVELS.map((need) => {
                      const selected = draft.financialNeed === need;
                      return (
                        <label
                          key={need}
                          className={`wizard-radio-card ${selected ? 'is-selected' : ''}`}
                        >
                          <input
                            type="radio"
                            name="wizard-financial-need"
                            value={need}
                            checked={selected}
                            onChange={() =>
                              setDraft((p) => ({ ...p, financialNeed: need }))
                            }
                          />
                          <span>{need}</span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>

                <fieldset className="form-section" style={{ marginBottom: 0 }}>
                  <legend>Background &amp; Niche Eligibility Hooks (optional)</legend>
                  <div className="wizard-chip-grid">
                    {ELIGIBILITY_CHIPS.map((tag) => {
                      const active = draft.demographicsAndBackground.some(
                        (t) => t.toLowerCase() === tag.toLowerCase(),
                      );
                      return (
                        <button
                          key={tag}
                          type="button"
                          className={`wizard-chip ${active ? 'is-selected' : ''}`}
                          aria-pressed={active}
                          onClick={() =>
                            setDraft((p) => ({
                              ...p,
                              demographicsAndBackground: toggleListItem(
                                p.demographicsAndBackground,
                                tag,
                              ),
                            }))
                          }
                        >
                          {active && <Check size={14} aria-hidden="true" />}
                          <span>{tag}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="field" style={{ marginTop: '0.85rem' }}>
                    <label htmlFor="wiz-custom-boosters">
                      Other Heritage, Employer, Faith, or Club Affiliations (optional)
                    </label>
                    <input
                      id="wiz-custom-boosters"
                      type="text"
                      enterKeyHint="next"
                      placeholder="e.g. Hispanic/Latino, Rotary Club, Parent works at Costco, 4-H"
                      value={customBoostersInput}
                      onChange={(e) => setCustomBoostersInput(e.target.value)}
                    />
                  </div>
                </fieldset>
              </div>
            )}

            {/* STEP 5: ESSAY STORY HOOKS & PRIORITIES */}
            {step === 5 && (
              <div>
                <p className="muted small" style={{ marginTop: 0 }}>
                  Pick any essay topics or personal stories you already have (or
                  plan to write)—ScholarAgent boosts scholarships where you can
                  reuse them with minimal extra writing!
                </p>

                <fieldset className="form-section">
                  <legend>Reusable Essay &amp; Story Themes (tap any that fit)</legend>
                  <div className="wizard-chip-grid">
                    {ESSAY_HOOK_CHIPS.map((hook) => {
                      const active = draft.existingEssayThemes.some(
                        (e) => e.toLowerCase() === hook.toLowerCase(),
                      );
                      return (
                        <button
                          key={hook}
                          type="button"
                          className={`wizard-chip ${active ? 'is-selected' : ''}`}
                          aria-pressed={active}
                          onClick={() =>
                            setDraft((p) => ({
                              ...p,
                              existingEssayThemes: toggleListItem(
                                p.existingEssayThemes,
                                hook,
                              ),
                            }))
                          }
                        >
                          {active && <Check size={14} aria-hidden="true" />}
                          <span>{hook}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="field" style={{ marginTop: '0.85rem' }}>
                    <label htmlFor="wiz-custom-essays">
                      Your Specific Essay Topics (optional, one per line)
                    </label>
                    <textarea
                      id="wiz-custom-essays"
                      value={customEssaysInput}
                      onChange={(e) => setCustomEssaysInput(e.target.value)}
                      placeholder="e.g. Starting a free coding workshop at my public library"
                    />
                  </div>
                </fieldset>

                <fieldset className="form-section" style={{ marginBottom: 0 }}>
                  <legend>How Should ScholarAgent Rank Your Matches?</legend>
                  <div className="wizard-radio-grid">
                    {PRIORITY_PRESETS.map((preset) => {
                      const selected = activePresetId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          className={`wizard-radio-card ${selected ? 'is-selected' : ''}`}
                          aria-pressed={selected}
                          onClick={() =>
                            setDraft((p) => ({
                              ...p,
                              weights: { ...preset.weights },
                            }))
                          }
                          style={{ textAlign: 'left', cursor: 'pointer' }}
                        >
                          <div>
                            <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                              {preset.label}
                            </div>
                            <div className="muted small">
                              {preset.description}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '1rem',
                      marginTop: '0.75rem',
                    }}
                  >
                    <label className="checkbox-row">
                      <input
                        type="checkbox"
                        checked={draft.searchPreferences.excludeSweepstakes}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            searchPreferences: {
                              ...p.searchPreferences,
                              excludeSweepstakes: e.target.checked,
                            },
                          }))
                        }
                      />
                      <span>Exclude Sweepstakes / Lottery Drawings</span>
                    </label>
                    <label className="checkbox-row">
                      <input
                        type="checkbox"
                        checked={draft.searchPreferences.focusLocal}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            searchPreferences: {
                              ...p.searchPreferences,
                              focusLocal: e.target.checked,
                            },
                          }))
                        }
                      />
                      <span>Prioritize Local &amp; State Foundations</span>
                    </label>
                  </div>
                </fieldset>
              </div>
            )}
          </div>

          {saveError && (
            <div
              className="banner banner-error small"
              role="alert"
              style={{ marginTop: '0.85rem' }}
            >
              <span>{saveError}</span>
            </div>
          )}

          <div className="wizard-footer">
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              {step > 0 && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => goToStep(step - 1)}
                  disabled={saving}
                >
                  <ArrowLeft size={16} aria-hidden="true" />
                  Back
                </button>
              )}
              {step > 0 && step < WIZARD_STEPS.length - 1 && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => void handleSaveWizard(false)}
                  disabled={saving}
                >
                  <Save size={14} aria-hidden="true" />
                  {saving ? 'Saving...' : 'Save Progress'}
                </button>
              )}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              {step < WIZARD_STEPS.length - 1 ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => goToStep(step + 1)}
                  disabled={isParsing || saving}
                >
                  {step === 0 ? 'Next: Location & Class Year' : 'Next Step'}
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => void handleSaveWizard(false)}
                    disabled={saving}
                  >
                    <FileText size={16} aria-hidden="true" />
                    {saving ? 'Saving...' : 'Save & Review Full Form'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => void handleSaveWizard(true)}
                    disabled={saving}
                  >
                    <Search size={16} aria-hidden="true" />
                    {saving
                      ? 'Saving...'
                      : 'Finish Interview & Search Scholarships'}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
