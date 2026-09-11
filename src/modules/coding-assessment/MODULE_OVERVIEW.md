# Coding Assessment Module — Overview

**Module ID:** `coding-assessment`  
**Location:** `src/modules/coding-assessment/`  
**Status:** Fully wired — APIs 1–6 connected to real backend (`https://studenthackathon.edwisely.com`).

---

## What it does

Provides a full **timed, in-app coding test** flow for students:

1. Browse available coding tests (fetched live from `getTestDetails` via `TEST_ID`)
2. Read instructions and agree before starting
3. Solve problems in an in-editor environment with a countdown timer
4. View an overall results summary after the test ends (`getCodingAssessmentResults`)
5. Drill into per-problem feedback — rubric, strengths/improvements, submissions (`getCodingAssessmentProblemDetail`)

The test is self-contained and monitored — the timer auto-submits at zero, and back-gestures are disabled during the active test.

---

## User flow

```
Dashboard → "Coding tests" tile
  └── CodingAssessmentList           Browse available tests
        └── CodingAssessmentInstructions   Stats, problem list, rules, agree + start
              └── CodingAssessmentTest     Timed editor (Problem / Code / Result tabs)
                    └── CodingAssessmentResult       Score ring, topic accuracy, per-problem scores
                          └── CodingAssessmentResultProblem  Rubric, feedback, code viewer, submissions
```

---

## File structure

```
src/modules/coding-assessment/
├── index.ts                         Public barrel — only import from here
├── types.ts                         All domain TypeScript interfaces + navigation param list
├── theme.ts                         Module-local colors, fonts, helpers (not global theme)
├── routes.tsx                       Stack navigator (5 screens)
│
├── components/
│   └── icons.tsx                    SVG icons used across all screens
│
├── hooks/
│   └── useCodingAssessment.ts       TanStack Query hooks (list, detail, result, problem-result)
│
├── services/
│   └── codingAssessmentApi.ts       All API calls — fully wired to real backend.
│                                    Change TEST_ID constant to point at a different test.
│
├── store/
│   └── slice.ts                     Redux slice — active test session (client state only)
│
└── screens/
    ├── CodingAssessmentListScreen.tsx
    ├── CodingAssessmentInstructionsScreen.tsx
    ├── CodingAssessmentTestScreen.tsx        ← most complex
    ├── CodingAssessmentResultScreen.tsx
    └── CodingAssessmentResultProblemScreen.tsx
```

---

## Screens

### 1. CodingAssessmentListScreen

- Calls `useCodingAssessmentList()` → hits `getTestDetails` with `TEST_ID`.
- Shows the test as a card: title, course, problem count, total marks, duration.
- To show a different test, change `export const TEST_ID = '...'` in `codingAssessmentApi.ts`.
- Navigates to `CodingAssessmentInstructions` on tap.

### 2. CodingAssessmentInstructionsScreen

- Fetches full test detail via `useCodingAssessmentDetail(id)` — calls APIs 1 + 2 in parallel.
- Purple gradient header, 2×2 stats grid, per-problem list, instruction cards, warning banner.
- Agree checkbox — Start CTA is disabled until checked.
- On start: dispatches `initSession` to Redux (sets timer, empty codes, default language), then navigates to `CodingAssessmentTest`.

### 3. CodingAssessmentTestScreen _(most complex)_

- **Header:** exit button, problem navigator pill (`1/2 · Problem title`), countdown timer (red under 60 s).
- **Three tabs:** Problem · Code · Result
  - **Problem tab:** statement, examples, constraints (rendered from API body text).
  - **Code tab:** language switcher, `@rivascva/react-native-code-editor` with `atomOneDark` syntax theme, built-in line numbers, per-language syntax highlighting, Run / Submit / Reset buttons.
  - **Result tab:** three sub-tabs —
    - _Test Result_ — bordered cards (In / Expected / status) for Run; compact ✓/✗ icon grid for Submit.
    - _Custom Input_ — run against custom stdin, shows raw stdout.
    - _Submissions_ — accordion history with collapsible code view.
