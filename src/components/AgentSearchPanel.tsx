import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Database,
  ExternalLink,
  Globe,
  MessageSquareText,
  PlusCircle,
  Search,
  Sparkles,
  Upload,
} from 'lucide-react';
import { FIREBASE_PROJECT_ID } from '../lib/firebase';
import type { GroundingSource } from '../types/scholarship';
import { safeSetHTML } from '../utils/sanitize';

interface AgentSearchPanelProps {
  studentName: string;
  catalogCount: number;
  isSearching: boolean;
  progressText: string;
  progressPercent: number;
  lastQueries: string[];
  lastSources: GroundingSource[];
  lastSearchEntryPointHtml: string | null;
  searchWarning?: string | null;
  searchError: string | null;
  onMatchDatabase: () => Promise<void>;
  onRunDiscovery: (customFocus?: string) => Promise<void>;
  onResearchSingle: (urlOrName: string) => Promise<void>;
  onOpenSetupGuide: () => void;
  onOpenUploadProfile?: () => void;
  onStartInterview?: () => void;
}

export function AgentSearchPanel({
  studentName,
  catalogCount,
  isSearching,
  progressText,
  progressPercent,
  lastQueries,
  lastSources,
  lastSearchEntryPointHtml,
  searchWarning,
  searchError,
  onMatchDatabase,
  onRunDiscovery,
  onResearchSingle,
  onOpenSetupGuide,
  onOpenUploadProfile,
  onStartInterview,
}: AgentSearchPanelProps) {
  const [customFocus, setCustomFocus] = useState('');
  const [singleQuery, setSingleQuery] = useState('');
  const entryPointRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = entryPointRef.current;
    if (!el) return;
    if (!lastSearchEntryPointHtml) {
      el.replaceChildren();
      return;
    }
    void safeSetHTML(el, lastSearchEntryPointHtml);
  }, [lastSearchEntryPointHtml]);

  const handleDiscoverySubmit = (e: FormEvent) => {
    e.preventDefault();
    void onRunDiscovery(customFocus.trim() || undefined);
  };

  const handleSingleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!singleQuery.trim()) return;
    void onResearchSingle(singleQuery.trim()).then(() => setSingleQuery(''));
  };

  return (
    <section className="card" aria-labelledby="agent-search-heading">
      <div className="card-header">
        <div>
          <h2 id="agent-search-heading" className="card-title">
            <Sparkles size={20} color="var(--brand)" aria-hidden="true" />
            Scholarship Discovery &amp; Shared Database
          </h2>
          <p className="muted small" style={{ margin: '0.25rem 0 0' }}>
            Match instantly against saved scholarships for{' '}
            <strong>{studentName}</strong> (uses 0 AI searches), or run a live
            AI search that saves new finds into the shared database for future
            reuse.
          </p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
          <span className="chip chip-brand">
            <Database size={13} aria-hidden="true" />
            {catalogCount} saved in database
          </span>
          {onStartInterview && (
            <button
              type="button"
              className="btn btn-sm"
              disabled={isSearching}
              onClick={onStartInterview}
            >
              <MessageSquareText size={15} aria-hidden="true" />
              2-Min Interview
            </button>
          )}
          {onOpenUploadProfile && (
            <button
              type="button"
              className="btn btn-sm"
              disabled={isSearching}
              onClick={onOpenUploadProfile}
            >
              <Upload size={15} aria-hidden="true" />
              Upload App / Edit Profile
            </button>
          )}
          <button
            type="button"
            className="btn btn-accent btn-sm"
            disabled={isSearching}
            onClick={() => void onMatchDatabase()}
          >
            <Database size={15} aria-hidden="true" />
            Match Saved Database (0 AI)
          </button>
        </div>
      </div>

      <div className="form-grid" style={{ alignItems: 'end' }}>
        <search>
          <form onSubmit={handleDiscoverySubmit} className="field">
            <label htmlFor="custom-focus-input">
              Optional Focus Topic for This Run
            </label>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <input
                id="custom-focus-input"
                type="search"
                value={customFocus}
                onChange={(e) => setCustomFocus(e.target.value)}
                placeholder="e.g. Women in Engineering, Texas local credit unions, STEM"
                disabled={isSearching}
              />
              <button
                type="submit"
                className="btn btn-primary"
                disabled={isSearching}
                style={{ whiteSpace: 'nowrap' }}
              >
                <Search size={16} aria-hidden="true" />
                {isSearching ? 'Searching...' : 'AI Web Search (+ Save)'}
              </button>
            </div>
          </form>
        </search>

        <form onSubmit={handleSingleSubmit} className="field">
          <label htmlFor="single-scholarship-input">
            Add &amp; Analyze a Specific Scholarship (URL or Name)
          </label>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <input
              id="single-scholarship-input"
              type="text"
              value={singleQuery}
              onChange={(e) => setSingleQuery(e.target.value)}
              placeholder="Paste a counselor link or scholarship name..."
              disabled={isSearching}
            />
            <button
              type="submit"
              className="btn"
              disabled={isSearching || !singleQuery.trim()}
              style={{ whiteSpace: 'nowrap' }}
            >
              <PlusCircle size={16} aria-hidden="true" />
              Analyze
            </button>
          </div>
        </form>
      </div>

      {isSearching && (
        <div style={{ marginTop: '1rem' }}>
          <label htmlFor="agent-progress" className="small muted">
            {progressText || 'Running live web scholarship search...'}
          </label>
          <progress
            id="agent-progress"
            max={100}
            value={progressPercent}
            style={{ marginTop: '0.35rem' }}
          />
        </div>
      )}

      <div role="status" aria-live="polite" className="visually-hidden">
        {progressText}
      </div>

      {searchWarning && (
        <div
          className="banner banner-info"
          role="status"
          style={{ marginTop: '1rem' }}
        >
          <span>{searchWarning}</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
            <a
              href={`https://console.cloud.google.com/apis/library/aiplatform.googleapis.com?project=${FIREBASE_PROJECT_ID}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary btn-sm"
            >
              Enable Vertex AI API
              <ExternalLink size={13} aria-hidden="true" />
            </a>
            <button
              type="button"
              className="btn btn-sm"
              onClick={onOpenSetupGuide}
            >
              Setup Guide
            </button>
          </div>
        </div>
      )}

      {searchError && (
        <div
          className="banner banner-error"
          role="alert"
          style={{ marginTop: '1rem' }}
        >
          <span>{searchError}</span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={onOpenSetupGuide}
          >
            Open Firebase Setup Guide
          </button>
        </div>
      )}

      {(lastQueries.length > 0 ||
        lastSources.length > 0 ||
        lastSearchEntryPointHtml) && (
        <div className="grounding-box">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontWeight: 700,
              fontSize: '0.88rem',
            }}
          >
            <Globe size={15} color="var(--brand)" aria-hidden="true" />
            Google Search Grounding Attribution
          </div>

          {lastQueries.length > 0 && (
            <div className="chip-list">
              {lastQueries.slice(0, 6).map((q) => (
                <span key={q} className="chip">
                  Query: {q}
                </span>
              ))}
            </div>
          )}

          {lastSources.length > 0 && (
            <div className="chip-list" style={{ marginTop: '0.5rem' }}>
              {lastSources.slice(0, 8).map((src) => (
                <a
                  key={src.url}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="chip chip-brand"
                  style={{ textDecoration: 'none' }}
                >
                  {src.title.slice(0, 42)}
                  <ExternalLink size={12} aria-hidden="true" />
                </a>
              ))}
            </div>
          )}

          <div ref={entryPointRef} style={{ marginTop: '0.5rem' }} />
        </div>
      )}
    </section>
  );
}
