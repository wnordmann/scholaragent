import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookmarkPlus,
  Copy,
  ExternalLink,
  GraduationCap,
  HelpCircle,
  Link2,
} from 'lucide-react';
import { fetchCatalogScholarshipById } from '../services/catalogService';
import {
  effortLevelToBadgeTone,
  effortScoreToLevel,
  getOfficialOrSearchUrl,
  getScholarshipPermalink,
  levelToBadgeTone,
  scoreToLevel,
} from '../services/rankingEngine';
import type { CatalogScholarship } from '../types/scholarship';
import { ScoreGuideDialog, type ScoreGuideTarget } from './ScoreGuideDialog';

interface SharedScholarshipViewProps {
  catalogId: string;
  isSignedIn: boolean;
  onSaveToTracker: (catalogItem: CatalogScholarship) => Promise<void>;
  onGoHome: () => void;
}

export function SharedScholarshipView({
  catalogId,
  isSignedIn,
  onSaveToTracker,
  onGoHome,
}: SharedScholarshipViewProps) {
  const [item, setItem] = useState<CatalogScholarship | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [guideTarget, setGuideTarget] = useState<ScoreGuideTarget | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetchCatalogScholarshipById(catalogId)
      .then((found) => {
        if (!active) return;
        setItem(found);
        if (!found) {
          setError('Scholarship not found in the shared catalog.');
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : 'Could not load scholarship.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [catalogId]);

  const permalink = getScholarshipPermalink(catalogId);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(permalink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  const openGuide = (cat: CatalogScholarship) => {
    setGuideTarget({
      title: cat.title,
      subScores: {
        eligibilityFit: 75,
        awardAmount: cat.baseScores?.awardAmount ?? 50,
        winProbability: cat.baseScores?.winProbability ?? 50,
        effortScore: cat.baseScores?.effortScore ?? 50,
        deadlineFit: cat.baseScores?.deadlineFit ?? 50,
      },
    });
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
              <p className="brand-subtitle">Static Shareable Scholarship Page</p>
            </div>
          </div>

          <div className="header-controls">
            <button type="button" className="btn btn-sm" onClick={onGoHome}>
              <ArrowLeft size={15} aria-hidden="true" />
              {isSignedIn ? 'Back to My Dashboard' : 'Open ScholarAgent'}
            </button>
          </div>
        </div>
      </header>

      <main className="main-container" style={{ maxWidth: '900px' }}>
        {loading && (
          <div className="card">
            <p style={{ margin: 0 }}>Loading scholarship details...</p>
          </div>
        )}

        {!loading && error && (
          <div className="banner banner-error" role="alert">
            <span>{error}</span>
            <button type="button" className="btn btn-sm" onClick={onGoHome}>
              Return to ScholarAgent
            </button>
          </div>
        )}

        {!loading && item && (() => {
          const outbound = getOfficialOrSearchUrl(item);
          const oddsLevel = scoreToLevel(item.baseScores?.winProbability ?? 50);
          const awardLevel = scoreToLevel(item.baseScores?.awardAmount ?? 50);
          const effortLevel = effortScoreToLevel(item.baseScores?.effortScore ?? 50);
          const runwayLevel = scoreToLevel(item.baseScores?.deadlineFit ?? 50);
          const verifyCriteria = item.verifyCriteria ?? [];
          const defaultChecklist = item.defaultChecklist ?? [];

          return (
            <article className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
              <div className="card-header" style={{ marginBottom: 0 }}>
                <div>
                  <h1 style={{ margin: 0, fontSize: '1.5rem' }}>{item.title}</h1>
                  <p className="muted" style={{ margin: '0.25rem 0 0' }}>
                    {item.provider} · <strong>{item.awardDisplay}</strong>
                    {item.isRenewable ? ' (Renewable)' : ''} · Deadline:{' '}
                    <strong>{item.deadline}</strong>
                  </p>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <a
                    href={outbound.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-primary"
                  >
                    <ExternalLink size={16} aria-hidden="true" />
                    {outbound.isDirect ? 'Official Application Link' : 'Find Official Page'}
                  </a>
                  <button
                    type="button"
                    className="btn btn-accent"
                    disabled={saving}
                    onClick={async () => {
                      setSaving(true);
                      try {
                        await onSaveToTracker(item);
                        setSavedNotice(
                          'Saved to your student tracker! Click "Back to My Dashboard" to manage your checklist.',
                        );
                      } finally {
                        setSaving(false);
                      }
                    }}
                  >
                    <BookmarkPlus size={16} aria-hidden="true" />
                    {saving
                      ? 'Saving...'
                      : isSignedIn
                        ? 'Save to My Tracker'
                        : 'Sign in & Track This'}
                  </button>
                </div>
              </div>

              {savedNotice && (
                <div className="banner banner-success" role="status">
                  <span>{savedNotice}</span>
                </div>
              )}

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                {(
                  [
                    ['Win Odds', oddsLevel, levelToBadgeTone(oddsLevel)],
                    ['Award Value', awardLevel, levelToBadgeTone(awardLevel)],
                    ['Application Effort', effortLevel, effortLevelToBadgeTone(effortLevel)],
                    ['Deadline Runway', runwayLevel, levelToBadgeTone(runwayLevel)],
                  ] as const
                ).map(([label, level, tone]) => (
                  <button
                    key={label}
                    type="button"
                    className={`rating-badge-btn chip chip-${tone}`}
                    onClick={() => openGuide(item)}
                  >
                    {label}: {level}
                    <HelpCircle size={12} aria-hidden="true" />
                  </button>
                ))}
              </div>

              <div className="static-link-box small">
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem' }}>
                    <strong style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                      <Link2 size={14} aria-hidden="true" />
                      Static Shareable URL:
                    </strong>
                    <code style={{ wordBreak: 'break-all' }}>{permalink}</code>
                  </div>
                  <button type="button" className="btn btn-sm" onClick={() => void handleCopy()}>
                    <Copy size={13} aria-hidden="true" />
                    {copied ? 'Copied!' : 'Copy Link'}
                  </button>
                </div>
              </div>

              {item.summary && <p style={{ margin: 0 }}>{item.summary}</p>}

              {verifyCriteria.length > 0 && (
                <div>
                  <strong className="small">Key Eligibility Details to Verify</strong>
                  <div className="chip-list">
                    {verifyCriteria.map((c) => (
                      <span key={c} className="chip chip-warning">
                        {c}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {defaultChecklist.length > 0 && (
                <div>
                  <h2 style={{ fontSize: '1.05rem', margin: '0 0 0.5rem' }}>
                    Recommended Application Checklist
                  </h2>
                  <ul className="checklist-list">
                    {defaultChecklist.map((step) => (
                      <li key={step.id} className="checklist-item">
                        <div>
                          <div style={{ fontWeight: 600 }}>{step.title}</div>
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
              )}
            </article>
          );
        })()}
      </main>

      <ScoreGuideDialog
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        target={guideTarget}
      />
    </div>
  );
}
