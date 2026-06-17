# Coding Assessment Module — Overview

**Module ID:** `coding-assessment`  
**Location:** `src/modules/coding-assessment/`  
**Status:** UI complete — APIs 1–4 wired to real backend (`https://studenthackathon.edwisely.com`).

---

## What it does

Provides a full **timed, in-app coding test** flow for students:

1. Browse available coding tests
2. Read instructions and agree before starting
3. Solve problems in an in-editor environment with a countdown timer
4. View an overall results summary after the test ends
5. Drill into per-problem feedback (rubric, strengths/improvements, submissions history)

The test is self-contained and monitored — the timer auto-submits at zero, and back-gestures are disabled during the active test.

---

## User flow

```
Dashboard → "Coding tests" tile
  └── CodingAssessmentList        Browse available tests
        └── CodingAssessmentInstructions   Stats, problem list, rules, agree + start
              └── CodingAssessmentTest     Timed editor (Problem / Code / Result tabs)
                    └── CodingAssessmentResult      Score ring, topic accuracy, per-problem scores
                          └── CodingAssessmentResultProblem   Rubric, feedback, code viewer, submissions
```

---

## File structure

```
src/modules/coding-assessment/
├── index.ts                         Public barrel — only import from here
├── types.ts                         All domain TypeScript interfaces/types
├── theme.ts                         Module-local colors, fonts, helpers
├── routes.tsx                       Stack navigator (5 screens)
│
├── components/
│   └── icons.tsx                    SVG icons used across all screens
│
├── hooks/
│   └── useCodingAssessment.ts       TanStack Query hooks (list + detail)
│
├── services/
│   └── codingAssessmentApi.ts       🔧 FAKE API — replace bodies when backend is ready
│
├── store/
│   └── slice.ts                     Redux slice — active test session state
│
└── screens/
    ├── CodingAssessmentListScreen.tsx
    ├── CodingAssessmentInstructionsScreen.tsx
    ├── CodingAssessmentTestScreen.tsx
    ├── CodingAssessmentResultScreen.tsx
    └── CodingAssessmentResultProblemScreen.tsx
```

---

## Screens

### 1. CodingAssessmentListScreen

- Fetches the test list via `useCodingAssessmentList()`.
- Shows each test as a card: title, course code, problem count, total marks, duration.
- Loading and empty states handled inline.
- Navigates to `CodingAssessmentInstructions` on tap.

### 2. CodingAssessmentInstructionsScreen

- Fetches full test detail via `useCodingAssessmentDetail(id)`.
- Purple gradient header with test title and course.
- 2×2 stats grid: problems, total marks, duration, languages.
- Problem list with difficulty badge and per-problem marks.
- Numbered instruction cards ("How it works").
- Warning banner (timed + monitored).
- Agree checkbox — Start CTA is disabled until checked.
- On start: dispatches `initSession` to Redux (sets timer, per-problem starter codes and language), then navigates to `CodingAssessmentTest`.

### 3. CodingAssessmentTestScreen _(most complex)_

- **Header bar:** exit button, problem navigator pill (1/4 with problem title), countdown timer (turns red under 60 s).
- **Three tabs:** Problem · Code · Result
  - **Problem tab:** full problem statement with `**bold**` / `` `code` `` inline rendering, examples, constraints, collapsible hint.
  - **Code tab:** language switcher chips, dark-theme `TextInput` editor with static line-number gutter, Run / Submit / Reset actions.
  - **Result tab:** three sub-tabs — Test Result (pass/fail grid + runtime/memory), Custom Input (run against your own input), Submissions (history with collapsible code view).
