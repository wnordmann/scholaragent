import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import {
  applyParsedApplicationToProfile,
  createBlankStudentProfile,
} from '../rankingEngine';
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
});