- **`runningMode: 'run' | 'submit' | 'custom' | null`** (Redux) replaces the old `running: boolean`. Distinguishing the mode lets each action render a different loading UI: Run shows per-row spinners with In/Expected; Submit shows a single centered "Submitting the code, please wait…" overlay.
- **Run** (submission_type=2): `trackActivity(action_type=5)` → `submitCode` → maps `testcases[].status_code === 15` to pass/fail against the 2 sample test cases.
- **Submit** (submission_type=1): `trackActivity(action_type=6)` → `submitCode` → full hidden test suite; result shown as compact icon grid.
- **Custom input** (submission_type=3): `trackActivity(action_type=4)` → `submitCode` → raw `stream_descriptions.output`.
- `capturedPi` pattern: problem index is captured at dispatch time so results land on the correct problem even if the student navigates away mid-flight.
- Problems from `getTestProblems` are **sorted ascending by `id`** at parse time to guarantee consistent ordering with the result API's `number` field.
- **Three bottom sheets:** Problem picker (jump + status), End test confirmation, Submit confirmation.

### 4. CodingAssessmentResultScreen

- **Data:** `useCodingAssessmentResult(id)` → `getCodingAssessmentResults`. No session dependency.
- **Score card:** `result.percentage` on SVG ring, `result.marksScored.toFixed(1)` / `result.totalMarks`, grade badge from `result.grade`.
- **Topic accuracy:** `result.topicAnalysis` bars with colour thresholds (green ≥ 80 %, orange ≥ 50 %, red < 50 %).
- **Per-problem list:** sorted by `result.problems[].number` (ascending). Icon: ✓ when `marksScored >= totalMarks`; **P** when partial (`marksScored > 0`); **–** otherwise.
- **Navigation to detail:** passes `sortedIndex` + `sortedTestIndices` to correctly map the sorted display order to the `test.problems` data index (the two APIs may return problems in different orders — see Phase 2 notes below).

### 5. CodingAssessmentResultProblemScreen

- **Data:** `useCodingAssessmentProblemResult(testId, problemId)` → `getCodingAssessmentProblemDetail`. Session data used as fallback where the API field is absent.
- **Three tabs:** Result · Code · Problem

**Result tab:**

- Score circle: `testsPassed` / `testsTotal` from `apiRes` (falls back to session).
- Status label, runtime (`apiRes.timeTaken × 1000` ms, shows "< 1 ms" when 0), memory (`bestSubmission.memory / 1024` MB — only `best_submission` has memory; `all_submissions` does not).
- **Marking rubric** (`probResult.rubrics.categories`): each row shows name, `scored/total`, a smooth fill bar (green = full, orange = partial, grey = zero), and level text. Section is hidden when the API returns no rubrics.
- **Rubric total** from `probResult.rubrics.marking.scored / .total`.
- **Feedback:** derived from `testsPassed === testsTotal` — **not** from `result.status`. The API can return `status: "Accepted"` while `testsPassed < testsTotal`; relying on the status field would show "cleared full suite" incorrectly.
- **Strengths / Areas to improve:** `probResult.rubrics.strengths` / `.areasToImprove`, falling back to `prob.graded` from session data.

**Code tab:**

- Read-only viewer (session code preferred, falls back to `bestSubmission.sourceCode`).
- Submission history from `probResult.allSubmissions` (API), or `sessionSubs` if API data is absent.

**Problem tab:**

- Statement from `probResult.body`; examples from `probResult.examples` (falls back to `prob.examples`).

**Header / navigation:**

- Title and "Problem X of Y" use `sortedIndex + 1` and `sortedTestIndices.length` — independent of `pi` (the `test.problems` index used only for session/data lookup).
- Previous / Next navigate by sorted display order using `sortedTestIndices`.

---

## State management

### Server state — TanStack Query (`hooks/useCodingAssessment.ts`)

| Hook                                                  | Query key                                                    | Returns                   |
| ----------------------------------------------------- | ------------------------------------------------------------ | ------------------------- |
| `useCodingAssessmentList()`                           | `['coding-assessment', 'list']`                              | `CodingTestItem[]`        |
| `useCodingAssessmentDetail(id)`                       | `['coding-assessment', 'detail', id]`                        | `CodingTest`              |
| `useCodingAssessmentResult(testId)`                   | `['coding-assessment', 'result', testId]`                    | `AssessmentResult`        |
| `useCodingAssessmentProblemResult(testId, problemId)` | `['coding-assessment', 'problem-result', testId, problemId]` | `AssessmentProblemResult` |

