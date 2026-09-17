# Coding Assessment Module — Documentation

## Overview

A LeetCode-style in-browser coding exam. Students read instructions, take a proctored multi-problem coding test in a split-pane Monaco editor, and see a score summary at the end.

**Route:** `/assessment/coding/:id` → `CodingAssessmentPage` → `CodingAssessment`

---

## File Map

```
src/
├── pages/Assessment/CodingAssessmentPage.tsx          Route wrapper: reads :id, renders CodingAssessment
├── features/CodingAssessment/
│   ├── CodingAssessment.tsx                           Orchestrator — all logic, phase routing
│   ├── data.ts                                        Fallback CODING_ASSESSMENT (used when no API)
│   ├── index.ts                                       Barrel export
│   ├── types/codingExam.types.ts                      All types for this feature
│   ├── utils/codingUtils.ts                           diffColor / timeAgo / fmt helpers
│   └── components/
│       ├── CodingInstructionsScreen.tsx               Phase: instructions
│       ├── CodingTestScreen.tsx                       Phase: test (layout controller)
│       ├── CodingResultsScreen.tsx                    Phase: result
│       ├── CodingSecurityBridge.tsx                   Proctoring side-effect component
│       └── test-screen/
│           ├── ProblemToolbar.tsx                     Prev/Next nav + problem progress strip
│           ├── DescriptionPanel.tsx                   Left panel — problem statement + examples
│           ├── SubmissionsPanel.tsx                   Left panel — submission history list
│           ├── EditorPanel.tsx                        Monaco editor + Run/Submit toolbar
│           ├── ConsolePanel.tsx                       Bottom panel — Testcase / Test Result tabs
│           ├── LangDropdown.tsx                       Native language selector (fullscreen-safe)
│           └── SubmitTestModal.tsx                    Confirm-submit-whole-test dialog
├── store/
│   ├── slices/codingExamSlice.ts                      Redux state + reducers
│   └── actions/codingExamActions.ts                   All thunks
└── services/
    ├── codingApi.ts                                   getCoding / postCodingForm / getSubmissionStatus
    ├── judge0Api.ts                                   judge0SubmitCode / judge0GetSubmissionStatus
    └── judge0Socket.ts                                waitForJudge0Result (WebSocket)
```

---

## Exam Phases

```
"instructions"  →  "test"  →  "result"
```

Phase is stored in `state.codingExam.phase`. The orchestrator renders one of three screens based on this value. There is no back-navigation once a test has started.

---

## Redux State (`codingExamSlice`)

| Field                     | Type                          | Purpose                                                                          |
| ------------------------- | ----------------------------- | -------------------------------------------------------------------------------- |
| `fetchStatus`             | `idle\|loading\|error\|ready` | Test details API status                                                          |
| `fetchError`              | `string\|null`                | Error message from fetchCodingTestDetails                                        |
| `testDetails`             | `CodingTestDetails\|null`     | id, title, course, durationMin, remainingTimeSeconds, proctoring, alreadyStarted |
| `collegeSubjectMappingId` | `number\|null`                | Passed to Sphere Engine submissions                                              |
| `problems`                | `CodingProblem[]`             | Fetched problems (empty until Start is clicked)                                  |
| `problemsFetchStatus`     | `idle\|loading\|error\|ready` | Problems API status                                                              |
| `phase`                   | `CodingExamPhase`             | Current screen                                                                   |
| `questionStartTime`       | `number`                      | `Date.now()` at last problem switch / activity event (for time tracking)         |
| `agreed`                  | `boolean`                     | Instructions checkbox                                                            |
| `timeRemainingSeconds`    | `number`                      | Countdown; 0 triggers auto-submit                                                |
| `currentProblemIdx`       | `number`                      | Active problem index                                                             |
| `languages`               | `string[]`                    | Per-problem selected language                                                    |
| `code`                    | `string[]`                    | Per-problem current code in editor                                               |
| `results`                 | `(ProblemResult\|null)[]`     | Latest run/submit result per problem                                             |
| `submissions`             | `Submission[][]`              | All recorded submissions per problem (newest first)                              |
| `customInputs`            | `string[]`                    | Custom input textarea value per problem                                          |
| `showSubmitModal`         | `boolean`                     | Confirm-submit dialog visibility                                                 |
| `isSubmitted`             | `boolean`                     | True after exam is submitted (stops timer)                                       |
| `lastSubmittedHashes`     | `LastSubmittedHashes[]`       | Fingerprints of last run/submit/custom per problem (dedup guard)                 |

---

## Mount + Boot Sequence

```
CodingAssessment mounts
 │
 ├─ useEffect: dispatch(fetchCodingTestDetails(testId))
 │   → API: GET /codingAssessment/getTestDetails?test_id=...
 │   → sets testDetails, fetchStatus = "ready"
 │
 ├─ useEffect: check localStorage INTERRUPTED_KEY
 │   → if found: clearTestActive() + updateTestSubmissionType("interrupted_submission")
 │
 └─ useEffect: when fetchStatus & problemsFetchStatus both "ready"
     → dispatch(initExam({ totalProblems, durationSeconds, defaultLang, starters }))
     → loads saved code from localStorage for each problem
```

