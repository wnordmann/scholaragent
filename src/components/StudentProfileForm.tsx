import { useEffect, useState, type FormEvent } from 'react';
import { Save, Sliders, Trash2, UserCheck } from 'lucide-react';
import { normalizeWeights } from '../services/rankingEngine';
import type { RankingWeights, StudentProfile } from '../types/scholarship';

interface StudentProfileFormProps {
  student: StudentProfile;
  canDeleteStudent: boolean;
  onSaveProfile: (updated: StudentProfile) => Promise<void>;
  onWeightsLiveChange: (weights: RankingWeights) => void;
  onDeleteStudent: (studentId: string) => Promise<void>;
}

function splitCsvList(value: string): string[] {
  return value
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function splitLinesList(value: string): string[] {
  return value
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function StudentProfileForm({
  student,
  canDeleteStudent,
  onSaveProfile,
  onWeightsLiveChange,
  onDeleteStudent,
}: StudentProfileFormProps) {
  const [draft, setDraft] = useState<StudentProfile>(student);
  const [majorsText, setMajorsText] = useState(student.intendedMajors.join(', '));
  const [collegesText, setCollegesText] = useState(
    student.targetColleges.join(', '),
  );
  const [backgroundText, setBackgroundText] = useState(
    student.demographicsAndBackground.join(', '),
  );
  const [activitiesText, setActivitiesText] = useState(
    student.activitiesAndLeadership.join('\n'),
  );
  const [honorsText, setHonorsText] = useState(
    student.honorsAndAwards.join('\n'),
  );
  const [essaysText, setEssaysText] = useState(
    student.existingEssayThemes.join('\n'),
  );
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(student);
    setMajorsText(student.intendedMajors.join(', '));
    setCollegesText(student.targetColleges.join(', '));
    setBackgroundText(student.demographicsAndBackground.join(', '));
    setActivitiesText(student.activitiesAndLeadership.join('\n'));
    setHonorsText(student.honorsAndAwards.join('\n'));
    setEssaysText(student.existingEssayThemes.join('\n'));
  }, [student]);

  const normalized = normalizeWeights(draft.weights);

  const handleWeightChange = (key: keyof RankingWeights, value: number) => {
    const nextWeights = { ...draft.weights, [key]: value };
    setDraft((prev) => ({ ...prev, weights: nextWeights }));
    onWeightsLiveChange(nextWeights);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = draft.displayName.trim();
    if (!trimmedName) {
      setNameError('Student name is required.');
      return;
    }
    setNameError(null);
    setSaving(true);
    setSaveMessage(null);
    try {
      const nextProfile: StudentProfile = {
        ...draft,
        displayName: trimmedName,
        intendedMajors: splitCsvList(majorsText),
        targetColleges: splitCsvList(collegesText),
        demographicsAndBackground: splitCsvList(backgroundText),
        activitiesAndLeadership: splitLinesList(activitiesText),
        honorsAndAwards: splitLinesList(honorsText),
        existingEssayThemes: splitLinesList(essaysText),
        updatedAt: new Date().toISOString(),
      };
      await onSaveProfile(nextProfile);
      setSaveMessage('Student profile & ranking weights saved to Cloud Firestore.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      className="card"
      onSubmit={(e) => void handleSubmit(e)}
      aria-labelledby="profile-form-heading"
    >
      <div className="card-header">
        <h2 id="profile-form-heading" className="card-title">
          <UserCheck size={20} color="var(--brand)" aria-hidden="true" />
          Student Profile &amp; Ranking Criteria
        </h2>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          {canDeleteStudent && (
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => void onDeleteStudent(student.id)}
            >
              <Trash2 size={15} aria-hidden="true" />
              Delete Student
            </button>
          )}
          <button
            type="submit"
            className="btn btn-primary btn-sm"
            disabled={saving}
          >
            <Save size={15} aria-hidden="true" />
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </div>
      </div>

      <fieldset className="form-section">
        <legend>Academic Profile</legend>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="student-name">
              Student Name / Nickname <span aria-hidden="true">*</span>
            </label>
            <input
              id="student-name"
              name="displayName"
              type="text"
              required
              pattern=".*\S.*"
              maxLength={120}
              aria-invalid={nameError ? 'true' : 'false'}
              value={draft.displayName}
              onChange={(e) => {
                setDraft((p) => ({ ...p, displayName: e.target.value }));
                if (nameError && e.target.value.trim()) setNameError(null);
              }}
            />
            {nameError && (
              <span role="alert" className="small" style={{ color: 'var(--danger)', fontWeight: 600 }}>
                {nameError}
              </span>
            )}
          </div>

          <div className="field">
            <label htmlFor="education-level">Current Level</label>
            <select
              id="education-level"
              name="educationLevel"
              value={draft.educationLevel}
              onChange={(e) =>
                setDraft((p) => ({ ...p, educationLevel: e.target.value }))
              }
            >
              <option value="High School Junior">High School Junior</option>
              <option value="High School Senior">High School Senior</option>
              <option value="College Freshman">College Freshman</option>
              <option value="College Sophomore / Junior">
                College Sophomore / Junior
              </option>
              <option value="Transfer Student">Transfer Student</option>
              <option value="Graduate Student">Graduate Student</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="grad-year">Graduation Year</label>
            <input
              id="grad-year"
              name="graduationYear"
              type="number"
              min={2020}
              max={2045}
              value={draft.graduationYear}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  graduationYear: Number(e.target.value) || 2027,
                }))
              }
            />
          </div>

          <div className="field">
            <label htmlFor="gpa-uw">Unweighted GPA (0.0 – 4.0)</label>
            <input
              id="gpa-uw"
              name="gpaUnweighted"
              type="number"
              step="0.01"
              min={0}
              max={5}
              placeholder="e.g. 3.85"
              value={draft.gpaUnweighted ?? ''}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  gpaUnweighted:
                    e.target.value === '' ? null : Number(e.target.value),
                }))
              }
            />
          </div>

          <div className="field">
            <label htmlFor="gpa-w">Weighted GPA (optional)</label>
            <input
              id="gpa-w"
              name="gpaWeighted"
              type="number"
              step="0.01"
              min={0}
              max={6}
              placeholder="e.g. 4.35"
              value={draft.gpaWeighted ?? ''}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  gpaWeighted:
                    e.target.value === '' ? null : Number(e.target.value),
                }))
              }
            />
          </div>

          <div className="field">
            <label htmlFor="test-scores">SAT / ACT / AP Summary</label>
            <input
              id="test-scores"
              name="testScores"
              type="text"
              placeholder="e.g. SAT 1420, ACT 32, 6 APs"
              value={draft.testScores}
              onChange={(e) =>
                setDraft((p) => ({ ...p, testScores: e.target.value }))
              }
            />
          </div>

          <div className="field">
            <label htmlFor="intended-majors">Intended Majors (comma-separated)</label>
            <input
              id="intended-majors"
              name="intendedMajors"
              type="text"
              placeholder="e.g. Computer Science, Biomedical Engineering"
              value={majorsText}
              onChange={(e) => setMajorsText(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="target-colleges">Target Colleges (comma-separated)</label>
            <input
              id="target-colleges"
              name="targetColleges"
              type="text"
              placeholder="e.g. UT Austin, Georgia Tech, Purdue"
              value={collegesText}
              onChange={(e) => setCollegesText(e.target.value)}
            />
          </div>
        </div>
      </fieldset>

      <fieldset className="form-section">
        <legend>Location, Eligibility &amp; Financial Profile</legend>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="student-state">State / Region</label>
            <input
              id="student-state"
              name="state"
              type="text"
              placeholder="e.g. Texas"
              value={draft.state}
              onChange={(e) =>
                setDraft((p) => ({ ...p, state: e.target.value }))
              }
            />
          </div>

          <div className="field">
            <label htmlFor="student-city">City or County (for local awards)</label>
            <input
              id="student-city"
              name="cityOrCounty"
              type="text"
              placeholder="e.g. Travis County / Austin"
              value={draft.cityOrCounty}
              onChange={(e) =>
                setDraft((p) => ({ ...p, cityOrCounty: e.target.value }))
              }
            />
          </div>

          <div className="field">
            <label htmlFor="citizenship">Citizenship / Residency</label>
            <input
              id="citizenship"
              name="citizenshipStatus"
              type="text"
              value={draft.citizenshipStatus}
              onChange={(e) =>
                setDraft((p) => ({ ...p, citizenshipStatus: e.target.value }))
              }
            />
          </div>

          <div className="field">
            <label htmlFor="financial-need">Financial Need / FAFSA</label>
            <select
              id="financial-need"
              name="financialNeed"
              value={draft.financialNeed}
              onChange={(e) =>
                setDraft((p) => ({ ...p, financialNeed: e.target.value }))
              }
            >
              <option value="High Financial Need / Pell Eligible">
                High Financial Need / Pell Eligible
              </option>
              <option value="Moderate / FAFSA Eligible">
                Moderate / FAFSA Eligible
              </option>
              <option value="Merit-Focused (No Need Requirement)">
                Merit-Focused (No Need Requirement)
              </option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="background-tags">
              Background &amp; Niche Eligibility Tags (comma-separated)
            </label>
            <input
              id="background-tags"
              name="demographicsAndBackground"
              type="text"
              placeholder="e.g. Women in STEM, Military Family, Rural, Bilingual"
              value={backgroundText}
              onChange={(e) => setBackgroundText(e.target.value)}
            />
          </div>

          <div className="field" style={{ justifyContent: 'flex-end' }}>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={draft.firstGeneration}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, firstGeneration: e.target.checked }))
                }
              />
              <span>First-Generation College Student</span>
            </label>
          </div>
        </div>
      </fieldset>

      <fieldset className="form-section">
        <legend>Activities, Honors &amp; Reusable College App Essays</legend>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="activities">
              Extracurriculars &amp; Leadership (one per line)
            </label>
            <textarea
              id="activities"
              value={activitiesText}
              onChange={(e) => setActivitiesText(e.target.value)}
              placeholder="Robotics Team Captain&#10;Varsity Cross Country&#10;Hospital Volunteer (150 hrs)"
            />
          </div>

          <div className="field">
            <label htmlFor="honors">Honors &amp; Awards (one per line)</label>
            <textarea
              id="honors"
              value={honorsText}
              onChange={(e) => setHonorsText(e.target.value)}
              placeholder="National Honor Society&#10;AP Scholar with Distinction"
            />
          </div>

          <div className="field">
            <label htmlFor="essay-themes">
              Existing Essay Themes (one per line — boosts low-effort match score!)
            </label>
            <textarea
              id="essay-themes"
              value={essaysText}
              onChange={(e) => setEssaysText(e.target.value)}
              placeholder="Common App essay on mentoring middle-school girls in coding&#10;Community essay on organizing neighborhood food pantry"
            />
          </div>

          <div className="field">
            <label htmlFor="service-summary">
              Community Service &amp; Career Interests
            </label>
            <textarea
              id="service-summary"
              value={draft.communityServiceSummary}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  communityServiceSummary: e.target.value,
                }))
              }
              placeholder="Briefly describe volunteer impact or career goals..."
            />
          </div>
        </div>
      </fieldset>

      <fieldset className="form-section">
        <legend>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
            <Sliders size={16} aria-hidden="true" />
            Scholarship Ranking Weights (Re-Ranks Instantly)
          </span>
        </legend>

        <div className="weights-grid">
          {(
            [
              ['eligibilityFit', 'Eligibility Fit', 'How closely you meet criteria'],
              ['awardAmount', 'Award Value', 'Dollar size & renewability'],
              ['winProbability', 'Win Probability', 'Local / niche vs. huge pools'],
              ['effortScore', 'Low Effort / Reusable Essays', 'Fewer essays or essay reuse'],
              ['deadlineFit', 'Deadline Runway', 'Time available to prepare'],
            ] as const
          ).map(([key, label, hint]) => (
            <div key={key} className="weight-item">
              <div className="weight-header">
                <label htmlFor={`weight-${key}`} style={{ fontWeight: 700 }}>
                  {label}
                </label>
                <span className="chip chip-brand">
                  {Math.round(normalized[key] * 100)}%
                </span>
              </div>
              <input
                id={`weight-${key}`}
                type="range"
                min={0}
                max={100}
                step={5}
                value={draft.weights[key]}
                onChange={(e) => handleWeightChange(key, Number(e.target.value))}
              />
              <span className="field-hint">{hint}</span>
            </div>
          ))}
        </div>

        <div className="form-grid" style={{ marginTop: '1rem' }}>
          <div className="field">
            <label htmlFor="min-award">Minimum Award Amount ($)</label>
            <input
              id="min-award"
              type="number"
              min={0}
              step={250}
              value={draft.searchPreferences.minAward}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  searchPreferences: {
                    ...p.searchPreferences,
                    minAward: Number(e.target.value) || 0,
                  },
                }))
              }
            />
          </div>

          <div className="field">
            <label htmlFor="max-results">Target Results Per Search</label>
            <input
              id="max-results"
              type="number"
              min={4}
              max={16}
              value={draft.searchPreferences.maxResultsPerRun}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  searchPreferences: {
                    ...p.searchPreferences,
                    maxResultsPerRun: Number(e.target.value) || 8,
                  },
                }))
              }
            />
          </div>

          <div className="field" style={{ justifyContent: 'flex-end' }}>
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
          </div>

          <div className="field" style={{ justifyContent: 'flex-end' }}>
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
        </div>
      </fieldset>

      {saveMessage && (
        <div className="banner banner-success" role="status">
          <span>{saveMessage}</span>
        </div>
      )}
    </form>
  );
}