`useCodingAssessmentDetail` is fetched on the Instructions screen and stays cached — the Test, Result, and ResultProblem screens read from cache without extra network calls.

`useCodingAssessmentProblemResult` is gated on `enabled: Boolean(testId) && problemId > 0` — the `problemId` is derived from the cached detail, so this effectively chains after the detail query without a waterfall.

### Client state — Redux (`store/slice.ts`)

Redux holds the **active test session** only. No server-derived data lives here.

**`ActiveSession` shape:**

| Field                     | Type                                    | Purpose                                                                 |
| ------------------------- | --------------------------------------- | ----------------------------------------------------------------------- |
| `testId`                  | `string`                                | Which test is in progress                                               |
| `numericTestId`           | `number`                                | Integer test ID forwarded to APIs 3 and 4                               |
| `collegeSubjectMappingId` | `number \| undefined`                   | Forwarded to API 4 for reporting                                        |
| `secs`                    | `number`                                | Remaining seconds (counts down via `tick`)                              |
| `runningMode`             | `'run' \| 'submit' \| 'custom' \| null` | Current execution mode; `null` = idle. Replaces old `running: boolean`. |
| `autoSubmitted`           | `boolean`                               | `true` when timer reaches 0                                             |
| `langs`                   | `Language[]`                            | Selected language per problem index                                     |
| `codes`                   | `string[]`                              | Current editor code per problem index                                   |
| `customInputs`            | `string[]`                              | Custom input value per problem                                          |
| `results`                 | `(ProblemResult \| null)[]`             | Last run/submit outcome per problem                                     |
| `submissions`             | `SubmissionRecord[][]`                  | Full submission history per problem                                     |

**Actions:** `initSession` · `clearSession` · `tick` · `setRunning` · `setLang` · `setCode` · `setCustomInput` · `setResult` · `addSubmission`

---

## Theme (`theme.ts`)

Module-local — does **not** use the global `useTheme()`. Pixel-exact values from the prototype's CSS `:root`.

| Token                      | Value                             | Usage                       |
| -------------------------- | --------------------------------- | --------------------------- |
| `T.bg`                     | `#FAF8F4`                         | Screen background           |
| `T.surface`                | `#FFFFFF`                         | Cards, sheets               |
| `T.surfaceAlt`             | `#F4F1EB`                         | Tab bars, gutters           |
| `T.primary`                | `#9A6AA8`                         | Buttons, active tabs, rings |
| `T.primaryInk`             | `#6B3E78`                         | Dark purple text            |
| `T.editorBg`               | `#1C1A22`                         | Code editor background      |
| `T.success/warning/danger` | `#1A9462` / `#C2810C` / `#D83A2A` | Pass/fail, difficulty       |

Helpers: `diffColor(d)`, `diffBg(d)`, `formatTime(secs)`.

---

## API endpoints (`services/codingAssessmentApi.ts`)

**All endpoints wired. Base URL:** `https://studenthackathon.edwisely.com`  
**Auth:** JWT Bearer — injected by `@core/api` interceptor.  
**To switch test:** change `export const TEST_ID = '780'` at the top of `codingAssessmentApi.ts`.

