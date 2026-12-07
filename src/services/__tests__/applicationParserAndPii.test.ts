import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import {
  applyParsedApplicationToProfile,
  createBlankStudentProfile,
  isStudentProfileSparse,
} from '../rankingEngine';
import {
  extractReadableTextFromHtml,
  normalizeEducationLevel,
  normalizeFinancialNeed,
  resolveInlineMimeType,
  sanitizeGpaValue,
} from '../applicationParserAgent';
import {
  getFirstIncompleteWizardStep,
  hasCommaToken,
  toggleCommaToken,
} from '../../components/StudentInterviewWizard';
import { scrubProfileStrings, scrubSensitivePII } from '../../utils/piiScrubber';
import { extractTextFromDocx, extractTextFromWordXml } from '../../utils/docxExtractor';
import type { ParsedApplicationPreview } from '../../types/scholarship';

describe('PII scrubbing, DOCX extraction, and profile merge', () => {
  it('scrubs SSNs, phone numbers, emails, and card-like numbers from scraped text', () => {
    const raw =
      'Student Maya Lin, SSN 123-45-6789, phone (512) 555-0199, email maya.lin@example.com, card 4111-2222-3333-4444, GPA 3.92.';
    const cleaned = scrubSensitivePII(raw);
    expect(cleaned).not.toContain('123-45-6789');
    expect(cleaned).not.toContain('555-0199');
    expect(cleaned).not.toContain('maya.lin@example.com');
    expect(cleaned).not.toContain('4111-2222-3333-4444');
    expect(cleaned).toContain('Maya Lin');
    expect(cleaned).toContain('GPA 3.92');

    const obj = scrubProfileStrings({
      notes: ['Call 512-555-0199'],
      name: 'Maya',
    });
    expect(obj.notes[0]).toContain('[REDACTED-PHONE]');
  });

  it('extracts readable paragraphs from Word XML and .docx archives', async () => {
    const sampleXml = `
      <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:body>
          <w:p><w:r><w:t>Maya Lin &amp; Robotics Captain</w:t></w:r></w:p>
          <w:p><w:r><w:t>Unweighted GPA: 3.95</w:t></w:r></w:p>
        </w:body>
      </w:document>`;
    expect(extractTextFromWordXml(sampleXml)).toBe(
      'Maya Lin & Robotics Captain\nUnweighted GPA: 3.95',
    );

    const zip = new JSZip();
    zip.file('word/document.xml', sampleXml);
    const buffer = await zip.generateAsync({ type: 'arraybuffer' });
    const extracted = await extractTextFromDocx(buffer);
    expect(extracted).toContain('Robotics Captain');
    expect(extracted).toContain('3.95');
  });

  it('applies parsed college application preview in fill_empty vs overwrite modes', () => {
    const base = {
      ...createBlankStudentProfile('stu_1', 'Alex'),
      state: 'Texas',
      gpaUnweighted: 3.8,
      intendedMajors: ['Mechanical Engineering'],
    };

    const parsed: ParsedApplicationPreview = {
      displayName: 'Alex Rivera',
      graduationYear: 2027,
      educationLevel: 'High School Senior',
      gpaUnweighted: 3.92,
      gpaWeighted: 4.35,
      testScores: 'SAT 1460',
      intendedMajors: ['Computer Science'],
      targetColleges: ['UT Austin', 'Purdue'],
      state: 'California',
      firstGeneration: true,
      demographicsAndBackground: ['Bilingual'],
      activitiesAndLeadership: ['Robotics Captain'],
      honorsAndAwards: ['AP Scholar'],
      existingEssayThemes: ['Mentoring middle-school students in robotics'],
      extractionNotes: [],
    };

    const filled = applyParsedApplicationToProfile(base, parsed, 'fill_empty');
    expect(filled.displayName).toBe('Alex');
    expect(filled.state).toBe('Texas');
    expect(filled.gpaUnweighted).toBe(3.8);
    expect(filled.gpaWeighted).toBe(4.35);
    expect(filled.testScores).toBe('SAT 1460');
    expect(filled.intendedMajors).toEqual([
      'Mechanical Engineering',
      'Computer Science',
    ]);
    expect(filled.existingEssayThemes).toEqual([
      'Mentoring middle-school students in robotics',
    ]);

    const replaced = applyParsedApplicationToProfile(base, parsed, 'overwrite');
    expect(replaced.displayName).toBe('Alex Rivera');
    expect(replaced.state).toBe('California');
    expect(replaced.gpaUnweighted).toBe(3.92);
    expect(replaced.intendedMajors).toEqual(['Computer Science']);
  });

  it('scrubs Common App CAIDs, resolves PDF octet-stream MIME types, extracts HTML text, and normalizes select fields', () => {
    const cleaned = scrubSensitivePII(
      'Common App Preview CAID: 38492018 Student Maya Lin GPA 3.94 SAT 1510',
    );
    expect(cleaned).toContain('[REDACTED-CAID]');
    expect(cleaned).not.toContain('38492018');
    expect(cleaned).toContain('3.94');
    expect(cleaned).toContain('1510');

    expect(
      resolveInlineMimeType({
        name: 'CommonAppPreview.pdf',
        type: 'application/octet-stream',
      }),
    ).toBe('application/pdf');
    expect(resolveInlineMimeType({ name: 'transcript.PDF', type: '' })).toBe(
      'application/pdf',
    );
    expect(resolveInlineMimeType({ name: 'screen.png', type: '' })).toBe(
      'image/png',
    );
    expect(resolveInlineMimeType({ name: 'resume.docx', type: '' })).toBeNull();

    const html = `
      <html>
        <head><style>.hidden{display:none}</style><script>alert('x')</script></head>
        <body><h1>Common App</h1><p>Unweighted GPA: 3.96 &amp; Honors</p></body>
      </html>`;
    const extractedHtml = extractReadableTextFromHtml(html);
    expect(extractedHtml).toContain('Common App');
    expect(extractedHtml).toContain('Unweighted GPA: 3.96 & Honors');
    expect(extractedHtml).not.toContain('alert');
    expect(extractedHtml).not.toContain('display:none');

    expect(normalizeEducationLevel('11th Grade / Junior')).toBe(
      'High School Junior',
    );
    expect(normalizeEducationLevel('Transfer Student')).toBe('Transfer Student');
    expect(normalizeFinancialNeed('Common App Fee Waiver Eligible')).toBe(
      'High Financial Need / Pell Eligible',
    );
    expect(normalizeFinancialNeed('Merit only')).toBe(
      'Merit-Focused (No Need Requirement)',
    );

    const blank = createBlankStudentProfile('stu_sparse', 'Sam');
    expect(isStudentProfileSparse(blank)).toBe(true);
    const updatedBlank = applyParsedApplicationToProfile(
      blank,
      {
        educationLevel: 'High School Junior',
        financialNeed: 'High Financial Need / Pell Eligible',
        intendedMajors: ['Biology'],
        targetColleges: [],
        demographicsAndBackground: [],
        activitiesAndLeadership: [],
        honorsAndAwards: [],
        existingEssayThemes: [],
        extractionNotes: [],
      },
      'fill_empty',
    );
    expect(updatedBlank.educationLevel).toBe('High School Junior');
    expect(updatedBlank.financialNeed).toBe(
      'High Financial Need / Pell Eligible',
    );
    expect(isStudentProfileSparse(updatedBlank)).toBe(false);
  });

  it('guards 100-point transcript GPAs and computes smart gap-skipping wizard steps', () => {
    const notes: string[] = [];
    expect(sanitizeGpaValue(95.4, 5, 'unweighted GPA', notes)).toBeNull();
    expect(notes.length).toBe(1);
    expect(notes[0]).toContain('95.4');
    expect(sanitizeGpaValue(3.875, 5, 'unweighted GPA', notes)).toBe(3.875);

    const sparse = createBlankStudentProfile('stu_wiz', 'Jordan');
    // Starts at Step 0 (Optional Upload) when sparse and not skipped
    expect(getFirstIncompleteWizardStep(sparse, false)).toBe(0);
    // Skipping upload starts at Step 1 (Location)
    expect(getFirstIncompleteWizardStep(sparse, true)).toBe(1);

    // After uploading a High School Transcript (fills State + GPA, but not Majors or Activities),
    // wizard skips Step 0 (Upload) and Step 1 (Location) and jumps right to Step 2 (Academics & Major)
    const afterTranscript = {
      ...sparse,
      state: 'Texas',
      gpaUnweighted: 3.9,
    };
    expect(getFirstIncompleteWizardStep(afterTranscript, true)).toBe(2);

    // Once Majors are also filled, jumps directly to Step 3 (Activities)
    const afterMajors = {
      ...afterTranscript,
      intendedMajors: ['Engineering'],
    };
    expect(getFirstIncompleteWizardStep(afterMajors, true)).toBe(3);

    // AP Courses and Honors Classes rigor chips can be toggled ON and OFF cleanly
    let scores = 'SAT 1420';
    scores = toggleCommaToken(scores, 'AP Courses');
    expect(scores).toBe('SAT 1420, AP Courses');
    expect(hasCommaToken(scores, 'AP Courses')).toBe(true);

    scores = toggleCommaToken(scores, 'Honors Classes');
    expect(scores).toBe('SAT 1420, AP Courses, Honors Classes');
    expect(hasCommaToken(scores, 'Honors Classes')).toBe(true);

    scores = toggleCommaToken(scores, 'AP Courses');
    expect(scores).toBe('SAT 1420, Honors Classes');
    expect(hasCommaToken(scores, 'AP Courses')).toBe(false);

    scores = toggleCommaToken(scores, 'Honors Classes');
    expect(scores).toBe('SAT 1420');
    expect(hasCommaToken(scores, 'Honors Classes')).toBe(false);
  });
});
