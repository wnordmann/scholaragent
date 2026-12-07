# ScholarAgent — Architecture, Build History & Project Plan

## 1. Overview & Live Environment

**ScholarAgent** is a web application for discovering, ranking, tracking, and sharing targeted college scholarships using Firebase AI Logic (Gemini + Google Search Grounding) and Cloud Firestore.

- **Live Website**: [https://college-scholarship-targeted.web.app](https://college-scholarship-targeted.web.app)
- **Firebase Project**: `college-scholarship-targeted` (`(default)` Native Cloud Firestore database)
- **Tech Stack**:
  - **Frontend**: React 19, TypeScript 5.8, Vite 6, Lucide icons, native accessible `<dialog>` modals and responsive CSS container-query tables
  - **Firebase Services**: Authentication (Google SSO), Cloud Firestore, Firebase Hosting, Firebase AI Logic (`firebase/ai` / `@firebase/ai`), App Check (reCAPTCHA Enterprise / v3), Remote Config
  - **Google Docs Publishing**: Google Drive v3 multipart HTML-to-Google-Doc conversion using the non-sensitive incremental `https://www.googleapis.com/auth/drive.file` scope
  - **Testing**: Vitest + React Testing Library + jsdom

---

## 2. System Architecture & 4-Stage Agent Pipeline

```mermaid
flowchart TD
    A["Student Setup or College App Upload (PDF / Images / .docx / Text)"] --> B["Stage 0: Application Intake Agent (In-Memory Multimodal + PII Scrubber)"]
    B --> C["Student Profile & Custom Weight Sliders (Cloud Firestore)"]
    C --> D{"Discovery Path"}
    D -->|"0 AI Searches"| E["Shared Catalog Matcher (/scholarshipCatalog)"]
    D -->|"Live Web Search"| F["Stage 1a: Pass 1 Grounded Search (Vertex AI AgentPlatformBackend + googleSearch)"]
    F --> G["Stage 1b: Pass 2 Structured JSON Extraction (responseSchema)"]
    G --> H["Upsert Zero-PII Entries to /scholarshipCatalog"]
    E --> I["Stage 2: Deterministic Weighted Ranking & High/Medium/Low Badges"]
    H --> I
    I --> J["Stage 3: Checklists, Kanban Status Board & Notes"]
    J --> K["Share & Export: /list/:shareId, /s/:catalogId, Live Collaborators, Google Docs, CSV, Print"]
```

### Pipeline Stages
- **Stage 0 — Application Intake (`src/services/applicationParserAgent.ts`)**: Parses uploaded Common App/Coalition PDFs, PNG/JPG/WEBP screenshots, `.docx` files (`src/utils/docxExtractor.ts`), `.txt`/`.md`, or pasted text completely in-memory. Raw files are never uploaded to storage, and `src/utils/piiScrubber.ts` strips SSNs, phone numbers, email addresses, and card-like numbers before presenting a review-before-save merge preview (*Fill Blank Fields & Merge Lists* vs *Replace Existing Fields*).
- **Stage 1 — Database-First + 2-Pass Live Web Discovery (`src/services/catalogService.ts`, `src/services/scholarshipAgent.ts`, `src/services/geminiClient.ts`)**:
  - **Match Saved Database (0 AI calls)**: Scores active entries in the shared zero-PII `/scholarshipCatalog` locally against the student's state, majors, essay themes, education level, and minimum award preference.
  - **Live AI Web Search**: Uses a 2-pass pipeline — Pass 1 executes live Google Search Grounding (`tools: [{ googleSearch: {} }]`) prioritized on Vertex AI (`AgentPlatformBackend('global')` → `'us-central1'` → `GoogleAIBackend`), and Pass 2 extracts strict structured JSON (`responseSchema`) while preserving grounding URLs and sanitized Google Search entry points (`src/utils/sanitize.ts`). Every discovered award is upserted back into `/scholarshipCatalog` to save future AI searches.
- **Stage 2 — Weighted Ranking & Plain-English Ratings (`src/services/rankingEngine.ts`, `src/components/ScoreGuideDialog.tsx`)**: Computes composite scores dynamically from five user-adjustable weight sliders (*Eligibility Fit*, *Award Value*, *Win Odds*, *Application Effort / Essay Reuse*, *Deadline Runway*), maps ratings to plain-English `High / Medium / Low` badges with an interactive explanation modal, and deduplicates non-destructively so repeat searches never wipe saved statuses, notes, or completed checklist items.
- **Stage 3 — Tracking, Multi-Person Sharing & Publishing (`src/components/ScholarshipDetailDialog.tsx`, `src/components/ShareResultsDialog.tsx`, `src/services/googleDocsExport.ts`)**: Provides switchable Ranked Table and Kanban Status Board views, interactive per-scholarship checklists (plus AI Deep-Refresh Checklist and single-URL/name analysis), unguessable read-only shareable list URLs (`/list/<shareId>`), static per-scholarship pages (`/s/<catalogId>`), live email-based collaborator invites, and one-click Google Docs / CSV / Print export.

---

## 3. How We Got Here — Chronological Evolution & Key Decisions

### Phase 1: Foundation, Privacy-First Scraper, Weighted Tracker & Google Docs Sync
- Provisioned Firebase project `college-scholarship-targeted`, registered Web App (`scholar-agent-web`), enabled Cloud Firestore `(default)`, and deployed initial SPA Hosting + hardened owner-only `firestore.rules`.
- Built multi-student profile support, in-memory multimodal college application parsing with PII scrubbing, weighted ranking sliders, Ranked Table + Status Board views, interactive checklists, and Google Docs publishing via Drive v3 multipart upload (`POST` create / `PATCH` sync in place with `404` recreate fallback).

### Phase 2: Multi-Student Onboarding Guardrails
- **User feedback**: Creating a student should require entering a student name.
- Added `CreateStudentDialog.tsx` enforcing trimmed non-empty names (`1–120` chars) with validation across UI (`CreateStudentDialog`, `StudentProfileForm`), serialization (`firestoreService.ts`), and `firestore.rules`. New accounts with 0 student profiles are automatically prompted to name their first student.

### Phase 3: Firebase AI Logic, App Check & Vertex AI 2-Pass Grounding
- **Issues encountered**:
  1. Firebase AI Logic automatically enforced **App Check** on `firebasevertexai.googleapis.com` (`401 Firebase App Check token is invalid`).
  2. Google AI Studio (`GoogleAIBackend`) hit `429` quota limits on Google Search Grounding even after linking Blaze, whereas Blaze's Vertex AI (`AgentPlatformBackend`) includes 5,000 free grounded prompts/month.
  3. Combining `tools: [{ googleSearch: {} }]` and `responseSchema` in a single request returned `400` on Vertex AI.
  4. Broad substring checks (`'billing'`, `'firebasevertexai.googleapis.com'`) misclassified `429` quota errors as setup errors.
- **Fixes implemented**:
  - Added reCAPTCHA Enterprise and reCAPTCHA v3 App Check configuration in `src/lib/firebase.ts` and `src/components/FirebaseSetupGuideDialog.tsx` (supporting `.env` or `localStorage`).
  - Split `scholarshipAgent.ts` into a permanent 2-pass pipeline (Pass 1: grounded search returning markdown + citations; Pass 2: structured JSON schema extraction without tools).
  - Updated `geminiClient.ts` to separate `'tools'` vs `'plain'` session caches, prioritize `AgentPlatformBackend('global')` → `'us-central1'` → `GoogleAIBackend`, tighten setup-error classification, and gracefully fall back to Gemini knowledge with a clear warning banner if search grounding hits `429`.

### Phase 4: Plain-English Ratings, Inverted Effort Labels, Shared Catalog & Static Links
- **User feedback**: Raw numeric odds/scores were hard to interpret, **"Ease to Apply"** was confusing (*"high ease to apply is good, but sounds hard"*), and the app needed static scholarship links, unique shareable URLs, and a shared scholarship database to reduce AI searches.
- **Fixes implemented**:
  - Replaced numeric sub-scores in tables and cards with clickable **`High / Medium / Low`** badges opening `ScoreGuideDialog.tsx`.
  - Renamed *Ease to Apply* to **Application Effort** with inverted color semantics (`effortScoreToLevel`: **Low Effort = green / quick & easy**, **Medium = blue**, **High Effort = amber / heavy lift**).
  - Created `/scholarshipCatalog/{catalogId}` (`catalogService.ts`) to store zero-PII scholarship records from every AI search and power **Match Saved Database (0 AI searches)**.
  - Added direct **Official Link** (with Google sponsor-search fallback via `getOfficialOrSearchUrl`) and static per-scholarship URLs at `/s/<catalogId>` (`SharedScholarshipView.tsx`).

### Phase 5: Multi-Person Sharing & Live Collaboration
- **User feedback**: Needed a clear way to share scholarship results with another person (e.g., parent, student, or counselor).
- **Fixes implemented**:
  - Added **Share Results** (`ShareResultsDialog.tsx`) accessible from both the header and rankings card, offering three sharing modes:
    1. **Read-Only Shareable Link (`/list/<shareId>`)**: Unguessable snapshot stored in `/sharedLists/{shareId}` including full checklists, notes, ratings, and links (`SharedListView.tsx`), with 1-click Copy, pre-filled `mailto:` Email, Web Share API (`navigator.share`), Sync Latest, and Revoke (`Stop Sharing Link`).
    2. **Live Collaboration via Google Email**: Owners invite collaborators by email, atomically updating `student.collaboratorEmails` and `/collaborations/{collabId}` (`inviteCollaborator` / `removeCollaborator`). Invited users see `<Student Name> · Shared` in their switcher and can check off tasks, change statuses, and edit notes in real time.
    3. **Static Exports**: Google Docs sync, CSV download, and Print/PDF.
  - Updated `firestore.rules` (authored via `firestore-rules-author`) to authorize verified-email collaborators safely without exposing other users' data or allowing collaborators to delete scholarships/profiles.

### Phase 6: Shareable Link Persistence, Modal Light-Dismiss & Cache-Control Hardening
- **User feedback**: *"the shareable link flaked out and flashed for a second."*
- **Root causes & fixes**:
  1. `ShareResultsDialog` previously derived `shareUrl` exclusively from `student.shareId` via Firestore's `onSnapshot` after a full 26-field `saveStudentProfile` `setDoc` overwrite, while rendering error banners behind the modal backdrop. Switched to targeted `updateStudentShareId` (`updateDoc`), isolated profile persistence from `publishSharedStudentList`, cached `shareId` per student in `localStorage`, and added persistent `localShareUrl` state + inline status/error banners inside `ShareResultsDialog`.
  2. Switched `ModalDialog.tsx` from `closedby="any"` (which could close modals when drag-selecting the share URL input across the modal edge) to `closedby="closerequest"` plus strict backdrop-only `pointerdown`/`pointerup` (`e.target === dialog`) tracking.
  3. Moved `navigator.clipboard.writeText` ahead of `await` Firestore writes in `handleCopyStaticLink` to preserve transient user gesture activation, and added inline **Copied!** button states.
  4. Added defensive field guards in `SharedListView.tsx` and `SharedScholarshipView.tsx`, skipped private dashboard Firestore subscriptions on public routes (`/list/*`, `/s/*`), and added `Cache-Control: no-cache` for SPA HTML routes (with `max-age=31536000, immutable` on `/assets/**`) in `firebase.json` to prevent stale cached HTML after deployments.

---

## 4. Cloud Firestore Data Model & Security Rules (`firestore.rules`)

| Collection / Path | Purpose | Access Control |
| :--- | :--- | :--- |
| `/users/{userId}` | Private user preferences (`theme`, `defaultView`, `deadlineWarningDays`, `selectedStudentId`, `preferredModel`) | Owner-only (`request.auth.uid == userId`) |
| `/users/{userId}/students/{studentId}` | Student profile, ranking weights, search preferences, `exportedDoc`, `shareId`, `collaboratorEmails` | Owner full CRUD (`createdAt` immutable); verified-email collaborator `get`-only |
| `/users/{userId}/students/{studentId}/scholarships/{scholarshipId}` | Tracked scholarship match, sub-scores, status, checklist items, notes, `catalogId` | Owner full CRUD; verified-email collaborator read/create/update (no delete) |
| `/collaborations/{collabId}` | Collaborator invite lookup records (`ownerUid`, `studentId`, `collaboratorEmail`) | Owner full CRUD; invited verified-email collaborator read/delete |
| `/scholarshipCatalog/{catalogId}` | Shared zero-PII scholarship catalog powering 0-AI database matching & `/s/<catalogId>` pages | Public read (`get` + `list`); authenticated create/update; no delete |
| `/sharedLists/{shareId}` | Unguessable read-only snapshot for `/list/<shareId>` | Public `get` only (no public `list`); owner `list`/create/update/delete |

All collections enforce strict field allowlists (`hasOnly`), string/list length limits, numeric bounds, HTTP(S) URL checks, `createdAt` immutability, and an explicit default-deny fallback (`match /{document=**}`).

---

## 5. Repository & Source File Map

```text
.
├── firebase.json                     # Hosting SPA rewrites, Cache-Control headers, Firestore rules/indexes
├── firestore.rules                   # Hardened Cloud Firestore security rules
├── firestore.indexes.json            # Composite Firestore indexes
├── .firebaserc                       # Default Firebase project alias (college-scholarship-targeted)
├── .env.example                      # Template for Vite Firebase & optional reCAPTCHA Site Key vars
├── plan.md                           # This architecture & project evolution guide
├── src/
│   ├── App.tsx                       # Root routing (/ , /s/:catalogId, /list/:shareId) & app state
│   ├── lib/
│   │   └── firebase.ts               # Firebase App, Auth, Firestore, App Check, Remote Config & AI backends
│   ├── types/
│   │   └── scholarship.ts            # Core TypeScript domain models
│   ├── services/
│   │   ├── authService.ts            # Google SSO & incremental Google Drive OAuth token flow
│   │   ├── firestoreService.ts       # Real-time CRUD for prefs, students, scholarships & collaborations
│   │   ├── catalogService.ts         # /scholarshipCatalog upsert/0-AI matching & /sharedLists publish/revoke
│   │   ├── geminiClient.ts           # Multi-backend/multi-model Gemini client & error classification
│   │   ├── applicationParserAgent.ts # Multimodal college application intake & schema extraction
│   │   ├── scholarshipAgent.ts       # 2-pass grounded discovery, single-URL research & checklist refresh
│   │   ├── rankingEngine.ts          # Weighted scoring, High/Medium/Low & inverted effort helpers, dedup
│   │   └── googleDocsExport.ts       # Google Drive v3 multipart HTML-to-Doc export & CSV builder
│   ├── utils/
│   │   ├── docxExtractor.ts          # Browser-side .docx XML text extraction via JSZip
│   │   ├── piiScrubber.ts            # Regex PII redaction for uploaded application content
│   │   └── sanitize.ts               # Native setHTML sanitizer with lazy DOMPurify fallback
│   ├── components/
│   │   ├── ModalDialog.tsx           # Accessible native <dialog> wrapper
│   │   ├── HeaderBar.tsx             # Student switcher, Share Results, Google Docs, CSV, Print & menus
│   │   ├── LandingSignIn.tsx         # Signed-out hero & Google Sign-In entry
│   │   ├── CreateStudentDialog.tsx   # Required-name student creation modal
│   │   ├── ApplicationUploadCard.tsx # Drag/drop PDF/image/.docx/text intake & merge preview
│   │   ├── StudentProfileForm.tsx    # Editable student profile & live ranking weight sliders
│   │   ├── AgentSearchPanel.tsx      # 0-AI database match, live AI search & single-scholarship analysis
│   │   ├── ScholarshipRankingView.tsx# Ranked Table & Kanban Status Board with rating badges
│   │   ├── ScholarshipDetailDialog.tsx # Checklist manager, notes, official & static links
│   │   ├── ScoreGuideDialog.tsx      # Plain-English High / Medium / Low rating breakdown modal
│   │   ├── ShareResultsDialog.tsx    # Read-only link, email/native share, live collaborator invites & exports
│   │   ├── SharedListView.tsx        # Public read-only /list/:shareId page
│   │   ├── SharedScholarshipView.tsx # Public static /s/:catalogId page
│   │   ├── PreferencesDialog.tsx     # Theme, default view, deadline warnings & model preference
│   │   └── FirebaseSetupGuideDialog.tsx # Console setup links & App Check reCAPTCHA configuration
│   └── styles/
│       └── index.css                 # Responsive styles, dark mode tokens & print layout
└── src/**/__tests__/                 # 6 Vitest suites (21 automated tests)
```

---

## 6. Technical Guardrails & Pitfalls to Remember

1. **`@firebase/ai` v3.1+ API Requirements**:
   - Multimodal `Part` objects require explicit discriminants (`{ type: 'text', text }` and `{ type: 'inlineData', inlineData }`).
   - `Schema.object` treats all properties as required unless listed in `optionalProperties`.
2. **Vertex AI 2-Pass Grounding**: Never combine `tools: [{ googleSearch: {} }]` and `responseSchema` in the same Vertex AI (`AgentPlatformBackend`) request—keep Pass 1 (grounded search) and Pass 2 (structured JSON extraction) separate.
3. **Clipboard User Activation**: Always invoke `navigator.clipboard.writeText(...)` synchronously during click handlers before awaiting network/Firestore calls so Safari and Firefox don't block clipboard writes.
4. **Firestore Updates & Rules**:
   - Prefer targeted `updateDoc` for single-field mutations (like `updateStudentShareId`) and preserve `createdAt` unchanged to satisfy `isCreatedAtImmutable()`.
   - Any future edits to `firestore.rules` should maintain strict `hasOnly` field allowlists, size bounds, and default-deny semantics.
5. **Secrets Hygiene**: `.env` is gitignored and must never be committed. Use `.env.example` as the template for environment setup.

---

## 7. Development, Verification & Deployment Runbook

### Local Setup
```bash
npm install
cp .env.example .env   # Fill in Firebase web config (and optional VITE_RECAPTCHA_SITE_KEY)
npm run dev
```

### Verification Suite
```bash
npm run typecheck      # TypeScript strict check (tsc --noEmit)
npm run test -- --run  # Vitest + React Testing Library (6 suites, 21 tests)
npm run build          # Typecheck + production Vite bundle (dist/)
```

### Non-Interactive Firebase Deployment
```bash
npx -y firebase-tools@latest deploy --only firestore:rules,hosting --project college-scholarship-targeted --non-interactive
```
