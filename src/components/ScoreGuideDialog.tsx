import { HelpCircle } from 'lucide-react';
import {
  effortLevelToBadgeTone,
  effortScoreToLevel,
  levelToBadgeTone,
  normalizeWeights,
  scoreToLevel,
} from '../services/rankingEngine';
import type {
  RankingWeights,
  ScholarshipSubScores,
} from '../types/scholarship';
import { ModalDialog } from './ModalDialog';

export interface ScoreGuideTarget {
  title: string;
  compositeScore?: number;
  subScores: ScholarshipSubScores;
  reusableEssayHint?: string | null;
}

interface ScoreGuideDialogProps {
  open: boolean;
  onClose: () => void;
  target: ScoreGuideTarget | null;
  weights?: RankingWeights;
}

const CRITERIA_DOCS: Array<{
  key: keyof ScholarshipSubScores;
  label: string;
  invertEffort?: boolean;
  highMeaning: string;
  mediumMeaning: string;
  lowMeaning: string;
}> = [
  {
    key: 'eligibilityFit',
    label: 'Eligibility Fit',
    highMeaning:
      'Strong alignment with your GPA, location, major, background, and activities.',
    mediumMeaning:
      'Good general match, with one or two criteria to double-check on the official page.',
    lowMeaning:
      'Stretch or partial fit — verify all eligibility rules carefully before spending time applying.',
  },
  {
    key: 'winProbability',
    label: 'Win Odds',
    highMeaning:
      'Favorable odds — smaller local, state, county, major-specific, or niche applicant pool.',
    mediumMeaning:
      'Moderate competition — regional or mid-size association scholarship.',
    lowMeaning:
      'Very competitive — huge national pool or sweepstakes-style drawing with thousands of applicants.',
  },
  {
    key: 'awardAmount',
    label: 'Award Value',
    highMeaning:
      'Substantial dollar award (typically $2,500+ or multi-year renewable funding).',
    mediumMeaning:
      'Solid supplemental funding (often $1,000–$2,499 one-time award).',
    lowMeaning:
      'Smaller micro-scholarship (under $1,000) — still worthwhile if Application Effort is Low!',
  },
  {
    key: 'effortScore',
    label: 'Application Effort',
    invertEffort: true,
    lowMeaning:
      'Quick & easy (Best!) — short form, no essay, or directly reuses an essay you already wrote.',
    mediumMeaning:
      'Moderate work — typically 1 standard essay plus transcript and/or 1 recommendation letter.',
    highMeaning:
      'Heavy lift — multiple custom essays, video submission, portfolio, or several recommendations.',
  },
  {
    key: 'deadlineFit',
    label: 'Deadline Runway',
    highMeaning:
      'Plenty of time (3+ weeks away or rolling deadline) to prepare a strong application.',
    mediumMeaning:
      'Coming up soon (about 1–3 weeks left) — start gathering materials right away.',
    lowMeaning:
      'Very tight turnaround (under a week) or imminent deadline.',
  },
];

export function ScoreGuideDialog({
  open,
  onClose,
  target,
  weights,
}: ScoreGuideDialogProps) {
  const normalizedWeights = weights ? normalizeWeights(weights) : null;

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={
        target
          ? `Rating Breakdown: ${target.title}`
          : 'What Do High / Medium / Low Ratings Mean?'
      }
      subtitle="Every scholarship is rated High, Medium, or Low across 5 plain-English factors so you can spot the best opportunities fast."
      footer={
        <button type="button" className="btn btn-primary" onClick={onClose}>
          Got It
        </button>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div
          className="card"
          style={{ padding: '0.9rem', background: 'var(--surface-alt)' }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
            <strong className="small" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
              <HelpCircle size={15} color="var(--brand)" aria-hidden="true" />
              Quick Legend:
            </strong>
            <span className="chip chip-success">
              Green — Best (High Match / High Win Odds / Low Effort)
            </span>
            <span className="chip chip-brand">
              Blue — Medium (Solid fit / moderate effort or competition)
            </span>
            <span className="chip chip-warning">
              Amber — Heads Up (Low Match / Low Odds / High Effort)
            </span>
          </div>
          {target?.compositeScore !== undefined && (
            <p className="small" style={{ margin: '0.6rem 0 0' }}>
              <strong>Overall Match for {target.title}:</strong>{' '}
              <span
                className={`chip chip-${levelToBadgeTone(scoreToLevel(target.compositeScore))}`}
              >
                {scoreToLevel(target.compositeScore)} ({target.compositeScore}%)
              </span>{' '}
              — weighted combination of the 5 ratings below using your Student
              Profile sliders.
            </p>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
          {CRITERIA_DOCS.map((row) => {
            const rawScore = target ? target.subScores[row.key] : null;
            const level =
              rawScore !== null
                ? row.invertEffort
                  ? effortScoreToLevel(rawScore)
                  : scoreToLevel(rawScore)
                : null;
            const tone =
              level !== null
                ? row.invertEffort
                  ? effortLevelToBadgeTone(level)
                  : levelToBadgeTone(level)
                : null;
            const weightPct = normalizedWeights
              ? Math.round(normalizedWeights[row.key] * 100)
              : null;

            return (
              <div
                key={row.key}
                className="card"
                style={{ padding: '0.85rem 1rem' }}
              >
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '0.5rem',
                  }}
                >
                  <strong>
                    {row.label}
                    {weightPct !== null && (
                      <span className="muted small" style={{ fontWeight: 500 }}>
                        {' '}
                        (Your slider weight: {weightPct}%)
                      </span>
                    )}
                  </strong>
                  {level && tone && (
                    <span className={`chip chip-${tone}`}>
                      {row.label}: {level}
                    </span>
                  )}
                </div>

                {level ? (
                  <p className="small" style={{ margin: '0.4rem 0 0' }}>
                    {level === 'High'
                      ? row.highMeaning
                      : level === 'Medium'
                        ? row.mediumMeaning
                        : row.lowMeaning}
                  </p>
                ) : (
                  <ul
                    className="small muted"
                    style={{ margin: '0.4rem 0 0', paddingLeft: '1.2rem' }}
                  >
                    {row.invertEffort ? (
                      <>
                        <li>
                          <strong>Low (Green):</strong> {row.lowMeaning}
                        </li>
                        <li>
                          <strong>Medium (Blue):</strong> {row.mediumMeaning}
                        </li>
                        <li>
                          <strong>High (Amber):</strong> {row.highMeaning}
                        </li>
                      </>
                    ) : (
                      <>
                        <li>
                          <strong>High (Green):</strong> {row.highMeaning}
                        </li>
                        <li>
                          <strong>Medium (Blue):</strong> {row.mediumMeaning}
                        </li>
                        <li>
                          <strong>Low (Amber):</strong> {row.lowMeaning}
                        </li>
                      </>
                    )}
                  </ul>
                )}
              </div>
            );
          })}
        </div>

        {target?.reusableEssayHint && (
          <div className="banner banner-success small">
            <span>
              <strong>Why Application Effort Is Lower:</strong>{' '}
              {target.reusableEssayHint}
            </span>
          </div>
        )}
      </div>
    </ModalDialog>
  );
}
