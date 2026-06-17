# Coding Assessment API — Handoff Document

**Last updated:** 2026-06-16  
**Backend:** `api/views/code_editor_latest.py` + `api/views/code_editor_data_latest.py`  
**Blueprint prefix:** `/codingAssessment`  
**Frontend slice:** `src/store/slices/codingAssessment/codingAssessmentSlice.js`

---

## Overview

These APIs power the in-browser coding assessment feature. Students land on a start page, load the test, write and run code against test cases or custom input, and view a results summary afterward.

Code execution is handled synchronously by **Sphere Engine** (Problems API for submission/test-case runs, Compilers API for custom input runs). The backend polls Sphere Engine up to 90 seconds before returning; the frontend awaits the response directly — there is **no polling loop on the client side**.

---

## Authentication

Every endpoint requires a JWT Bearer token.

```
Authorization: Bearer <token>
```

Enforced by the `@jwt_authorize` decorator. Returns `{"status": "401", "message": "Unauthorized user!"}` if the token is missing or invalid.

---

## Endpoints

### 1. GET `/codingAssessment/getTestDetails`

**Purpose:** Load test metadata on the start page. Also used to detect whether the student has already begun the test (prevents re-entry).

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
    "id": 42,
    "name": "Data Structures — Week 3",
    "description": "Linked lists and stacks",
    "college_subject_mapping_id": 7,
    "start_time": "2026-06-16 09:00:00",
    "doe": "2026-06-16 11:00:00",
    "timeLimit": "3600",
    "faculty_name": "Dr. Ramesh Kumar",
    "subject_name": "Data Structures",
    "server_time": "2026-06-16T08:58:10Z",
    "no_of_questions": 3,
    "total_marks": 30
  }
}
```

**Already-started response:**  
When the student has any activity row in `student_coding_activity` for this test, the function returns early:

```json
{
  "status": "200",
  "message": "Student has already started this test!"
}
```

The frontend checks `data?.data?.message` for this string and handles it separately (does not re-display the start prompt).

**Error responses:**

| Status | Scenario                     |
| ------ | ---------------------------- |
| `422`  | Missing or invalid `test_id` |
| `404`  | Test not found in DB         |
| `500`  | Unhandled server error       |

---

### 2. GET `/codingAssessment/getTestProblems`

**Purpose:** Fetch the list of problems for the test after the student clicks "Start". Problems are shuffled randomly on each call.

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
        "id": 101,
        "name": "Reverse a Linked List",
        "body": "<p>Given the head of a singly linked list...</p>",
        "language_id": 44,
        "sphere_engine_problem_id": 5503,
        "blooms_level": 3,
        "difficulty_level": 2,
        "marks": 10,
        "sample_test_cases": [
          { "test_case_no": 1, "input": "5\n1 2 3 4 5", "output": "5 4 3 2 1" },
          { "test_case_no": 2, "input": "3\n7 8 9", "output": "9 8 7" }
        ],
        "grand_topics": [{ "id": 1, "code": "DS", "name": "Data Structures" }],
        "topics": [{ "id": 12, "code": "LL", "name": "Linked List" }],
        "sub_topics": []
      }
    ]
  }
}
```

**Notes:**

- At most 2 sample test cases are returned per problem (used for display only; execution uses all active test cases on the backend).
- The `sphere_engine_problem_id` must be passed back verbatim on every submission.
- Frontend uses `language_id` from the first problem as the default compiler selection.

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
| `problem_id`  | integer | Yes      |                                                      |
| `action_type` | integer | Yes      | See action type table below                          |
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

**Error responses:**

| Status | Scenario                                                                     |
| ------ | ---------------------------------------------------------------------------- |
| `422`  | Missing fields, invalid types, action_type not in 1–6, negative `time_spent` |
| `500`  | DB error                                                                     |

---

### 4. POST `/codingAssessment/submitCode`

**Purpose:** Submit or run code. Dispatches to Sphere Engine, polls synchronously, persists the result, and returns it.

**Content-Type:** `multipart/form-data`

**Request timeout (frontend):** 120 seconds

**Request body:**

| Field                        | Type    | Required | Description                                                  |
| ---------------------------- | ------- | -------- | ------------------------------------------------------------ |
| `test_id`                    | integer | Yes      |                                                              |
| `problem_id`                 | integer | Yes      | Internal DB problem ID                                       |
| `sphere_engine_problem_id`   | integer | Yes      | Sphere Engine's problem ID                                   |
| `source_code`                | string  | Yes      | Max 64 KB                                                    |
| `compiler_id`                | integer | Yes      | Sphere Engine compiler ID                                    |
| `submission_type`            | integer | Yes      | `1`=Submit, `2`=Run Test Cases, `3`=Run Code                 |
| `input_data`                 | string  | No       | Custom stdin (max 10 KB). Used only when `submission_type=3` |
| `college_subject_mapping_id` | integer | No       | Stored for reporting; pass if available                      |

