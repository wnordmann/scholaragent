import { describe, expect, it } from 'vitest';
import {
  matchCatalogToStudent,
  toCatalogScholarship,
} from '../catalogService';
import { createBlankStudentProfile } from '../rankingEngine';
import type { CatalogScholarship, ScholarshipMatch } from '../../types/scholarship';

describe('catalogService (shared zero-AI scholarship database)', () => {
  it('converts a student scholarship match into a clean PII-free catalog entry with uncompleted template checklist', () => {
    const student = {
      ...createBlankStudentProfile('stu_1', 'Maya Lin'),
      state: 'Texas',
      intendedMajors: ['Computer Science'],
    };

    const match: ScholarshipMatch = {
      id: 'sch_1',
      title: 'Texas Women in Computer Science Grant',
      provider: 'Austin Tech Alliance',
      url: 'https://austintech.example.org/grant',
      sourceUrls: ['https://austintech.example.org/grant'],
      awardAmountMin: 2000,
      awardAmountMax: 4000,
      awardDisplay: '$2,000 - $4,000',
      isRenewable: true,
      deadline: '2027-04-01',
      subScores: {
        eligibilityFit: 92,
        awardAmount: 84,
        winProbability: 88,
        effortScore: 76,
        deadlineFit: 85,
      },
      matchSummary: 'Regional Texas Computer Science scholarship.',
      matchedCriteria: ['Texas', 'Computer Science'],
      verifyCriteria: ['Minimum 3.2 GPA'],
      reusableEssayHint: 'Reuse your robotics essay.',
      groundingQueries: [],
      groundingSources: [],
      searchEntryPointHtml: null,
      status: 'in_progress',
      checklist: [
        {
          id: 's1',
          category: 'transcript',
          title: 'Upload transcript',
          completed: true,
          completedAt: '2026-12-01T00:00:00.000Z',
        },
      ],
      notes: 'My private personal note',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    };

    const catalogItem = toCatalogScholarship(match, student);
    expect(catalogItem.id).toBe(
      'texas-women-in-computer-science-grant-austin-tech-alliance',
    );
    expect(catalogItem.states).toContain('Texas');
    expect(catalogItem.majors).toContain('Computer Science');
    expect(catalogItem.defaultChecklist[0].completed).toBe(false);
    expect(JSON.stringify(catalogItem)).not.toContain('My private personal note');
  });

  it('matches catalog scholarships locally with 0 AI calls while filtering out other states', () => {
    const texasStudent = {
      ...createBlankStudentProfile('stu_tx', 'Jordan'),
      state: 'Texas',
      intendedMajors: ['Computer Science'],
      firstGeneration: true,
      existingEssayThemes: ['Mentoring girls in robotics and coding'],
      searchPreferences: {
        minAward: 1000,
        excludeSweepstakes: true,
        focusLocal: true,
        maxResultsPerRun: 8,
      },
    };

    const catalog: CatalogScholarship[] = [
      {
        id: 'texas-cs-award',
        title: 'Texas Robotics & Computer Science Award',
        provider: 'Lone Star STEM',
        url: 'https://lonestar.example.org/robotics',
        sourceUrls: [],
        awardAmountMin: 3000,
        awardAmountMax: 3000,
        awardDisplay: '$3,000',
        isRenewable: true,
        deadline: '2027-05-01',
        educationLevels: ['High School Senior'],
        states: ['Texas'],
        majors: ['Computer Science'],
        tags: ['texas', 'robotics', 'computer', 'science'],
        summary: 'Supports Texas seniors pursuing Computer Science or robotics.',
        verifyCriteria: ['Texas resident'],
        baseScores: {
          awardAmount: 80,
          winProbability: 88,
          effortScore: 75,
          deadlineFit: 90,
        },
        defaultChecklist: [
          {
            id: 'tpl_1',
            category: 'essay',
            title: 'Submit robotics essay',
            completed: false,
          },
        ],
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
      {
        id: 'ohio-only-award',
        title: 'Ohio Residents Only Grant',
        provider: 'Ohio Foundation',
        url: 'https://ohio.example.org/grant',
        sourceUrls: [],
        awardAmountMin: 2500,
        awardAmountMax: 2500,
        awardDisplay: '$2,500',
        isRenewable: false,
        deadline: '2027-05-01',
        educationLevels: ['High School Senior'],
        states: ['Ohio'],
        majors: [],
        tags: ['ohio'],
        summary: 'For Ohio high school seniors.',
        verifyCriteria: ['Ohio resident'],
        baseScores: {
          awardAmount: 75,
          winProbability: 85,
          effortScore: 80,
          deadlineFit: 85,
        },
        defaultChecklist: [],
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    ];

    const matched = matchCatalogToStudent(catalog, texasStudent);
    expect(matched).toHaveLength(1);
    expect(matched[0].catalogId).toBe('texas-cs-award');
    expect(matched[0].reusableEssayHint).toContain('robotics');
    expect(matched[0].subScores.eligibilityFit).toBeGreaterThanOrEqual(85);
  });
});