Problems are **not** fetched on mount — only after the student clicks "Start".

---

## Start / Resume Flow

```
User clicks "Start in full screen" (instructions screen)
 │
 ├─ requestFullscreen()
 ├─ markTestActive(testDetails.id)  ← writes to localStorage INTERRUPTED_KEY
 ├─ dispatch(fetchCodingProblems(testId))
 │   → API: GET /codingAssessment/getTestProblems?test_id=...
 │   → mapApiProblems() → dispatch(setProblems())
 │   → problemsFetchStatus = "ready"
 │
 └─ shouldAutoStart.current = true
     → initExam runs again with real problems
     → dispatch(startTest())   ← phase = "test"
     → if alreadyStarted: dispatch(loadResumeSubmissions())
```

**Resume (`alreadyStarted = true`):** Calls `getSubmissionHistory` per problem in parallel. Restores latest `submit_code` source into editor if language matches. Loads all historical entries into Redux so `SubmissionsPanel` never re-fetches.

---

## Code Execution Engines

Two engines are supported, toggled by env var `VITE_USE_JUDGE0`.

### Sphere Engine (default, `VITE_USE_JUDGE0 != "true"`)

```
POST /codingAssessment/submitCode (FormData)
  → 202 + { sphere_engine_submission_id }
  → poll GET /codingAssessment/getSubmissionStatus?submission_id=...
     every 5 s, up to 90 s
  → when executing=false: use result data
```

Requires `prob.sphereEngineProblemId` — problems without it are silently skipped.

### Judge0 (`VITE_USE_JUDGE0=true`)

```
POST /codingAssessment/judge0/submitCode (JSON)
  → 202 + { ticket_id }
  → open WebSocket to /judge0 namespace at VITE_SOCKET_BASE_URL
  → emit "subscribe" to room "result:{ticket_id}"
  → listen for "result" event matching ticket_id
  → 90 s timeout → resolve null (shows "Submission timed out")
```

Each call creates a dedicated socket to prevent concurrent submission cross-talk.

### Submission Types

| Type | API value        | Action                                                   |
| ---- | ---------------- | -------------------------------------------------------- |
| 1    | `submit_code`    | Full test suite evaluation; recorded in submissions list |
| 2    | `run_test_cases` | Sample tests only; recorded but not counted in results   |
| 3    | `run_code`       | Custom input; shows input/output in ConsolePanel         |

### Language → Compiler Mapping

| Display    | Sphere Engine `compiler_id` | Judge0 `language` |
| ---------- | --------------------------- | ----------------- |
| Python     | 116                         | python            |
| C++        | 44                          | cpp               |
| C          | 11                          | c                 |
| Java       | 10                          | java              |
| JavaScript | 112                         | javascript        |

---

## Code Persistence (localStorage)

**Key format:** `edwisely_code_{userId}_{assessmentId}_{problemId}_{lang}`

- User ID is decoded from the JWT `sub`/`id`/`user_id` claim; falls back to `"anon"`.
- Saved on every keystroke via `handleSetCode`.
- Loaded when switching problems or switching languages.
- Cleared on exam submit, timeout, or explicit back navigation.

**Interrupted test key:** `edwisely_coding_interrupted` — written on Start, cleared on submit/back. On next mount, any stale value triggers `updateTestSubmissionType("interrupted_submission")`.

---

## Timer

- `tickTimer` is dispatched every second via `setInterval` while `phase === "test"` and `!isSubmitted`.
- When `timeRemainingSeconds` reaches 0: `submitExam()` dispatched + `updateTestSubmissionType("timeout_submission")`.
- On resume, `remainingTimeSeconds` from the API is used instead of the full `durationMin * 60`.

---

## Activity Tracking

Every code action fires `trackCodingActivity` (POST `/codingAssessment/trackStudentCodingActivity`) fire-and-forget:

| `action_type` | When                                                  |
| ------------- | ----------------------------------------------------- |
| 2             | Tab hidden or fullscreen exited (via security bridge) |
| 3             | Problem navigation (prev/next/dropdown)               |
| 4             | Custom run                                            |
| 5             | Run                                                   |
| 6             | Submit                                                |

Time spent is calculated as `(Date.now() - questionStartTime) / 1000`, clamped to 0–3600 s.

---

## Proctoring (CodingSecurityBridge)

`CodingSecurityBridge` is rendered alongside `CodingTestScreen` while `phase === "test"`. It:

1. Calls `useAssessmentSecurity(options)` with options derived from `testDetails.proctoring`.
2. Watches `state.security.securityEvents` for new events → dispatches UI alerts via `setTestAlert`.
3. When `tabHidden` or `fullscreenExited`: fires `trackCodingActivity(actionType=2)`.
4. When `state.security.autoSubmitted` becomes true: calls `onAutoSubmit` → `updateTestSubmissionType("interrupted_submission")` + resets exam + navigates back.

