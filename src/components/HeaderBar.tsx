import {
  Download,
  ExternalLink,
  FileSpreadsheet,
  GraduationCap,
  LogOut,
  Plus,
  Printer,
  Settings,
  Share2,
  Wrench,
} from 'lucide-react';
import type { StudentProfile } from '../types/scholarship';

interface HeaderBarProps {
  userEmail: string;
  students: StudentProfile[];
  activeStudent: StudentProfile | null;
  onSelectStudent: (studentId: string) => void;
  onCreateStudent: () => void;
  onOpenShareDialog: () => void;
  onPublishGoogleDoc: () => void;
  publishingDoc: boolean;
  onExportCsv: () => void;
  onOpenPreferences: () => void;
  onOpenSetupGuide: () => void;
  onSignOut: () => void;
}

export function HeaderBar({
  userEmail,
  students,
  activeStudent,
  onSelectStudent,
  onCreateStudent,
  onOpenShareDialog,
  onPublishGoogleDoc,
  publishingDoc,
  onExportCsv,
  onOpenPreferences,
  onOpenSetupGuide,
  onSignOut,
}: HeaderBarProps) {
  return (
    <header className="site-header">
      <div className="header-inner">
        <div className="brand-lockup">
          <div className="brand-icon" aria-hidden="true">
            <GraduationCap size={22} />
          </div>
          <div>
            <p className="brand-title">ScholarAgent</p>
            <p className="brand-subtitle">{userEmail}</p>
          </div>
        </div>

        <div className="header-controls">
          <div className="student-switcher">
            <label htmlFor="active-student-select" className="visually-hidden">
              Active student profile
            </label>
            <select
              id="active-student-select"
              value={activeStudent?.id ?? ''}
              onChange={(e) => onSelectStudent(e.target.value)}
              aria-label="Active student profile"
            >
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.displayName} (Class of {s.graduationYear})
                  {s.ownerUid ? ' · Shared' : ''}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn btn-sm"
              onClick={onCreateStudent}
              title="Add another student profile"
            >
              <Plus size={16} aria-hidden="true" />
              Add Student
            </button>
          </div>

          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={onOpenShareDialog}
            disabled={!activeStudent}
            title="Share scholarship results via link, email, or live collaborator access"
          >
            <Share2 size={16} aria-hidden="true" />
            Share Results
          </button>

          <button
            type="button"
            className="btn btn-accent btn-sm"
            onClick={onPublishGoogleDoc}
            disabled={publishingDoc || !activeStudent}
          >
            <FileSpreadsheet size={16} aria-hidden="true" />
            {publishingDoc
              ? 'Publishing...'
              : activeStudent?.exportedDoc
                ? 'Sync Google Doc'
                : 'Publish to Google Docs'}
          </button>

          {activeStudent?.exportedDoc?.url && (
            <a
              href={activeStudent.exportedDoc.url}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-sm"
              title="Open synced Google Doc"
            >
              <ExternalLink size={16} aria-hidden="true" />
              Open Doc
            </a>
          )}

          <button
            type="button"
            className="btn btn-sm"
            onClick={onExportCsv}
            disabled={!activeStudent}
            title="Download CSV spreadsheet"
          >
            <Download size={16} aria-hidden="true" />
            CSV
          </button>

          <button
            type="button"
            className="btn btn-sm"
            onClick={() => window.print()}
            title="Print or save PDF"
          >
            <Printer size={16} aria-hidden="true" />
            Print
          </button>

          <button
            type="button"
            className="btn btn-sm"
            onClick={onOpenPreferences}
            aria-label="Site Preferences"
            title="Site Preferences"
          >
            <Settings size={16} aria-hidden="true" />
          </button>

          <button
            type="button"
            className="btn btn-sm"
            onClick={onOpenSetupGuide}
            aria-label="Firebase Setup Guide"
            title="Firebase Setup Guide"
          >
            <Wrench size={16} aria-hidden="true" />
          </button>

          <button
            type="button"
            className="btn btn-sm"
            onClick={onSignOut}
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}
