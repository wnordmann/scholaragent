import {
  CheckSquare,
  FileText,
  GraduationCap,
  Search,
  Sparkles,
  Upload,
  Wrench,
} from 'lucide-react';

interface LandingSignInProps {
  onSignIn: () => Promise<void>;
  onOpenSetupGuide: () => void;
  signingIn: boolean;
  errorMessage: string | null;
  errorConsoleUrl?: string | null;
}

export function LandingSignIn({
  onSignIn,
  onOpenSetupGuide,
  signingIn,
  errorMessage,
  errorConsoleUrl,
}: LandingSignInProps) {
  return (
    <main className="landing-shell">
      <section className="landing-card" aria-labelledby="landing-heading">
        <div className="brand-lockup" style={{ marginBottom: '1rem' }}>
          <div className="brand-icon" aria-hidden="true">
            <GraduationCap size={22} />
          </div>
          <div>
            <p className="brand-title">ScholarAgent</p>
            <p className="brand-subtitle">
              AI-Powered College Scholarship Discovery &amp; Application Tracker
            </p>
          </div>
        </div>

        <h1
          id="landing-heading"
          style={{ fontSize: 'clamp(1.6rem, 3vw, 2.3rem)', margin: '0.5rem 0' }}
        >
          Find scholarships that actually fit—and track every deadline in one
          place.
        </h1>
        <p className="muted" style={{ maxWidth: '68ch', margin: '0.5rem 0 1.25rem' }}>
          Upload a Common App PDF or resume to build a student profile in
          seconds, let Gemini search the live web for verified scholarships,
          rank matches by your priorities, manage step-by-step checklists, and
          publish directly to Google Docs.
        </p>

        <div className="feature-grid">
          <div className="feature-tile">
            <Upload size={20} color="var(--brand)" aria-hidden="true" />
            <h3>1. Upload College App</h3>
            <p>
              Drop a Common App PDF, screenshots, or resume. AI scrapes GPA,
              activities, honors &amp; reusable essays while scrubbing sensitive
              PII.
            </p>
          </div>
          <div className="feature-tile">
            <Search size={20} color="var(--brand)" aria-hidden="true" />
            <h3>2. Live Web Discovery</h3>
            <p>
              Grounded Google Search finds current local, major-specific, and
              renewable awards—filtering out expired deadlines and sweepstakes.
            </p>
          </div>
          <div className="feature-tile">
            <Sparkles size={20} color="var(--brand)" aria-hidden="true" />
            <h3>3. Custom Weighted Ranking</h3>
            <p>
              Tune sliders for Eligibility, Award Value, Win Odds, Low Effort,
              and Deadline Runway to re-rank your list instantly.
            </p>
          </div>
          <div className="feature-tile">
            <CheckSquare size={20} color="var(--brand)" aria-hidden="true" />
            <h3>4. Checklists &amp; Google Docs</h3>
            <p>
              Auto-save checklists &amp; statuses in Cloud Firestore, plus
              one-click Publish to Google Docs for parents and counselors.
            </p>
          </div>
        </div>

        {errorMessage && (
          <div
            className="banner banner-error"
            role="alert"
            style={{ marginBottom: '1rem' }}
          >
            <div>
              <strong>Sign-In Setup Needed:</strong> {errorMessage}
            </div>
            {errorConsoleUrl && (
              <a
                href={errorConsoleUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-sm"
              >
                Open Firebase Auth Console
              </a>
            )}
          </div>
        )}

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '0.75rem',
          }}
        >
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void onSignIn()}
            disabled={signingIn}
            style={{ paddingInline: '1.5rem', minHeight: '50px' }}
          >
            <FileText size={18} aria-hidden="true" />
            {signingIn ? 'Signing in with Google...' : 'Sign in with Google'}
          </button>

          <button
            type="button"
            className="btn"
            onClick={onOpenSetupGuide}
            style={{ minHeight: '50px' }}
          >
            <Wrench size={18} aria-hidden="true" />
            Firebase Setup Guide
          </button>
        </div>
      </section>
    </main>
  );
}