Proctoring options from `ProctoringPreset`:

- `tab_switches !== 0` → `tabSwitch: true`
- `fullscreen !== false` → `fullscreen: true`
- `paste_blocked` → `copyPaste` (currently hardcoded to `false` regardless)

---

## Test Screen Layout

```
ExamShell (header: title, timer, online, flagged, "Submit test" button)
└── ProblemToolbar (prev ← | N/P dropdown | → next | progress strip)
└── Resizable split container
    ├── LEFT panel (44% default, drag 26–68%)
    │   ├── Tab: "Description" → DescriptionPanel
    │   └── Tab: "Submissions N" → SubmissionsPanel
    │   [States: normal | collapsed (44px icon bar) | fullscreen]
    ├── Drag divider (12px, col-resize)
    └── RIGHT column
        ├── Editor header (Code label + expand/collapse icons)
        ├── EditorPanel (Monaco + LangDropdown + Run + Submit)
        ├── Drag divider (12px, row-resize, 210px default height)
        └── ConsolePanel (Testcase | Test Result tabs)
            [States: normal | collapsed | fullscreen]
```

All three sections (left panel, editor, console) independently support collapse and fullscreen. Fullscreen of one section hides the others.

---

## Duplicate Submission Guard

`lastSubmittedHashes` stores a `fingerprint(code, lang)` (or `fingerprint(code, lang, input)` for custom runs) per problem per submission type. The Run, Submit, and "Run with this input" buttons are disabled when the current editor state matches the last submitted fingerprint. The hash is set after a successful Judge0 response (not implemented for Sphere Engine path).

---

## Result Screen

Score calculation (local, not from API):

```
totalPts = Σ (problem.marks × result.passed / result.total)  for each submitted problem
pct      = totalPts / assessment.totalMarks × 100
```

Per-problem status:

- Solved: `result.submitted && passed === total` → green checkmark
- Partial: `result.submitted && passed < total` → amber flag
- Not submitted → grey X

---

## Test Submission Types (test-level, not problem-level)

POST `/codingAssessment/updateTestSubmissionType`:

| Value                    | When                                                         |
| ------------------------ | ------------------------------------------------------------ |
| `inprogress`             | (not currently set in frontend, implied on Start)            |
| `user_submission`        | Student clicks "Submit now" in modal                         |
| `timeout_submission`     | Timer reaches 0                                              |
| `interrupted_submission` | Security auto-submit, or stale INTERRUPTED_KEY on next mount |

---

## API Endpoints Used

| Method | URL                                                      | Purpose                                                    |
| ------ | -------------------------------------------------------- | ---------------------------------------------------------- |
| GET    | `/codingAssessment/getTestDetails`                       | Fetch exam metadata                                        |
| GET    | `/codingAssessment/getTestProblems`                      | Fetch problem list                                         |
| GET    | `/codingAssessment/getSubmissionHistory`                 | Resume: load prior submissions per problem                 |
| GET    | `/codingAssessment/getSubmissionStatus`                  | Poll Sphere Engine result (async path)                     |
| POST   | `/codingAssessment/submitCode`                           | Run/Submit via Sphere Engine                               |
| POST   | `/codingAssessment/judge0/submitCode`                    | Run/Submit via Judge0                                      |
| GET    | `/codingAssessment/judge0/getSubmissionStatus/:ticketId` | (defined but not used in active flow — socket replaces it) |
| POST   | `/codingAssessment/trackStudentCodingActivity`           | Activity time tracking                                     |
| POST   | `/codingAssessment/updateTestSubmissionType`             | Mark test-level submission status                          |

All requests go through the shared `api` axios instance (`src/services/api.ts`). POST requests use `multipart/form-data` via `postCodingForm`. GET requests use query params via `getCoding`.

---

## Key Types

```ts
CodingExamPhase         = "instructions" | "test" | "result"
ProblemDifficulty       = "Easy" | "Medium" | "Hard"
ProblemResultMode       = "run" | "submit" | "custom"

CodingProblem           { id, title, difficulty, marks, topic, statement,
                          constraints, examples, starter, tests,
                          hiddenCount, sphereEngineProblemId, languageId }

ProblemResult           { ran: TestRunResult[], submitted, passed, total,
                          runtimeMs?, memMb?, mode, custom?, errorMsg? }

Submission              { id, at, lang, passed, total, runtimeMs, memMb,
                          code, errorMsg?, submissionType?,
                          output?, input?, marksScored?, marksAssigned? }

ProctoringPreset        { mode_id, mode_name, mode_code,
                          tab_switches, paste_blocked, fullscreen, webcam }

CodingAssessmentData    { id, title, course, code, durationMin, totalMarks,
                          noOfQuestions, langs, instructions, problems }
```
