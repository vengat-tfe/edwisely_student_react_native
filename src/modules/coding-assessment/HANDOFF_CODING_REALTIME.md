# Coding Assessments — Realtime (WebSockets / Centrifugo) Handoff

How live monitoring and live test-taking work for **coding** assessments over Centrifugo.
This is a faithful mirror of the **subjective** flow — read `HANDOFF_REALTIME.md` §1–§4 first
for the core model (channels, envelope, tokens, delivery guarantees). This document is the
coding-specific delta: the channels, events, files, and flows we added.

- **test_type / feature_id:** `4`
- **Centrifugo namespace:** `coding` (already deployed — no config change needed)
- **Pattern copied from:** subjective (`test_type 3`, `subjective_monitor.py`, `useSubjectiveLive.ts`)

---

## 1. TL;DR

- **Faculty live monitor** (`CodingAssessmentLivePage`) and **student test-taker**
  (`CodingAssessment`) are now driven by Centrifugo events. **All polling was removed.**
- **Student → Faculty** (monitor): the student backend publishes progress events after each
  DB commit (new module `coding_monitor.py`).
- **Faculty → Student** (control): the faculty backend publishes critical, versioned exam
  events (extend / set-doe / end / remove / reopen).
- **MySQL is the source of truth.** Events are best-effort nudges; a publish failure never
  breaks a submission or a faculty action. Clients reconcile from REST on any gap.
- **Nothing new on the Centrifugo box.** The `coding` namespace, token endpoints, subscribe
  policy, and `_ENROLL["coding"]` membership rule already existed.

---

## 2. Channels

Built by the **backend** from intent (`feature_id + scope + ids`) — clients never format
channel strings. Address format (see `HANDOFF_REALTIME.md` §2.1):

```
coding:{env}.{college_id}.activity.{test_id}                       ← Channel 1 (test room)
coding:{env}.{college_id}.activity.{test_id}.student.{student_id}  ← Channel 2 (per-student)
```

|                       | Channel 1 — test room                                          | Channel 2 — per-student                                        |
| --------------------- | -------------------------------------------------------------- | -------------------------------------------------------------- |
| **Builder**           | `activity_monitor_channel(4, test_id, college_id)`             | `activity_student_channel(4, test_id, student_id, college_id)` |
| **Subscribed by**     | faculty grid **and every student in the test**                 | faculty only, while that student's panel is open               |
| **Carries**           | **status + activity only** — never scores/PII (shared channel) | **full per-student detail** — safe, effectively faculty-only   |
| **Faculty FE intent** | `{ feature_id: 4, scope: "activity", activity_id }`            | `{ feature_id: 4, scope: "student", activity_id, student_id }` |

> **Privacy invariant:** anything one student must not see about another (scores, question
> progress detail, flag counts) goes on **Channel 2**, never Channel 1. Channel 1 is a room
> every student is in.

---

## 3. Events

### 3.1 Student → Faculty (monitor) — non-critical, fire-and-forget

Published by `edwisely_student_python/api/views/coding_monitor.py` (the coding twin of
`subjective_monitor.py`, `_TEST_TYPE = 4`). Each helper re-queries current progress itself and
**never raises**.

| Event                    | Channel | Payload                                                                           | Fires when                                             |
| ------------------------ | ------- | --------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `monitor.student_update` | 1       | `{ student_id, status }`                                                          | opens test, submits, tab-switch (→`flagged`), finishes |
| `monitor.activity`       | 1       | `{ student_id, problem_id, action_type }`                                         | any tracked action (1–6)                               |
| `student.detail_update`  | 2       | `{ status, score_pct, questions_passed, total_attempts, time_spent, flag_count }` | a submit lands, and again when async grading finishes  |

`status` ∈ `not_started | in_progress | flagged | submitted` — same derivation as the faculty
grid's `getLiveCodingPerStudent` CASE (replicated in `coding_monitor._derived_status`).
`action_type`: `1 mark_doubt · 2 tab_switch · 3 next · 4 run · 5 run_test_case · 6 submit_code`.

**Publisher API (`coding_monitor.py`):**

```python
publish_monitor(student_id, test_id, status=None)   # Ch1; status=None -> re-query derived status
publish_activity(student_id, test_id, problem_id, action_type)   # Ch1 feed row
publish_student_detail(student_id, test_id)          # Ch2 full progress row
```

