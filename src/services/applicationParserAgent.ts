import { Schema, type Part } from 'firebase/ai';
import type { ParsedApplicationPreview } from '../types/scholarship';
import { extractTextFromDocx } from '../utils/docxExtractor';
import { scrubProfileStrings, scrubSensitivePII } from '../utils/piiScrubber';
import { generateWithModelFallback } from './geminiClient';

const MAX_INLINE_BYTES = 20 * 1024 * 1024; // 20 MB Gemini inlineData limit

export const EDUCATION_LEVELS = [
  'High School Junior',
  'High School Senior',
  'College Freshman',
  'College Sophomore / Junior',
  'Transfer Student',
  'Graduate Student',
] as const;

export const FINANCIAL_NEED_LEVELS = [
  'High Financial Need / Pell Eligible',
  'Moderate / FAFSA Eligible',
  'Merit-Focused (No Need Requirement)',
] as const;

export function resolveInlineMimeType(
  file: Pick<File, 'name' | 'type'>,
): string | null {
  const lowerName = (file.name || '').toLowerCase();
  const mime = (file.type || '').toLowerCase();

  if (lowerName.endsWith('.pdf') || mime === 'application/pdf') {
    return 'application/pdf';
  }
  if (lowerName.endsWith('.png') || mime === 'image/png') {
    return 'image/png';
  }
  if (
    lowerName.endsWith('.jpg') ||
    lowerName.endsWith('.jpeg') ||
    mime === 'image/jpeg'
  ) {
    return 'image/jpeg';
  }
  if (lowerName.endsWith('.webp') || mime === 'image/webp') {
    return 'image/webp';
  }
  return null;
}

export function extractReadableTextFromHtml(html: string): string {
  return html
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|li|tr|h[1-6]|section|article|dd|dt)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export function normalizeEducationLevel(value?: string): string | undefined {
  const trimmed = (value || '').trim();
  if (!trimmed) return undefined;
  const exact = EDUCATION_LEVELS.find(
    (lvl) => lvl.toLowerCase() === trimmed.toLowerCase(),
  );
  if (exact) return exact;

  const lower = trimmed.toLowerCase();
  if (/\bgraduate\b|\bgrad\s+school\b|\bmaster|\bphd\b|\bdoctoral\b/.test(lower)) {
    return 'Graduate Student';
  }
  if (lower.includes('transfer')) {
    return 'Transfer Student';
  }
  if (
    lower.includes('sophomore') ||
    (lower.includes('college') && lower.includes('junior'))
  ) {
    return 'College Sophomore / Junior';
  }
  if (lower.includes('freshman') || lower.includes('first-year college')) {
    return 'College Freshman';
  }
  if (lower.includes('junior') || lower.includes('11th') || lower.includes('grade 11')) {
    return 'High School Junior';
  }
  if (
    lower.includes('senior') ||
    lower.includes('12th') ||
    lower.includes('grade 12') ||
    lower.includes('high school')
  ) {
    return 'High School Senior';
  }
  return undefined;
}

export function normalizeFinancialNeed(value?: string): string | undefined {
  const trimmed = (value || '').trim();
  if (!trimmed) return undefined;
  const exact = FINANCIAL_NEED_LEVELS.find(
    (lvl) => lvl.toLowerCase() === trimmed.toLowerCase(),
  );
  if (exact) return exact;

  const lower = trimmed.toLowerCase();
  if (
    lower.includes('high') ||
    lower.includes('pell') ||
    lower.includes('waiver') ||
    lower.includes('free') ||
    lower.includes('reduced lunch')
  ) {
    return 'High Financial Need / Pell Eligible';
  }
  if (
    lower.includes('merit') ||
    lower.includes('no need') ||
    lower.includes('none')
  ) {
    return 'Merit-Focused (No Need Requirement)';
  }
  if (lower.includes('moderate') || lower.includes('fafsa') || lower.includes('aid')) {
    return 'Moderate / FAFSA Eligible';
  }
  return undefined;
}