**Submission type behaviour:**

| Type                 | Sphere Engine Client | Test cases evaluated           | DB recorded |
| -------------------- | -------------------- | ------------------------------ | ----------- |
| `1` — Submit         | Problems API         | All test cases                 | Yes, full   |
| `2` — Run Test Cases | Problems API         | First 2 active test cases only | Yes         |
| `3` — Run Code       | Compilers API        | None (custom stdin/stdout)     | Yes         |

**Success response `200`:**

```json
{
  "status": "200",
  "message": "Code submitted successfully!",
  "data": {
    "submission_id": 88721,
    "submission_type": "1",
    "date": "2026-06-16T09:15:42",
    "problem_id": 101,
    "marks_assigned": 10,
    "compiler": {
      "name": "C++ (GCC 11)",
      "version": { "id": 4, "name": "4.8.5" }
    },
    "result": {
      "status": { "code": 15, "name": "accepted" },
      "time": 0.04,
      "memory": 3600,
      "score": 100,
      "signal": 0
    },
    "testcases": [
      {
        "number": 1,
        "status_code": 15,
        "status_name": "accepted",
        "score": 100,
        "time": 0.03,
        "memory": 3200,
        "signal": 0
      }
    ],
    "stream_descriptions": {
      "source": "/* submitted code */",
      "output": "5 4 3 2 1",
      "error": "",
      "cmpinfo": ""
    }
  }
}
```

**For `submission_type=3` (Run Code)**, `stream_descriptions` additionally contains `"input"` and `testcases` is always `[]`. Score is `100` when `result.status.code == 15`, otherwise `0`.

**Sphere Engine result status codes (common):**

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
  "message": "Code execution timed out. Your code may be taking too long to execute or contain an infinite loop.",
  "error": "..."
}
```

Triggered after 90 s of polling Sphere Engine (below gunicorn's 120 s kill threshold).

**Error responses:**

| Status | Scenario                                                 |
| ------ | -------------------------------------------------------- |
| `400`  | Invalid compiler ID (Sphere Engine: Compiler not found)  |
| `404`  | Problem not found in Sphere Engine                       |
| `408`  | Execution timeout                                        |
| `422`  | Missing/invalid fields, source code empty, size exceeded |
| `500`  | Unhandled error                                          |

---

### 5. GET `/codingAssessment/getCodingResults`

> **Deprecated in favour of v2.** Still live; returns a verbose, nested structure used by older flows.

**Query params:** `test_id` (integer, required)

**Success response `200`:**

```json
{
  "status": "200",
  "message": "Results fetched successfully!",
  "data": {
    "id": 42,
    "name": "Data Structures — Week 3",
    "description": "...",
    "subject_id": 5,
    "subject_name": "Data Structures",
    "test_type": "coding",
    "activity_summary": {
      "total_time_spent": 1800,
      "run_code_count": 4,
      "run_test_cases_count": 6,
      "submit_count": 3,
      "tab_switch_count": 1
    },
    "problems": [
      {
        "problem_id": 101,
        "problem_name": "Reverse a Linked List",
        "marks_assigned": 10,
        "student_coding_problem_summary": {
          "total_time_spent": 900,
          "run_code_count": 2,
          "run_test_cases_count": 3,
          "submit_count": 1,
          "tab_switch_count": 0
        },
        "submission_summary": {
          "overall_metrics": {
            "best_time": 0.04,
            "worst_time": 0.12,
            "best_memory": 3200,
            "worst_memory": 4800,
            "best_marks_scored": 10,
            "worst_marks_scored": 0
          },
          "submission_types": {
            "submit_code": {
              "count": 1,
              "metrics": { "...": "..." },
              "submissions": [{ "...": "..." }]
            },
            "run_test_cases": { "count": 3, "metrics": {}, "submissions": [] },
            "run_code": { "count": 2, "metrics": {}, "submissions": [] }
          }
        }
      }
    ]
  }
}
```

---

### 6. GET `/codingAssessment/v2/getCodingResults` ← **Active**

**Purpose:** Simplified results page used by `AssessmentSummary.js`. Returns per-problem scores, test case outcomes, student time/compilation stats, and class-wide summary statistics.

**Query params:** `test_id` (integer, required)

**Success response `200`:**

```json
{
  "status": "200",
  "message": "Results fetched successfully!",
  "data": {
    "id": "42",
    "name": "Data Structures — Week 3",
    "description": "...",
    "test_type": "Coding",
    "subject_id": 5,
    "subject_name": "Data Structures",
    "test_img": "",
    "start_time": "2026-06-16 09:00:00",
    "doe": "2026-06-16 11:00:00",
    "timelimit": "3600",
    "total_marks": "30",
    "student_marks": 20.0,
    "problems": [
      {
        "id": 101,
        "title": "Reverse a Linked List",
        "body": "<p>...</p>",
        "compiler": "C++ (GCC 11)",
        "source_code": "/* best submission */",
        "problem_status": "",
        "run_time": 0.04,
        "memory_consumption": 3200,
        "max_score": 10,
        "your_score": 10.0,
        "test_cases": [
          {
            "test_case_id": 55,
            "test_case_no": 1,
            "input": "5\n1 2 3 4 5",
            "output": "5 4 3 2 1",
            "status": "accepted"
          }
        ],
        "min_time": 0.02,
        "max_time": 0.45,
        "min_compilations": 1,
        "max_compilations": 8,
        "best_run_time": 0.02,
        "best_memory": 2800,
        "student_summary_compilations": 3,
        "student_summary_time": "900",
        "coding_time": [{ "run_number": 1, "time_spent": "900", "status": -1 }]
      }
    ]
  }
}
```

**Key fields:**

- `your_score` / `max_score` — per-problem scoring (best submission by score, then time).
- `student_marks` / `total_marks` — test-level totals.
- `test_cases` — fetched from the **best** submission only (highest score → fastest time).
- `min_time` / `max_time` — class range from `coding_test_summary` table; `-1` if not populated.
- `student_summary_compilations` — count of `action_type=4` rows for this student/problem.

**Frontend cutoff note:** `AssessmentSummary.js` only calls the v2 endpoint for tests with a `doe` after `2026-04-11`. Older tests fall back to the v1 endpoint.

---

## End-to-End Flow

```
Student opens start page
    │
    └─► GET /getTestDetails?test_id=X
           • Returns test metadata + server_time for countdown
           • If "already started" message → skip start prompt

