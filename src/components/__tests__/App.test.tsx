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
  parseCollegeApplication: vi.fn().mockResolvedValue({
    displayName: 'Maya Lin',
    graduationYear: 2027,
    educationLevel: 'High School Senior',
    gpaUnweighted: 3.92,
    gpaWeighted: 4.35,
    testScores: 'SAT 1480',
    intendedMajors: ['Computer Science'],
    targetColleges: ['UT Austin'],
    state: 'Texas',
    cityOrCounty: 'Austin',
    firstGeneration: true,
    financialNeed: 'High Financial Need / Pell Eligible',
    demographicsAndBackground: ['Women in STEM'],
    activitiesAndLeadership: ['Robotics Captain'],
    honorsAndAwards: ['AP Scholar'],
    existingEssayThemes: ['Mentoring middle-schoolers in robotics'],
    extractionNotes: [],
  }),
}));

vi.mock('../../services/applicationParserAgent', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../../services/applicationParserAgent')>();
  return {
    ...actual,
    parseCollegeApplication: mocks.parseCollegeApplication,
  };
});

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

  it('shows Common App export guide, auto-extracts dropped PDF, and returns to search on save', async () => {
    render(<App />);
    act(() => {
      mocks.authCallback?.({
        uid: 'u1',
        email: 'parent@example.com',
        displayName: 'Maya Parent',
      } as User);
    });

    await screen.findByText('Austin STEM Scholars');

    // Sparse blank student profile surfaces quick import CTA directly on the main tab
    fireEvent.click(
      screen.getByRole('button', { name: /import common app pdf/i }),
    );

    expect(
      await screen.findByText(/can scholaragent connect directly to common app/i),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(/how to download your common app preview pdf/i).length,
    ).toBeGreaterThanOrEqual(1);

    // Selecting a Common App PDF triggers automatic extraction without a second button click
    const fileInput = document.getElementById(
      'college-app-file-input',
    ) as HTMLInputElement;
    const pdfFile = new File(['%PDF-1.4 mock'], 'CommonAppPreview.pdf', {
      type: 'application/pdf',
    });
    fireEvent.change(fileInput, { target: { files: [pdfFile] } });

    expect(
      await screen.findByText(/extracted profile preview/i),
    ).toBeInTheDocument();
    expect(mocks.parseCollegeApplication).toHaveBeenCalledTimes(1);

    fireEvent.click(
      screen.getByRole('button', {
        name: /save to profile & search scholarships/i,
      }),
    );

    await vi.waitFor(() => {
      expect(mocks.saveStudentProfile).toHaveBeenCalledTimes(1);
    });
    expect(mocks.saveStudentProfile.mock.calls[0][1].state).toBe('Texas');
    expect(mocks.saveStudentProfile.mock.calls[0][1].intendedMajors).toEqual([
      'Computer Science',
    ]);
    // Returned to main scholarships view automatically
    expect(
      await screen.findByText(/scholarship discovery & shared database/i),
    ).toBeInTheDocument();
  });

  it('guides a user from Optional Upload through the 2-Minute Student Interview and saves answers', async () => {
    render(<App />);
    act(() => {
      mocks.authCallback?.({
        uid: 'u1',
        email: 'parent@example.com',
        displayName: 'Maya Parent',
      } as User);
    });

    await screen.findByText('Austin STEM Scholars');

    // Launch the 2-Minute Student Interview from the main dashboard banner
    fireEvent.click(
      screen.getByRole('button', { name: /start 2-min student interview/i }),
    );

    // Starts on Step 1 of 6: Optional Upload with Common App directions right beneath the upload button
    expect(
      await screen.findByText(/step 1 of 6: optional: upload a file first/i),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(/how to download your common app preview pdf/i).length,
    ).toBeGreaterThanOrEqual(2);

    // Skip optional upload to enter Q&A Step 2 (Location)
    fireEvent.click(
      screen.getByRole('button', {
        name: /skip upload — start 2-minute q&a/i,
      }),
    );
    expect(
      await screen.findByText(/step 2 of 6: where & when are you studying/i),
    ).toBeInTheDocument();

    const stateInput = document.getElementById('wiz-state') as HTMLInputElement;
    fireEvent.change(stateInput, { target: { value: 'Texas' } });
    fireEvent.click(screen.getByRole('button', { name: /next step/i }));

    // Step 3: Academics & Future Major
    expect(
      await screen.findByText(/step 3 of 6: academics & future major/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /3\.8 – 4\.0/i }));

    // Verify AP Courses and Honors Classes chips can be selected AND unselected
    const apChip = screen.getByRole('button', { name: /ap courses/i });
    const honorsChip = screen.getByRole('button', { name: /honors classes/i });
    fireEvent.click(apChip);
    fireEvent.click(honorsChip);
    expect(apChip).toHaveAttribute('aria-pressed', 'true');
    expect(honorsChip).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(apChip);
    fireEvent.click(honorsChip);
    expect(apChip).toHaveAttribute('aria-pressed', 'false');
    expect(honorsChip).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(
      screen.getByRole('button', { name: /computer science & tech/i }),
    );
    fireEvent.click(screen.getByRole('button', { name: /next step/i }));

    // Step 4: Activities
    expect(
      await screen.findByText(/step 4 of 6: activities, service & honors/i),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: /robotics \/ coding \/ stem club/i }),
    );
    fireEvent.click(screen.getByRole('button', { name: /next step/i }));

    // Step 5: Eligibility Boosters
    expect(
      await screen.findByText(/step 5 of 6: scholarship eligibility boosters/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /women in stem/i }));
    fireEvent.click(screen.getByRole('button', { name: /next step/i }));

    // Step 6: Essay Story Hooks & Finish
    expect(
      await screen.findByText(/step 6 of 6: essay story hooks & priorities/i),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', {
        name: /leadership or mentoring younger students/i,
      }),
    );
    fireEvent.click(
      screen.getByRole('button', {
        name: /finish interview & search scholarships/i,
      }),
    );

    await vi.waitFor(() => {
      expect(mocks.saveStudentProfile).toHaveBeenCalledTimes(1);
    });
    const saved = mocks.saveStudentProfile.mock.calls[0][1] as StudentProfile;
    expect(saved.state).toBe('Texas');
    expect(saved.gpaUnweighted).toBe(3.9);
    expect(saved.intendedMajors).toContain('Computer Science & Tech');
    expect(saved.activitiesAndLeadership).toContain(
      'Robotics / Coding / STEM Club',
    );
    expect(saved.demographicsAndBackground).toContain('Women in STEM');
    expect(saved.existingEssayThemes).toContain(
      'Leadership or mentoring younger students',
    );

    expect(
      await screen.findByText(/scholarship discovery & shared database/i),
    ).toBeInTheDocument();
  });
});
