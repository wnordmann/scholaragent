import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  Mail,
  Printer,
  RefreshCw,
  Share2,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { getCachedStudentShareId } from '../services/catalogService';
import type { RankedScholarship, StudentProfile } from '../types/scholarship';
import { ModalDialog } from './ModalDialog';

interface ShareResultsDialogProps {
  open: boolean;
  onClose: () => void;
  student: StudentProfile | null;
  rankedScholarships: RankedScholarship[];
  isOwner: boolean;
  creatingLink: boolean;
  onCreateOrSyncLink: () => Promise<string>;
  onRevokeLink: () => Promise<void>;
  onInviteCollaborator: (email: string) => Promise<void>;
  onRemoveCollaborator: (email: string) => Promise<void>;
  onPublishGoogleDoc: () => void;
  publishingDoc: boolean;
  onExportCsv: () => void;
}

export function ShareResultsDialog({
  open,
  onClose,
  student,
  rankedScholarships,
  isOwner,
  creatingLink,
  onCreateOrSyncLink,
  onRevokeLink,
  onInviteCollaborator,
  onRemoveCollaborator,
  onPublishGoogleDoc,
  publishingDoc,
  onExportCsv,
}: ShareResultsDialogProps) {
  const urlInputRef = useRef<HTMLInputElement | null>(null);
  const [localShareUrl, setLocalShareUrl] = useState<string | null>(null);
  const [linkFeedback, setLinkFeedback] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [collabEmail, setCollabEmail] = useState('');
  const [inviting, setInviting] = useState(false);
  const [collabFeedback, setCollabFeedback] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);
  const [revoking, setRevoking] = useState(false);

  const studentId = student?.id ?? null;
  useEffect(() => {
    setLocalShareUrl(null);
    setLinkFeedback(null);
    setCopied(false);
  }, [studentId]);

  if (!student) {
    return (
      <ModalDialog open={false} onClose={onClose} title="Share Results">
        <div />
      </ModalDialog>
    );
  }

  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://college-scholarship-targeted.web.app';
  const persistedShareId = student.shareId || getCachedStudentShareId(student.id);
  const shareUrl =
    localShareUrl ||
    (persistedShareId
      ? `${origin.replace(/\/+$/, '')}/list/${encodeURIComponent(persistedShareId)}`
      : null);

  const handleGenerateOrSync = async (isSync = false) => {
    setLinkFeedback(null);
    try {
      const url = await onCreateOrSyncLink();
      setLocalShareUrl(url);
      setLinkFeedback({
        tone: 'success',
        text: isSync
          ? 'Shared page synced with your latest scholarships and checklists!'
          : 'Shareable link is live! Copy it below or click Open Shared Page to preview.',
      });
    } catch (err) {
      setLinkFeedback({
        tone: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Could not create shareable link. Please try again.',
      });
    }
  };

  const activeCount = rankedScholarships.filter(
    (s) => s.status !== 'archived',
  ).length;

  const topPreviewLines = rankedScholarships
    .filter((s) => s.status !== 'archived')
    .slice(0, 5)
    .map(
      (s, i) =>
        `${i + 1}. ${s.title} (${s.awardDisplay} · Due ${s.deadline})`,
    )
    .join('\n');

  const mailtoHref = shareUrl
    ? `mailto:?subject=${encodeURIComponent(
        `${student.displayName}'s College Scholarship Plan (${activeCount} matches)`,
      )}&body=${encodeURIComponent(
        [
          `Here is ${student.displayName}'s ranked college scholarship plan and application checklist:`,
          shareUrl,
          '',
          topPreviewLines ? `Top Matches:\n${topPreviewLines}` : '',
          '',
          'You can open the link above without signing in to view official links, ratings, and checklists.',
        ]
          .filter(Boolean)
          .join('\n'),
      )}`
    : '';

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  // Synchronous click handler preserves transient user activation in Safari/Firefox/Chrome
  const handleCopySync = () => {
    if (!shareUrl) return;
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(shareUrl).then(
        () => {
          setCopied(true);
          setTimeout(() => setCopied(false), 2500);
        },
        () => {
          urlInputRef.current?.select();
          document.execCommand?.('copy');
          setCopied(true);
          setTimeout(() => setCopied(false), 2500);
        },
      );
    } else {
      urlInputRef.current?.select();
      document.execCommand?.('copy');
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const handleNativeShare = async () => {
    if (!shareUrl || !canNativeShare) return;
    try {
      await navigator.share({
        title: `${student.displayName}'s Scholarship Plan`,
        text: `View ${student.displayName}'s ${activeCount} ranked college scholarships and checklists:`,
        url: shareUrl,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  const handleInviteSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!collabEmail.trim()) return;
    setInviting(true);
    setCollabFeedback(null);
    try {
      await onInviteCollaborator(collabEmail.trim());
      setCollabFeedback({
        tone: 'success',
        text: `Invited ${collabEmail.trim().toLowerCase()}! When they sign into ScholarAgent with that Google account, "${student.displayName} (Shared)" will appear in their student selector.`,
      });
      setCollabEmail('');
    } catch (err) {
      setCollabFeedback({
        tone: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Could not invite collaborator.',
      });
    } finally {
      setInviting(false);
    }
  };

  const collaborators = student.collaboratorEmails ?? [];

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={`Share ${student.displayName}'s Results`}
      subtitle="Send a read-only link anyone can open, or invite a parent, student, or counselor to track checklists together."
      footer={
        <button type="button" className="btn btn-primary" onClick={onClose}>
          Done
        </button>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
        {/* Section 1: Read-Only Link + Email / Native Share */}
        <section className="card" style={{ padding: '1rem' }}>
          <h2
            style={{
              margin: '0 0 0.35rem',
              fontSize: '1.02rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
            }}
          >
            <Link2 size={18} color="var(--brand)" aria-hidden="true" />
            1. Shareable Read-Only Link (No Sign-In Needed)
          </h2>
          <p className="small muted" style={{ margin: '0 0 0.85rem' }}>
            Anyone with this unique link can view {student.displayName}&apos;s{' '}
            {activeCount} ranked scholarships, official links, ratings, and full
            checklists.
          </p>

          {!shareUrl ? (
            <button
              type="button"
              className="btn btn-primary"
              disabled={creatingLink || !isOwner}
              onClick={() => void handleGenerateOrSync(false)}
            >
              <Share2 size={16} aria-hidden="true" />
              {creatingLink
                ? 'Creating Shareable Link...'
                : 'Create Shareable Link'}
            </button>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <label htmlFor="shareable-list-url-input" className="visually-hidden">
                  Shareable scholarship list URL
                </label>
                <input
                  ref={urlInputRef}
                  id="shareable-list-url-input"
                  type="text"
                  readOnly
                  value={shareUrl}
                  onFocus={(e) => e.currentTarget.select()}
                />
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleCopySync}
                  style={{ whiteSpace: 'nowrap' }}
                >
                  {copied ? (
                    <>
                      <Check size={16} aria-hidden="true" />
                      Copied!
                    </>
                  ) : (
                    <>
                      <Copy size={16} aria-hidden="true" />
                      Copy Link
                    </>
                  )}
                </button>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                <a href={mailtoHref} className="btn btn-sm">
                  <Mail size={15} aria-hidden="true" />
                  Send via Email
                </a>

                {canNativeShare && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => void handleNativeShare()}
                  >
                    <Share2 size={15} aria-hidden="true" />
                    Share via Device...
                  </button>
                )}

                <a
                  href={shareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-sm"
                >
                  <ExternalLink size={15} aria-hidden="true" />
                  Open Shared Page
                </a>

                {isOwner && (
                  <>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={creatingLink}
                      onClick={() => void handleGenerateOrSync(true)}
                    >
                      <RefreshCw size={14} aria-hidden="true" />
                      {creatingLink ? 'Syncing...' : 'Sync Latest'}
                    </button>

                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={revoking}
                      onClick={async () => {
                        setRevoking(true);
                        setLinkFeedback(null);
                        try {
                          await onRevokeLink();
                          setLocalShareUrl(null);
                          setLinkFeedback({
                            tone: 'success',
                            text: 'Shareable link revoked. The previous URL is no longer accessible.',
                          });
                        } catch (err) {
                          setLinkFeedback({
                            tone: 'error',
                            text:
                              err instanceof Error
                                ? err.message
                                : 'Could not revoke shareable link.',
                          });
                        } finally {
                          setRevoking(false);
                        }
                      }}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                      {revoking ? 'Revoking...' : 'Stop Sharing Link'}
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {linkFeedback && (
            <div
              className={`banner ${
                linkFeedback.tone === 'error'
                  ? 'banner-error'
                  : 'banner-success'
              } small`}
              role={linkFeedback.tone === 'error' ? 'alert' : 'status'}
              style={{ marginTop: '0.7rem' }}
            >
              <span>{linkFeedback.text}</span>
            </div>
          )}
        </section>

        {/* Section 2: Live Collaborator Invite */}
        <section className="card" style={{ padding: '1rem' }}>
          <h2
            style={{
              margin: '0 0 0.35rem',
              fontSize: '1.02rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
            }}
          >
            <Users size={18} color="var(--accent)" aria-hidden="true" />
            2. Collaborate Live (Co-Track Checklists Together)
          </h2>
          <p className="small muted" style={{ margin: '0 0 0.85rem' }}>
            Invite another person by their Google email (for example, your
            student, spouse, or counselor). When they sign in with Google, they
            can view matches, check off checklist items, and add notes in real
            time.
          </p>

          {!isOwner ? (
            <p className="small muted" style={{ margin: 0 }}>
              Shared with you by <strong>{student.ownerEmail || 'profile owner'}</strong>.
              Only the profile owner can add or remove collaborators.
            </p>
          ) : (
            <>
              <form
                onSubmit={(e) => void handleInviteSubmit(e)}
                style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}
              >
                <label htmlFor="collaborator-email-input" className="visually-hidden">
                  Collaborator Google email address
                </label>
                <input
                  id="collaborator-email-input"
                  type="email"
                  required
                  value={collabEmail}
                  onChange={(e) => setCollabEmail(e.target.value)}
                  placeholder="Enter person's Google email (e.g. student@gmail.com)"
                  style={{ flex: '1 1 240px' }}
                />
                <button
                  type="submit"
                  className="btn btn-accent"
                  disabled={inviting || !collabEmail.trim()}
                >
                  <UserPlus size={16} aria-hidden="true" />
                  {inviting ? 'Inviting...' : 'Invite Person'}
                </button>
              </form>

              {collabFeedback && (
                <div
                  className={`banner ${
                    collabFeedback.tone === 'error'
                      ? 'banner-error'
                      : 'banner-success'
                  } small`}
                  role={collabFeedback.tone === 'error' ? 'alert' : 'status'}
                  style={{ marginTop: '0.7rem' }}
                >
                  <span>{collabFeedback.text}</span>
                </div>
              )}

              {collaborators.length > 0 && (
                <div style={{ marginTop: '0.75rem' }}>
                  <strong className="small">People with Live Access:</strong>
                  <div className="chip-list">
                    {collaborators.map((email) => (
                      <span key={email} className="chip chip-brand">
                        {email}
                        <button
                          type="button"
                          aria-label={`Remove collaborator ${email}`}
                          onClick={() => void onRemoveCollaborator(email)}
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
                </div>
              )}
            </>
          )}
        </section>

        {/* Section 3: Other Export Formats */}
        <section className="card" style={{ padding: '1rem' }}>
          <h2 style={{ margin: '0 0 0.65rem', fontSize: '1.02rem' }}>
            3. Export or Print Copy
          </h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={onPublishGoogleDoc}
              disabled={publishingDoc}
            >
              <FileSpreadsheet size={15} aria-hidden="true" />
              {publishingDoc
                ? 'Publishing...'
                : student.exportedDoc
                  ? 'Sync Google Doc'
                  : 'Publish to Google Docs'}
            </button>
            <button type="button" className="btn btn-sm" onClick={onExportCsv}>
              <Download size={15} aria-hidden="true" />
              Download CSV Spreadsheet
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => window.print()}
            >
              <Printer size={15} aria-hidden="true" />
              Print / Save PDF
            </button>
          </div>
        </section>
      </div>
    </ModalDialog>
  );
}
