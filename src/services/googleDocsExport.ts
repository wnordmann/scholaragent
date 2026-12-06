import type {
  ExportedGoogleDoc,
  RankedScholarship,
  StudentProfile,
} from '../types/scholarship';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeHref(url: string): string {
  const trimmed = (url || '').trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : '';
}

const STATUS_LABELS: Record<string, string> = {
  saved: 'Saved',
  in_progress: 'In Progress',
  submitted: 'Submitted',
  won: 'Won',
  declined: 'Declined',
  archived: 'Archived',
};

export function buildScholarshipGoogleDocHtml(
  student: StudentProfile,
  rankedScholarships: RankedScholarship[],
): string {
  const generatedDate = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const rowsHtml = rankedScholarships
    .map((item, idx) => {
      const href = safeHref(item.url);
      const titleCell = href
        ? `<a href="${escapeHtml(href)}"><strong>${escapeHtml(item.title)}</strong></a>`
        : `<strong>${escapeHtml(item.title)}</strong>`;
      return `
        <tr>
          <td>#${idx + 1}</td>
          <td><strong>${item.compositeScore}%</strong></td>
          <td>${titleCell}<br/><small>${escapeHtml(item.provider)}</small></td>
          <td>${escapeHtml(item.awardDisplay)}</td>
          <td>${escapeHtml(item.deadline)}</td>
          <td>${escapeHtml(STATUS_LABELS[item.status] || item.status)}</td>
          <td>${item.checklistProgress.completed}/${item.checklistProgress.total}</td>
        </tr>`;
    })
    .join('');

  const detailsHtml = rankedScholarships
    .map((item, idx) => {
      const href = safeHref(item.url);
      const checklistItems = item.checklist
        .map((step) => {
          const box = step.completed ? '[x]' : '[ ]';
          const due = step.targetDate
            ? ` <em>(Target: ${escapeHtml(step.targetDate)})</em>`
            : '';
          const desc = step.description
            ? `<br/><small>${escapeHtml(step.description)}</small>`
            : '';
          return `<li>${box} <strong>${escapeHtml(step.title)}</strong>${due}${desc}</li>`;
        })
        .join('');

      return `
        <hr/>
        <h2>#${idx + 1}: ${escapeHtml(item.title)} (${item.compositeScore}% Match)</h2>
        <p>
          <strong>Sponsor:</strong> ${escapeHtml(item.provider)} |
          <strong>Award:</strong> ${escapeHtml(item.awardDisplay)} |
          <strong>Deadline:</strong> ${escapeHtml(item.deadline)} |
          <strong>Status:</strong> ${escapeHtml(STATUS_LABELS[item.status] || item.status)}
          ${href ? ` | <a href="${escapeHtml(href)}">Official Application Link</a>` : ''}
        </p>
        <p><strong>Why It Matches:</strong> ${escapeHtml(item.matchSummary)}</p>
        ${
          item.reusableEssayHint
            ? `<p><strong>Reusable Essay Tip:</strong> ${escapeHtml(item.reusableEssayHint)}</p>`
            : ''
        }
        ${
          item.verifyCriteria.length > 0
            ? `<p><strong>Verify Before Applying:</strong> ${item.verifyCriteria.map(escapeHtml).join('; ')}</p>`
            : ''
        }
        <h3>Application Checklist (${item.checklistProgress.completed}/${item.checklistProgress.total} complete)</h3>
        <ul>${checklistItems || '<li>No checklist steps yet.</li>'}</ul>
        ${
          item.notes.trim()
            ? `<p><strong>Notes:</strong> ${escapeHtml(item.notes)}</p>`
            : ''
        }
      `;
    })
    .join('');

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(student.displayName)} — College Scholarship Plan</title>
  </head>
  <body style="font-family: Arial, sans-serif; color: #1f2937; line-height: 1.5;">
    <h1>${escapeHtml(student.displayName)} — College Scholarship Action Plan</h1>
    <p><em>Published by ScholarAgent on ${escapeHtml(generatedDate)}</em></p>
    <p>
      <strong>Profile Summary:</strong>
      ${escapeHtml(student.educationLevel)} (Class of ${student.graduationYear})
      ${student.state ? ` | ${escapeHtml(student.state)}` : ''}
      ${student.gpaUnweighted !== null ? ` | GPA: ${student.gpaUnweighted}` : ''}
      ${student.intendedMajors.length > 0 ? ` | Majors: ${escapeHtml(student.intendedMajors.join(', '))}` : ''}
    </p>
    <p>
      <strong>Ranking Weights:</strong>
      Eligibility ${student.weights.eligibilityFit}%,
      Award Size ${student.weights.awardAmount}%,
      Win Odds ${student.weights.winProbability}%,
      Low Effort ${student.weights.effortScore}%,
      Deadline Runway ${student.weights.deadlineFit}%
    </p>

    <h2>Ranked Scholarships Overview (${rankedScholarships.length})</h2>
    <table border="1" cellpadding="6" cellspacing="0" style="border-collapse: collapse; width: 100%;">
      <thead>
        <tr style="background-color: #eef2ff;">
          <th>Rank</th>
          <th>Match</th>
          <th>Scholarship</th>
          <th>Award</th>
          <th>Deadline</th>
          <th>Status</th>
          <th>Checklist</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml || '<tr><td colspan="7">No scholarships saved yet.</td></tr>'}
      </tbody>
    </table>

    ${detailsHtml}
  </body>