const applicationProfileSchema = Schema.object({
  properties: {
    displayName: Schema.string({
      description: 'Student first name or preferred display name (no SSN or IDs).',
    }),
    graduationYear: Schema.integer({
      description: 'Expected high school or current degree graduation year (4-digit integer).',
    }),
    educationLevel: Schema.enumString({
      enum: [...EDUCATION_LEVELS],
      description: 'Current academic level matching one of the allowed enum values.',
    }),
    gpaUnweighted: Schema.number({
      description: 'Unweighted GPA on a 4.0 scale if found, otherwise null.',
      nullable: true,
    }),
    gpaWeighted: Schema.number({
      description: 'Weighted GPA if found, otherwise null.',
      nullable: true,
    }),
    testScores: Schema.string({
      description: 'Concise summary of SAT, ACT, AP, or IB scores if listed.',
    }),
    intendedMajors: Schema.array({
      description: 'Intended college majors or academic focus areas.',
      items: Schema.string(),
    }),
    careerInterests: Schema.string({
      description: 'Stated career goals or academic passions.',
    }),
    targetColleges: Schema.array({
      description: 'Colleges or universities the student is applying to or interested in.',
      items: Schema.string(),
    }),
    state: Schema.string({
      description: 'US state or region of residence (e.g., Texas, California).',
    }),
    cityOrCounty: Schema.string({
      description: 'City or county name only (NEVER full street address or ZIP+4).',
    }),
    citizenshipStatus: Schema.string({
      description: 'Citizenship or residency status if stated (e.g., US Citizen, Permanent Resident, International).',
    }),
    firstGeneration: Schema.boolean({
      description: 'True if application indicates first-generation college student (including when neither parent holds a 4-year Bachelor degree in Common App Family section).',
    }),
    financialNeed: Schema.enumString({
      enum: [...FINANCIAL_NEED_LEVELS],
      description:
        'Financial aid / fee waiver / FAFSA need level matching one of the allowed enum values.',
    }),
    demographicsAndBackground: Schema.array({
      description:
        'Scholarship-relevant background tags mentioned in the application (e.g., First-Gen, Bilingual, Women in STEM, Military Family, Rural Community).',
      items: Schema.string(),
    }),
    activitiesAndLeadership: Schema.array({
      description: 'Extracurricular activities, clubs, athletics, jobs, and leadership roles.',
      items: Schema.string(),
    }),
    honorsAndAwards: Schema.array({
      description: 'Academic honors, competitions, certifications, and awards.',
      items: Schema.string(),
    }),
    communityServiceSummary: Schema.string({
      description: 'Brief summary of volunteer work, civic engagement, and service hours.',
    }),
    existingEssayThemes: Schema.array({
      description:
        'Short 1-sentence descriptions of personal statement or supplemental essay topics already written in this application so they can be reused for scholarships.',
      items: Schema.string(),
    }),
    extractionNotes: Schema.array({
      description:
        'Helpful notes about fields that were inferred or should be double-checked by the student.',
      items: Schema.string(),
    }),
  },
  optionalProperties: [
    'displayName',
    'graduationYear',
    'educationLevel',
    'gpaUnweighted',
    'gpaWeighted',
    'testScores',
    'careerInterests',
    'state',
    'cityOrCounty',
    'citizenshipStatus',
    'firstGeneration',
    'financialNeed',
    'communityServiceSummary',
  ],
});

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error(`Failed to read file "${file.name}".`));
    reader.readAsDataURL(file);
  });
}

export function sanitizeGpaValue(
  value: unknown,
  maxScale: number,
  label: string,
  notes: string[],
): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }
  if (value < 0) return null;
  if (value > maxScale) {
    notes.push(
      `Detected ${label} value (${value}) above ${maxScale}.0 scale (e.g., 100-point scale)—enter your 4.0-scale equivalent if known.`,
    );
    return null;
  }
  return Math.round(value * 1000) / 1000;
}

