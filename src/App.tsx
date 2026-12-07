import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { Award, MessageSquareText, Search, Upload, UserCheck } from 'lucide-react';
import {
  AuthSetupError,
  clearCachedDriveToken,
  requestGoogleDriveFileToken,
  signInWithGoogle,
  signOutUser,
  subscribeToAuth,
} from './services/authService';
import {
  fetchCatalogScholarships,
  getCachedStudentShareId,
  matchCatalogToStudent,
  publishSharedStudentList,
  revokeSharedStudentList,
  setCachedStudentShareId,
  upsertCatalogScholarships,
} from './services/catalogService';
import {
  DEFAULT_USER_PREFERENCES,
  deleteScholarship,
  deleteStudentProfile,
  inviteCollaborator,
  removeCollaborator,
  saveScholarship,
  saveScholarshipsBatch,
  saveStudentProfile,
  saveUserPreferences,
  subscribeCollaborationsForEmail,
  subscribeScholarships,
  subscribeSingleStudent,
  subscribeStudents,
  subscribeUserPreferences,
  updateStudentShareId,
} from './services/firestoreService';
import {
  downloadScholarshipsCsv,
  publishToGoogleDocs,
} from './services/googleDocsExport';
import {
  applyParsedApplicationToProfile,
  buildCatalogSlug,
  createBlankStudentProfile,
  getScholarshipPermalink,
  isStudentProfileSparse,
  mergeDiscoveredScholarships,
  rankScholarships,
} from './services/rankingEngine';
import {
  deepRefreshChecklist,
  researchSingleScholarship,
  runScholarshipDiscoveryAgent,
} from './services/scholarshipAgent';
import type {
  ApplicationStatus,
  CatalogScholarship,
  CollaborationInvite,
  DashboardView,
  GroundingSource,
  ParsedApplicationPreview,
  ProfileMergeMode,
  RankedScholarship,
  RankingWeights,
  ScholarshipMatch,
  StudentProfile,
  UserPreferences,
} from './types/scholarship';
import { AgentSearchPanel } from './components/AgentSearchPanel';
import { ApplicationUploadCard } from './components/ApplicationUploadCard';
import { CreateStudentDialog } from './components/CreateStudentDialog';
import { FirebaseSetupGuideDialog } from './components/FirebaseSetupGuideDialog';
import { HeaderBar } from './components/HeaderBar';
import { LandingSignIn } from './components/LandingSignIn';
import { PreferencesDialog } from './components/PreferencesDialog';
import { ScholarshipDetailDialog } from './components/ScholarshipDetailDialog';
import { ScholarshipRankingView } from './components/ScholarshipRankingView';
import { ScoreGuideDialog, type ScoreGuideTarget } from './components/ScoreGuideDialog';
import { ShareResultsDialog } from './components/ShareResultsDialog';
import { SharedListView } from './components/SharedListView';
import { SharedScholarshipView } from './components/SharedScholarshipView';
import { StudentInterviewWizard } from './components/StudentInterviewWizard';
import { StudentProfileForm } from './components/StudentProfileForm';

type WorkspaceTab = 'scholarships' | 'profile';

function generateStudentId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `stu_${crypto.randomUUID().slice(0, 10)}`;
  }
  return `stu_${Math.random().toString(36).slice(2, 12)}`;
}

function parsePublicRoute(pathname: string):
  | { type: 'scholarship'; catalogId: string }
  | { type: 'list'; shareId: string }
  | { type: 'app' } {
  const sMatch = pathname.match(/^\/s\/([a-z0-9-]+)\/?$/i);
  if (sMatch) {
    return { type: 'scholarship', catalogId: decodeURIComponent(sMatch[1]) };
  }
  const listMatch = pathname.match(/^\/list\/([a-zA-Z0-9_-]+)\/?$/);
  if (listMatch) {
    return { type: 'list', shareId: decodeURIComponent(listMatch[1]) };
  }
  return { type: 'app' };
}