- **Timer:** `setInterval` dispatching `tick()` every second. Auto-navigates to Result screen when `session.autoSubmitted` becomes `true`.
- **Run logic:** simulates evaluation — passes all tests if code is meaningfully edited (length > starter + 8 chars), fails otherwise.
- **Submit logic:** same check; uses full test suite count (visible + hidden); records a `SubmissionRecord` in Redux.
- **Three bottom sheets (Modal overlays):**
  - _Problem sheet_ — jump to any problem, see solved/partial status.
  - _End test sheet_ — shows how many problems were submitted, offers Submit & end / Leave / Keep coding.
  - _Submit sheet_ — per-problem submitted status summary before final confirmation.

### 4. CodingAssessmentResultScreen

- **SVG score ring** — gradient arc (purple) showing overall percentage, built with `react-native-svg` `Circle` + `LinearGradient`.
- **Performance badge** — Exceptional / Proficient / Developing / Needs Work based on score.
- **Summary strip** — problems submitted, accuracy %, time remaining.
- **Topic accuracy bars** — aggregated pass rate per topic across all problems.
- **Per-problem list** — icon (✓ / partial / ✗), difficulty, topic, score fraction, marks earned. Taps through to `CodingAssessmentResultProblem`.

### 5. CodingAssessmentResultProblemScreen

- **Three tabs:** Result · My Code · Problem
  - **Result tab:** test case pass/fail grid, runtime/memory metrics, rubric cards (each criterion shows three level pills with the earned level highlighted), Strengths list, Areas to Improve list.
  - **My Code tab:** read-only code viewer with line numbers (dark theme), language chip, submission history accordion.
  - **Problem tab:** full problem statement, examples, constraints (read-only reference).

---

## State management

### Server state — TanStack Query (`hooks/useCodingAssessment.ts`)

| Hook                            | Query key                             | Returns            |
| ------------------------------- | ------------------------------------- | ------------------ |
| `useCodingAssessmentList()`     | `['coding-assessment', 'list']`       | `CodingTestItem[]` |
| `useCodingAssessmentDetail(id)` | `['coding-assessment', 'detail', id]` | `CodingTest`       |

The detail query is fetched on the Instructions screen and stays in cache — the Test, Result, and ResultProblem screens all hit the same cache entry with no additional network requests.

### Client state — Redux (`store/slice.ts`)

Redux holds the **active test session** only. Nothing server-derived lives here.

**`ActiveSession` shape:**

| Field           | Type                        | Purpose                                               |
| --------------- | --------------------------- | ----------------------------------------------------- |
| `testId`        | `string`                    | Which test is in progress                             |
| `secs`          | `number`                    | Remaining seconds (counts down via `tick`)            |
| `running`       | `boolean`                   | True while run/submit is executing (disables buttons) |
| `autoSubmitted` | `boolean`                   | Set to `true` when timer reaches 0                    |
| `langs`         | `Language[]`                | Selected language per problem index                   |
| `codes`         | `string[]`                  | Current editor code per problem index                 |
| `customInputs`  | `string[]`                  | Custom input textarea value per problem               |
| `results`       | `(ProblemResult \| null)[]` | Last run/submit result per problem                    |
| `submissions`   | `SubmissionRecord[][]`      | Full submission history per problem                   |

**Actions:** `initSession` · `clearSession` · `tick` · `setRunning` · `setLang` · `setCode` · `setCustomInput` · `setResult` · `addSubmission`

---

## Theme (`theme.ts`)

Module-local — does **not** use the global `useTheme()`. Pixel-exact values taken from the prototype's CSS `:root`.

| Token                      | Value                             | Usage                               |
| -------------------------- | --------------------------------- | ----------------------------------- |
| `T.bg`                     | `#FAF8F4`                         | Screen background                   |
| `T.surface`                | `#FFFFFF`                         | Cards, sheets                       |
| `T.surfaceAlt`             | `#F4F1EB`                         | Tab bars, gutters                   |
| `T.primary`                | `#9A6AA8`                         | Accent — buttons, active tabs, ring |
| `T.primaryInk`             | `#6B3E78`                         | Dark purple text on light bg        |
| `T.editorBg`               | `#1C1A22`                         | Code editor background              |
| `T.gradStart/End`          | `#6B3E78` / `#C49AD0`             | Score ring gradient                 |
| `T.success/warning/danger` | `#1A9462` / `#C2810C` / `#D83A2A` | Difficulty badges, pass/fail        |

