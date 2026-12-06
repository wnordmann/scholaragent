import { useMemo, useState } from 'react';
import {
  Check,
  CheckSquare,
  ExternalLink,
  HelpCircle,
  Kanban,
  Link2,
  ListOrdered,
  Share2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  effortLevelToBadgeTone,
  effortScoreToLevel,
  getOfficialOrSearchUrl,
  levelToBadgeTone,
  scoreToLevel,
} from '../services/rankingEngine';
import type {
  ApplicationStatus,
  DashboardView,
  RankedScholarship,
} from '../types/scholarship';

interface ScholarshipRankingViewProps {
  scholarships: RankedScholarship[];
  viewMode: DashboardView;
  onChangeViewMode: (mode: DashboardView) => void;
  onSelectScholarship: (id: string) => void;
  onExplainRating: (scholarship: RankedScholarship | null) => void;
  onCopyStaticLink: (scholarship: RankedScholarship) => void;
  onOpenShareDialog: () => void;
  onChangeStatus: (id: string, status: ApplicationStatus) => void;
  onDeleteScholarship: (id: string) => void;
}

const STATUS_OPTIONS: Array<{ value: ApplicationStatus; label: string }> = [
  { value: 'saved', label: 'Saved / To Apply' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'won', label: 'Won' },
  { value: 'declined', label: 'Declined' },
  { value: 'archived', label: 'Archived' },
];

const BOARD_COLUMNS: Array<{ status: ApplicationStatus; label: string }> = [
  { status: 'saved', label: 'Saved / To Apply' },
  { status: 'in_progress', label: 'In Progress' },
  { status: 'submitted', label: 'Submitted' },
  { status: 'won', label: 'Won' },
];

type SortKey = 'match' | 'deadline' | 'award' | 'effort';