### 3.2 Faculty → Student (control) — CRITICAL (versioned + outbox)

Published from `edwisely_faculty_python/api/views/coding_data.py` via the shared
`common_data._rt_publish_exam_event` / `_rt_publish_student_event` helpers (`test_type=4`).
Event-type strings live in `api/realtime/events.py`.

| Event                    | Channel | Payload                      | Faculty action                                                |
| ------------------------ | ------- | ---------------------------- | ------------------------------------------------------------- |
| `exam.duration_extended` | 1       | `{ extra_seconds, new_doe }` | `updateCodingTestTimings(extend)`                             |
| `exam.end_time_extended` | 1       | `{ new_doe }`                | `updateCodingTestTimings(set_doe)`                            |
| `exam.ended`             | 1       | `{}`                         | `updateCodingTestTimings(end)` → shared `assessment_end_test` |
| `exam.student_removed`   | 1       | `{ student_ids: [...] }`     | `removeStudentsFromCodingTest`                                |
| `exam.state_changed`     | 2       | `{ state: "reopened" }`      | `reopenCodingAssessment`                                      |

Critical events are versioned and written to `realtime_outbox` before an immediate best-effort
publish, so a missed event is redelivered by the relay and the client re-syncs from MySQL.

---

## 4. Call sites (where publishes happen)

### Student backend — route layer `edwisely_student_python/api/views/code_editor_latest.py`

Published **after** the data-layer function succeeds (mirrors subjective publishing from the
route layer):

| Route                                                    | Publish                                                                            |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------- | ------ |
| `GET /codingAssessment/getTestProblems`                  | `publish_monitor(..., 'in_progress')` (only on a real open, guarded on status 200) |
| `POST /codingAssessment/trackStudentCodingActivity`      | `publish_activity(...)`; `action_type==2` → also `publish_monitor(...)`            |
| `POST /codingAssessment/submitCode` and `/v2/submitCode` | on `submission_type==1`: `publish_student_detail(...)` + `publish_monitor(...)`    |
| `POST /codingAssessment/updateTestSubmissionType`        | `publish_monitor(..., 'submitted'                                                  | None)` |

### Student backend — async grading webhooks `code_editor_data_latest.py`

Re-publish final detail once the score lands (type-1 only), best-effort:

- `process_webhook_notification` (Sphere Engine webhook)
- `judge0_process_webhook` (Judge0 EC2 webhook)

> Note: the **code-execution result** delivery (Judge0/Sphere → student editor) is a _separate_
> mechanism on **Redis → Socket.IO** (`publish_realtime("judge0"/"coding", ...)`), not
> Centrifugo. We did not touch that path; we only added Centrifugo _monitor_ nudges alongside it.

### Faculty backend — `edwisely_faculty_python/api/views/coding_data.py`

- `updateCodingTestTimings` — `extend` → `EXAM_DURATION_EXTENDED`; `set_doe` →
  `EXAM_END_TIME_EXTENDED`; `end` already publishes `EXAM_ENDED` via `assessment_end_test`.
- `removeStudentsFromCodingTest` → `EXAM_STUDENT_REMOVED` `{student_ids}` on the room channel.
- `reopenCodingAssessment` → `EXAM_STATE_CHANGED` on the student's channel.

---

## 5. Frontend

### Faculty — `edwisely-faculty-frontend`

- **NEW** `src/features/CodingAssessment/hooks/useCodingLive.ts` — mirror of
  `useSubjectiveLive.ts` (`CODING = 4`): `useCodingMonitor` (Ch1) + `useCodingStudentDetail` (Ch2).
- `src/pages/CodingAssessment/CodingAssessmentLivePage.tsx` — **removed the 15s/30s
  `setInterval` polls**; subscribes Ch1 via `useCodingMonitor`. Handlers:
  - `monitor.student_update` → patch the student's grid `status` + recompute stat cards.
  - `monitor.activity` → prepend an activity-feed row **and** advance that student's
    per-question dots (`submitted` on action 6, else `in_progress`, never downgrading).
  - `exam.student_removed` → drop those rows + re-total the stat cards.
  - Initial `getLiveStats` + list fetch kept as load / reconcile.