Student clicks "Start"
    │
    └─► GET /getTestProblems?test_id=X
           • Returns shuffled problems array
           • Frontend initialises editor with first problem's language

For each Run / Test / Submit action:
    │
    ├─► POST /trackStudentCodingActivity   (always first)
    │       action_type: 4 (Run Code) | 5 (Run Test Cases) | 6 (Submit)
    │
    └─► POST /submitCode
            submission_type: 3 (Run Code) | 2 (Run Test Cases) | 1 (Submit)
            • Backend submits to Sphere Engine
            • Backend polls up to 90 s
            • Returns execution result synchronously
            • Frontend displays result in output panel

Student finishes / time expires
    │
    └─► GET /v2/getCodingResults?test_id=X
            • Displayed on AssessmentSummary page
```

---

## Important Implementation Notes

### Synchronous execution model

The backend blocks on Sphere Engine polling (up to 90 s). The frontend sets a 120 s Axios timeout on `/submitCode`. If Sphere Engine hangs, students get a `408` timeout response with a human-readable message.

### Submission types map to different Sphere Engine clients

- Types `1` and `2` use the **Problems API** (`problem_client`) — test cases are stored and scored on Sphere Engine's side.
- Type `3` uses the **Compilers API** (`compiler_client`) — runs arbitrary code against custom stdin; no test cases.

### Activity tracking is fire-and-forget on the frontend

Errors from `trackStudentCodingActivity` are logged but do not block the subsequent `submitCode` call.

### Race condition guard in frontend

The frontend captures `problemIndex` at dispatch time so that if the student switches problems while a submission is in flight, the result is still stored against the correct problem.

### `sphere_engine_problem_id` is mandatory on submissions

This is a separate ID from the internal `problem_id`. It is returned by `/getTestProblems` and must be forwarded verbatim; it is the handle Sphere Engine uses to look up test cases and scoring.

### Results page: `min_time / max_time / min_compilations / max_compilations`

These come from the `coding_test_summary` table and are populated by a separate background job. They return `-1` until that job runs.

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

The second argument (`'241fe65b'`) is the endpoint identifier (Sphere Engine region). Compiler IDs must belong to this endpoint; an unknown compiler returns HTTP `400`.
