# Coding Assessment API — Handoff Document

**Last updated:** 2026-06-18  
**Backend:** `api/views/code_editor_latest.py` + `api/views/code_editor_data_latest.py`  
**Blueprint prefix:** `/codingAssessment`  
**React Native module:** `src/modules/coding-assessment/`

---

## Overview

These APIs power the in-app coding assessment feature end-to-end — from loading the test, through writing and running code, to viewing results.

Code execution is handled synchronously by **Sphere Engine** (Problems API for run/submit, Compilers API for custom input). The backend polls Sphere Engine up to 90 seconds before returning. The frontend awaits the response directly — **there is no polling loop on the client side**.

The six active endpoints used by the React Native module are described below. Legacy web-only endpoints (`/getCodingResults`, `/v2/getCodingResults`) are listed at the end for reference.

---

## Authentication

Every endpoint requires a JWT Bearer token.

```
Authorization: Bearer <token>
```

Enforced by the `@jwt_authorize` decorator. Returns `{"status": "401", "message": "Unauthorized user!"}` if missing or invalid.

---

## Active Endpoints (React Native module)

---

### 1. GET `/codingAssessment/getTestDetails`

**Purpose:** Load test metadata for the list screen and instructions screen. Also signals whether the student has already begun the test.

**Query params:**

| Param     | Type    | Required | Description           |
| --------- | ------- | -------- | --------------------- |
| `test_id` | integer | Yes      | ID of the coding test |

**Success response `200`:**

```json
{
  "status": "200",
  "message": "Test details fetched successfully!",
  "data": {
    "id": 780,
    "name": "TEsting DSA",
    "description": "Focus focus",
    "college_subject_mapping_id": 43123,
    "start_time": "2026-06-20 13:00:00",
    "doe": "2026-06-20 13:45:00",
    "timeLimit": "45",
    "faculty_name": null,
    "subject_name": "Data Structures",
    "server_time": "2026-06-18T04:36:53.245855Z",
    "no_of_questions": 2,
    "total_marks": 30
  }
}
```

**Frontend mapping:**

| API field                    | Frontend usage                                        |
| ---------------------------- | ----------------------------------------------------- |
| `id`                         | `CodingTest.id` (stored as string)                    |
| `name`                       | `CodingTest.title` (test title)                       |
| `subject_name`               | `CodingTest.course`                                   |
| `timeLimit`                  | `CodingTest.durationMin` (parsed as integer, minutes) |
| `total_marks`                | `CodingTest.totalMarks`                               |
| `no_of_questions`            | `CodingTest.totalProblems`                            |
| `college_subject_mapping_id` | Stored in Redux session, forwarded to API 4           |

**Already-started response:**  
When the student has existing activity for this test, the API returns an empty `data` object (no fields). The frontend falls back to default values and continues normally.

**Error responses:**

| Status | Scenario                     |
| ------ | ---------------------------- |
| `422`  | Missing or invalid `test_id` |
| `404`  | Test not found               |
| `500`  | Unhandled server error       |

---

### 2. GET `/codingAssessment/getTestProblems`

**Purpose:** Fetch the problems for the test. Called in parallel with API 1 on the Instructions screen.

**Query params:**

| Param     | Type    | Required | Description           |
| --------- | ------- | -------- | --------------------- |
| `test_id` | integer | Yes      | ID of the coding test |

**Success response `200`:**

```json
{
  "status": "200",
  "message": "Problems fetched successfully!",
  "data": {
    "problems": [
      {
        "id": 919,
        "name": "Product of two given numbers",
        "body": "Given two integers n1 and n2, find their product.",
        "language_id": null,
        "sphere_engine_problem_id": 208745,
        "blooms_level": 3,
        "difficulty_level": 2,
        "marks": 15,
        "sample_test_cases": [
          { "test_case_no": 0, "input": "5 7", "output": "35" },
          { "test_case_no": 1, "input": "-10 4", "output": "-40" }
        ],
        "grand_topics": [],
        "topics": [],
        "sub_topics": [
          { "id": 3635, "code": "D02B19GT02T01ST0103", "name": "Application of arrays" }
        ]
      }
    ]
  }
}
```

**Frontend notes:**

