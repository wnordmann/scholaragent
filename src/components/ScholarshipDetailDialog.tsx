import { useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  HelpCircle,
  Link2,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  buildCatalogSlug,
  effortLevelToBadgeTone,
  effortScoreToLevel,
  getOfficialOrSearchUrl,
  getScholarshipPermalink,
  levelToBadgeTone,
  scoreToLevel,
} from '../services/rankingEngine';
import type {
  ApplicationStatus,
  ChecklistCategory,
  ChecklistItem,
  RankedScholarship,
  ScholarshipMatch,
} from '../types/scholarship';
import { ModalDialog } from './ModalDialog';

interface ScholarshipDetailDialogProps {
  scholarship: RankedScholarship | null;
  onClose: () => void;
  onExplainRating: (scholarship: RankedScholarship) => void;
  onCopyStaticLink: (scholarship: RankedScholarship) => void;
  onUpdateScholarship: (updated: ScholarshipMatch) => Promise<void>;
  onDeepRefreshChecklist: (scholarship: ScholarshipMatch) => Promise<void>;
  refreshingChecklist: boolean;
}

const CATEGORY_LABELS: Record<ChecklistCategory, string> = {
  eligibility: 'Eligibility',
  transcript: 'Transcript',
  financial: 'FAFSA / Financial',
  recommendation: 'Recommendation',
  essay: 'Essay',
  portal: 'Application Portal',
};

