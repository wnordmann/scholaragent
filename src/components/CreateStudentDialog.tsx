import { useEffect, useRef, useState, type FormEvent } from 'react';
import { UserPlus } from 'lucide-react';
import { ModalDialog } from './ModalDialog';

interface CreateStudentDialogProps {
  open: boolean;
  canCancel: boolean;
  onClose: () => void;
  onCreate: (input: {
    displayName: string;
    educationLevel: string;
    graduationYear: number;
  }) => Promise<void>;
}

export function CreateStudentDialog({
  open,
  canCancel,
  onClose,
  onCreate,
}: CreateStudentDialogProps) {
  const defaultGradYear = new Date().getFullYear() + 1;
  const [displayName, setDisplayName] = useState('');
  const [educationLevel, setEducationLevel] = useState('High School Senior');
  const [graduationYear, setGraduationYear] = useState(defaultGradYear);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setDisplayName('');
      setEducationLevel('High School Senior');
      setGraduationYear(new Date().getFullYear() + 1);
      setError(null);
      setSubmitting(false);
    }
  }, [open]);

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
        graduationYear: Math.min(2045, Math.max(2020, Math.round(graduationYear || defaultGradYear))),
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
      title={canCancel ? 'Add Student Profile' : 'Create Your First Student Profile'}
      subtitle="Enter the student's name to get started. Next, you can upload a college application PDF or fill in details."
      footer={
        <>
          {canCancel && (
            <button
              type="button"
              className="btn"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            form="create-student-form"
            className="btn btn-primary"
            disabled={submitting}
          >
            <UserPlus size={16} aria-hidden="true" />
            {submitting ? 'Creating...' : 'Create Student'}
          </button>
        </>
      }
    >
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