- Problems are **sorted ascending by `id`** after parsing to ensure consistent ordering with the result API's `number` field. The API may return problems in any order.
- `sphere_engine_problem_id` must be forwarded verbatim to API 4 — it is Sphere Engine's handle for the problem's test cases and scoring.
- `body` is HTML — the frontend strips tags and normalises whitespace via `htmlToText()`.
- At most 2 sample test cases per problem are returned (used for display only; the full suite runs on the backend).
- `sub_topics[].name` (and `topics[].name`, `grand_topics[].name`) are joined as the problem's topic label.
- `difficulty_level`: `1` = Easy, `2` = Medium, `3` = Hard.

**Error responses:**

| Status | Scenario                     |
| ------ | ---------------------------- |
| `422`  | Missing or invalid `test_id` |
| `404`  | No problems found            |
| `500`  | Unhandled server error       |

---

### 3. POST `/codingAssessment/trackStudentCodingActivity`

**Purpose:** Record student actions and time spent per problem. Must be called **before** every code submission.

**Content-Type:** `multipart/form-data`

**Request body:**

| Field         | Type    | Required | Description                                          |
| ------------- | ------- | -------- | ---------------------------------------------------- |
| `test_id`     | integer | Yes      |                                                      |
| `problem_id`  | integer | Yes      | Internal DB problem ID                               |
| `action_type` | integer | Yes      | See action type table                                |
| `time_spent`  | float   | Yes      | Seconds on this problem (capped at 3600 by frontend) |

**Action type values:**

| Value | Meaning                  |
| ----- | ------------------------ |
| `1`   | Entered test             |
| `2`   | Tab switch / exited test |
| `3`   | Changed question         |
| `4`   | Run Code (custom input)  |
| `5`   | Run Test Cases           |
| `6`   | Submit Code              |

**Success response:**

```json
{ "status": "200", "message": "Activity tracked successfully!" }
```

**Frontend behaviour:** Fire-and-forget — errors are swallowed; they do not block the subsequent `submitCode` call.

**Error responses:**

| Status | Scenario                                                                       |
| ------ | ------------------------------------------------------------------------------ |
| `422`  | Missing fields, invalid types, `action_type` not in 1–6, negative `time_spent` |
| `500`  | DB error                                                                       |

---

### 4. POST `/codingAssessment/submitCode`

**Purpose:** Submit or run code. Dispatches to Sphere Engine, polls synchronously (up to 90 s), persists the result, and returns it.

**Content-Type:** `multipart/form-data`  
**Frontend timeout:** 120 seconds

**Request body:**

| Field                        | Type    | Required | Description                                                  |
| ---------------------------- | ------- | -------- | ------------------------------------------------------------ |
| `test_id`                    | integer | Yes      |                                                              |
| `problem_id`                 | integer | Yes      | Internal DB problem ID                                       |
| `sphere_engine_problem_id`   | integer | Yes      | Sphere Engine's problem ID — from API 2                      |
| `source_code`                | string  | Yes      | Max 64 KB                                                    |
| `compiler_id`                | integer | Yes      | Sphere Engine compiler ID (see table below)                  |
| `submission_type`            | integer | Yes      | `1`=Submit, `2`=Run Test Cases, `3`=Run Code                 |
| `input_data`                 | string  | No       | Custom stdin (max 10 KB); only used when `submission_type=3` |
| `college_subject_mapping_id` | integer | No       | From API 1; stored for reporting                             |

**Compiler IDs (Sphere Engine endpoint `241fe65b`):**

| Language   | Compiler ID |
| ---------- | ----------- |
| JavaScript | 112         |
| Python     | 116         |
| Java       | 10          |
| C++        | 44          |
| C          | 11          |

**Submission type behaviour:**

| Type                 | Sphere Engine client | Test cases                 | DB recorded |
| -------------------- | -------------------- | -------------------------- | ----------- |
| `1` — Submit         | Problems API         | All test cases             | Yes, full   |
| `2` — Run Test Cases | Problems API         | First 2 active test cases  | Yes         |
| `3` — Run Code       | Compilers API        | None (custom stdin/stdout) | Yes         |

**Success response `200`:**

