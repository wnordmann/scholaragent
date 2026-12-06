import { useState, type FormEvent } from 'react';
import { ExternalLink, ShieldCheck } from 'lucide-react';
import {
  FIREBASE_PROJECT_ID,
  getSavedAppCheckConfig,
  saveLocalAppCheckConfig,
  type AppCheckProviderType,
} from '../lib/firebase';
import { ModalDialog } from './ModalDialog';

interface FirebaseSetupGuideDialogProps {
  open: boolean;
  onClose: () => void;
}

export function FirebaseSetupGuideDialog({
  open,
  onClose,
}: FirebaseSetupGuideDialogProps) {
  const pid = FIREBASE_PROJECT_ID;
  const savedAppCheck = getSavedAppCheckConfig();
  const [siteKey, setSiteKey] = useState(savedAppCheck.siteKey);
  const [provider, setProvider] = useState<AppCheckProviderType>(
    savedAppCheck.provider,
  );

  const handleSaveAppCheck = (e: FormEvent) => {
    e.preventDefault();
    saveLocalAppCheckConfig(siteKey, provider);
    window.location.reload();
  };

  const steps = [
    {
      title: '1. Enable Google Sign-In (SSO Login)',
      description:
        'Open Authentication -> Sign-in method -> enable Google, select your support email, and click Save.',
      url: `https://console.firebase.google.com/project/${pid}/authentication/providers`,
      cta: 'Open Auth Providers',
    },
    {
      title: '2. Upgrade Project to Blaze + Enable Firebase AI Logic (Gemini & Vertex AI)',
      description:
        'Link Cloud Billing (Blaze includes 5,000 free Google Search Grounding requests/month), then open Firebase AI Logic and enable the Gemini Developer API AND the Vertex AI / Agent Platform Gemini API so Blaze billing is used directly (avoids AI Studio 429 free-tier caps).',
      url: `https://console.firebase.google.com/project/${pid}/ailogic`,
      cta: 'Open Firebase AI Logic',
    },
    {
      title: '3. Enable Google Drive API (for "Publish to Google Docs")',
      description:
        'Click Enable on the Google Drive API in Google Cloud Console. ScholarAgent uses the non-sensitive `drive.file` scope so it can only access docs it creates.',
      url: `https://console.cloud.google.com/apis/library/drive.googleapis.com?project=${pid}`,
      cta: 'Enable Google Drive API',
    },
  ];

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Firebase & Google Cloud Setup Guide"
      subtitle={`Project ID: ${pid} · Cloud Firestore & Hosting are deployed live`}
      footer={
        <button type="button" className="btn btn-primary" onClick={onClose}>
          Close Guide
        </button>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
        <div
          className="card"
          style={{
            padding: '1rem',
            borderColor: 'var(--brand)',
            background: 'var(--brand-soft)',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '0.5rem',
            }}
          >
            <strong style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
              <ShieldCheck size={17} color="var(--brand)" aria-hidden="true" />
              Connect Firebase App Check (Auto-Enforced by AI Logic)
            </strong>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
              <a
                href={`https://console.firebase.google.com/project/${pid}/appcheck/apis`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-sm"
              >
                App Check APIs
                <ExternalLink size={13} aria-hidden="true" />
              </a>
              <a
                href={`https://console.cloud.google.com/security/recaptcha?project=${pid}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-sm"
              >
                Create reCAPTCHA Key
                <ExternalLink size={13} aria-hidden="true" />
              </a>
              <a
                href={`https://console.firebase.google.com/project/${pid}/appcheck/apps`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-sm btn-primary"
              >
                Register Web App
                <ExternalLink size={13} aria-hidden="true" />
              </a>
            </div>
          </div>

          <p className="small muted" style={{ margin: '0.45rem 0 0.75rem' }}>
            Firebase AI Logic automatically enforces App Check on new projects.
            Either <strong>register a score-based Web reCAPTCHA Enterprise key</strong>{' '}
            for <code>{pid}.web.app</code> and paste its Site Key below, or click{' '}
            <strong>Unenforce</strong> on <em>Firebase AI Logic</em> under{' '}
            <strong>App Check → APIs</strong> while testing.
          </p>

          <form
            onSubmit={handleSaveAppCheck}
            className="form-grid"
            style={{ alignItems: 'end' }}
          >
            <div className="field">
              <label htmlFor="appcheck-site-key">reCAPTCHA Site Key</label>
              <input
                id="appcheck-site-key"
                type="text"
                value={siteKey}
                onChange={(e) => setSiteKey(e.target.value)}
                placeholder="Paste 6L... Site Key (leave blank to clear)"
                disabled={savedAppCheck.source === 'env'}
              />
            </div>

            <div className="field">
              <label htmlFor="appcheck-provider">Provider Type</label>
              <select
                id="appcheck-provider"
                value={provider}
                onChange={(e) =>
                  setProvider(e.target.value as AppCheckProviderType)
                }
                disabled={savedAppCheck.source === 'env'}
              >
                <option value="enterprise">reCAPTCHA Enterprise (Recommended)</option>
                <option value="v3">reCAPTCHA v3</option>
              </select>
            </div>

            <div>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={savedAppCheck.source === 'env'}
              >
                {savedAppCheck.source === 'env'
                  ? 'Configured via Build Env'
                  : 'Save & Reload App Check'}
              </button>
            </div>
          </form>
        </div>

        {steps.map((step) => (
          <div key={step.title} className="card" style={{ padding: '0.95rem' }}>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.5rem',
              }}
            >
              <strong>{step.title}</strong>
              <a
                href={step.url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-sm"
              >
                {step.cta}
                <ExternalLink size={14} aria-hidden="true" />
              </a>
            </div>
            <p className="small muted" style={{ margin: '0.4rem 0 0' }}>
              {step.description}
            </p>
          </div>
        ))}
      </div>
    </ModalDialog>
  );
}