| #   | Method | Endpoint                                             | Used by                          |
| --- | ------ | ---------------------------------------------------- | -------------------------------- |
| 1   | GET    | `/codingAssessment/getTestDetails`                   | `list()` and `detail()`          |
| 2   | GET    | `/codingAssessment/getTestProblems`                  | `detail()` (parallel with #1)    |
| 3   | POST   | `/codingAssessment/trackStudentCodingActivity`       | Before every Run / Submit        |
| 4   | POST   | `/codingAssessment/submitCode`                       | Run / Submit / Custom input      |
| 5   | GET    | `/codingAssessment/getCodingAssessmentResults`       | `getAssessmentResult()`          |
| 6   | GET    | `/codingAssessment/getCodingAssessmentProblemDetail` | `getAssessmentProblemResult()`   |
| 7   | GET    | `/codingAssessment/getSubmissionHistory`             | Submissions panel (per problem)  |
| 8   | POST   | `/codingAssessment/recordProctorAction`              | Proctoring event log (see below) |

Full request/response docs: **`CODING_ASSESSMENT_API_HANDOFF.md`**

### Proctoring event log (#8)

Same contract as the web app: one POST per event, `{ test_id, action, proctor_event_id }`.
`proctor_event_id` is resolved at RUNTIME from `getTestDetails.proctoring_events` by
`event_code` (`CodingTest.proctorEventIds`) — **never hardcode an id**, the seed values differ
per environment. A code the catalog doesn't carry is skipped rather than sent with a guess, and
nothing is sent at all when `proctoring_enabled` is 0.

| App event                                                     | `event_code`                                                            |
| ------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Test screen opened                                            | `monitoringStarted` (+ `fullscreenEntered` when the test locks the app) |
| App backgrounded / returned (once per away-period, AppState)  | `windowBlurred` / `windowFocused`                                       |
| Split screen                                                  | `windowResized`                                                         |
| Back button                                                   | `navigationAttempted`                                                   |
| Screenshot / recording / mirroring / sharing                  | `screenCaptureAttempted`                                                |
| External display                                              | `multiMonitorDetected`                                                  |
| Wi-Fi dropped mid-test                                        | `networkDisconnected`                                                   |
| Kiosk lock defeated (unpinned / Guided Access ended)          | `guidedAccessExited`                                                    |
| Timer expiry or a faculty force-submit                        | `autoSubmitTriggered`                                                   |
| Every other exam-guard violation (VPN, USB debug, AI apps, …) | `warningIssued` (specific violation kept in `action`)                   |

Mapping lives in `VIOLATION_PROCTOR` (`codingAssessmentApi.ts`); the reporter — catalog lookup,
dedupe, fire-and-forget — is `useCodingProctor`. Two things there are deliberate:

- The away family maps to `null`. `AppState` owns `windowBlurred`/`windowFocused` because it can
  see the **return** edge, which the SDK never raises.
- exam-guard is a **poller**, so a persistent condition (no lock screen, VPN up, external
  display) re-raises forever. Those carry `dedupe: 'once'` and are logged once per attempt;
  discrete actions use a 10 s per-key window. The key is action + event_code, since ~20
  different violations all file under `warningIssued`.

---

## Navigation wiring (app-level)

| File                                                | Change                                              |
| --------------------------------------------------- | --------------------------------------------------- |
| `src/modules/index.ts`                              | `codingAssessmentModule` added to `ALL_MODULES`     |
| `src/app/navigation/types.ts`                       | `'coding-assessment'` added to `RootStackParamList` |
| `brands/edwisely/flavor.config.ts`                  | `'coding-assessment'` added to `enabledModules`     |
| `src/modules/dashboard/screens/DashboardScreen.tsx` | "Coding tests" tile added                           |
| `src/core/i18n/resources/en.ts`                     | `codingAssessment` namespace added                  |

---

## Known limitations / future improvements

- **Editor scroll sync on keyboard show:** `react-native-code-editor` handles scroll within its own viewport, but adjusting the editor height when the keyboard appears requires measuring the available space via `onLayout`. This works well in practice; no known issues.
- **Starter code:** API does not return per-language starter templates. Editor initialises empty; Reset clears to empty.
- **Constraints / hints:** not returned by the problem API — those sections are hidden in the Problem tab.
- **Dark mode / brand theming:** module uses a hardcoded local theme and will not adapt to brand color overrides (accepted trade-off for prototype-exact modules).
- **Single test:** List screen shows only the test pointed to by `TEST_ID`. A real "list all tests" API endpoint would be needed to support multiple tests.

---

## Change history

### Phase 0 — `react-native-code-editor` integration

Replaced the original `TextInput`-based code editor with [`@rivascva/react-native-code-editor`](https://github.com/RivasCode/react-native-code-editor).

**What changed:**

- `CodeEditor` component (from `@rivascva/react-native-code-editor`) replaces the `TextInput` + gutter `View` pair in the Code tab.
- `syntaxStyle={CodeEditorSyntaxStyles.atomOneDark}` — dark syntax theme matching the existing `T.editorBg` colour.
- `showLineNumbers` — built-in gutter, scroll-synced with the code area (was a static unsync'd `View` before).
- `language` prop driven by `LANG_TO_HIGHLIGHT` map: each `Language` string is mapped to the corresponding highlight grammar name (`javascript`, `python`, `java`, `cpp`, `c`).
- Editor height measured via `onLayout` on the wrapper `View` and passed as `style={{ height: editorHeight }}` to fill the available space correctly when the keyboard is shown.
- A `resetKey` integer is incremented on Reset — remounting `CodeEditor` is the only reliable way to reset its `initialValue`.
- A custom patch (`patches/@rivascva+react-native-code-editor+1.2.2.patch`) is applied via `patch-package` to fix a React Native compatibility issue.

---

### Phase 1 — APIs 1–4 integration (active test flow)

Wired the real backend for the in-progress test session.

**What changed:**

- `detail(id)` calls APIs 1 + 2 in parallel (`Promise.all`) and merges into a `CodingTest`.
- `trackActivity(params)` added — `multipart/form-data` POST to API 3, fire-and-forget before every run/submit.
- `submitCode(params)` added — `multipart/form-data` POST to API 4, 120 s timeout, returns normalised `SubmitCodeResult`. `mapSubmitResult()` helper converts it to the Redux `ProblemResult` shape.
- `COMPILER_IDS` map: `JavaScript→112`, `Python→116`, `Java→10`, `C++→44`.
- `ActiveSession` gained `numericTestId` and `collegeSubjectMappingId`.
- `running: boolean` in `ActiveSession` replaced by `runningMode: 'run' | 'submit' | 'custom' | null` — allows the UI to render a different loading state per action (per-row spinners for Run vs. single overlay for Submit).
- Test screen `handleRun` / `handleSubmit` / `handleRunCustom` now call real Sphere Engine APIs. Simulated `isEdited()` evaluation logic removed.
- Result tab — Run mode: shows bordered cards per sample test (In / Expected / status). Submit mode: shows a single "Submitting…" loader followed by a compact ✓/✗ icon grid. The grid is gated on `!session.runningMode && r?.submitted` to prevent stale submit results from leaking into a subsequent Run.
- `capturedPi`: problem index captured at call start so mid-flight problem switches don't corrupt result storage.

### Phase 2 — APIs 5–6 integration (result screens)

Wired the post-test result screens to real backend data.

**What changed:**

- `getAssessmentResult(testId)` and `getAssessmentProblemResult(testId, problemId)` added to `codingAssessmentApi.ts` with full TypeScript types (`AssessmentResult`, `AssessmentProblemResult`, `AssessmentRubrics`, `AssessmentRubricCategory`).
- `useCodingAssessmentResult` and `useCodingAssessmentProblemResult` hooks added.
- `CodingAssessmentResultScreen` now driven entirely by `useCodingAssessmentResult` — grade, score, topic analysis, and per-problem list all from API. `useCodingAssessmentDetail` is still called (cached) to build the `sortedTestIndices` mapping for navigation.
- `CodingAssessmentResultProblemScreen` uses `useCodingAssessmentProblemResult` as primary source; session data as fallback where API field is absent (e.g. session code, language, graded feedback if rubrics not in API).
- Rubric rendering replaced: old 3-segment pills (session-derived level 0/1/2) → smooth proportional fill bar per `rubrics.categories[].scored / .total` from API.
- Feedback text fixed to use `testsPassed === testsTotal` instead of `apiRes.status === 'Accepted'` — the API status can be "Accepted" even when not all tests passed, which caused false "cleared full suite" messages.
- `list()` now calls `getTestDetails` with `TEST_ID` and maps the real API response. `FAKE_LIST` removed.
- `getTestProblems` response sorted ascending by `id` at parse time to ensure consistent ordering with the result API's `number` field.
- `CodingAssessmentResultProblem` route params extended with `sortedIndex: number` and `sortedTestIndices: number[]`. The result screen builds this mapping by matching `result.problems[].id` (number) against `test.problems[].id` (string) using `String(p.id)`. This decouples the display/nav order (sorted by `number`) from `test.problems` index used for session data lookup — fixing wrong problem content, wrong code, and wrong numbering that occurred when the two APIs returned problems in different orders.
