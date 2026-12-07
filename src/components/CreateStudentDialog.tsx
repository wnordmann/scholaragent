import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CheckCircle2, FileText, Upload, UserPlus, X } from 'lucide-react';
import {
  EDUCATION_LEVELS,
  parseCollegeApplication,
} from '../services/applicationParserAgent';
import type { ParsedApplicationPreview } from '../types/scholarship';
import { CommonAppGuide } from './CommonAppGuide';
import { ModalDialog } from './ModalDialog';

interface CreateStudentDialogProps {
  open: boolean;
  canCancel: boolean;
  preferredModel?: string;
  onClose: () => void;
  onCreate: (input: {
    displayName: string;
    educationLevel: string;
    graduationYear: number;
    parsedPreview?: ParsedApplicationPreview;
  }) => Promise<void>;
}

export function CreateStudentDialog({
  open,
  canCancel,
  preferredModel,
  onClose,
  onCreate,
}: CreateStudentDialogProps) {
  const defaultGradYear = new Date().getFullYear() + 1;
  const [displayName, setDisplayName] = useState('');
  const [educationLevel, setEducationLevel] = useState('High School Senior');
  const [graduationYear, setGraduationYear] = useState(defaultGradYear);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [parseProgressText, setParseProgressText] = useState('');
  const [parseProgressPercent, setParseProgressPercent] = useState(0);
  const [parseError, setParseError] = useState<string | null>(null);
  const [importedFileName, setImportedFileName] = useState<string | null>(null);
  const [parsedPreview, setParsedPreview] =
    useState<ParsedApplicationPreview | null>(null);

  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setDisplayName('');
      setEducationLevel('High School Senior');
      setGraduationYear(new Date().getFullYear() + 1);
      setError(null);
      setSubmitting(false);
      setIsDragging(false);
      setIsParsing(false);
      setParseProgressText('');
      setParseProgressPercent(0);
      setParseError(null);
      setImportedFileName(null);
      setParsedPreview(null);
    }
  }, [open]);

  const handleImportFiles = async (incoming: FileList | File[]) => {
    const fileList = Array.from(incoming);
    if (fileList.length === 0 || isParsing) return;

    setParseError(null);
    setError(null);
    setIsParsing(true);
    setParseProgressPercent(15);
    setParseProgressText(`Reading ${fileList[0].name}...`);
    try {
      const preview = await parseCollegeApplication(
        { files: fileList, preferredModel },
        (status, pct) => {
          setParseProgressText(status);
          setParseProgressPercent(pct);
        },
      );
      setParsedPreview(preview);
      setImportedFileName(
        fileList.length === 1
          ? fileList[0].name
          : `${fileList[0].name} (+${fileList.length - 1} more)`,
      );

      if (preview.displayName?.trim() && !displayName.trim()) {
        setDisplayName(preview.displayName.trim());
      }
      if (
        preview.educationLevel &&
        EDUCATION_LEVELS.includes(
          preview.educationLevel as (typeof EDUCATION_LEVELS)[number],
        )
      ) {
        setEducationLevel(preview.educationLevel);
      }
      if (
        preview.graduationYear &&
        preview.graduationYear >= 2020 &&
        preview.graduationYear <= 2045
      ) {
        setGraduationYear(preview.graduationYear);
      }
    } catch (err) {
      setParseError(
        err instanceof Error
          ? err.message
          : 'Could not extract profile from that file.',
      );
    } finally {
      setIsParsing(false);
    }
  };

  const handleClearImport = () => {
    setParsedPreview(null);
    setImportedFileName(null);
    setParseError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = displayName.trim();
    if (!trimmed) {
      setError('Please enter a student name before creating the profile.');
      nameInputRef.current?.focus();
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await onCreate({
        displayName: trimmed,
        educationLevel,
        graduationYear: Math.min(
          2045,
          Math.max(2020, Math.round(graduationYear || defaultGradYear)),
        ),
        ...(parsedPreview ? { parsedPreview } : {}),
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not create student profile.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      dismissible={canCancel}
      title={
        canCancel ? 'Add Student Profile' : 'Create Your First Student Profile'
      }
      subtitle="Optional: upload a Common App PDF, High School Transcript, or resume—or simply enter the student's name and continue to the 2-Minute Student Interview."
      footer={
        <>
          {canCancel && (
            <button
              type="button"
              className="btn"
              onClick={onClose}
              disabled={submitting || isParsing}
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            form="create-student-form"
            className="btn btn-primary"
            disabled={submitting || isParsing}
          >
            <UserPlus size={16} aria-hidden="true" />
            {submitting
              ? 'Creating...'
              : parsedPreview
                ? 'Create Student & Save Imported Profile'
                : 'Create Student'}
          </button>
        </>
      }
    >
      <div
        className={`dropzone dropzone-compact ${isDragging ? 'is-dragging' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files?.length) {
            void handleImportFiles(e.dataTransfer.files);
          }
        }}
        style={{ marginBottom: '1rem' }}
      >
        <input
          ref={fileInputRef}
          id="create-student-file-input"
          type="file"
          multiple
          accept=".pdf,.docx,.txt,.md,.html,.htm,image/png,image/jpeg,image/webp"
          className="visually-hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              void handleImportFiles(e.target.files);
            }
            e.target.value = '';
          }}
        />
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.65rem',
          }}
        >
          <div style={{ flex: '1 1 240px' }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontWeight: 700,
                fontSize: '0.92rem',
              }}
            >
              <Upload size={16} color="var(--brand)" aria-hidden="true" />
              Optional: Upload Common App PDF, Transcript, or Resume
            </div>
            <p className="muted small" style={{ margin: '0.2rem 0 0' }}>
              Drop a file to pre-fill GPA, majors, activities &amp; essays—or
              skip and answer quick questions in the 2-Minute Interview next.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => fileInputRef.current?.click()}
            disabled={isParsing || submitting}
          >
            <FileText size={15} aria-hidden="true" />
            {isParsing ? 'Extracting...' : 'Upload Common App PDF'}
          </button>
        </div>

        {isParsing && (
          <div style={{ marginTop: '0.65rem' }}>
            <label htmlFor="create-import-progress" className="small muted">
              {parseProgressText || 'Extracting Common App profile...'}
            </label>
            <progress
              id="create-import-progress"
              max={100}
              value={parseProgressPercent}
              style={{ marginTop: '0.3rem' }}
            />
          </div>
        )}

        {parseError && (
          <div
            className="banner banner-error small"
            role="alert"
            style={{ marginTop: '0.65rem' }}
          >
            <span>{parseError}</span>
          </div>
        )}

        {parsedPreview && (
          <div
            className="banner banner-success small"
            role="status"
            style={{ marginTop: '0.65rem' }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.45rem' }}>
              <CheckCircle2
                size={16}
                aria-hidden="true"
                style={{ flexShrink: 0, marginTop: '0.15rem' }}
              />
              <div>
                <strong>Imported from {importedFileName}:</strong>{' '}
                {[
                  parsedPreview.gpaUnweighted !== null &&
                  parsedPreview.gpaUnweighted !== undefined
                    ? `GPA ${parsedPreview.gpaUnweighted}`
                    : parsedPreview.gpaWeighted
                      ? `Weighted GPA ${parsedPreview.gpaWeighted}`
                      : null,
                  parsedPreview.intendedMajors.length > 0
                    ? `${parsedPreview.intendedMajors.length} major(s)`
                    : null,
                  parsedPreview.activitiesAndLeadership.length > 0
                    ? `${parsedPreview.activitiesAndLeadership.length} activities`
                    : null,
                  parsedPreview.existingEssayThemes.length > 0
                    ? `${parsedPreview.existingEssayThemes.length} reusable essay theme(s)`
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ') || 'Profile details ready'}{' '}
                — confirm the name below and click Create!
              </div>
            </div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={handleClearImport}
              aria-label="Clear imported application file"
            >
              <X size={14} aria-hidden="true" />
              Clear
            </button>
          </div>
        )}

        <CommonAppGuide compact />
      </div>

      <form
        id="create-student-form"
        noValidate
        onSubmit={(e) => void handleSubmit(e)}
        style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}
      >
        <div className="field">
          <label htmlFor="new-student-name">
            Student Name <span aria-hidden="true">*</span>
          </label>
          <span id="new-student-name-hint" className="field-hint">
            Required — e.g. Maya Lin, Jordan, or Alex (Class of 2027)
          </span>
          <input
            ref={nameInputRef}
            id="new-student-name"
            name="displayName"
            type="text"
            autoComplete="name"
            required
            autoFocus
            maxLength={120}
            aria-describedby={
              error
                ? 'new-student-name-hint new-student-name-error'
                : 'new-student-name-hint'
            }
            aria-invalid={error ? 'true' : 'false'}
            value={displayName}
            onChange={(e) => {
              setDisplayName(e.target.value);
              if (error && e.target.value.trim()) {
                setError(null);
              }
            }}
            placeholder="Enter student's name"
          />
          {error && (
            <div
              id="new-student-name-error"
              role="alert"
              className="small"
              style={{ color: 'var(--danger)', fontWeight: 600 }}
            >
              {error}
            </div>
          )}
        </div>

        <div className="form-grid">
          <div className="field">
            <label htmlFor="new-student-level">Current Level</label>
            <select
              id="new-student-level"
              name="educationLevel"
              value={educationLevel}
              onChange={(e) => setEducationLevel(e.target.value)}
            >
              <option value="High School Junior">High School Junior</option>
              <option value="High School Senior">High School Senior</option>
              <option value="College Freshman">College Freshman</option>
              <option value="College Sophomore / Junior">
                College Sophomore / Junior
              </option>
              <option value="Transfer Student">Transfer Student</option>
              <option value="Graduate Student">Graduate Student</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="new-student-grad-year">Graduation Year</label>
            <input
              id="new-student-grad-year"
              name="graduationYear"
              type="number"
              min={2020}
              max={2045}
              value={graduationYear}
              onChange={(e) =>
                setGraduationYear(Number(e.target.value) || defaultGradYear)
              }
            />
          </div>
        </div>
      </form>
    </ModalDialog>
  );
}
