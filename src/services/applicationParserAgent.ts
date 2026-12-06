import { Schema, type Part } from 'firebase/ai';
import type { ParsedApplicationPreview } from '../types/scholarship';
import { extractTextFromDocx } from '../utils/docxExtractor';
import { scrubProfileStrings, scrubSensitivePII } from '../utils/piiScrubber';
import { generateWithModelFallback } from './geminiClient';

const MAX_INLINE_BYTES = 20 * 1024 * 1024; // 20 MB Gemini inlineData limit

const SUPPORTED_INLINE_MIME = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

const applicationProfileSchema = Schema.object({
  properties: {
    displayName: Schema.string({
      description: 'Student first name or preferred display name (no SSN or IDs).',
    }),
    graduationYear: Schema.integer({
      description: 'Expected high school or current degree graduation year (4-digit integer).',
    }),
    educationLevel: Schema.string({
      description:
        'Current academic level, e.g. High School Junior, High School Senior, College Freshman, Transfer Student, Graduate Student.',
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
      description: 'True if application indicates first-generation college student.',
    }),
    financialNeed: Schema.string({
      description:
        'Financial aid / fee waiver / FAFSA need level if indicated (e.g., High Need / Fee Waiver Eligible, Moderate / FAFSA Eligible, Merit Focused).',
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
        'You are an expert college scholarship counselor extracting a structured student scholarship profile from an uploaded college application (e.g., Common App PDF, Coalition App, brag sheet, resume, transcript, or portal screenshots).',
        'PRIVACY RULES (STRICT):',
        '- NEVER output Social Security Numbers, exact street addresses, apartment numbers, phone numbers, email addresses, exact dates of birth, bank/tax account numbers, or application portal IDs/passwords.',
        '- Extract ONLY scholarship-relevant profile details: name/first name, graduation year, education level, GPA, test scores, intended majors, career goals, target colleges, state, city/county, citizenship category, first-gen status, financial need indicators, background tags, extracurriculars/leadership, honors/awards, community service, and EXISTING ESSAY THEMES (so the student can reuse essays on scholarship applications).',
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

    if (SUPPORTED_INLINE_MIME.has(file.type) || lowerName.endsWith('.pdf')) {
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
          mimeType: file.type || 'application/pdf',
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
        `Unsupported file format "${file.name}". Please upload PDF, PNG/JPG/WEBP, DOCX, or TXT/MD files.`,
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

  const normalized: ParsedApplicationPreview = scrubProfileStrings({
    displayName: parsedRaw.displayName,
    graduationYear: parsedRaw.graduationYear,
    educationLevel: parsedRaw.educationLevel,
    gpaUnweighted:
      typeof parsedRaw.gpaUnweighted === 'number' ? parsedRaw.gpaUnweighted : null,
    gpaWeighted:
      typeof parsedRaw.gpaWeighted === 'number' ? parsedRaw.gpaWeighted : null,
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
    financialNeed: parsedRaw.financialNeed,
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
    extractionNotes: Array.isArray(parsedRaw.extractionNotes)
      ? parsedRaw.extractionNotes.filter(Boolean)
      : [],
  });

  onProgress?.('Profile preview ready!', 100);
  return normalized;
}