Helper functions also exported from `theme.ts`:

- `diffColor(d)` — returns the text colour for a difficulty string
- `diffBg(d)` — returns the 12%-opacity background for a difficulty badge
- `formatTime(secs)` — formats seconds to `MM:SS`

---

## API (`services/codingAssessmentApi.ts`)

**Current status: 🔧 FAKE** — all data is static, responses are delayed 400 ms to simulate network latency.

```ts
codingAssessmentApi.list()            → Promise<CodingTestItem[]>
codingAssessmentApi.detail(id)        → Promise<CodingTest>
```

**Fake data bundled:** one test (`cs2007-c1` — "Data Structures — Coding Test") with 4 problems:

1. Longest Substring Without Repeating Characters (Medium, 30 pts)
2. Merge Intervals (Medium, 25 pts)
3. Two Sum (Easy, 20 pts)
4. Valid Parentheses (Easy, 25 pts)

Each problem ships with starter code in all 4 languages, sample tests, hidden test count, a hint, and graded feedback data (rubric, strengths, improvements).

**To wire the real backend:** replace the bodies of `list()` and `detail()` — keep the function names and return types identical.

---

## Navigation wiring (app-level)

| File                                                | Change                                                                                                     |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `src/modules/index.ts`                              | `codingAssessmentModule` added to `ALL_MODULES`                                                            |
| `src/app/navigation/types.ts`                       | `'coding-assessment': NavigatorScreenParams<CodingAssessmentStackParamList>` added to `RootStackParamList` |
| `brands/edwisely/flavor.config.ts`                  | `'coding-assessment'` added to `enabledModules`                                                            |
| `src/modules/dashboard/screens/DashboardScreen.tsx` | "Coding tests" tile added, navigates to `'coding-assessment'`                                              |
| `src/core/i18n/resources/en.ts`                     | `codingAssessment` namespace added (25 keys)                                                               |

---

## Known limitations / next steps

- **Code evaluation:** now real — results come from Sphere Engine via the backend. Simulated logic removed.
- **Editor scroll sync:** line-number gutter is static (not scroll-synced with the `TextInput`). Acceptable for the current prototype; a proper code editor (e.g. `react-native-code-editor`) would fix this.
- **Rubric / graded feedback:** `graded` data (rubric criteria, strengths, improvements) is **not** returned by APIs 1–4. The per-problem result screen will show empty rubric sections for real tests until the backend exposes this data.
- **List screen:** still uses mock data — no "list tests" API is defined yet. Wire `codingAssessmentApi.list()` when that endpoint is available.
- **Dark mode / brand theming:** this module uses a hardcoded local theme and will not adapt to future brand color overrides. Documented trade-off for prototype-exact modules.

---

## Real API integration — what changed (APIs 1–4)

**Base URL:** `https://studenthackathon.edwisely.com`  
**Auth:** JWT Bearer token — injected automatically by `@core/api` interceptor.  
**Reference doc:** `CODING_ASSESSMENT_API_HANDOFF.md`

### APIs wired

| #   | Endpoint                                            | When called                                    |
| --- | --------------------------------------------------- | ---------------------------------------------- |
| 1   | `GET /codingAssessment/getTestDetails`              | Instructions screen load                       |
| 2   | `GET /codingAssessment/getTestProblems`             | Instructions screen load (parallel with API 1) |
| 3   | `POST /codingAssessment/trackStudentCodingActivity` | Fire-and-forget before every Run / Submit      |
| 4   | `POST /codingAssessment/submitCode`                 | Run test cases, full submit, custom input      |

### File-by-file changes

#### `types.ts`