export async function parseCollegeApplication(
  inputs: { files?: File[]; pastedText?: string; preferredModel?: string },
  onProgress?: (status: string, percent: number) => void,
): Promise<ParsedApplicationPreview> {
  const files = inputs.files ?? [];
  const pastedText = (inputs.pastedText ?? '').trim();

  if (files.length === 0 && !pastedText) {
    throw new Error(
      'Please select at least one college application file (PDF, image, DOCX, or text) or paste application text.',
    );
  }

  onProgress?.('Preparing uploaded documents in memory...', 15);

  const parts: Part[] = [
    {
      type: 'text',
      text: [
        'You are an expert college scholarship counselor extracting a structured student scholarship profile from an uploaded college application (especially Common App Preview PDFs / Submitted PDFs, Coalition App PDFs, brag sheets, resumes, transcripts, saved HTML pages, or portal screenshots).',
        'PRIVACY RULES (STRICT):',
        '- NEVER output Social Security Numbers, Common App IDs (CAID), exact street addresses, apartment numbers, ZIP codes, phone numbers, email addresses, exact dates of birth, bank/tax account numbers, or application portal IDs/passwords.',
        'COMMON APP PDF SECTION MAPPING:',
        '- Profile & Geography: Extract preferred/first name (displayName), city/county only (cityOrCounty), US state (state), citizenship status (citizenshipStatus), and scholarship-relevant demographic/background tags (e.g., First-Gen, Bilingual/Multilingual, Military/Veteran Family, Women in STEM, Rural Community).',
        '- Family Section (First-Gen Detection): Inspect Parent 1 and Parent 2 education levels. Set firstGeneration=true when neither parent holds a 4-year Bachelor degree (e.g., High school/secondary school, Some college, Associate degree, or None) or when first-generation status is explicitly noted.',
        '- Common App Fee Waiver & Financial Aid: Set financialNeed="High Financial Need / Pell Eligible" if Common App Fee Waiver is requested/approved, or free/reduced lunch or Pell eligibility is mentioned. Otherwise use "Moderate / FAFSA Eligible" when need-based aid is indicated, or "Merit-Focused (No Need Requirement)" when merit-only is indicated.',
        '- Education, Grades, Courses & Testing: Extract 4-digit graduationYear from Secondary School graduation date and map educationLevel to the exact enum value. Use Cumulative GPA, GPA Scale, and GPA Weighting carefully: if GPA is marked Weighted or exceeds 4.0 (up to 6.0), place it in gpaWeighted; if marked Unweighted on a 4.0 scale, place it in gpaUnweighted (populate both if both are shown). If a transcript only lists a 0-100 percentage GPA (e.g., 94.5/100) without a 4.0-scale value, leave gpaUnweighted/gpaWeighted as null and record the 100-point GPA in testScores and extractionNotes. Summarize SAT/ACT/AP/IB exam scores and AP/IB/Dual-Enrollment/Honors course rigor concisely in testScores, and extract all Honors/class rank/Honor Roll entries into honorsAndAwards.',
        '- High School / College Unofficial Transcripts: Also extract school city/county and state from transcript headers, graduation year, AP/IB/Honors/Dual-Enrollment rigor, and class rank—while strictly omitting Student IDs, state IDs, exact birthdates, and home street addresses.',
        '- Future Plans & College Questions: Extract careerInterests, intendedMajors (from Future Plans or college-specific Academics questions), and targetColleges (from college headers/supplements).',
        '- Activities (up to 10 entries): Format each activity cleanly as "Role/Leadership — Organization (concise impact/hours)" in activitiesAndLeadership, and summarize volunteer/service impact in communityServiceSummary.',
        '- Writing (Personal Essay, Additional Info & Supplements): Summarize each written essay into a concrete 1-sentence reusable topic in existingEssayThemes so ScholarAgent can prioritize scholarships where the student can reuse existing essays.',
        '- Only include facts supported by the provided materials. Put any assumptions or missing data reminders in extractionNotes.',
      ].join('\n'),
    },
  ];

  let totalInlineBytes = 0;

  for (let i = 0; i < files.length; i += 1) {
    const file = files[i];
    const lowerName = file.name.toLowerCase();
    onProgress?.(
      `Reading ${file.name} (${i + 1}/${files.length})...`,
      20 + Math.round(((i + 1) / Math.max(1, files.length)) * 25),
    );

    const inlineMime = resolveInlineMimeType(file);
    if (inlineMime) {
      totalInlineBytes += file.size;
      if (totalInlineBytes > MAX_INLINE_BYTES) {
        throw new Error(
          'Uploaded PDF/image files exceed the 20 MB in-memory limit. Try uploading a compressed PDF or fewer screenshots.',
        );
      }
      const base64 = await readFileAsBase64(file);
      parts.push({
        type: 'inlineData',
        inlineData: {
          mimeType: inlineMime,
          data: base64,
        },
      });
    } else if (
      lowerName.endsWith('.docx') ||
      file.type ===
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ) {
      const docText = await extractTextFromDocx(file);
      parts.push({
        type: 'text',
        text: `\n--- Extracted text from ${file.name} ---\n${scrubSensitivePII(docText).slice(0, 60_000)}`,
      });
    } else if (
      lowerName.endsWith('.html') ||
      lowerName.endsWith('.htm') ||
      file.type === 'text/html'
    ) {
      const rawHtml = await file.text();
      const readableText = extractReadableTextFromHtml(rawHtml);
      parts.push({
        type: 'text',
        text: `\n--- Extracted text from saved webpage ${file.name} ---\n${scrubSensitivePII(readableText).slice(0, 60_000)}`,
      });
    } else if (
      lowerName.endsWith('.txt') ||
      lowerName.endsWith('.md') ||
      lowerName.endsWith('.csv') ||
      file.type.startsWith('text/')
    ) {
      const rawText = await file.text();
      parts.push({
        type: 'text',
        text: `\n--- Content from ${file.name} ---\n${scrubSensitivePII(rawText).slice(0, 60_000)}`,
      });
    } else {
      throw new Error(
        `Unsupported file format "${file.name}". Please upload PDF, PNG/JPG/WEBP, DOCX, HTML, or TXT/MD files.`,
      );
    }
  }

  if (pastedText) {
    parts.push({
      type: 'text',
      text: `\n--- Pasted Student Application / Resume / Essay Text ---\n${scrubSensitivePII(pastedText).slice(0, 60_000)}`,
    });
  }

  onProgress?.('Scraping profile fields, activities & reusable essay themes with Gemini...', 65);

  const { result } = await generateWithModelFallback({
    contents: parts,
    preferredModel: inputs.preferredModel,
    generationConfig: {
      temperature: 0.15,
      responseMimeType: 'application/json',
      responseSchema: applicationProfileSchema,
    },
  });

  onProgress?.('Scrubbing sensitive PII and preparing preview...', 90);

  const text = result.response.text();
  const parsedRaw = JSON.parse(text) as Partial<ParsedApplicationPreview>;

  const extractionNotes = Array.isArray(parsedRaw.extractionNotes)
    ? parsedRaw.extractionNotes.filter(Boolean)
    : [];
  const gpaUnweighted = sanitizeGpaValue(
    parsedRaw.gpaUnweighted,
    5,
    'unweighted GPA',
    extractionNotes,
  );
  const gpaWeighted = sanitizeGpaValue(
    parsedRaw.gpaWeighted,
    6,
    'weighted GPA',
    extractionNotes,
  );

  const normalized: ParsedApplicationPreview = scrubProfileStrings({
    displayName: parsedRaw.displayName,
    graduationYear: parsedRaw.graduationYear,
    educationLevel: normalizeEducationLevel(parsedRaw.educationLevel),
    gpaUnweighted,
    gpaWeighted,
    testScores: parsedRaw.testScores,
    intendedMajors: Array.isArray(parsedRaw.intendedMajors)
      ? parsedRaw.intendedMajors.filter(Boolean)
      : [],
    careerInterests: parsedRaw.careerInterests,
    targetColleges: Array.isArray(parsedRaw.targetColleges)
      ? parsedRaw.targetColleges.filter(Boolean)
      : [],
    state: parsedRaw.state,
    cityOrCounty: parsedRaw.cityOrCounty,
    citizenshipStatus: parsedRaw.citizenshipStatus,
    firstGeneration: parsedRaw.firstGeneration,
    financialNeed: normalizeFinancialNeed(parsedRaw.financialNeed),
    demographicsAndBackground: Array.isArray(parsedRaw.demographicsAndBackground)
      ? parsedRaw.demographicsAndBackground.filter(Boolean)
      : [],
    activitiesAndLeadership: Array.isArray(parsedRaw.activitiesAndLeadership)
      ? parsedRaw.activitiesAndLeadership.filter(Boolean)
      : [],
    honorsAndAwards: Array.isArray(parsedRaw.honorsAndAwards)
      ? parsedRaw.honorsAndAwards.filter(Boolean)
      : [],
    communityServiceSummary: parsedRaw.communityServiceSummary,
    existingEssayThemes: Array.isArray(parsedRaw.existingEssayThemes)
      ? parsedRaw.existingEssayThemes.filter(Boolean)
      : [],
    extractionNotes,
  });

  onProgress?.('Profile preview ready!', 100);
  return normalized;
}
