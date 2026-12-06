import { describe, expect, it } from 'vitest';
import {
  buildCatalogSlug,
  computeCompositeScore,
  DEFAULT_WEIGHTS,
  effortLevelToBadgeTone,
  effortScoreToLevel,
  getChecklistProgress,
  getDeadlineInfo,
  getOfficialOrSearchUrl,
  getScholarshipPermalink,
  mergeDiscoveredScholarships,
  normalizeWeights,
  rankScholarships,
  scoreToLevel,
} from '../rankingEngine';
import type { ScholarshipMatch } from '../../types/scholarship';

function makeScholarship(
  overrides: Partial<ScholarshipMatch> = {},
): ScholarshipMatch {
  return {
    id: 'sch_1',
    title: 'Texas STEM Excellence Scholarship',
    provider: 'Lone Star Foundation',
    url: 'https://lonestar.example.org/stem',
    sourceUrls: ['https://lonestar.example.org/stem'],
    awardAmountMin: 2500,
    awardAmountMax: 5000,
    awardDisplay: '$2,500 - $5,000',
    isRenewable: true,
    deadline: '2027-02-15',
    subScores: {
      eligibilityFit: 90,
      awardAmount: 80,
      winProbability: 75,
      effortScore: 70,
      deadlineFit: 85,
    },
    matchSummary: 'Strong fit for Texas STEM seniors.',
    matchedCriteria: ['Texas resident', 'Computer Science'],
    verifyCriteria: ['Minimum 3.5 GPA'],
    reusableEssayHint: 'Adapt your Common App robotics essay.',
    groundingQueries: ['Texas STEM scholarships'],
    groundingSources: [
      { title: 'Lone Star Foundation', url: 'https://lonestar.example.org/stem' },
    ],
    searchEntryPointHtml: null,
    status: 'saved',
    checklist: [
      {
        id: 'step_1',
        category: 'transcript',
        title: 'Upload transcript',
        completed: true,
      },
      {
        id: 'step_2',
        category: 'essay',
        title: 'Submit 500-word essay',
        completed: false,
      },
    ],
    notes: '',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('rankingEngine', () => {
  it('normalizes arbitrary weights and handles all-zero fallback', () => {
    const norm = normalizeWeights({
      eligibilityFit: 50,
      awardAmount: 50,
      winProbability: 0,
      effortScore: 0,
      deadlineFit: 0,
    });
    expect(norm.eligibilityFit).toBeCloseTo(0.5);
    expect(norm.awardAmount).toBeCloseTo(0.5);

    const zeroNorm = normalizeWeights({
      eligibilityFit: 0,
      awardAmount: 0,
      winProbability: 0,
      effortScore: 0,
      deadlineFit: 0,
    });
    expect(zeroNorm.eligibilityFit).toBeCloseTo(0.2);
    expect(zeroNorm.deadlineFit).toBeCloseTo(0.2);
  });

  it('re-ranks scholarships immediately when criteria weights shift', () => {
    const highAward = makeScholarship({
      id: 'big_award',
      title: 'National Mega Award',
      subScores: {
        eligibilityFit: 60,
        awardAmount: 100,
        winProbability: 20,
        effortScore: 30,
        deadlineFit: 70,
      },
    });
    const localEasy = makeScholarship({
      id: 'local_easy',
      title: 'County Rotary Award',
      subScores: {
        eligibilityFit: 95,
        awardAmount: 50,
        winProbability: 95,
        effortScore: 95,
        deadlineFit: 80,
      },
    });

    const defaultRanked = rankScholarships([highAward, localEasy], DEFAULT_WEIGHTS);
    expect(defaultRanked[0].id).toBe('local_easy');
    expect(defaultRanked[0].tier).toBe('best');

    const awardFocused = rankScholarships([highAward, localEasy], {
      eligibilityFit: 0,
      awardAmount: 100,
      winProbability: 0,
      effortScore: 0,
      deadlineFit: 0,
    });
    expect(awardFocused[0].id).toBe('big_award');
    expect(computeCompositeScore(highAward.subScores, {
      eligibilityFit: 0,
      awardAmount: 100,
      winProbability: 0,
      effortScore: 0,
      deadlineFit: 0,
    })).toBe(100);
  });

  it('classifies deadlines accurately and calculates checklist progress', () => {
    const fixedNow = new Date('2026-12-05T12:00:00Z');
    expect(getDeadlineInfo('Rolling', 14, fixedNow).urgency).toBe('rolling');
    expect(getDeadlineInfo('2026-12-01', 14, fixedNow).urgency).toBe('expired');
    expect(getDeadlineInfo('2026-12-12', 14, fixedNow).urgency).toBe('due_soon');
    expect(getDeadlineInfo('2027-03-01', 14, fixedNow).urgency).toBe('upcoming');

    const progress = getChecklistProgress(makeScholarship().checklist);
    expect(progress).toEqual({ completed: 1, total: 2, percent: 50 });
  });

  it('deduplicates newly discovered scholarships without overwriting user progress', () => {
    const existing = [
      makeScholarship({
        id: 'existing_id',
        status: 'in_progress',
        notes: 'Asked Ms. Garcia for letter',
        checklist: [
          {
            id: 'c1',
            category: 'essay',
            title: 'Draft essay',
            completed: true,
          },
        ],
      }),
    ];

    const incoming = [
      makeScholarship({
        id: 'new_generated_id',
        url: 'https://www.lonestar.example.org/stem/',
        awardDisplay: '$5,000 updated',
        status: 'saved',
        notes: '',
        checklist: [
          {
            id: 'fresh_1',
            category: 'portal',
            title: 'Fresh step',
            completed: false,
          },
        ],
      }),
      makeScholarship({
        id: 'brand_new_2',
        title: 'First-Gen Innovators Grant',
        provider: 'Future Leaders Org',
        url: 'https://futureleaders.example.org/grant',
      }),
    ];

    const { merged, addedCount, updatedCount } = mergeDiscoveredScholarships(
      existing,
      incoming,
    );

    expect(addedCount).toBe(1);
    expect(updatedCount).toBe(1);
    expect(merged).toHaveLength(2);
    expect(merged[0].id).toBe('existing_id');
    expect(merged[0].status).toBe('in_progress');
    expect(merged[0].notes).toBe('Asked Ms. Garcia for letter');
    expect(merged[0].checklist[0].completed).toBe(true);
    expect(merged[0].awardDisplay).toBe('$5,000 updated');
  });

  it('maps scores to High/Medium/Low and builds stable slugs and static links', () => {
    expect(scoreToLevel(90)).toBe('High');
    expect(scoreToLevel(75)).toBe('High');
    expect(scoreToLevel(60)).toBe('Medium');
    expect(scoreToLevel(49)).toBe('Low');

    expect(effortScoreToLevel(90)).toBe('Low');
    expect(effortScoreToLevel(60)).toBe('Medium');
    expect(effortScoreToLevel(30)).toBe('High');
    expect(effortLevelToBadgeTone('Low')).toBe('success');
    expect(effortLevelToBadgeTone('High')).toBe('warning');

    const slug = buildCatalogSlug(
      'Texas STEM Excellence Award!',
      'Lone Star Foundation',
    );
    expect(slug).toBe('texas-stem-excellence-award-lone-star-foundation');
    expect(
      getScholarshipPermalink(slug, 'https://college-scholarship-targeted.web.app'),
    ).toBe(
      'https://college-scholarship-targeted.web.app/s/texas-stem-excellence-award-lone-star-foundation',
    );

    expect(
      getOfficialOrSearchUrl({
        url: 'https://lonestar.example.org/apply',
        title: 'Texas STEM',
        provider: 'Lone Star',
      }),
    ).toEqual({ href: 'https://lonestar.example.org/apply', isDirect: true });

    const fallback = getOfficialOrSearchUrl({
      url: '',
      title: 'Texas STEM',
      provider: 'Lone Star',
    });
    expect(fallback.isDirect).toBe(false);
    expect(fallback.href).toContain('google.com/search?q=');
  });
});
