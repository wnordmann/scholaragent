import { describe, expect, it, vi, beforeEach } from 'vitest';
import { act, render, screen, fireEvent } from '@testing-library/react';
import type { User } from 'firebase/auth';
import App from '../../App';
import { createBlankStudentProfile } from '../../services/rankingEngine';
import type { ScholarshipMatch, StudentProfile } from '../../types/scholarship';

const mocks = vi.hoisted(() => ({
  authCallback: null as ((user: User | null) => void) | null,
  studentsCallback: null as ((students: StudentProfile[]) => void) | null,
  scholarshipsCallback: null as ((items: ScholarshipMatch[]) => void) | null,
  saveScholarship: vi.fn().mockResolvedValue(undefined),
  saveStudentProfile: vi.fn().mockResolvedValue(undefined),
  updateStudentShareId: vi.fn().mockResolvedValue(undefined),
  publishSharedStudentList: vi.fn().mockResolvedValue({
    shareId: 'shr_abc123',
    shareUrl: 'https://college-scholarship-targeted.web.app/list/shr_abc123',
  }),
  inviteCollaborator: vi.fn().mockResolvedValue(undefined),
  removeCollaborator: vi.fn().mockResolvedValue(undefined),
  signInWithGoogle: vi.fn().mockResolvedValue({ uid: 'u1' }),
}));

vi.mock('../../services/authService', () => ({
  AuthSetupError: class extends Error {},
  subscribeToAuth: (cb: (user: User | null) => void) => {
    mocks.authCallback = cb;
    cb(null);
    return () => {};
  },
  signInWithGoogle: mocks.signInWithGoogle,
  signOutUser: vi.fn().mockResolvedValue(undefined),
  requestGoogleDriveFileToken: vi.fn().mockResolvedValue('tok_123'),
  clearCachedDriveToken: vi.fn(),
}));