export function App() {
  const [route, setRoute] = useState(() =>
    parsePublicRoute(
      typeof window !== 'undefined' ? window.location.pathname : '/',
    ),
  );

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<{
    message: string;
    consoleUrl?: string;
  } | null>(null);

  const [preferences, setPreferences] = useState<UserPreferences>(
    DEFAULT_USER_PREFERENCES,
  );
  const [ownStudents, setOwnStudents] = useState<StudentProfile[]>([]);
  const [ownStudentsLoaded, setOwnStudentsLoaded] = useState(false);
  const [collabInvites, setCollabInvites] = useState<CollaborationInvite[]>([]);
  const [sharedStudentsMap, setSharedStudentsMap] = useState<
    Record<string, StudentProfile>
  >({});
  const [activeStudentId, setActiveStudentId] = useState<string | null>(null);
  const [createStudentOpen, setCreateStudentOpen] = useState(false);
  const [liveWeightsOverride, setLiveWeightsOverride] =
    useState<RankingWeights | null>(null);

  const [scholarships, setScholarships] = useState<ScholarshipMatch[]>([]);
  const [selectedScholarshipId, setSelectedScholarshipId] = useState<
    string | null
  >(null);
  const [catalogCache, setCatalogCache] = useState<CatalogScholarship[]>([]);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('scholarships');
  const [interviewLaunch, setInterviewLaunch] = useState<{
    key: number;
    skipUploadStep: boolean;
  } | null>(null);
  const [viewMode, setViewMode] = useState<DashboardView>('table');
  const [prefsDialogOpen, setPrefsDialogOpen] = useState(false);
  const [setupGuideOpen, setSetupGuideOpen] = useState(false);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [scoreGuideOpen, setScoreGuideOpen] = useState(false);
  const [scoreGuideTarget, setScoreGuideTarget] =
    useState<ScoreGuideTarget | null>(null);

  const [isSearching, setIsSearching] = useState(false);
  const [agentProgressText, setAgentProgressText] = useState('');
  const [agentProgressPercent, setAgentProgressPercent] = useState(0);
  const [lastQueries, setLastQueries] = useState<string[]>([]);
  const [lastSources, setLastSources] = useState<GroundingSource[]>([]);
  const [lastSearchEntryPointHtml, setLastSearchEntryPointHtml] = useState<
    string | null
  >(null);
  const [searchWarning, setSearchWarning] = useState<string | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [refreshingChecklist, setRefreshingChecklist] = useState(false);

  const [publishingDoc, setPublishingDoc] = useState(false);
  const [sharingList, setSharingList] = useState(false);
  const [toast, setToast] = useState<{
    tone: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  useEffect(() => {
    const onPopState = () => {
      setRoute(parsePublicRoute(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateHome = () => {
    if (typeof window !== 'undefined' && window.location.pathname !== '/') {
      window.history.pushState({}, '', '/');
    }
    setRoute({ type: 'app' });
  };

  useEffect(() => {
    document.documentElement.dataset.theme = preferences.theme;
  }, [preferences.theme]);

  useEffect(() => {
    const unsub = subscribeToAuth((nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (route.type !== 'app' || !user) {
      setCatalogCache([]);
      return;
    }
    void fetchCatalogScholarships()
      .then(setCatalogCache)
      .catch(() => {});
  }, [route.type, user]);

  // Subscribe to user's own preferences, own student profiles, and shared collaborations
  useEffect(() => {
    if (route.type !== 'app') {
      return;
    }
    if (!user) {
      setOwnStudents([]);
      setOwnStudentsLoaded(false);
      setCollabInvites([]);
      setSharedStudentsMap({});
      setScholarships([]);
      setActiveStudentId(null);
      setCreateStudentOpen(false);
      return;
    }

    const unsubPrefs = subscribeUserPreferences(
      user.uid,
      (prefs) => {
        setPreferences(prefs);
        setViewMode(prefs.defaultView);
        if (prefs.selectedStudentId) {
          setActiveStudentId((prev) => prev ?? prefs.selectedStudentId);
        }
      },
      (err) =>
        setToast({
          tone: 'error',
          text: `Could not load preferences: ${err.message}`,
        }),
    );

    const unsubStudents = subscribeStudents(
      user.uid,
      (list) => {
        setOwnStudents(list);
        setOwnStudentsLoaded(true);
      },
      (err) =>
        setToast({
          tone: 'error',
          text: `Could not load student profiles: ${err.message}`,
        }),
    );

    const unsubCollabs = user.email
      ? subscribeCollaborationsForEmail(
          user.email,
          setCollabInvites,
          () => {},
        )
      : () => {};

    return () => {
      unsubPrefs();
      unsubStudents();
      unsubCollabs();
    };
  }, [route.type, user]);

  // Subscribe to each shared student profile invited via email
  useEffect(() => {
    if (route.type !== 'app' || !user || collabInvites.length === 0) {
      setSharedStudentsMap({});
      return;
    }

    const unsubs = collabInvites.map((invite) =>
      subscribeSingleStudent(
        invite.ownerUid,
        invite.studentId,
        invite.ownerEmail,
        (student) => {
          setSharedStudentsMap((prev) => {
            const next = { ...prev };
            if (student) {
              next[student.id] = student;
            } else {
              delete next[invite.studentId];
            }
            return next;
          });
        },
        () => {},
      ),
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [route.type, user, collabInvites]);

  const students = useMemo(() => {
    const shared = Object.values(sharedStudentsMap).filter(
      (s) => !ownStudents.some((own) => own.id === s.id),
    );
    return [...ownStudents, ...shared];
  }, [ownStudents, sharedStudentsMap]);

  // Keep activeStudentId valid and prompt to create a first student only when user has 0 own & 0 shared students
  useEffect(() => {
    if (!user || !ownStudentsLoaded) return;
    if (students.length === 0) {
      setActiveStudentId(null);
      setCreateStudentOpen(true);
    } else {
      setActiveStudentId((prev) => {
        if (prev && students.some((s) => s.id === prev)) return prev;
        return students[0].id;
      });
    }
  }, [user, ownStudentsLoaded, students]);

  const activeStudent = useMemo(
    () => students.find((s) => s.id === activeStudentId) ?? students[0] ?? null,
    [students, activeStudentId],
  );

  const activeOwnerUid = activeStudent?.ownerUid ?? user?.uid ?? null;
  const isOwnerOfActiveStudent = Boolean(
    user && activeStudent && (!activeStudent.ownerUid || activeStudent.ownerUid === user.uid),
  );

  useEffect(() => {
    setLiveWeightsOverride(null);
  }, [activeStudent?.id]);

  // Subscribe to active student's scholarships (supports both own and shared students)
  useEffect(() => {
    if (route.type !== 'app' || !activeOwnerUid || !activeStudent) {
      setScholarships([]);
      return;
    }
    return subscribeScholarships(
      activeOwnerUid,
      activeStudent.id,
      setScholarships,
      (err) =>
        setToast({
          tone: 'error',
          text: `Could not load scholarships: ${err.message}`,
        }),
    );
  }, [route.type, activeOwnerUid, activeStudent?.id]);

  const effectiveWeights =
    liveWeightsOverride ?? activeStudent?.weights ?? {
      eligibilityFit: 35,
      awardAmount: 20,
      winProbability: 20,
      effortScore: 15,
      deadlineFit: 10,
    };

  const rankedScholarships = useMemo(
    () =>
      rankScholarships(
        scholarships,
        effectiveWeights,
        preferences.deadlineWarningDays,
      ),
    [scholarships, effectiveWeights, preferences.deadlineWarningDays],
  );

  const selectedScholarship = useMemo(
    () =>
      rankedScholarships.find((s) => s.id === selectedScholarshipId) ?? null,
    [rankedScholarships, selectedScholarshipId],
  );

  const kpis = useMemo(() => {
    const active = rankedScholarships.filter((s) => s.status !== 'archived');
    const inProgressCount = active.filter(
      (s) => s.status === 'in_progress' || s.status === 'submitted',
    ).length;
    const totalPotential = active.reduce(
      (sum, s) => sum + (s.awardAmountMax ?? s.awardAmountMin ?? 0),
      0,
    );
    const nextDue = active
      .filter((s) => s.daysUntilDeadline !== null && s.daysUntilDeadline >= 0)
      .sort(
        (a, b) => (a.daysUntilDeadline ?? 9999) - (b.daysUntilDeadline ?? 9999),
      )[0];

    return {
      totalCount: active.length,
      inProgressCount,
      totalPotential,
      nextDeadlineLabel: nextDue
        ? `${nextDue.deadline} (${nextDue.daysUntilDeadline}d)`
        : 'None scheduled',
    };
  }, [rankedScholarships]);

  const syncActiveSharedLinkIfEnabled = (nextScholarships: ScholarshipMatch[]) => {
    if (!user || !activeStudent || !isOwnerOfActiveStudent) {
      return;
    }
    const existingShareId =
      activeStudent.shareId || getCachedStudentShareId(activeStudent.id);
    if (!existingShareId) {
      return;
    }
    const nextRanked = rankScholarships(
      nextScholarships,
      effectiveWeights,
      preferences.deadlineWarningDays,
    );
    void publishSharedStudentList(
      user.uid,
      { ...activeStudent, shareId: existingShareId, weights: effectiveWeights },
      nextRanked,
    ).catch(() => {});
  };

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      if (err instanceof AuthSetupError) {
        setAuthError({ message: err.message, consoleUrl: err.consoleUrl });
      } else {
        setAuthError({
          message: err instanceof Error ? err.message : 'Sign-in failed.',
        });
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSelectStudent = (studentId: string) => {
    setActiveStudentId(studentId);
    setSelectedScholarshipId(null);
    if (user) {
      void saveUserPreferences(user.uid, {
        ...preferences,
        selectedStudentId: studentId,
      });
    }
  };

  const handleOpenCreateStudent = () => {
    setCreateStudentOpen(true);
  };

  const openInterviewWizard = (skipUploadStep = false) => {
    setInterviewLaunch((prev) => ({
      key: (prev?.key ?? 0) + 1,
      skipUploadStep,
    }));
    setActiveTab('profile');
  };

  const handleCreateStudentSubmit = async (input: {
    displayName: string;
    educationLevel: string;
    graduationYear: number;
    parsedPreview?: ParsedApplicationPreview;
  }) => {
    if (!user) return;
    const base: StudentProfile = {
      ...createBlankStudentProfile(generateStudentId(), input.displayName),
      educationLevel: input.educationLevel,
      graduationYear: input.graduationYear,
    };
    const next: StudentProfile = input.parsedPreview
      ? {
          ...applyParsedApplicationToProfile(
            base,
            input.parsedPreview,
            'overwrite',
          ),
          displayName: input.displayName,
          educationLevel: input.educationLevel,
          graduationYear: input.graduationYear,
        }
      : base;
    await saveStudentProfile(user.uid, next);
    setActiveStudentId(next.id);
    setCreateStudentOpen(false);
    const hasCoreProfile = Boolean(
      input.parsedPreview &&
        next.intendedMajors.length > 0 &&
        next.activitiesAndLeadership.length > 0,
    );
    if (hasCoreProfile) {
      setActiveTab('scholarships');
    } else {
      openInterviewWizard(Boolean(input.parsedPreview));
    }
    void saveUserPreferences(user.uid, {
      ...preferences,
      selectedStudentId: next.id,
    });
    setToast({
      tone: 'success',
      text: hasCoreProfile
        ? `Created "${next.displayName}" from your uploaded college application! Run Match Saved Database or AI Web Search below.`
        : input.parsedPreview
          ? `Created "${next.displayName}" with details from your upload! Finish the remaining questions in the 2-Minute Interview below.`
          : `Created profile "${next.displayName}". Upload a file (optional) or skip straight into the 2-Minute Student Interview below!`,
    });
  };

  const handleSaveProfile = async (updated: StudentProfile) => {
    if (!user || !isOwnerOfActiveStudent) return;
    await saveStudentProfile(user.uid, updated);
    setLiveWeightsOverride(null);
  };

  const handleApplyParsedApplication = (
    preview: ParsedApplicationPreview,
    mode: ProfileMergeMode,
    options?: { goToSearch?: boolean; startInterview?: boolean },
  ) => {
    if (!user || !activeStudent || !isOwnerOfActiveStudent) return;
    const merged = applyParsedApplicationToProfile(activeStudent, preview, mode);
    void saveStudentProfile(user.uid, merged);
    if (options?.goToSearch) {
      setActiveTab('scholarships');
    } else if (options?.startInterview) {
      openInterviewWizard(true);
    }
    setToast({
      tone: 'success',
      text: options?.goToSearch
        ? 'College application details saved! Run Match Saved Database or AI Web Search below.'
        : options?.startInterview
          ? 'Uploaded details saved! Finish any remaining gaps in the 2-Minute Student Interview below.'
          : 'College application details applied and saved! Review any fields below or match scholarships.',
    });
  };

  const handleDeleteStudent = async (studentId: string) => {
    if (!user || ownStudents.length <= 1 || !isOwnerOfActiveStudent) return;
    await deleteStudentProfile(user.uid, studentId);
    const remaining = students.filter((s) => s.id !== studentId);
    setActiveStudentId(remaining[0]?.id ?? null);
    setToast({ tone: 'info', text: 'Student profile deleted.' });
  };

  const handleExplainRating = (scholarship: RankedScholarship | null) => {
    setScoreGuideTarget(
      scholarship
        ? {
            title: scholarship.title,
            compositeScore: scholarship.compositeScore,
            subScores: scholarship.subScores,
            reusableEssayHint: scholarship.reusableEssayHint,
          }
        : null,
    );
    setScoreGuideOpen(true);
  };

  const handleCopyStaticLink = async (scholarship: RankedScholarship) => {
    const catalogId =
      scholarship.catalogId ||
      buildCatalogSlug(scholarship.title, scholarship.provider);
    const permalink = getScholarshipPermalink(catalogId);

    // Copy immediately during the click gesture before awaiting Firestore writes
    let copiedToClipboard = false;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(permalink);
        copiedToClipboard = true;
      } catch {
        copiedToClipboard = false;
      }
    }

    if (activeOwnerUid && activeStudent) {
      try {
        const [cataloged] = await upsertCatalogScholarships(
          [scholarship],
          activeStudent,
        );
        if (!scholarship.catalogId && cataloged) {
          await saveScholarship(activeOwnerUid, activeStudent.id, cataloged);
        }
        void fetchCatalogScholarships().then(setCatalogCache).catch(() => {});
      } catch {
        // Proceed with toast feedback
      }
    }

    setToast({
      tone: copiedToClipboard ? 'success' : 'info',
      text: copiedToClipboard
        ? `Copied unique shareable link: ${permalink}`
        : `Shareable static link: ${permalink}`,
    });
  };

  const handleCreateOrSyncShareLink = async (): Promise<string> => {
    if (!user || !activeStudent || !isOwnerOfActiveStudent) {
      throw new Error('Only the profile owner can create or sync a shareable link.');
    }
    setSharingList(true);
    try {
      if (scholarships.length > 0) {
        await upsertCatalogScholarships(scholarships, activeStudent).catch(
          () => {},
        );
      }
      const { shareId, shareUrl } = await publishSharedStudentList(
        user.uid,
        { ...activeStudent, weights: effectiveWeights },
        rankedScholarships,
      );

      setCachedStudentShareId(activeStudent.id, shareId);
      setOwnStudents((prev) =>
        prev.map((s) => (s.id === activeStudent.id ? { ...s, shareId } : s)),
      );

      if (activeStudent.shareId !== shareId) {
        try {
          await updateStudentShareId(user.uid, activeStudent.id, shareId);
        } catch {
          // /sharedLists/{shareId} is already live and cached locally
        }
      }

      setToast({
        tone: 'success',
        text: `Shareable link is live and synced! Click "Copy Link" or "Send via Email" inside Share Results.`,
      });
      return shareUrl;
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Could not publish shareable list URL.';
      setToast({
        tone: 'error',
        text: message,
      });
      throw new Error(message);
    } finally {
      setSharingList(false);
    }
  };

  const handleRevokeShareLink = async () => {
    if (!user || !activeStudent || !isOwnerOfActiveStudent) {
      return;
    }
    const existingShareId =
      activeStudent.shareId || getCachedStudentShareId(activeStudent.id);
    if (!existingShareId) {
      return;
    }
    await revokeSharedStudentList(existingShareId, activeStudent.id);
    setCachedStudentShareId(activeStudent.id, null);
    setOwnStudents((prev) =>
      prev.map((s) =>
        s.id === activeStudent.id ? { ...s, shareId: null } : s,
      ),
    );
    try {
      await updateStudentShareId(user.uid, activeStudent.id, null);
    } catch {
      // Shared list document is already deleted
    }
    setToast({
      tone: 'info',
      text: 'Shareable link revoked. Anyone visiting the old URL will no longer see this list.',
    });
  };

  const handleInviteCollaborator = async (email: string) => {
    if (!user || !activeStudent || !isOwnerOfActiveStudent) return;
    await inviteCollaborator(
      user.uid,
      user.email ?? user.displayName ?? 'Owner',
      activeStudent,
      email,
    );
  };

  const handleRemoveCollaborator = async (email: string) => {
    if (!user || !activeStudent || !isOwnerOfActiveStudent) return;
    await removeCollaborator(user.uid, activeStudent, email);
    setToast({ tone: 'info', text: `Removed live access for ${email}.` });
  };

  const handleMatchDatabase = async () => {
    if (!activeOwnerUid || !activeStudent) return;
    setIsSearching(true);
    setSearchWarning(null);
    setSearchError(null);
    setAgentProgressPercent(40);
    setAgentProgressText(
      'Matching shared scholarship database (0 AI searches)...',
    );
    try {
      const catalog = await fetchCatalogScholarships();
      setCatalogCache(catalog);
      const matched = matchCatalogToStudent(catalog, activeStudent);
      if (matched.length === 0) {
        setToast({
          tone: 'info',
          text:
            catalog.length === 0
              ? 'The shared scholarship database is empty so far—run one AI Web Search to start filling it!'
              : 'No new matching scholarships found in the database for this profile—run AI Web Search to discover fresh awards.',
        });
        return;
      }

      const { merged, addedCount, updatedCount } = mergeDiscoveredScholarships(
        scholarships,
        matched.slice(
          0,
          Math.max(12, activeStudent.searchPreferences.maxResultsPerRun),
        ),
      );
      await saveScholarshipsBatch(activeOwnerUid, activeStudent.id, merged);
      syncActiveSharedLinkIfEnabled(merged);
      setActiveTab('scholarships');
      setToast({
        tone: 'success',
        text: `Matched from Shared Database (0 AI searches used): added ${addedCount} new match(es) and updated ${updatedCount} existing match(es).`,
      });
    } catch (err) {
      setSearchError(
        err instanceof Error
          ? err.message
          : 'Could not search the shared scholarship database.',
      );
    } finally {
      setIsSearching(false);
      setAgentProgressPercent(100);
    }
  };

  const handleRunDiscovery = async (customFocus?: string) => {
    if (!activeOwnerUid || !activeStudent) return;
    setIsSearching(true);
    setSearchWarning(null);
    setSearchError(null);
    setAgentProgressPercent(10);
    setAgentProgressText('Checking saved scholarship database before AI search...');
    try {
      const existingTitles = Array.from(
        new Set([
          ...scholarships.map((s) => s.title),
          ...catalogCache.slice(0, 25).map((c) => c.title),
        ]),
      );

      const result = await runScholarshipDiscoveryAgent(activeStudent, {
        preferredModel: preferences.preferredModel,
        customFocus,
        excludeTitles: existingTitles,
        onProgress: (text, pct) => {
          setAgentProgressText(text);
          setAgentProgressPercent(pct);
        },
      });
      setLastQueries(result.queriesExecuted);
      setLastSources(result.sources);
      setLastSearchEntryPointHtml(result.searchEntryPointHtml);
      setSearchWarning(result.quotaWarning ?? null);

      const cataloged = await upsertCatalogScholarships(
        result.scholarships,
        activeStudent,
      ).catch(() => result.scholarships);

      void fetchCatalogScholarships().then(setCatalogCache).catch(() => {});

      const { merged, addedCount, updatedCount } = mergeDiscoveredScholarships(
        scholarships,
        cataloged,
      );
      await saveScholarshipsBatch(activeOwnerUid, activeStudent.id, merged);
      syncActiveSharedLinkIfEnabled(merged);
      setActiveTab('scholarships');
      setToast({
        tone: 'success',
        text: `AI discovery complete (${result.modelUsed}): added ${addedCount} new match(es), refreshed ${updatedCount}, and saved them to the shared database for reuse.`,
      });
    } catch (err) {
      setSearchError(
        err instanceof Error ? err.message : 'Scholarship discovery failed.',
      );
    } finally {
      setIsSearching(false);
    }
  };

  const handleResearchSingle = async (urlOrName: string) => {
    if (!activeOwnerUid || !activeStudent) return;
    setIsSearching(true);
    setSearchWarning(null);
    setSearchError(null);
    setAgentProgressPercent(45);
    setAgentProgressText(`Researching "${urlOrName}" via Google Search...`);
    try {
      const found = await researchSingleScholarship(
        activeStudent,
        urlOrName,
        preferences.preferredModel,
      );
      const [cataloged] = await upsertCatalogScholarships(
        [found],
        activeStudent,
      ).catch(() => [found]);
      void fetchCatalogScholarships().then(setCatalogCache).catch(() => {});

      const { merged } = mergeDiscoveredScholarships(scholarships, [cataloged]);
      await saveScholarshipsBatch(activeOwnerUid, activeStudent.id, merged);
      syncActiveSharedLinkIfEnabled(merged);
      setActiveTab('scholarships');
      setToast({
        tone: 'success',
        text: `Analyzed "${found.title}", saved it to the shared database, and generated its checklist.`,
      });
    } catch (err) {
      setSearchError(
        err instanceof Error
          ? err.message
          : 'Could not analyze that scholarship.',
      );
    } finally {
      setIsSearching(false);
      setAgentProgressPercent(100);
    }
  };

  const handleSaveCatalogItemToTracker = async (
    catalogItem: CatalogScholarship,
  ) => {
    let activeUser = user;
    if (!activeUser) {
      activeUser = await signInWithGoogle();
    }
    const targetStudent =
      activeStudent ??
      createBlankStudentProfile(
        generateStudentId(),
        activeUser.displayName?.split(' ')[0] || 'My Student',
      );
    const targetOwner = targetStudent.ownerUid ?? activeUser.uid;
    if (!activeStudent) {
      await saveStudentProfile(activeUser.uid, targetStudent);
    }
    const [matched] = matchCatalogToStudent([catalogItem], targetStudent);
    if (matched) {
      await saveScholarship(targetOwner, targetStudent.id, matched);
    }
  };

  const handleUpdateScholarship = async (updated: ScholarshipMatch) => {
    if (!activeOwnerUid || !activeStudent) return;
    await saveScholarship(activeOwnerUid, activeStudent.id, updated);
    const nextList = scholarships.map((s) =>
      s.id === updated.id ? updated : s,
    );
    syncActiveSharedLinkIfEnabled(nextList);
  };

  const handleChangeStatus = (id: string, status: ApplicationStatus) => {
    const target = scholarships.find((s) => s.id === id);
    if (!target) return;
    void handleUpdateScholarship({
      ...target,
      status,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleDeleteScholarship = (id: string) => {
    if (!activeOwnerUid || !activeStudent || !isOwnerOfActiveStudent) return;
    if (selectedScholarshipId === id) setSelectedScholarshipId(null);
    void deleteScholarship(activeOwnerUid, activeStudent.id, id);
    syncActiveSharedLinkIfEnabled(scholarships.filter((s) => s.id !== id));
  };

  const handleDeepRefreshChecklist = async (target: ScholarshipMatch) => {
    if (!activeOwnerUid || !activeStudent) return;
    setRefreshingChecklist(true);
    try {
      const refreshed = await deepRefreshChecklist(
        activeStudent,
        target,
        preferences.preferredModel,
      );
      const next: ScholarshipMatch = {
        ...target,
        deadline: refreshed.deadline,
        verifyCriteria: refreshed.verifyCriteria,
        reusableEssayHint: refreshed.reusableEssayHint,
        checklist: refreshed.checklist,
        groundingSources:
          refreshed.sources.length > 0
            ? refreshed.sources
            : target.groundingSources,
        updatedAt: new Date().toISOString(),
      };
      await saveScholarship(activeOwnerUid, activeStudent.id, next);
      void upsertCatalogScholarships([next], activeStudent).catch(() => {});
      setToast({
        tone: 'success',
        text: `Refreshed checklist for "${target.title}" from official sources.`,
      });
    } catch (err) {
      setToast({
        tone: 'error',
        text:
          err instanceof Error ? err.message : 'Checklist deep-refresh failed.',
      });
    } finally {
      setRefreshingChecklist(false);
    }
  };

  const handlePublishGoogleDoc = async () => {
    if (!user || !activeStudent) return;
    setPublishingDoc(true);
    setToast(null);
    try {
      const token = await requestGoogleDriveFileToken();
      let exported;
      try {
        exported = await publishToGoogleDocs(
          token,
          activeStudent,
          rankedScholarships,
        );
      } catch (err) {
        if (err instanceof Error && err.message.includes('HTTP 401')) {
          clearCachedDriveToken();
          const refreshedToken = await requestGoogleDriveFileToken(true);
          exported = await publishToGoogleDocs(
            refreshedToken,
            activeStudent,
            rankedScholarships,
          );
        } else {
          throw err;
        }
      }

      if (isOwnerOfActiveStudent) {
        await saveStudentProfile(user.uid, {
          ...activeStudent,
          exportedDoc: exported,
        });
      }
      setToast({
        tone: 'success',
        text: `Published to Google Docs! Click "Open Doc" in the header to view or share.`,
      });
    } catch (err) {
      setToast({
        tone: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Could not publish to Google Docs.',
      });
    } finally {
      setPublishingDoc(false);
    }
  };

  if (route.type === 'scholarship') {
    return (
      <SharedScholarshipView
        catalogId={route.catalogId}
        isSignedIn={Boolean(user)}
        onSaveToTracker={handleSaveCatalogItemToTracker}
        onGoHome={navigateHome}
      />
    );
  }

  if (route.type === 'list') {
    return (
      <SharedListView shareId={route.shareId} onGoHome={navigateHome} />
    );
  }

  if (!authReady) {
    return (
      <main className="landing-shell">
        <div className="card" style={{ padding: '2rem', textAlign: 'center' }}>
          <p style={{ margin: 0, fontWeight: 600 }}>Loading ScholarAgent...</p>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <>
        <LandingSignIn
          onSignIn={handleSignIn}
          onOpenSetupGuide={() => setSetupGuideOpen(true)}
          signingIn={signingIn}
          errorMessage={authError?.message ?? null}
          errorConsoleUrl={authError?.consoleUrl ?? null}
        />
        <FirebaseSetupGuideDialog
          open={setupGuideOpen}
          onClose={() => setSetupGuideOpen(false)}
        />
      </>
    );
  }

  return (
    <div className="app-shell">
      <HeaderBar
        userEmail={user.email ?? user.displayName ?? 'Signed-in user'}
        students={students}
        activeStudent={activeStudent}
        onSelectStudent={handleSelectStudent}
        onCreateStudent={handleOpenCreateStudent}
        onOpenShareDialog={() => setShareDialogOpen(true)}
        onPublishGoogleDoc={() => void handlePublishGoogleDoc()}
        publishingDoc={publishingDoc}
        onExportCsv={() =>
          activeStudent &&
          downloadScholarshipsCsv(activeStudent, rankedScholarships)
        }
        onOpenPreferences={() => setPrefsDialogOpen(true)}
        onOpenSetupGuide={() => setSetupGuideOpen(true)}
        onSignOut={() => void signOutUser()}
      />

      <main className="main-container">
        {activeStudent && !isOwnerOfActiveStudent && (
          <div className="banner banner-info" role="status">
            <span>
              Viewing shared student profile{' '}
              <strong>{activeStudent.displayName}</strong> (shared by{' '}
              <strong>{activeStudent.ownerEmail || 'profile owner'}</strong>).
              You can check off checklist items, add notes, and update
              application statuses in real time!
            </span>
          </div>
        )}

        {toast && (
          <div
            className={`banner ${
              toast.tone === 'error'
                ? 'banner-error'
                : toast.tone === 'success'
                  ? 'banner-success'
                  : 'banner-info'
            }`}
            role={toast.tone === 'error' ? 'alert' : 'status'}
          >
            <span style={{ wordBreak: 'break-word' }}>{toast.text}</span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setToast(null)}
            >
              Dismiss
            </button>
          </div>
        )}

        <section className="kpi-grid" aria-label="Scholarship summary metrics">
          <div className="kpi-card">
            <p className="kpi-label">Active Matches</p>
            <p className="kpi-value">{kpis.totalCount}</p>
          </div>
          <div className="kpi-card">
            <p className="kpi-label">In Progress / Submitted</p>
            <p className="kpi-value">{kpis.inProgressCount}</p>
          </div>
          <div className="kpi-card">
            <p className="kpi-label">Est. Potential Aid</p>
            <p className="kpi-value">
              ${kpis.totalPotential.toLocaleString()}
            </p>
          </div>
          <div className="kpi-card">
            <p className="kpi-label">Next Deadline</p>
            <p className="kpi-value" style={{ fontSize: '1.15rem' }}>
              {kpis.nextDeadlineLabel}
            </p>
          </div>
        </section>

        <nav className="section-nav no-print" aria-label="Workspace sections">
          <button
            type="button"
            className="nav-tab"
            aria-selected={activeTab === 'scholarships'}
            onClick={() => setActiveTab('scholarships')}
          >
            <Award size={17} aria-hidden="true" />
            Discover, Rank &amp; Track ({kpis.totalCount})
          </button>
          {isOwnerOfActiveStudent && (
            <button
              type="button"
              className="nav-tab"
              aria-selected={activeTab === 'profile'}
              onClick={() => setActiveTab('profile')}
            >
              <UserCheck size={17} aria-hidden="true" />
              Student Setup &amp; Upload App
            </button>
          )}
        </nav>

        {ownStudentsLoaded && students.length === 0 && (
          <section
            className="card"
            style={{ textAlign: 'center', padding: '2rem' }}
          >
            <h2 style={{ marginTop: 0 }}>Create Your First Student Profile</h2>
            <p className="muted">
              Enter a student&apos;s name to begin uploading a college
              application or searching for scholarships.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleOpenCreateStudent}
            >
              Add Student Name
            </button>
          </section>
        )}

        {activeStudent &&
          (activeTab === 'scholarships' || !isOwnerOfActiveStudent) && (
            <>
              {isOwnerOfActiveStudent && isStudentProfileSparse(activeStudent) && (
                <div className="banner banner-info" role="status">
                  <span>
                    <strong>Ready to personalize matches for {activeStudent.displayName}?</strong>{' '}
                    Upload a Common App PDF or High School Transcript (optional),
                    or answer 5 quick questions in the{' '}
                    <strong>2-Minute Student Interview</strong>.
                  </span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => openInterviewWizard(false)}
                    >
                      <MessageSquareText size={15} aria-hidden="true" />
                      Start 2-Min Student Interview
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setActiveTab('profile')}
                    >
                      <Upload size={15} aria-hidden="true" />
                      Import Common App PDF
                    </button>
                  </div>
                </div>
              )}

              <AgentSearchPanel
                studentName={activeStudent.displayName}
                catalogCount={catalogCache.length}
                isSearching={isSearching}
                progressText={agentProgressText}
                progressPercent={agentProgressPercent}
                lastQueries={lastQueries}
                lastSources={lastSources}
                lastSearchEntryPointHtml={lastSearchEntryPointHtml}
                searchWarning={searchWarning}
                searchError={searchError}
                onMatchDatabase={handleMatchDatabase}
                onRunDiscovery={handleRunDiscovery}
                onResearchSingle={handleResearchSingle}
                onOpenSetupGuide={() => setSetupGuideOpen(true)}
                onOpenUploadProfile={
                  isOwnerOfActiveStudent
                    ? () => setActiveTab('profile')
                    : undefined
                }
                onStartInterview={
                  isOwnerOfActiveStudent
                    ? () => openInterviewWizard(false)
                    : undefined
                }
              />

              <ScholarshipRankingView
                scholarships={rankedScholarships}
                viewMode={viewMode}
                onChangeViewMode={(mode) => {
                  setViewMode(mode);
                  void saveUserPreferences(user.uid, {
                    ...preferences,
                    defaultView: mode,
                  });
                }}
                onSelectScholarship={setSelectedScholarshipId}
                onExplainRating={handleExplainRating}
                onCopyStaticLink={(item) => void handleCopyStaticLink(item)}
                onOpenShareDialog={() => setShareDialogOpen(true)}
                onChangeStatus={handleChangeStatus}
                onDeleteScholarship={handleDeleteScholarship}
              />
            </>
          )}

        {activeStudent && isOwnerOfActiveStudent && activeTab === 'profile' && (
          <>
            <StudentInterviewWizard
              student={activeStudent}
              preferredModel={preferences.preferredModel}
              launchRequest={interviewLaunch}
              onComplete={async (updated, { goToSearch }) => {
                await handleSaveProfile(updated);
                if (goToSearch) {
                  setActiveTab('scholarships');
                }
                setToast({
                  tone: 'success',
                  text: goToSearch
                    ? '2-Minute Student Interview saved! Run Match Saved Database or AI Web Search below.'
                    : 'Student interview answers saved to your profile.',
                });
              }}
              onSetupError={() => setSetupGuideOpen(true)}
            />

            <ApplicationUploadCard
              preferredModel={preferences.preferredModel}
              isProfileSparse={isStudentProfileSparse(activeStudent)}
              onApplyPreview={handleApplyParsedApplication}
              onSetupError={() => setSetupGuideOpen(true)}
            />

            <StudentProfileForm
              student={activeStudent}
              canDeleteStudent={ownStudents.length > 1}
              onSaveProfile={handleSaveProfile}
              onWeightsLiveChange={setLiveWeightsOverride}
              onDeleteStudent={handleDeleteStudent}
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setActiveTab('scholarships')}
              >
                <Search size={16} aria-hidden="true" />
                Go to AI Scholarship Search &amp; Rankings
              </button>
            </div>
          </>
        )}
      </main>

      <CreateStudentDialog
        open={createStudentOpen}
        canCancel={students.length > 0}
        preferredModel={preferences.preferredModel}
        onClose={() => setCreateStudentOpen(false)}
        onCreate={handleCreateStudentSubmit}
      />

      <ShareResultsDialog
        open={shareDialogOpen}
        onClose={() => setShareDialogOpen(false)}
        student={activeStudent}
        rankedScholarships={rankedScholarships}
        isOwner={isOwnerOfActiveStudent}
        creatingLink={sharingList}
        onCreateOrSyncLink={handleCreateOrSyncShareLink}
        onRevokeLink={handleRevokeShareLink}
        onInviteCollaborator={handleInviteCollaborator}
        onRemoveCollaborator={handleRemoveCollaborator}
        onPublishGoogleDoc={() => void handlePublishGoogleDoc()}
        publishingDoc={publishingDoc}
        onExportCsv={() =>
          activeStudent &&
          downloadScholarshipsCsv(activeStudent, rankedScholarships)
        }
      />

      <ScholarshipDetailDialog
        scholarship={selectedScholarship}
        onClose={() => setSelectedScholarshipId(null)}
        onExplainRating={handleExplainRating}
        onCopyStaticLink={(item) => void handleCopyStaticLink(item)}
        onUpdateScholarship={handleUpdateScholarship}
        onDeepRefreshChecklist={handleDeepRefreshChecklist}
        refreshingChecklist={refreshingChecklist}
      />

      <ScoreGuideDialog
        open={scoreGuideOpen}
        onClose={() => setScoreGuideOpen(false)}
        target={scoreGuideTarget}
        weights={effectiveWeights}
      />

      <PreferencesDialog
        open={prefsDialogOpen}
        preferences={preferences}
        onClose={() => setPrefsDialogOpen(false)}
        onSave={async (nextPrefs) => {
          setPreferences(nextPrefs);
          await saveUserPreferences(user.uid, nextPrefs);
          setToast({ tone: 'success', text: 'Site preferences saved.' });
        }}
      />

      <FirebaseSetupGuideDialog
        open={setupGuideOpen}
        onClose={() => setSetupGuideOpen(false)}
      />
    </div>
  );
}

export default App;
