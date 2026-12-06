import { describe, expect, it, vi } from 'vitest';
import {
  buildScholarshipGoogleDocHtml,
  buildScholarshipsCsv,
  publishToGoogleDocs,
} from '../googleDocsExport';
import {
  createBlankStudentProfile,
  rankScholarships,
} from '../rankingEngine';
import type { ScholarshipMatch } from '../../types/scholarship';

const sampleStudent = {
  ...createBlankStudentProfile('stu_1', 'Jordan <Test>'),
  state: 'Texas',
  gpaUnweighted: 3.9,
  intendedMajors: ['Computer Science'],
};

const sampleScholarship: ScholarshipMatch = {
  id: 'sch_1',
  title: 'Future Engineers "Gold" Award',
  provider: 'STEM Council',
  url: 'https://stemcouncil.example.org/apply',
  sourceUrls: ['https://stemcouncil.example.org/apply'],
  awardAmountMin: 3000,
  awardAmountMax: 3000,
  awardDisplay: '$3,000',
  isRenewable: false,
  deadline: '2027-03-15',
  subScores: {
    eligibilityFit: 92,
    awardAmount: 78,
    winProbability: 80,
    effortScore: 85,
    deadlineFit: 88,
  },
  matchSummary: 'Great fit for CS seniors.',
  matchedCriteria: ['CS Major'],
  verifyCriteria: ['Transcript required'],
  reusableEssayHint: 'Reuse your robotics essay.',
  groundingQueries: [],
  groundingSources: [],
  searchEntryPointHtml: null,
  status: 'in_progress',
  checklist: [
    {
      id: 's1',
      category: 'transcript',
      title: 'Order transcript',
      targetDate: '2027-03-01',
      completed: true,
    },
    {
      id: 's2',
      category: 'essay',
      title: 'Write 500-word essay',
      completed: false,
    },
  ],
  notes: 'Ask Dr. Kim for recommendation.',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

describe('googleDocsExport', () => {
  it('escapes HTML safely and includes checklists and links in Google Doc HTML', () => {
    const ranked = rankScholarships([sampleScholarship], sampleStudent.weights);
    const html = buildScholarshipGoogleDocHtml(sampleStudent, ranked);
    expect(html).toContain('Jordan &lt;Test&gt;');
    expect(html).toContain('Future Engineers &quot;Gold&quot; Award');
    expect(html).toContain('[x] <strong>Order transcript</strong>');
    expect(html).toContain('[ ] <strong>Write 500-word essay</strong>');
    expect(html).toContain('https://stemcouncil.example.org/apply');
  });

  it('builds properly quoted CSV rows', () => {
    const ranked = rankScholarships([sampleScholarship], sampleStudent.weights);
    const csv = buildScholarshipsCsv(ranked);
    expect(csv).toContain('Rank,Match Score,Scholarship');
    expect(csv).toContain('"Future Engineers ""Gold"" Award"');
    expect(csv).toContain('"$3,000"');
  });

  it('creates a new Google Doc via POST and updates via PATCH with 404 fallback', async () => {
    const ranked = rankScholarships([sampleScholarship], sampleStudent.weights);

    const postFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          id: 'doc_123',
          webViewLink: 'https://docs.google.com/document/d/doc_123/edit',
        }),
        { status: 200 },
      ),
    );

    const created = await publishToGoogleDocs(
      'fake-token',
      sampleStudent,
      ranked,
      postFetch,
    );
    expect(postFetch).toHaveBeenCalledTimes(1);
    expect(postFetch.mock.calls[0][1]?.method).toBe('POST');
    expect(created.fileId).toBe('doc_123');
    expect(created.url).toContain('doc_123');

    const patchThenPostFetch = vi
      .fn()
      .mockResolvedValueOnce(new Response('Not found', { status: 404 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: 'doc_456',
            webViewLink: 'https://docs.google.com/document/d/doc_456/edit',
          }),
          { status: 200 },
        ),
      );

    const recreated = await publishToGoogleDocs(
      'fake-token',
      {
        ...sampleStudent,
        exportedDoc: {
          fileId: 'deleted_doc_id',
          url: 'https://docs.google.com/document/d/deleted_doc_id/edit',
          lastSyncedAt: '2026-12-01T00:00:00.000Z',
        },
      },
      ranked,
      patchThenPostFetch,
    );
    expect(patchThenPostFetch).toHaveBeenCalledTimes(2);
    expect(patchThenPostFetch.mock.calls[0][1]?.method).toBe('PATCH');
    expect(patchThenPostFetch.mock.calls[1][1]?.method).toBe('POST');
    expect(recreated.fileId).toBe('doc_456');
  });
});