vi.mock('../../services/catalogService', () => ({
  fetchCatalogScholarships: vi.fn().mockResolvedValue([]),
  fetchCatalogScholarshipById: vi.fn().mockResolvedValue(null),
  fetchSharedStudentList: vi.fn().mockResolvedValue(null),
  getCachedStudentShareId: vi.fn().mockReturnValue(null),
  setCachedStudentShareId: vi.fn(),
  matchCatalogToStudent: vi.fn().mockReturnValue([]),
  upsertCatalogScholarships: vi.fn(async (items: ScholarshipMatch[]) => items),
  publishSharedStudentList: mocks.publishSharedStudentList,
  revokeSharedStudentList: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../../services/firestoreService', () => ({
  DEFAULT_USER_PREFERENCES: {
    theme: 'system',
    defaultView: 'table',
    deadlineWarningDays: 14,
    selectedStudentId: null,
    preferredModel: 'gemini-2.5-flash',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  subscribeUserPreferences: (_uid: string, cb: (p: unknown) => void) => {
    cb({
      theme: 'system',
      defaultView: 'table',
      deadlineWarningDays: 14,
      selectedStudentId: 'stu_1',
      preferredModel: 'gemini-2.5-flash',
      updatedAt: '2026-12-01T00:00:00.000Z',
    });
    return () => {};
  },
  subscribeStudents: (_uid: string, cb: (s: StudentProfile[]) => void) => {
    mocks.studentsCallback = cb;
    cb([createBlankStudentProfile('stu_1', 'Maya Lin')]);
    return () => {};
  },
  subscribeCollaborationsForEmail: (_email: string, cb: (c: unknown[]) => void) => {
    cb([]);
    return () => {};
  },
  subscribeSingleStudent: () => () => {},
  inviteCollaborator: mocks.inviteCollaborator,
  removeCollaborator: mocks.removeCollaborator,
  subscribeScholarships: (
    _uid: string,
    _sid: string,
    cb: (items: ScholarshipMatch[]) => void,
  ) => {
    mocks.scholarshipsCallback = cb;
    cb([
      {
        id: 'sch_1',
        title: 'Austin STEM Scholars',
        provider: 'Austin Community Foundation',
        url: 'https://austin.example.org/stem',
        sourceUrls: [],
        awardAmountMin: 4000,
        awardAmountMax: 4000,
        awardDisplay: '$4,000',
        isRenewable: true,
        deadline: '2027-02-01',
        subScores: {
          eligibilityFit: 95,
          awardAmount: 82,
          winProbability: 90,
          effortScore: 85,
          deadlineFit: 80,
        },
        matchSummary: 'Strong local STEM match.',
        matchedCriteria: ['Austin'],
        verifyCriteria: ['GPA >= 3.5'],
        reusableEssayHint: 'Adapt Common App robotics essay.',
        groundingQueries: [],
        groundingSources: [],
        searchEntryPointHtml: null,
        status: 'saved',
        checklist: [
          {
            id: 'step_1',
            category: 'transcript',
            title: 'Upload high school transcript',
            completed: false,
          },
        ],
        notes: '',
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    ]);
    return () => {};
  },
  saveUserPreferences: vi.fn().mockResolvedValue(undefined),
  saveStudentProfile: mocks.saveStudentProfile,
  updateStudentShareId: mocks.updateStudentShareId,
  deleteStudentProfile: vi.fn().mockResolvedValue(undefined),
  saveScholarship: mocks.saveScholarship,
  saveScholarshipsBatch: vi.fn().mockResolvedValue(undefined),
  deleteScholarship: vi.fn().mockResolvedValue(undefined),
}));

describe('App UI flows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // jsdom doesn't implement HTMLDialogElement.showModal natively
    HTMLDialogElement.prototype.showModal = vi.fn(function (
      this: HTMLDialogElement,
    ) {
      this.setAttribute('open', '');
    });
    HTMLDialogElement.prototype.close = vi.fn(function (
      this: HTMLDialogElement,
    ) {
      this.removeAttribute('open');
    });
  });

  it('shows Google SSO sign-in view when signed out', () => {
    render(<App />);
    expect(
      screen.getByRole('button', { name: /sign in with google/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/upload college app/i)).toBeInTheDocument();
  });

  it('renders ranked scholarships, checklist toggle, and college app upload tab when signed in', async () => {
    render(<App />);
    act(() => {
      mocks.authCallback?.({
        uid: 'u1',
        email: 'parent@example.com',
        displayName: 'Maya Parent',
      } as User);
    });

    expect(await screen.findByText('Austin STEM Scholars')).toBeInTheDocument();
    expect(screen.getByText('Reusable Essay Match')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /win odds: high/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /effort: low/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /official link/i })).toHaveAttribute(
      'href',
      'https://austin.example.org/stem',
    );

    // Click High/Medium/Low badge to open Rating Breakdown explanation modal
    fireEvent.click(screen.getByRole('button', { name: /effort: low/i }));
    expect(
      await screen.findByText(/rating breakdown: austin stem scholars/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/application effort: low/i)).toBeInTheDocument();
    expect(
      screen.getByText(/quick & easy \(best!\)/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /got it/i }));

    // Open checklist dialog and toggle task
    fireEvent.click(screen.getByRole('button', { name: /checklist/i }));
    const checkbox = await screen.findByRole('checkbox', {
      name: /upload high school transcript/i,
    });
    fireEvent.click(checkbox);
    expect(mocks.saveScholarship).toHaveBeenCalledTimes(1);

    // Switch to Student Setup & Upload App tab
    fireEvent.click(
      screen.getByRole('button', { name: /student setup & upload app/i }),
    );
    expect(
      await screen.findByText(/quick-fill from college application/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/scholarship ranking weights/i),
    ).toBeInTheDocument();
  });

  it('requires entering a non-empty student name when adding a new student', async () => {
    render(<App />);
    act(() => {
      mocks.authCallback?.({
        uid: 'u1',
        email: 'parent@example.com',
        displayName: 'Maya Parent',
      } as User);
    });

    await screen.findByText('Austin STEM Scholars');

    fireEvent.click(screen.getByRole('button', { name: /add student/i }));
    const nameInput = await screen.findByLabelText(/student name/i);

    // Submitting blank or whitespace-only name is blocked
    fireEvent.change(nameInput, { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: /create student/i }));

    expect(
      await screen.findByText(/please enter a student name/i),
    ).toBeInTheDocument();
    expect(mocks.saveStudentProfile).not.toHaveBeenCalled();

    // Entering a valid name creates the student profile
    fireEvent.change(nameInput, { target: { value: '  Jordan Rivera  ' } });
    fireEvent.click(screen.getByRole('button', { name: /create student/i }));

    await vi.waitFor(() => {
      expect(mocks.saveStudentProfile).toHaveBeenCalledTimes(1);
    });
    expect(mocks.saveStudentProfile.mock.calls[0][1].displayName).toBe(
      'Jordan Rivera',
    );
  });

  it('opens Share Results dialog to create a shareable link and invite a collaborator by email', async () => {
    render(<App />);
    act(() => {
      mocks.authCallback?.({
        uid: 'u1',
        email: 'parent@example.com',
        displayName: 'Maya Parent',
      } as User);
    });

    await screen.findByText('Austin STEM Scholars');

    const shareButtons = screen.getAllByRole('button', { name: /share results/i });
    fireEvent.click(shareButtons[0]);

    expect(
      await screen.findByText(/share maya lin's results/i),
    ).toBeInTheDocument();

    // Create a shareable link and ensure the generated URL remains persistently displayed
    // even if Firestore emits a student snapshot without shareId
    fireEvent.click(
      screen.getByRole('button', { name: /create shareable link/i }),
    );

    const shareUrlInput = (await screen.findByLabelText(
      /shareable scholarship list url/i,
    )) as HTMLInputElement;
    expect(shareUrlInput.value).toBe(
      'https://college-scholarship-targeted.web.app/list/shr_abc123',
    );
    expect(mocks.publishSharedStudentList).toHaveBeenCalledTimes(1);
    expect(mocks.updateStudentShareId).toHaveBeenCalledWith(
      'u1',
      'stu_1',
      'shr_abc123',
    );

    act(() => {
      mocks.studentsCallback?.([createBlankStudentProfile('stu_1', 'Maya Lin')]);
    });
    expect(
      (
        screen.getByLabelText(
          /shareable scholarship list url/i,
        ) as HTMLInputElement
      ).value,
    ).toBe('https://college-scholarship-targeted.web.app/list/shr_abc123');

    // Invite a collaborator by email
    const emailInput = screen.getByLabelText(/collaborator google email address/i);
    fireEvent.change(emailInput, { target: { value: 'student@gmail.com' } });
    fireEvent.click(screen.getByRole('button', { name: /invite person/i }));

    await vi.waitFor(() => {
      expect(mocks.inviteCollaborator).toHaveBeenCalledTimes(1);
    });
    expect(mocks.inviteCollaborator.mock.calls[0][3]).toBe('student@gmail.com');
  });
});
