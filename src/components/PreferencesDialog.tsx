import { useEffect, useState, type FormEvent } from 'react';
import type {
  DashboardView,
  ThemePreference,
  UserPreferences,
} from '../types/scholarship';
import { ModalDialog } from './ModalDialog';

interface PreferencesDialogProps {
  open: boolean;
  preferences: UserPreferences;
  onClose: () => void;
  onSave: (prefs: UserPreferences) => Promise<void>;
}

export function PreferencesDialog({
  open,
  preferences,
  onClose,
  onSave,
}: PreferencesDialogProps) {
  const [draft, setDraft] = useState<UserPreferences>(preferences);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(preferences);
  }, [preferences]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        ...draft,
        updatedAt: new Date().toISOString(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Site Preferences"
      subtitle="Saved automatically to your Google account in Cloud Firestore."
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            form="site-preferences-form"
            className="btn btn-primary"
            disabled={saving}
          >
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </>
      }
    >
      <form
        id="site-preferences-form"
        onSubmit={(e) => void handleSubmit(e)}
        className="form-grid"
      >
        <div className="field">
          <label htmlFor="pref-theme">Color Theme</label>
          <select
            id="pref-theme"
            value={draft.theme}
            onChange={(e) =>
              setDraft((p) => ({
                ...p,
                theme: e.target.value as ThemePreference,
              }))
            }
          >
            <option value="system">Match Device (System)</option>
            <option value="light">Light Mode</option>
            <option value="dark">Dark Mode</option>
          </select>
        </div>

        <div className="field">
          <label htmlFor="pref-view">Default Scholarship View</label>
          <select
            id="pref-view"
            value={draft.defaultView}
            onChange={(e) =>
              setDraft((p) => ({
                ...p,
                defaultView: e.target.value as DashboardView,
              }))
            }
          >
            <option value="table">Ranked Match Table</option>
            <option value="board">Application Status Board</option>
          </select>
        </div>

        <div className="field">
          <label htmlFor="pref-deadline-days">
            Highlight &ldquo;Due Soon&rdquo; Within (Days)
          </label>
          <input
            id="pref-deadline-days"
            type="number"
            min={1}
            max={90}
            value={draft.deadlineWarningDays}
            onChange={(e) =>
              setDraft((p) => ({
                ...p,
                deadlineWarningDays: Number(e.target.value) || 14,
              }))
            }
          />
        </div>

        <div className="field">
          <label htmlFor="pref-model">Preferred Gemini AI Model</label>
          <select
            id="pref-model"
            value={draft.preferredModel}
            onChange={(e) =>
              setDraft((p) => ({ ...p, preferredModel: e.target.value }))
            }
          >
            <option value="gemini-2.5-flash">
              gemini-2.5-flash (Recommended · Broad Quota + Search Grounding)
            </option>
            <option value="gemini-2.5-flash-lite">
              gemini-2.5-flash-lite (High-Quota Fast)
            </option>
            <option value="gemini-3.5-flash-lite">
              gemini-3.5-flash-lite (Gemini 3.5 Efficiency)
            </option>
            <option value="gemini-3.8-flash">
              gemini-3.8-flash (Latest Flash · Paid Tier)
            </option>
            <option value="gemini-4-hydrogen">
              gemini-4-hydrogen (Gemini 4 Flagship · Paid Tier)
            </option>
          </select>
          <span className="field-hint">
            ScholarAgent automatically falls back to a supported model if a
            version changes.
          </span>
        </div>
      </form>
    </ModalDialog>
  );
}