</html>`;
}

function buildMultipartForm(
  title: string,
  htmlContent: string,
  includeMimeType: boolean,
): FormData {
  const metadata: Record<string, string> = { name: title };
  if (includeMimeType) {
    metadata.mimeType = 'application/vnd.google-apps.document';
  }
  const form = new FormData();
  form.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json' }),
  );
  form.append('file', new Blob([htmlContent], { type: 'text/html' }));
  return form;
}

export async function publishToGoogleDocs(
  accessToken: string,
  student: StudentProfile,
  rankedScholarships: RankedScholarship[],
  fetchImpl: typeof fetch = fetch,
): Promise<ExportedGoogleDoc> {
  const docTitle = `${student.displayName} — Scholarship Action Plan (ScholarAgent)`;
  const htmlContent = buildScholarshipGoogleDocHtml(student, rankedScholarships);
  const existingFileId = student.exportedDoc?.fileId;

  const upload = async (
    method: 'POST' | 'PATCH',
    fileId?: string,
  ): Promise<Response> => {
    const endpoint =
      method === 'PATCH' && fileId
        ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(fileId)}?uploadType=multipart&fields=id,name,webViewLink`
        : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink';

    return fetchImpl(endpoint, {
      method,
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: buildMultipartForm(docTitle, htmlContent, method === 'POST'),
    });
  };

  let response: Response;
  if (existingFileId) {
    response = await upload('PATCH', existingFileId);
    if (response.status === 404) {
      response = await upload('POST');
    }
  } else {
    response = await upload('POST');
  }

  if (!response.ok) {
    const errorText = await response.text().catch(() => '');
    if (response.status === 403 && errorText.toLowerCase().includes('drive')) {
      throw new Error(
        'Google Drive API is not enabled yet on this Google Cloud project. Open the Firebase Setup Guide in the header for the direct link to enable Google Drive API.',
      );
    }
    throw new Error(
      `Google Docs publish failed (HTTP ${response.status}). ${errorText.slice(0, 220)}`,
    );
  }

  const data = (await response.json()) as {
    id: string;
    webViewLink?: string;
  };

  return {
    fileId: data.id,
    url: data.webViewLink || `https://docs.google.com/document/d/${data.id}/edit`,
    lastSyncedAt: new Date().toISOString(),
  };
}

function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildScholarshipsCsv(
  rankedScholarships: RankedScholarship[],
): string {
  const headers = [
    'Rank',
    'Match Score',
    'Scholarship',
    'Sponsor',
    'Award',
    'Renewable',
    'Deadline',
    'Status',
    'Checklist Done',
    'Checklist Total',
    'Application URL',
    'Match Summary',
    'Notes',
  ];

  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rankedScholarships.map((item, idx) =>
      [
        idx + 1,
        `${item.compositeScore}%`,
        item.title,
        item.provider,
        item.awardDisplay,
        item.isRenewable ? 'Yes' : 'No',
        item.deadline,
        STATUS_LABELS[item.status] || item.status,
        item.checklistProgress.completed,
        item.checklistProgress.total,
        item.url,
        item.matchSummary,
        item.notes,
      ]
        .map(escapeCsvCell)
        .join(','),
    ),
  ];

  return lines.join('\n');
}

export function downloadScholarshipsCsv(
  student: StudentProfile,
  rankedScholarships: RankedScholarship[],
): void {
  const csv = buildScholarshipsCsv(rankedScholarships);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const slug = student.displayName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  link.href = url;
  link.download = `${slug || 'student'}-scholarships.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