```json
{
  "status": "200",
  "message": "Code submitted successfully!",
  "data": {
    "submission_id": 18268,
    "submission_type": "1",
    "marks_assigned": 15,
    "result": {
      "status": { "code": 15, "name": "accepted" },
      "time": 0.04,
      "memory": 5288,
      "score": 100,
      "signal": 0
    },
    "testcases": [
      { "number": 1, "status_code": 15, "status_name": "accepted" },
      { "number": 2, "status_code": 11, "status_name": "wrong answer" }
    ],
    "stream_descriptions": {
      "source": "",
      "output": "",
      "error": "",
      "cmpinfo": ""
    }
  }
}
```

**Frontend mapping:**

- `testcases[].status_code === 15` → pass; any other code → fail.
- `testcases[].number` is the Sphere Engine test case number, used to map results to the correct sample test row in the Run UI.
- `result.time` is in seconds; `result.memory` is in KB.
- For `submission_type=3`: `stream_descriptions.output` contains the program's stdout; `testcases` is always `[]`.

**Sphere Engine status codes (common):**

| Code | Meaning               |
| ---- | --------------------- |
| `15` | Accepted              |
| `11` | Wrong Answer          |
| `12` | Time Limit Exceeded   |
| `13` | Runtime Error         |
| `14` | Memory Limit Exceeded |
| `1`  | Compilation Error     |

**Timeout response `408`:**

```json
{
  "status": "408",
  "message": "Code execution timed out. Your code may be taking too long to execute or contain an infinite loop."
}
```

