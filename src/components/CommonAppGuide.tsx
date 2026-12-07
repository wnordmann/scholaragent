import { ExternalLink, Info, Lock } from 'lucide-react';

interface CommonAppGuideProps {
  defaultOpen?: boolean;
  compact?: boolean;
}

export function CommonAppGuide({
  defaultOpen = false,
  compact = false,
}: CommonAppGuideProps) {
  return (
    <div
      className={compact ? 'guide-accordion guide-accordion-compact' : 'guide-accordion'}
      aria-label="How to export and upload your Common App or college application"
    >
      {!compact && (
        <div className="guide-note small">
          <Info size={16} color="var(--brand)" aria-hidden="true" style={{ flexShrink: 0, marginTop: '0.15rem' }} />
          <div>
            <strong>Can ScholarAgent connect directly to Common App?</strong>{' '}
            Common App restricts its APIs exclusively to accredited member
            colleges, so there is no public student OAuth login—and you should
            never enter your Common App password on third-party sites. Instead,
            exporting your official <strong>Common App Preview PDF</strong> takes
            about 30 seconds and gives ScholarAgent everything it needs safely.
          </div>
        </div>
      )}

      <details className="guide-details" open={defaultOpen}>
        <summary className="guide-summary">
          How to download your Common App Preview PDF (takes ~30 seconds)
        </summary>
        <div className="guide-details-body small">
          {compact && (
            <p className="muted" style={{ marginTop: 0 }}>
              Common App restricts direct API logins to member colleges, so
              uploading your Preview PDF is the fastest and safest way to import
              your profile without sharing your password.
            </p>
          )}
          <ol className="guide-steps">
            <li>
              Sign in at{' '}
              <a
                href="https://apply.commonapp.org/"
                target="_blank"
                rel="noopener noreferrer"
              >
                apply.commonapp.org
                <ExternalLink
                  size={12}
                  aria-hidden="true"
                  style={{ marginLeft: '0.2rem', verticalAlign: '-1px' }}
                />
              </a>
              .
            </li>
            <li>
              <strong>Option A — Full College Preview (Recommended):</strong>{' '}
              Open the <strong>My Colleges</strong> tab, select any college on
              your list, click <strong>Review and Submit</strong>{' '}
              <em>(or <strong>Application</strong> if already submitted)</em>,
              then click <strong>Preview</strong>{' '}
              <em>(or open your <strong>Submitted PDF</strong>)</em>.
            </li>
            <li>
              <strong>Option B — Before Adding Colleges:</strong> Open the{' '}
              <strong>Common App</strong> tab and click{' '}
              <strong>Preview</strong> in the top-right corner to generate a PDF
              of your core profile, grades, activities, honors, and personal
              essay.
            </li>
            <li>
              When the PDF opens, click the <strong>Download / Save</strong>{' '}
              icon in your browser&apos;s PDF viewer{' '}
              <em>(or Print &rarr; Save as PDF)</em>, then drop that{' '}
              <code>.pdf</code> file into the upload box above.
            </li>
          </ol>
        </div>
      </details>

      {!compact && (
        <>
          <details className="guide-details">
            <summary className="guide-summary">
              Using a High School Transcript, Coalition App (Scoir), Resume, or Saved Webpage
            </summary>
            <div className="guide-details-body small">
              <ul className="guide-bullets">
                <li>
                  <strong>High School Unofficial Transcript (Great Starting Point):</strong>{' '}
                  In <strong>PowerSchool</strong>, <strong>Infinite Campus</strong>,{' '}
                  <strong>Skyward</strong>, <strong>Aeries</strong>, or{' '}
                  <strong>Parchment</strong>, open <strong>Documents / Grades</strong>{' '}
                  and download your <strong>Unofficial Transcript PDF</strong>.
                  Uploading it fills GPA, graduation year, school location, and
                  AP/IB/Honors rigor automatically—then use the{' '}
                  <strong>2-Minute Student Interview</strong> to quickly add
                  majors, activities, and eligibility hooks.
                </li>
                <li>
                  <strong>Coalition App / Scoir:</strong> Open{' '}
                  <strong>My Profile / Application</strong> &rarr;{' '}
                  <strong>Preview Application</strong> &rarr;{' '}
                  <strong>Save as PDF</strong>.
                </li>
                <li>
                  <strong>Counselor Brag Sheet / Naviance / Activity Resume:</strong>{' '}
                  Export your student resume, activity sheet, or College Board
                  SAT/AP score report as <code>.pdf</code>, <code>.docx</code>,
                  or <code>.txt</code>.
                </li>
                <li>
                  <strong>Saved Webpage or Screenshots:</strong> Even a saved
                  webpage (<code>Ctrl+S</code> / <code>Cmd+S</code> &rarr;{' '}
                  <code>.html</code>) or portal screenshots (<code>.png</code> /{' '}
                  <code>.jpg</code>) work—or click{' '}
                  <strong>Or Paste Application / Essay Text</strong> to paste
                  directly from Google Docs or Common App&apos;s{' '}
                  <em>Activities</em> and <em>Writing</em> sections.
                </li>
              </ul>
            </div>
          </details>

          <details className="guide-details">
            <summary className="guide-summary">
              What ScholarAgent extracts vs. automatically scrubs for privacy
            </summary>
            <div className="guide-details-body small">
              <div className="guide-privacy-grid">
                <div>
                  <p style={{ margin: '0 0 0.35rem', fontWeight: 700 }}>
                    Extracted for Scholarship Matching
                  </p>
                  <ul className="guide-bullets">
                    <li>Preferred name, education level &amp; graduation year</li>
                    <li>Unweighted &amp; weighted GPA, SAT/ACT/AP/IB summary</li>
                    <li>Intended majors, career goals &amp; target colleges</li>
                    <li>City/county, state &amp; citizenship category</li>
                    <li>
                      First-gen status <em>(inferred from Family education)</em>{' '}
                      &amp; Common App fee-waiver need level
                    </li>
                    <li>
                      Up to 10 activities, academic honors, community service
                      &amp; <strong>1-sentence reusable essay themes</strong>
                    </li>
                  </ul>
                </div>
                <div>
                  <p
                    style={{
                      margin: '0 0 0.35rem',
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      color: 'var(--success)',
                    }}
                  >
                    <Lock size={14} aria-hidden="true" />
                    Scrubbed &amp; Never Stored
                  </p>
                  <ul className="guide-bullets">
                    <li>
                      Raw uploaded files (processed in memory only—never saved to
                      cloud storage)
                    </li>
                    <li>Social Security Numbers &amp; Common App IDs (CAID)</li>
                    <li>Exact street addresses &amp; ZIP+4 codes</li>
                    <li>Phone numbers &amp; email addresses</li>
                    <li>Exact dates of birth &amp; bank/tax account numbers</li>
                  </ul>
                </div>
              </div>
            </div>
          </details>
        </>
      )}
    </div>
  );
}