- `src/features/CodingAssessment/components/Live.tsx` — the open-student overlay
  (`QuestionViewOverlay`) subscribes **Ch2** via `useCodingStudentDetail` and silently refetches
  `getStudentQuestionStats` on `student.detail_update`.

### Student — `edwisely-student-frontend`

- `src/store/slices/codingExamSlice.ts` — added `extendTimer` reducer.
- `src/features/CodingAssessment/CodingAssessment.tsx` — `useExamRealtime(4, testId, {...})`,
  **receive-only** (all writes stay on REST). Handles:
  - `exam.duration_extended` → `extendTimer(extra_seconds)` (else refetch details).
  - `exam.end_time_extended` → refetch test details (re-read remaining time).
  - `exam.ended` / `exam.force_submit` → force-submit (`timeout_submission`).
  - `exam.student_removed` → if own `user_id` (from JWT) is in `student_ids`, exit cleanly.
  - `onReconcile` → refetch test details.
  - The 1s countdown `setInterval` is kept (UI timer, not polling — same as subjective).

> The realtime client (`realtimeClient.ts`), `useRealtimeChannel`, and `useExamRealtime` are
> **feature-agnostic** and already had `4 → coding` in `ACTIVITY_FEATURE`. No changes there.

---

## 6. End-to-end flows

**Student takes the test**

1. Opens → `getTestProblems` commits → `monitor.student_update{in_progress}` → grid flips.
2. Runs / tab-switch / next → `trackStudentCodingActivity` → `monitor.activity` → feed row +
   question dot; tab-switch also flips status to `flagged`.
3. Submits a problem → `submitCode` → `student.detail_update` + `monitor.student_update`;
   async grading webhook re-publishes with the final score.
4. Finishes / times out → `updateTestSubmissionType` → `monitor.student_update{submitted}`.

**Faculty controls the test**

- Extend → `exam.duration_extended` → each student's countdown `+= extra_seconds` live.
- Remove → `exam.student_removed{ids}` → grid drops rows; a matched student is booted.
- End → `exam.ended` → all active students force-submit immediately.

---

## 7. What's live vs. deferred

| Capability                                         | State                                          |
| -------------------------------------------------- | ---------------------------------------------- |
| Faculty extend / set-end / end                     | ✅ live                                        |
| Faculty remove students                            | ✅ live (grid + booted student)                |
| Student status (in_progress / flagged / submitted) | ✅ live, all students                          |
| Current question / per-question dots               | ✅ live, all students (via `monitor.activity`) |
| Flags (tab switches)                               | ✅ live (status + activity feed)               |
| Per-student detail (score, attempts, time, flags)  | ◐ live for the **open** student only (Ch2)     |
| **Faculty add students**                           | ○ **deferred** — still needs a manual refresh  |

**To finish add-students** (deferred): publish a lightweight `monitor.roster_changed` (no
student data — just a signal) from `addStudentsToCodingTest`, and have the faculty page
refetch `getLivePerStudent` + `getLiveStats` **once** on that event. Same pattern, ~15 min.

---

## 8. Deploy & verify

- [ ] Deploy **both backends** (`edwisely_student_python`, `edwisely_faculty_python`) — the
      publishes only exist in the new code.
- [ ] **Rebuild + redeploy both frontends** — `VITE_*` is baked at build time; a config swap
      alone does nothing. Run frontend `lint` / `build` first.
- [ ] Centrifugo box: **no change** — `coding` namespace already deployed.

**Verify on first test:**

1. **Faculty and student must resolve the same `college_id` for the test**, or they subscribe
   to different channels and the grid stays static. (For a real enrolled test they match — this
   is the first thing to check if nothing updates.)
2. **Current-question dots and the activity feed depend on the student client already calling
   `trackStudentCodingActivity`** for runs/tab-switches. Status/submitted work regardless.

---

## 9. Design rules honored (from `HANDOFF_REALTIME.md` §4, §9)

- Publish **after commit**, wrapped so it can never raise (non-fatal).
- Channels built via `api.realtime` helpers with `college_id` — never hand-formatted.
- Payloads are **ids + minimal data**; no scores/PII on the shared room channel.
- REST stays the source of truth; realtime is a nudge; clients reconcile on a gap.
- Control events (extend/end/remove/reopen) are **critical** → versioned + outbox + relay.
- One socket per client; subscribe/unsubscribe per screen (handled by the shared client).
