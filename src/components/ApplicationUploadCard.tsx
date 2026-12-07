import { useRef, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  MessageSquareText,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { parseCollegeApplication } from '../services/applicationParserAgent';
import type {
  ParsedApplicationPreview,
  ProfileMergeMode,
} from '../types/scholarship';
import { CommonAppGuide } from './CommonAppGuide';

interface ApplicationUploadCardProps {
  preferredModel: string;
  isProfileSparse?: boolean;
  onApplyPreview: (
    preview: ParsedApplicationPreview,
    mode: ProfileMergeMode,
    options?: { goToSearch?: boolean; startInterview?: boolean },
  ) => void;
  onSetupError?: (message: string) => void;
}

export function ApplicationUploadCard({
  preferredModel,
  isProfileSparse = false,
  onApplyPreview,
  onSetupError,
}: ApplicationUploadCardProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [pastedText, setPastedText] = useState('');
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [progressPercent, setProgressPercent] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ParsedApplicationPreview | null>(null);

  const runScrape = async (targetFiles: File[], targetText: string) => {
    setError(null);
    setIsParsing(true);
    setProgressPercent(10);
    setProgressText('Starting college application extractor...');
    try {
      const result = await parseCollegeApplication(
        { files: targetFiles, pastedText: targetText, preferredModel },
        (status, percent) => {
          setProgressText(status);
          setProgressPercent(percent);
        },
      );
      setPreview(result);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to scrape college application.';
      setError(msg);
      if (err instanceof Error && err.name === 'AISetupRequiredError') {
        onSetupError?.(msg);
      }
    } finally {
      setIsParsing(false);
    }
  };

  const addFiles = (incoming: FileList | File[]) => {
    const arr = Array.from(incoming);
    if (arr.length === 0) return;

    const map = new Map(files.map((f) => [`${f.name}-${f.size}`, f]));
    arr.forEach((f) => map.set(`${f.name}-${f.size}`, f));
    const nextFiles = Array.from(map.values());

    setFiles(nextFiles);
    setError(null);

    if (!isParsing) {
      void runScrape(nextFiles, pastedText);
    }
  };

  const handleApply = (
    mode: ProfileMergeMode,
    options?: { goToSearch?: boolean; startInterview?: boolean },
  ) => {
    if (!preview) return;
    onApplyPreview(preview, mode, options);
    setPreview(null);
    setFiles([]);
    setPastedText('');
  };

  return (
    <section className="card" aria-labelledby="upload-app-heading">
      <div className="card-header">
        <div>
          <h2 id="upload-app-heading" className="card-title">
            <Upload size={20} color="var(--brand)" aria-hidden="true" />
            Quick-Fill from College Application (Common App, Coalition &amp; Resume)
          </h2>
          <p className="muted small" style={{ margin: '0.25rem 0 0' }}>
            Drop your Common App Preview PDF, Coalition App PDF, resume/brag
            sheet (`.docx`/`.txt`), saved webpage (`.html`), or portal
            screenshots—extraction starts automatically.
          </p>
        </div>
        <span className="privacy-badge">
          <ShieldCheck size={15} aria-hidden="true" />
          In-memory only · Raw files never stored · SSNs &amp; CAID scrubbed
        </span>
      </div>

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
            addFiles(e.dataTransfer.files);
          }
        }}
      >
        <input
          ref={fileInputRef}
          id="college-app-file-input"
          type="file"
          multiple
          accept=".pdf,.docx,.txt,.md,.html,.htm,image/png,image/jpeg,image/webp"
          className="visually-hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              addFiles(e.target.files);
            }
            e.target.value = '';
          }}
        />
        <p style={{ margin: '0 0 0.75rem', fontWeight: 600 }}>
          Drag &amp; drop your Common App PDF or resume here (PDF, PNG/JPG,
          DOCX, HTML, TXT up to 20 MB) — extracts automatically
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
            className="btn btn-primary"
            onClick={() => fileInputRef.current?.click()}
            disabled={isParsing}
          >
            <FileText size={16} aria-hidden="true" />
            Choose Common App PDF / Files
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => setShowPasteBox((v) => !v)}
            disabled={isParsing}
          >
            {showPasteBox
              ? 'Hide Paste Text'
              : 'Or Paste Application / Essay Text'}
          </button>
        </div>
      </div>

      <CommonAppGuide defaultOpen={Boolean(isProfileSparse)} />

      {files.length > 0 && (
        <div className="chip-list" style={{ marginTop: '0.85rem' }}>
          {files.map((file) => (
            <span key={`${file.name}-${file.size}`} className="chip chip-brand">
              {file.name} ({Math.max(1, Math.round(file.size / 1024))} KB)
              <button
                type="button"
                onClick={() =>
                  setFiles((prev) => prev.filter((f) => f !== file))
                }
                aria-label={`Remove ${file.name}`}
                style={{
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                  padding: 0,
                  display: 'inline-flex',
                }}
              >
                <X size={14} aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      )}

      {showPasteBox && (
        <div className="field" style={{ marginTop: '0.9rem' }}>
          <label htmlFor="pasted-app-text">
            Paste college application text, resume, or personal statement
          </label>
          <textarea
            id="pasted-app-text"
            value={pastedText}
            onChange={(e) => setPastedText(e.target.value)}
            placeholder="Paste Common App activities, honors, GPA, intended major, or essay text here..."
          />
        </div>
      )}

      {!isParsing && (files.length > 0 || pastedText.trim().length > 0) && (
        <div style={{ marginTop: '0.9rem' }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void runScrape(files, pastedText)}
          >
            <Sparkles size={16} aria-hidden="true" />
            {preview
              ? 'Re-Extract Profile'
              : pastedText.trim() && files.length === 0
                ? 'Extract from Pasted Text'
                : 'Scrape Application & Build Profile Preview'}
          </button>
        </div>
      )}

      {isParsing && (
        <div style={{ marginTop: '0.9rem' }}>
          <label htmlFor="scrape-progress" className="small muted">
            {progressText}
          </label>
          <progress
            id="scrape-progress"
            max={100}
            value={progressPercent}
            style={{ marginTop: '0.35rem' }}
          />
        </div>
      )}

      <div role="status" aria-live="polite" className="visually-hidden">
        {progressText}
      </div>

      {error && (
        <div
          className="banner banner-error"
          role="alert"
          style={{ marginTop: '0.9rem' }}
        >
          <span>{error}</span>
        </div>
      )}

      {preview && (
        <div
          className="banner banner-info"
          style={{
            marginTop: '1rem',
            flexDirection: 'column',
            alignItems: 'stretch',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <CheckCircle2 size={18} color="var(--brand)" aria-hidden="true" />
            <strong>Extracted Profile Preview — Review Before Saving</strong>
          </div>

          <div className="form-grid small" style={{ marginTop: '0.5rem' }}>
            <div>
              <strong>Student:</strong> {preview.displayName || 'Not detected'}{' '}
              ({preview.educationLevel || 'Level N/A'}, Class of{' '}
              {preview.graduationYear || 'N/A'})
            </div>
            <div>
              <strong>GPA / Tests:</strong> UW {preview.gpaUnweighted ?? 'N/A'}{' '}
              / W {preview.gpaWeighted ?? 'N/A'} ·{' '}
              {preview.testScores || 'No scores'}
            </div>
            <div>
              <strong>Location:</strong>{' '}
              {[preview.cityOrCounty, preview.state]
                .filter(Boolean)
                .join(', ') || 'Not detected'}
            </div>
            <div>
              <strong>Majors:</strong>{' '}
              {preview.intendedMajors.join(', ') || 'None detected'}
            </div>
            {(preview.firstGeneration || preview.financialNeed) && (
              <div>
                <strong>Eligibility Signals:</strong>{' '}
                {[
                  preview.firstGeneration ? 'First-Generation' : null,
                  preview.financialNeed || null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            )}
            {preview.targetColleges.length > 0 && (
              <div>
                <strong>Target Colleges:</strong>{' '}
                {preview.targetColleges.slice(0, 5).join(', ')}
              </div>
            )}
          </div>

          {preview.honorsAndAwards.length > 0 && (
            <div className="small">
              <strong>Honors ({preview.honorsAndAwards.length}):</strong>{' '}
              {preview.honorsAndAwards.slice(0, 5).join(' · ')}
            </div>
          )}

          {preview.activitiesAndLeadership.length > 0 && (
            <div className="small">
              <strong>
                Activities ({preview.activitiesAndLeadership.length}):
              </strong>{' '}
              {preview.activitiesAndLeadership.slice(0, 6).join(' · ')}
            </div>
          )}

          {preview.existingEssayThemes.length > 0 && (
            <div className="small">
              <strong>Reusable Essay Themes Detected:</strong>
              <ul style={{ margin: '0.25rem 0 0', paddingLeft: '1.25rem' }}>
                {preview.existingEssayThemes.map((theme) => (
                  <li key={theme}>{theme}</li>
                ))}
              </ul>
            </div>
          )}

          {preview.extractionNotes.length > 0 && (
            <p className="muted small" style={{ margin: 0 }}>
              <strong>Notes:</strong> {preview.extractionNotes.join(' ')}
            </p>
          )}

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem' }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => handleApply('fill_empty', { goToSearch: true })}
            >
              <Search size={14} aria-hidden="true" />
              Save to Profile &amp; Search Scholarships
            </button>
            <button
              type="button"
              className="btn btn-accent btn-sm"
              onClick={() => handleApply('fill_empty', { startInterview: true })}
            >
              <MessageSquareText size={14} aria-hidden="true" />
              Save &amp; Finish Missing Questions (2-Min Interview)
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => handleApply('fill_empty')}
            >
              Save to Profile (Keep Editing)
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => handleApply('overwrite')}
            >
              Replace All Existing Fields
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setPreview(null)}
            >
              Discard Preview
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