export function ScholarshipRankingView({
  scholarships,
  viewMode,
  onChangeViewMode,
  onSelectScholarship,
  onExplainRating,
  onCopyStaticLink,
  onOpenShareDialog,
  onChangeStatus,
  onDeleteScholarship,
}: ScholarshipRankingViewProps) {
  const [filterText, setFilterText] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('active');
  const [sortBy, setSortBy] = useState<SortKey>('match');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleRowCopy = (item: RankedScholarship) => {
    onCopyStaticLink(item);
    setCopiedId(item.id);
    setTimeout(() => {
      setCopiedId((prev) => (prev === item.id ? null : prev));
    }, 2500);
  };

  const filtered = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    const list = scholarships.filter((item) => {
      if (statusFilter === 'active' && item.status === 'archived') return false;
      if (
        statusFilter !== 'all' &&
        statusFilter !== 'active' &&
        item.status !== statusFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.provider.toLowerCase().includes(q) ||
        item.matchSummary.toLowerCase().includes(q)
      );
    });

    if (sortBy === 'match') return list;
    return [...list].sort((a, b) => {
      if (sortBy === 'award') {
        const av = a.awardAmountMax ?? a.awardAmountMin ?? 0;
        const bv = b.awardAmountMax ?? b.awardAmountMin ?? 0;
        return bv - av;
      }
      if (sortBy === 'effort') {
        return b.subScores.effortScore - a.subScores.effortScore;
      }
      const ad = a.daysUntilDeadline ?? 9999;
      const bd = b.daysUntilDeadline ?? 9999;
      return ad - bd;
    });
  }, [scholarships, filterText, statusFilter, sortBy]);

  return (
    <section className="card" aria-labelledby="rankings-heading">
      <div className="card-header">
        <div>
          <h2 id="rankings-heading" className="card-title">
            Ranked Scholarship Matches ({filtered.length})
          </h2>
          <p className="muted small" style={{ margin: '0.2rem 0 0' }}>
            Click any <strong>High / Medium / Low</strong> badge to see what it
            means, or click a scholarship to open its checklist &amp; static
            link.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={onOpenShareDialog}
          >
            <Share2 size={15} aria-hidden="true" />
            Share Results
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => onExplainRating(null)}
          >
            <HelpCircle size={15} aria-hidden="true" />
            Rating Guide
          </button>
          <button
            type="button"
            className={`btn btn-sm ${viewMode === 'table' ? 'btn-primary' : ''}`}
            onClick={() => onChangeViewMode('table')}
            aria-pressed={viewMode === 'table'}
          >
            <ListOrdered size={15} aria-hidden="true" />
            Ranked Table
          </button>
          <button
            type="button"
            className={`btn btn-sm ${viewMode === 'board' ? 'btn-primary' : ''}`}
            onClick={() => onChangeViewMode('board')}
            aria-pressed={viewMode === 'board'}
          >
            <Kanban size={15} aria-hidden="true" />
            Status Board
          </button>
        </div>
      </div>

      <div
        className="form-grid no-print"
        style={{ marginBottom: '1rem', alignItems: 'end' }}
      >
        <div className="field">
          <label htmlFor="filter-scholarships">Filter Scholarships</label>
          <input
            id="filter-scholarships"
            type="search"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter by title, sponsor, or keyword..."
          />
        </div>

        <div className="field">
          <label htmlFor="status-filter">Status Filter</label>
          <select
            id="status-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="active">Active (Hide Archived)</option>
            <option value="all">All Statuses</option>
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="sort-order">Sort By</label>
          <select
            id="sort-order"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
          >
            <option value="match">Best Overall Match</option>
            <option value="deadline">Soonest Deadline</option>
            <option value="award">Highest Award Amount</option>
            <option value="effort">Lowest Application Effort / Essay Reuse</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="banner banner-info">
          <span>
            No scholarships match your current view yet. Try{' '}
            <strong>Match Saved Database</strong> (0 AI searches) or run{' '}
            <strong>AI Web Search</strong> above!
          </span>
        </div>
      ) : viewMode === 'table' ? (
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="scholarship-table-caption"
          className="table-wrapper"
        >
          <table className="scholarship-table">
            <caption id="scholarship-table-caption" className="visually-hidden">
              Ranked scholarship matches and application progress
            </caption>
            <thead>
              <tr>
                <th scope="col">Scholarship &amp; Fit</th>
                <th scope="col">Ratings (Click to Explain)</th>
                <th scope="col">Award</th>
                <th scope="col">Deadline</th>
                <th scope="col">Checklist</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item, idx) => {
                const matchLevel = scoreToLevel(item.compositeScore);
                const oddsLevel = scoreToLevel(item.subScores.winProbability);
                const effortLevel = effortScoreToLevel(item.subScores.effortScore);
                const outbound = getOfficialOrSearchUrl(item);

                return (
                  <tr key={item.id}>
                    <th scope="row">
                      <div>
                        <span className="muted small">#{idx + 1} · </span>
                        <button
                          type="button"
                          onClick={() => onSelectScholarship(item.id)}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            padding: 0,
                            color: 'var(--brand)',
                            fontWeight: 700,
                            textAlign: 'left',
                            cursor: 'pointer',
                            textDecoration: 'underline',
                          }}
                        >
                          {item.title}
                        </button>
                      </div>
                      <div className="small muted">{item.provider}</div>
                      <p
                        className="small"
                        style={{
                          margin: '0.35rem 0 0',
                          fontWeight: 400,
                          maxWidth: '42ch',
                        }}
                      >
                        {item.matchSummary}
                      </p>
                      {item.reusableEssayHint && (
                        <div style={{ marginTop: '0.35rem' }}>
                          <span className="chip chip-success">
                            <Sparkles size={12} aria-hidden="true" />
                            Reusable Essay Match
                          </span>
                        </div>
                      )}
                    </th>
                    <td>
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'flex-start',
                          gap: '0.35rem',
                        }}
                      >
                        <button
                          type="button"
                          className={`rating-badge-btn chip chip-${levelToBadgeTone(matchLevel)}`}
                          onClick={() => onExplainRating(item)}
                          title="Click to see what these ratings mean"
                        >
                          Match: {matchLevel}
                          <HelpCircle size={12} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className={`rating-badge-btn chip chip-${levelToBadgeTone(oddsLevel)}`}
                          onClick={() => onExplainRating(item)}
                          title="Click to see what Win Odds means"
                        >
                          Win Odds: {oddsLevel}
                        </button>
                        <button
                          type="button"
                          className={`rating-badge-btn chip chip-${effortLevelToBadgeTone(effortLevel)}`}
                          onClick={() => onExplainRating(item)}
                          title="Click to see what Application Effort means"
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
                    <td>
                      <div>{item.deadline}</div>
                      {item.deadlineUrgency === 'due_soon' && (
                        <span className="chip chip-warning">
                          Due in {item.daysUntilDeadline}d
                        </span>
                      )}
                      {item.deadlineUrgency === 'expired' && (
                        <span className="chip chip-danger">Past Due</span>
                      )}
                    </td>
                    <td>
                      <div className="small" style={{ minWidth: '110px' }}>
                        {item.checklistProgress.completed}/
                        {item.checklistProgress.total} done
                      </div>
                      <progress
                        max={100}
                        value={item.checklistProgress.percent}
                        aria-label={`Checklist progress for ${item.title}`}
                        style={{ marginTop: '0.3rem', width: '110px' }}
                      />
                    </td>
                    <td>
                      <select
                        aria-label={`Application status for ${item.title}`}
                        value={item.status}
                        onChange={(e) =>
                          onChangeStatus(
                            item.id,
                            e.target.value as ApplicationStatus,
                          )
                        }
                        style={{ minHeight: '38px', minWidth: '140px' }}
                      >
                        {STATUS_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => onSelectScholarship(item.id)}
                        >
                          <CheckSquare size={14} aria-hidden="true" />
                          Checklist
                        </button>
                        <a
                          href={outbound.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-sm"
                          title={
                            outbound.isDirect
                              ? `Open official scholarship link: ${outbound.href}`
                              : 'Find official scholarship page'
                          }
                        >
                          <ExternalLink size={14} aria-hidden="true" />
                          {outbound.isDirect ? 'Official Link' : 'Find Site'}
                        </a>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => handleRowCopy(item)}
                          title="Copy unique shareable scholarship URL"
                        >
                          {copiedId === item.id ? (
                            <>
                              <Check size={14} aria-hidden="true" />
                              Copied!
                            </>
                          ) : (
                            <>
                              <Link2 size={14} aria-hidden="true" />
                              Share
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => onDeleteScholarship(item.id)}
                          aria-label={`Delete ${item.title}`}
                          title="Remove scholarship"
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="board-grid">
          {BOARD_COLUMNS.map((col) => {
            const colItems = filtered.filter((s) => s.status === col.status);
            return (
              <div key={col.status} className="board-column">
                <div className="board-column-header">
                  <span>{col.label}</span>
                  <span className="chip">{colItems.length}</span>
                </div>
                {colItems.length === 0 ? (
                  <p className="muted small" style={{ margin: '0.25rem 0' }}>
                    No items in this stage.
                  </p>
                ) : (
                  colItems.map((item) => {
                    const matchLevel = scoreToLevel(item.compositeScore);
                    const oddsLevel = scoreToLevel(item.subScores.winProbability);
                    return (
                      <article key={item.id} className="board-card">
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'flex-start',
                            gap: '0.5rem',
                          }}
                        >
                          <strong>{item.title}</strong>
                          <button
                            type="button"
                            className={`rating-badge-btn chip chip-${levelToBadgeTone(matchLevel)}`}
                            onClick={() => onExplainRating(item)}
                          >
                            {matchLevel}
                            <HelpCircle size={11} aria-hidden="true" />
                          </button>
                        </div>
                        <div className="small muted">
                          {item.awardDisplay} · Due {item.deadline} · Win Odds:{' '}
                          <strong>{oddsLevel}</strong>
                        </div>
                        <div className="small">
                          Checklist: {item.checklistProgress.completed}/
                          {item.checklistProgress.total}
                        </div>
                        <progress
                          max={100}
                          value={item.checklistProgress.percent}
                          aria-label={`Checklist progress for ${item.title}`}
                        />
                        <div
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            gap: '0.4rem',
                            marginTop: '0.35rem',
                          }}
                        >
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => onSelectScholarship(item.id)}
                          >
                            Checklist
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => handleRowCopy(item)}
                            title="Copy unique shareable scholarship URL"
                          >
                            {copiedId === item.id ? (
                              <>
                                <Check size={13} aria-hidden="true" />
                                Copied!
                              </>
                            ) : (
                              <>
                                <Link2 size={13} aria-hidden="true" />
                                Share
                              </>
                            )}
                          </button>
                          <select
                            aria-label={`Move ${item.title} to status`}
                            value={item.status}
                            onChange={(e) =>
                              onChangeStatus(
                                item.id,
                                e.target.value as ApplicationStatus,
                              )
                            }
                            style={{ minHeight: '36px' }}
                          >
                            {STATUS_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
