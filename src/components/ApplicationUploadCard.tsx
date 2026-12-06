import { useRef, useState } from 'react';
import {
  CheckCircle2,
  FileText,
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

interface ApplicationUploadCardProps {
  preferredModel: string;
  onApplyPreview: (
    preview: ParsedApplicationPreview,
    mode: ProfileMergeMode,
  ) => void;
  onSetupError?: (message: string) => void;
}

export function ApplicationUploadCard({
  preferredModel,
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

  const addFiles = (incoming: FileList | File[]) => {
    const arr = Array.from(incoming);
    setFiles((prev) => {
      const map = new Map(prev.map((f) => [`${f.name}-${f.size}`, f]));
      arr.forEach((f) => map.set(`${f.name}-${f.size}`, f));
      return Array.from(map.values());
    });
    setError(null);
  };

  const handleScrape = async () => {
    setError(null);
    setIsParsing(true);
    setProgressPercent(10);
    setProgressText('Starting college application scraper...');
    try {
      const result = await parseCollegeApplication(
        { files, pastedText, preferredModel },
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

  const handleApply = (mode: ProfileMergeMode) => {
    if (!preview) return;
    onApplyPreview(preview, mode);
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
            Quick-Fill from College Application
          </h2>
          <p className="muted small" style={{ margin: '0.25rem 0 0' }}>
            Upload a Common App Preview PDF, Coalition App PDF, resume/brag
            sheet (`.docx`/`.txt`), or portal screenshots—AI will scrape your
            profile &amp; reusable essays automatically.
          </p>
        </div>
        <span className="privacy-badge">
          <ShieldCheck size={15} aria-hidden="true" />
          Processed in-memory · Raw files never stored · SSNs/phones scrubbed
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
          accept=".pdf,.docx,.txt,.md,image/png,image/jpeg,image/webp"
          className="visually-hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              addFiles(e.target.files);
            }
            e.target.value = '';
          }}
        />
        <p style={{ margin: '0 0 0.75rem', fontWeight: 600 }}>
          Drag &amp; drop college application files here (PDF, PNG/JPG, DOCX,
          TXT up to 20 MB)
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
            Choose Files
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => setShowPasteBox((v) => !v)}
            disabled={isParsing}
          >
            {showPasteBox ? 'Hide Paste Text' : 'Or Paste Application / Essay Text'}
          </button>
        </div>
      </div>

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

      {(files.length > 0 || pastedText.trim().length > 0) && (
        <div style={{ marginTop: '0.9rem' }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void handleScrape()}
            disabled={isParsing}
          >
            <Sparkles size={16} aria-hidden="true" />
            {isParsing
              ? 'Scraping Application...'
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
        <div className="banner banner-error" role="alert" style={{ marginTop: '0.9rem' }}>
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
            <strong>Extracted Profile Preview — Review Before Applying</strong>
          </div>

          <div className="form-grid small" style={{ marginTop: '0.5rem' }}>
            <div>
              <strong>Student:</strong> {preview.displayName || 'Not detected'} (
              {preview.educationLevel || 'Level N/A'}, Class of{' '}
              {preview.graduationYear || 'N/A'})
            </div>
            <div>
              <strong>GPA / Tests:</strong> UW {preview.gpaUnweighted ?? 'N/A'} / W{' '}
              {preview.gpaWeighted ?? 'N/A'} · {preview.testScores || 'No scores'}
            </div>
            <div>
              <strong>Location:</strong>{' '}
              {[preview.cityOrCounty, preview.state].filter(Boolean).join(', ') ||
                'Not detected'}
            </div>
            <div>
              <strong>Majors:</strong>{' '}
              {preview.intendedMajors.join(', ') || 'None detected'}
            </div>
          </div>

          {preview.activitiesAndLeadership.length > 0 && (
            <div className="small">
              <strong>Activities ({preview.activitiesAndLeadership.length}):</strong>{' '}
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
              onClick={() => handleApply('fill_empty')}
            >
              Fill Blank Fields &amp; Merge Lists (Recommended)
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => handleApply('overwrite')}
            >
              Replace Existing Profile Fields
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