- `Problem` gained two required fields: `sphereEngineProblemId: number` and `languageId: number` (both come from API 2 and must be forwarded to API 4).
- The following fields became **optional** because the real API does not return them — they exist only in mock/dev data: `acceptance`, `constraints`, `examples`, `starter`, `hiddenCount`, `hint`, `graded`.
- `CodingTestItem` gained `collegeSubjectMappingId?: number` (returned by API 1, forwarded to API 4 for reporting).

#### `services/codingAssessmentApi.ts`

- `detail(id)` now calls APIs 1 and 2 **in parallel** (`Promise.all`) and merges the results into a `CodingTest`. Fields the real API does not provide (starter code, rubric data, hints) are omitted or set to empty defaults.
- Added `trackActivity(params)` — builds a `multipart/form-data` body and POSTs to API 3. Returns `Promise<void>`.
- Added `submitCode(params)` — builds a `multipart/form-data` body with a 120 s timeout and POSTs to API 4. Returns a normalised `SubmitCodeResult`.
- Added `mapSubmitResult(result, mode, customInput?)` — converts a `SubmitCodeResult` into the Redux `ProblemResult` shape used across all screens.
- Added `COMPILER_IDS` mapping (`Language → Sphere Engine compiler ID`): `JavaScript→112`, `Python→116`, `Java→10`, `C++→44`.
- `list()` still returns mock data (no list API defined).

#### `store/slice.ts`

- `ActiveSession` gained `numericTestId: number` and `collegeSubjectMappingId?: number` so the TestScreen can pass them directly to API calls without re-reading TanStack Query cache.
- `initSession` action updated to accept and store both new fields.

#### `screens/CodingAssessmentInstructionsScreen.tsx`

- `initSession` dispatch now passes `numericTestId` (parsed from `test.id`) and `collegeSubjectMappingId` (from test detail) into the session.
- `starter` code access changed from `p.starter[lang]` → `p.starter?.[lang]` (now optional).

#### `screens/CodingAssessmentTestScreen.tsx`

- Added `problemStartTimeRef` — records `Date.now()` when a problem is entered and resets on problem switch. Used to compute `time_spent` for API 3.
- **`handleRun`** (Run test cases):
  1. Calls `trackActivity({ action_type: 5, … })` — fire-and-forget.
  2. Calls `submitCode({ submission_type: 2, … })` — awaited.
  3. Maps Sphere Engine `testcases[]` (status_code 15 = accepted) to `ProblemResult` with `submitted: false`.
- **`handleSubmit`** (Full submit):
  1. Calls `trackActivity({ action_type: 6, … })` — fire-and-forget.
  2. Calls `submitCode({ submission_type: 1, … })` — awaited.
  3. Maps result to `ProblemResult` with `submitted: true`, dispatches `addSubmission` using the real `submission_id` from API 4.
- **`handleRunCustom`** (Custom input):
  1. Calls `trackActivity({ action_type: 4, … })` — fire-and-forget.
  2. Calls `submitCode({ submission_type: 3, input_data: … })` — awaited.
  3. Maps `stream_descriptions.output` to `CustomResult.output`.
- All three handlers capture `pi` at call time (`capturedPi`) so results are stored against the correct problem even if the student navigates away mid-flight.
- Removed the `isEdited()` helper — no longer needed now that evaluation is real.
- `prob.starter`, `prob.examples`, `prob.hiddenCount` references updated to use optional chaining (`?.`).

### What the real API does NOT provide (gaps vs mock)

| Field                                      | Impact                                                       |
| ------------------------------------------ | ------------------------------------------------------------ |
| `starter` code per language                | Editor initialises empty (`''`); Reset resets to empty       |
| `constraints`                              | Constraints section in Problem tab shows nothing             |
| `hints`                                    | Hint button shows nothing                                    |
| `graded` (rubric, strengths, improvements) | Per-problem result screen rubric/feedback sections are blank |
| `hiddenCount`                              | "X hidden tests" text removed from UI                        |
| Test list                                  | List screen still uses mock data                             |