Triggered after 90 s of polling (below gunicorn's 120 s kill threshold).

**Error responses:**

| Status | Scenario                                                 |
| ------ | -------------------------------------------------------- |
| `400`  | Invalid compiler ID                                      |
| `404`  | Problem not found in Sphere Engine                       |
| `408`  | Execution timeout                                        |
| `422`  | Missing/invalid fields, empty source code, size exceeded |
| `500`  | Unhandled error                                          |

---

### 5. GET `/codingAssessment/getCodingAssessmentResults`

**Purpose:** Fetch the overall test result for the Results Summary screen. Returns score, grade, topic accuracy, and per-problem breakdown.

**Query params:**

| Param     | Type   | Required | Description           |
| --------- | ------ | -------- | --------------------- |
| `test_id` | string | Yes      | ID of the coding test |

> **Note:** Unlike all other endpoints, this API returns a **flat JSON object** — there is no `data` envelope. The entire response body is the result.

**Success response `200`:**

```json
{
  "accepted_count": 2,
  "evaluation_type": "auto",
  "grade": "STRONG",
  "marks_scored": 25.1,
  "percentage": 84.0,
  "problems": [
    {
      "difficulty": "EASY",
      "id": 918,
      "marks_scored": 15.0,
      "number": 1,
      "status": "Accepted",
      "title": "Sum of two given numbers",
      "topics": "Application of arrays",
      "total_marks": 15
    },
    {
      "difficulty": "MEDIUM",
      "id": 919,
      "marks_scored": 10.1,
      "number": 2,
      "status": "Accepted",
      "title": "Product of two given numbers",
      "topics": "Application of arrays",
      "total_marks": 15
    }
  ],
  "released_at": "2026-06-18T05:00:00Z",
  "subject_name": "Data Structures",
  "test_id": "780",
  "test_name": "TEsting DSA",
  "topic_analysis": [{ "percentage": 84.0, "topic": "Application of arrays" }],
  "total_marks": 30,
  "total_problems": 2
}
```

**Frontend mapping:**

| API field                                       | Frontend usage                                                   |
| ----------------------------------------------- | ---------------------------------------------------------------- |
| `grade`                                         | Badge shown next to "SCORE" label (e.g. "STRONG")                |
| `marks_scored`                                  | Displayed as `toFixed(1)`                                        |
| `percentage`                                    | SVG score ring fill                                              |
| `problems[].number`                             | Sort key — problems are sorted ascending by `number` for display |
| `problems[].marks_scored >= .total_marks`       | ✓ icon (solved)                                                  |
| `problems[].marks_scored > 0 && < .total_marks` | **P** badge (partially correct)                                  |
| `topic_analysis[].percentage`                   | Bar fill; green ≥ 80 %, orange ≥ 50 %, red < 50 %                |

**Important:** `problems[].number` is the canonical display order. The `getTestProblems` API (API 2) may return problems in a different order — the frontend reconciles this by building a `sortedTestIndices` mapping (sorted display position → `test.problems` array index) using problem ID matching.

---

### 6. GET `/codingAssessment/getCodingAssessmentProblemDetail`

**Purpose:** Fetch the detailed result for a single problem — rubric breakdown, submission history, best submission, and problem body.

**Query params:**

| Param        | Type    | Required | Description            |
| ------------ | ------- | -------- | ---------------------- |
| `test_id`    | integer | Yes      |                        |
| `problem_id` | integer | Yes      | Internal DB problem ID |

**Response format:** Standard `ApiEnvelope<data>` wrapper.

**Success response `200`:**

```json
{
  "status": "200",
  "message": "Problem detail fetched successfully!",
  "data": {
    "problem": {
      "id": 918,
      "number": 1,
      "title": "Sum of two given numbers",
      "difficulty": "EASY",
      "topics": "Application of arrays",
      "marks_scored": 10.05,
      "total_marks": 15
    },
    "result": {
      "label": "Average",
      "marks_scored": 10.05,
      "memory": 5288,
      "percentage": 67.0,
      "status": "Accepted",
      "tests_passed": 2,
      "tests_total": 3,
      "time_taken": 298,
      "total_marks": 15
    },
    "body": "Given two integers n1 and n2, find their sum.",
    "examples": [],
    "best_submission": {
      "id": 18268,
      "language": "C++14 [GCC]",
      "memory": 5288,
      "source_code": "...",
      "status": "Accepted",
      "tests_passed": 2,
      "tests_total": 3,
      "time_taken": 0
    },
    "all_submissions": [
      {
        "id": 18268,
        "is_final": false,
        "language": "C++14 [GCC]",
        "source_code": "...",
        "status": "Accepted",
        "submitted_at": "09:15:41",
        "tests_passed": 2,
        "tests_total": 3,
        "time_taken": 0
      }
    ],
    "rubrics": {
      "categories": [
        {
          "name": "Correctness",
          "description": "All 20 test cases pass.",
          "level": "All cases pass",
          "scored": 10,
          "total": 10
        },
        {
          "name": "Edge cases",
          "description": "Empty string and bbbbb handled.",
          "level": "Empty & all-same handled",
          "scored": 4,
          "total": 4
        }
      ],
      "strengths": [
        "Optimal O(n) sliding-window solution",
        "Handles empty string and all-same characters"
      ],
      "areas_to_improve": ["Add a brief comment on the window-shrink step"],
      "marking": {
        "scored": 10.05,
        "total": 15
      }
    }
  }
}
```

**Frontend mapping and important notes:**

| API field                              | Frontend usage              | Notes                                                                                                                                  |
| -------------------------------------- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `result.tests_passed` / `tests_total`  | Score circle, feedback text |                                                                                                                                        |
| `result.time_taken`                    | Runtime display             | **Seconds** — frontend multiplies by 1000 for ms. Shows "< 1 ms" when 0.                                                               |
| `best_submission.memory`               | Memory display              | **KB** — frontend divides by 1024 for MB.                                                                                              |
| `all_submissions[].memory`             | Not available               | `all_submissions` does NOT include memory — only `best_submission` does.                                                               |
| `result.status`                        | Status label colour         | ⚠ Do NOT use for feedback text — can be "Accepted" even when `tests_passed < tests_total`. Use `tests_passed === tests_total` instead. |
| `rubrics.categories[].scored / .total` | Rubric bar fill             | Smooth proportional bar; green when full, orange when partial, grey when 0.                                                            |
| `rubrics`                              | Rubric section visibility   | Section is hidden when `rubrics` is `null` or absent.                                                                                  |
| `body`                                 | Problem statement           | Plain text (not HTML for this endpoint). Falls back to `prob.statement` from detail API.                                               |
| `examples`                             | Problem examples            | May be empty `[]` — falls back to `prob.examples` from detail API.                                                                     |

---

## End-to-End Flow

```
Student opens list screen
    │
    └─► GET /getTestDetails?test_id=TEST_ID
            Returns test metadata for the list card

Student taps the test → Instructions screen
    │
    ├─► GET /getTestDetails?test_id=X     (parallel)
    └─► GET /getTestProblems?test_id=X    (parallel)
            Both merge into CodingTest; problems sorted asc by id

Student agrees and starts → Test screen
    │
    └─► (no API call — session initialised from cached CodingTest)

For each Run / Test / Submit action:
    │
    ├─► POST /trackStudentCodingActivity   (fire-and-forget, always first)
    │       action_type: 5 (Run Test Cases) | 6 (Submit) | 4 (Run Code)
    │
    └─► POST /submitCode
            submission_type: 2 (Run Test Cases) | 1 (Submit) | 3 (Run Code)
            Blocks up to 90 s while Sphere Engine executes
            Returns testcases[] with status_code per test case

Timer expires or student submits → Result screen
    │
    └─► GET /getCodingAssessmentResults?test_id=X
            Returns score, grade, topic analysis, per-problem marks

Student taps a problem → Problem Detail screen
    │
    └─► GET /getCodingAssessmentProblemDetail?test_id=X&problem_id=Y
            Returns rubric categories, strengths, areas_to_improve,
            all_submissions, best_submission, problem body
```

---

## Important Implementation Notes

### Synchronous execution model

The backend blocks on Sphere Engine polling (up to 90 s). The frontend sets a 120 s Axios timeout on `/submitCode`. Students see a loading overlay for the entire duration — no intermediate progress.

### Submission types use different Sphere Engine clients

- Types `1` and `2` → **Problems API** — test cases are stored and scored on Sphere Engine's side.
- Type `3` → **Compilers API** — arbitrary code against custom stdin; no test cases.

### `sphere_engine_problem_id` ≠ `problem_id`

The internal `problem_id` (DB) and `sphere_engine_problem_id` (Sphere Engine) are different values. Both are required on every API 4 call. `sphere_engine_problem_id` comes from API 2 and must be forwarded verbatim.

### Problem ordering must be normalised on the client

The `getTestProblems` API (API 2) may return problems in any order. The `getCodingAssessmentResults` API (API 5) returns problems with a `number` field indicating display order. The frontend sorts problems from API 2 by `id` ascending at parse time, and uses the `number` field from API 5 to build a display-order mapping for the result screens.

### `result.status` is unreliable for pass/fail feedback

API 6's `result.status` can return "Accepted" even when `tests_passed < tests_total`. Always derive pass/fail feedback from `tests_passed === tests_total`, not from the status string.

### Memory is only in `best_submission`

In API 6, `all_submissions[].memory` is absent. Memory is only available in `best_submission.memory` (in KB).

### Activity tracking is fire-and-forget

Errors from `trackStudentCodingActivity` are swallowed on the frontend and do not block the subsequent `submitCode` call.

### Race condition guard

The frontend captures `problemIndex` at dispatch time. If the student switches problems while a submission is in flight, the result is still stored against the originally-submitted problem.

---

## DB Tables Referenced

| Table                                 | Purpose                                                  |
| ------------------------------------- | -------------------------------------------------------- |
| `coding_test`                         | Test definition (name, dates, timelimit)                 |
| `coding_problems`                     | Problem definitions                                      |
| `coding_test_has_problems`            | Test ↔ Problem mapping + marks_assigned                  |
| `coding_problem_has_testcases`        | Test cases per problem (input/output, active flag)       |
| `student_coding_activity`             | Per-action audit log (time_spent, action_type)           |
| `coding_problem_submissions`          | Sphere Engine execution results                          |
| `coding_test_problem_has_submissions` | Submission ↔ test/student/problem mapping                |
| `coding_problem_submission_testcases` | Per-test-case results for a submission                   |
| `coding_test_summary`                 | Pre-aggregated class stats (populated by background job) |

---

## Sphere Engine Configuration

```python
# api/views/code_editor_latest.py
compiler_client = CompilersClientV4('bd02c8da453cc34c14b761a4d6eb4298', '241fe65b')
problem_client  = ProblemsClientV4( '93938a33b3a9f3b4b9886a02bee5b37b', '241fe65b')
```

The second argument (`'241fe65b'`) is the endpoint identifier. Compiler IDs must belong to this endpoint — an unknown compiler ID returns HTTP `400`.

---

## Legacy Web-Only Endpoints (not used by React Native module)

### GET `/codingAssessment/getCodingResults` _(deprecated v1)_

Still live. Returns a verbose nested structure with activity summaries and per-problem submission metrics. Used by older web flows only.

### GET `/codingAssessment/v2/getCodingResults` _(web active)_

Simplified results page used by `AssessmentSummary.js`. Returns per-problem scores, test case outcomes, and class-wide summary statistics. The React Native module uses `getCodingAssessmentResults` (API 5) instead, which has a cleaner flat response format.