export function ScholarshipDetailDialog({
  scholarship,
  onClose,
  onExplainRating,
  onCopyStaticLink,
  onUpdateScholarship,
  onDeepRefreshChecklist,
  refreshingChecklist,
}: ScholarshipDetailDialogProps) {
  const [newStepTitle, setNewStepTitle] = useState('');
  const [newStepCategory, setNewStepCategory] =
    useState<ChecklistCategory>('portal');
  const [newStepDate, setNewStepDate] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  if (!scholarship) {
    return (
      <ModalDialog open={false} onClose={onClose} title="Scholarship Details">
        <div />
      </ModalDialog>
    );
  }

  const catalogId =
    scholarship.catalogId ||
    buildCatalogSlug(scholarship.title, scholarship.provider);
  const permalink = getScholarshipPermalink(catalogId);
  const outbound = getOfficialOrSearchUrl(scholarship);

  const matchLevel = scoreToLevel(scholarship.compositeScore);
  const eligibilityLevel = scoreToLevel(scholarship.subScores.eligibilityFit);
  const oddsLevel = scoreToLevel(scholarship.subScores.winProbability);
  const awardLevel = scoreToLevel(scholarship.subScores.awardAmount);
  const effortLevel = effortScoreToLevel(scholarship.subScores.effortScore);
  const runwayLevel = scoreToLevel(scholarship.subScores.deadlineFit);

  const toggleStep = (stepId: string) => {
    const nextChecklist: ChecklistItem[] = scholarship.checklist.map((step) =>
      step.id === stepId
        ? {
            ...step,
            completed: !step.completed,
            completedAt: !step.completed ? new Date().toISOString() : undefined,
          }
        : step,
    );
    const anyCompleted = nextChecklist.some((s) => s.completed);
    const nextStatus: ApplicationStatus =
      scholarship.status === 'saved' && anyCompleted
        ? 'in_progress'
        : scholarship.status;

    void onUpdateScholarship({
      ...scholarship,
      status: nextStatus,
      checklist: nextChecklist,
      updatedAt: new Date().toISOString(),
    });
  };

  const deleteStep = (stepId: string) => {
    void onUpdateScholarship({
      ...scholarship,
      checklist: scholarship.checklist.filter((s) => s.id !== stepId),
      updatedAt: new Date().toISOString(),
    });
  };

  const addCustomStep = (e: FormEvent) => {
    e.preventDefault();
    if (!newStepTitle.trim()) return;
    const item: ChecklistItem = {
      id: `step_${Date.now().toString(36)}`,
      category: newStepCategory,
      title: newStepTitle.trim(),
      ...(newStepDate ? { targetDate: newStepDate } : {}),
      completed: false,
    };
    void onUpdateScholarship({
      ...scholarship,
      checklist: [...scholarship.checklist, item],
      updatedAt: new Date().toISOString(),
    });
    setNewStepTitle('');
    setNewStepDate('');
  };

  return (
    <ModalDialog
      open={Boolean(scholarship)}
      onClose={onClose}
      title={scholarship.title}
      subtitle={`${scholarship.provider} · ${scholarship.awardDisplay} · Deadline: ${scholarship.deadline}`}
      footer={
        <>
          <a
            href={outbound.href}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-primary"
          >
            <ExternalLink size={16} aria-hidden="true" />
            {outbound.isDirect
              ? 'Open Official Scholarship Link'
              : 'Search Official Sponsor Page'}
          </a>
          <button type="button" className="btn" onClick={onClose}>
            Done
          </button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
            {(
              [
                ['Overall Match', matchLevel, levelToBadgeTone(matchLevel)],
                ['Eligibility', eligibilityLevel, levelToBadgeTone(eligibilityLevel)],
                ['Win Odds', oddsLevel, levelToBadgeTone(oddsLevel)],
                ['Award Value', awardLevel, levelToBadgeTone(awardLevel)],
                ['Application Effort', effortLevel, effortLevelToBadgeTone(effortLevel)],
                ['Runway', runwayLevel, levelToBadgeTone(runwayLevel)],
              ] as const
            ).map(([label, level, tone]) => (
              <button
                key={label}
                type="button"
                className={`rating-badge-btn chip chip-${tone}`}
                onClick={() => onExplainRating(scholarship)}
                title="Click to see what this rating means"
              >
                {label}: {level}
                <HelpCircle size={12} aria-hidden="true" />
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <label
              htmlFor="detail-status"
              className="small"
              style={{ fontWeight: 700 }}
            >
              Status:
            </label>
            <select
              id="detail-status"
              value={scholarship.status}
              onChange={(e) =>
                void onUpdateScholarship({
                  ...scholarship,
                  status: e.target.value as ApplicationStatus,
                  updatedAt: new Date().toISOString(),
                })
              }
              style={{ minHeight: '38px', width: 'auto' }}
            >
              <option value="saved">Saved / To Apply</option>
              <option value="in_progress">In Progress</option>
              <option value="submitted">Submitted</option>
              <option value="won">Won</option>
              <option value="declined">Declined</option>
              <option value="archived">Archived</option>
            </select>
          </div>
        </div>

        <div className="static-link-box">
          <div className="small" style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
              <strong style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                <ExternalLink size={14} aria-hidden="true" />
                Official Scholarship Link:
              </strong>
              <a
                href={outbound.href}
                target="_blank"
                rel="noopener noreferrer"
                style={{ wordBreak: 'break-all' }}
              >
                {outbound.isDirect
                  ? outbound.href
                  : `Search sponsor page for "${scholarship.title}"`}
              </a>
            </div>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.5rem',
              }}
            >
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem' }}>
                <strong style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                  <Link2 size={14} aria-hidden="true" />
                  Shareable Static URL:
                </strong>
                <a
                  href={permalink}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ wordBreak: 'break-all' }}
                >
                  {permalink}
                </a>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  onCopyStaticLink(scholarship);
                  setCopiedLink(true);
                  setTimeout(() => setCopiedLink(false), 2500);
                }}
              >
                {copiedLink ? (
                  <>
                    <Check size={13} aria-hidden="true" />
                    Copied!
                  </>
                ) : (
                  <>
                    <Copy size={13} aria-hidden="true" />
                    Copy Static Link
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        <p style={{ margin: 0 }}>{scholarship.matchSummary}</p>

        {scholarship.reusableEssayHint && (
          <div className="banner banner-success">
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Sparkles size={16} aria-hidden="true" />
              <span>
                <strong>Reusable Essay Tip:</strong>{' '}
                {scholarship.reusableEssayHint}
              </span>
            </span>
          </div>
        )}

        <div className="form-grid">
          {scholarship.matchedCriteria.length > 0 && (
            <div>
              <strong className="small">Why You Qualify</strong>
              <div className="chip-list">
                {scholarship.matchedCriteria.map((c) => (
                  <span key={c} className="chip chip-success">
                    {c}
                  </span>
                ))}
              </div>
            </div>
          )}
          {scholarship.verifyCriteria.length > 0 && (
            <div>
              <strong className="small">Verify Before Applying</strong>
              <div className="chip-list">
                {scholarship.verifyCriteria.map((c) => (
                  <span key={c} className="chip chip-warning">
                    {c}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        <div>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '0.5rem',
              marginBottom: '0.5rem',
            }}
          >
            <h2 style={{ margin: 0, fontSize: '1.05rem' }}>
              Application Checklist ({scholarship.checklistProgress.completed}/
              {scholarship.checklistProgress.total})
            </h2>
            <button
              type="button"
              className="btn btn-sm"
              disabled={refreshingChecklist}
              onClick={() => void onDeepRefreshChecklist(scholarship)}
            >
              <RefreshCw size={14} aria-hidden="true" />
              {refreshingChecklist
                ? 'Refreshing via Live Web...'
                : 'Deep-Refresh Checklist with AI'}
            </button>
          </div>

          <progress
            max={100}
            value={scholarship.checklistProgress.percent}
            aria-label="Overall checklist completion"
            style={{ marginBottom: '0.75rem' }}
          />

          <ul className="checklist-list">
            {scholarship.checklist.map((step) => (
              <li
                key={step.id}
                className={`checklist-item ${step.completed ? 'is-done' : ''}`}
              >
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '0.6rem',
                    cursor: 'pointer',
                    flex: 1,
                  }}
                >
                  <input
                    type="checkbox"
                    checked={step.completed}
                    onChange={() => toggleStep(step.id)}
                    style={{ width: '20px', height: '20px', marginTop: '2px' }}
                  />
                  <div>
                    <div className="checklist-title" style={{ fontWeight: 600 }}>
                      {step.title}
                    </div>
                    {step.description && (
                      <div className="small muted">{step.description}</div>
                    )}
                    <div className="chip-list">
                      <span className="chip">
                        {CATEGORY_LABELS[step.category] || step.category}
                      </span>
                      {step.targetDate && (
                        <span className="chip chip-brand">
                          Target: {step.targetDate}
                        </span>
                      )}
                    </div>
                  </div>
                </label>
                <button
                  type="button"
                  className="btn btn-sm"
                  aria-label={`Delete task ${step.title}`}
                  onClick={() => deleteStep(step.id)}
                >
                  <Trash2 size={14} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>

          <form
            onSubmit={addCustomStep}
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr auto auto auto',
              gap: '0.5rem',
              marginTop: '0.75rem',
            }}
          >
            <input
              type="text"
              aria-label="New checklist task"
              placeholder="Add custom step (e.g. Ask counselor for transcript)..."
              value={newStepTitle}
              onChange={(e) => setNewStepTitle(e.target.value)}
            />
            <select
              aria-label="Task category"
              value={newStepCategory}
              onChange={(e) =>
                setNewStepCategory(e.target.value as ChecklistCategory)
              }
              style={{ width: 'auto' }}
            >
              {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <input
              type="date"
              aria-label="Target date"
              value={newStepDate}
              onChange={(e) => setNewStepDate(e.target.value)}
              style={{ width: 'auto' }}
            />
            <button type="submit" className="btn btn-primary">
              <Plus size={16} aria-hidden="true" />
              Add
            </button>
          </form>
        </div>

        <div className="field">
          <label htmlFor="scholarship-notes">
            Application Notes &amp; Essay Draft Ideas
          </label>
          <textarea
            id="scholarship-notes"
            value={scholarship.notes}
            onChange={(e) =>
              void onUpdateScholarship({
                ...scholarship,
                notes: e.target.value,
                updatedAt: new Date().toISOString(),
              })
            }
            placeholder="Track recommender contacts, portal login reminders, or essay outlines..."
          />
        </div>

        {scholarship.groundingSources.length > 0 && (
          <div>
            <strong className="small">Verified Web Sources</strong>
            <div className="chip-list">
              {scholarship.groundingSources.map((src) => (
                <a
                  key={src.url}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="chip chip-brand"
                  style={{ textDecoration: 'none' }}
                >
                  {src.title.slice(0, 48)}
                  <ExternalLink size={12} aria-hidden="true" />
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    </ModalDialog>
  );
}
