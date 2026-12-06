import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckSquare,
  Copy,
  ExternalLink,
  GraduationCap,
  HelpCircle,
  Link2,
} from 'lucide-react';
import { fetchSharedStudentList } from '../services/catalogService';
import {
  effortLevelToBadgeTone,
  effortScoreToLevel,
  getOfficialOrSearchUrl,
  getScholarshipPermalink,
  levelToBadgeTone,
  scoreToLevel,
} from '../services/rankingEngine';
import type {
  SharedScholarshipList,
  SharedScholarshipListItem,
} from '../types/scholarship';
import { ModalDialog } from './ModalDialog';
import { ScoreGuideDialog, type ScoreGuideTarget } from './ScoreGuideDialog';

interface SharedListViewProps {
  shareId: string;
  onGoHome: () => void;
}

const STATUS_LABELS: Record<string, string> = {
  saved: 'Saved',
  in_progress: 'In Progress',
  submitted: 'Submitted',
  won: 'Won',
  declined: 'Declined',
  archived: 'Archived',
};

export function SharedListView({ shareId, onGoHome }: SharedListViewProps) {
  const [list, setList] = useState<SharedScholarshipList | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [guideTarget, setGuideTarget] = useState<ScoreGuideTarget | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [checklistItem, setChecklistItem] =
    useState<SharedScholarshipListItem | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchSharedStudentList(shareId)
      .then((found) => {
        if (!active) return;
        setList(found);
        if (!found) {
          setError('Shared scholarship list not found or has been removed.');
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : 'Could not load shared list.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [shareId]);

  const openGuide = (item: SharedScholarshipListItem | null) => {
    setGuideTarget(
      item
        ? {
            title: item.title,
            compositeScore: item.compositeScore,
            subScores: {
              eligibilityFit: item.subScores?.eligibilityFit ?? 50,
              awardAmount: item.subScores?.awardAmount ?? 50,
              winProbability: item.subScores?.winProbability ?? 50,
              effortScore: item.subScores?.effortScore ?? 50,
              deadlineFit: item.subScores?.deadlineFit ?? 50,
            },
          }
        : null,
    );
    setGuideOpen(true);
  };

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="header-inner">
          <div className="brand-lockup">
            <div className="brand-icon" aria-hidden="true">
              <GraduationCap size={22} />
            </div>
            <div>
              <p className="brand-title">ScholarAgent</p>
              <p className="brand-subtitle">Shared Read-Only Scholarship Plan</p>
            </div>
          </div>

          <div className="header-controls">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => openGuide(null)}
            >
              <HelpCircle size={15} aria-hidden="true" />
              Rating Guide
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(window.location.href);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2500);
                } catch {
                  // ignore
                }
              }}
            >
              <Copy size={15} aria-hidden="true" />
              {copied ? 'Copied URL!' : 'Copy Share URL'}
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={onGoHome}
            >
              <ArrowLeft size={15} aria-hidden="true" />
              Open ScholarAgent
            </button>
          </div>
        </div>
      </header>

      <main className="main-container">
        {loading && (
          <div className="card">
            <p style={{ margin: 0 }}>Loading shared scholarship list...</p>
          </div>
        )}

        {!loading && error && (
          <div className="banner banner-error" role="alert">
            <span>{error}</span>
          </div>
        )}

        {!loading && list && (
          <section className="card">
            <div className="card-header">
              <div>
                <h1 style={{ margin: 0, fontSize: '1.45rem' }}>
                  {list.studentName} — College Scholarship Plan
                </h1>
                <p className="muted small" style={{ margin: '0.25rem 0 0' }}>
                  {list.educationLevel || 'Student'} (Class of {list.graduationYear || ''}) ·{' '}
                  {(list.items ?? []).length} scholarships · Updated{' '}
                  {list.updatedAt ? new Date(list.updatedAt).toLocaleDateString() : 'recently'}
                </p>
              </div>
            </div>

            <div
              tabIndex={0}
              role="region"
              aria-labelledby="shared-list-caption"
              className="table-wrapper"
            >
              <table className="scholarship-table">
                <caption id="shared-list-caption" className="visually-hidden">
                  Shared ranked scholarship list
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Scholarship</th>
                    <th scope="col">Ratings (Click to Explain)</th>
                    <th scope="col">Award</th>
                    <th scope="col">Deadline</th>
                    <th scope="col">Checklist</th>
                    <th scope="col">Status</th>
                    <th scope="col">Static Links</th>
                  </tr>
                </thead>
                <tbody>
                  {(list.items ?? []).map((item, idx) => {
                    const matchLevel = scoreToLevel(item.compositeScore ?? 50);
                    const oddsLevel = scoreToLevel(item.subScores?.winProbability ?? 50);
                    const effortLevel = effortScoreToLevel(item.subScores?.effortScore ?? 50);
                    const outbound = getOfficialOrSearchUrl(item);
                    const permalink = getScholarshipPermalink(
                      item.catalogId || `scholarship-${idx + 1}`,
                    );
                    return (
                      <tr key={`${item.catalogId}-${idx}`}>
                        <th scope="row">
                          <div>
                            <span className="muted small">#{idx + 1} · </span>
                            <strong>{item.title}</strong>
                          </div>
                          <div className="small muted">{item.provider}</div>
                          <p className="small" style={{ margin: '0.3rem 0 0', fontWeight: 400 }}>
                            {item.matchSummary}
                          </p>
                        </th>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '0.35rem' }}>
                            <button
                              type="button"
                              className={`rating-badge-btn chip chip-${levelToBadgeTone(matchLevel)}`}
                              onClick={() => openGuide(item)}
                            >
                              Match: {matchLevel}
                              <HelpCircle size={12} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              className={`rating-badge-btn chip chip-${levelToBadgeTone(oddsLevel)}`}
                              onClick={() => openGuide(item)}
                            >
                              Win Odds: {oddsLevel}
                            </button>
                            <button
                              type="button"
                              className={`rating-badge-btn chip chip-${effortLevelToBadgeTone(effortLevel)}`}
                              onClick={() => openGuide(item)}
                            >
                              Effort: {effortLevel}
                            </button>
                          </div>
                        </td>
                        <td>
                          <strong>{item.awardDisplay}</strong>
                          {item.isRenewable && (
                            <div className="small" style={{ marginTop: '0.2rem' }}>
                              <span className="chip chip-brand">Renewable</span>
                            </div>
                          )}
                        </td>
                        <td>{item.deadline}</td>
                        <td>
                          <div>
                            {item.checklistCompleted}/{item.checklistTotal} done
                          </div>
                          {item.checklist && item.checklist.length > 0 && (
                            <button
                              type="button"
                              className="btn btn-sm"
                              style={{ marginTop: '0.3rem' }}
                              onClick={() => setChecklistItem(item)}
                            >
                              <CheckSquare size={13} aria-hidden="true" />
                              View Checklist
                            </button>
                          )}
                        </td>
                        <td>
                          <span className="chip">
                            {STATUS_LABELS[item.status] || item.status}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                            <a
                              href={outbound.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn btn-primary btn-sm"
                            >
                              <ExternalLink size={13} aria-hidden="true" />
                              {outbound.isDirect ? 'Official Link' : 'Find Site'}
                            </a>
                            <a href={permalink} className="btn btn-sm">
                              <Link2 size={13} aria-hidden="true" />
                              Details
                            </a>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>

      <ScoreGuideDialog
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        target={guideTarget}
        weights={list?.weights}
      />

      <ModalDialog
        open={Boolean(checklistItem)}
        onClose={() => setChecklistItem(null)}
        title={checklistItem?.title ?? 'Checklist'}
        subtitle={
          checklistItem
            ? `${checklistItem.provider} · ${checklistItem.awardDisplay} · Deadline: ${checklistItem.deadline}`
            : undefined
        }
        footer={
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setChecklistItem(null)}
          >
            Close
          </button>
        }
      >
        {checklistItem && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <p style={{ margin: 0 }}>{checklistItem.matchSummary}</p>
            {checklistItem.verifyCriteria &&
              checklistItem.verifyCriteria.length > 0 && (
                <div>
                  <strong className="small">Verify Before Applying</strong>
                  <div className="chip-list">
                    {checklistItem.verifyCriteria.map((c) => (
                      <span key={c} className="chip chip-warning">
                        {c}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            <div>
              <strong className="small">
                Application Checklist ({checklistItem.checklistCompleted}/
                {checklistItem.checklistTotal} done)
              </strong>
              <ul className="checklist-list" style={{ marginTop: '0.45rem' }}>
                {(checklistItem.checklist ?? []).map((step) => (
                  <li
                    key={step.id}
                    className={`checklist-item ${step.completed ? 'is-done' : ''}`}
                  >
                    <div>
                      <div className="checklist-title" style={{ fontWeight: 600 }}>
                        {step.completed ? '✓ ' : '☐ '}
                        {step.title}
                      </div>
                      {step.description && (
                        <div className="small muted">{step.description}</div>
                      )}
                    </div>
                    {step.targetDate && (
                      <span className="chip chip-brand">
                        Target: {step.targetDate}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
            {checklistItem.notes && (
              <div>
                <strong className="small">Notes</strong>
                <p className="small muted" style={{ margin: '0.25rem 0 0' }}>
                  {checklistItem.notes}
                </p>
              </div>
            )}
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
