# Curiosity Assessment — FINAL Frontend Handoff

Self-contained API reference for the frontend team. Every endpoint: full URL, curl, request, response. Verified live on the `test` stage.

---

## 0. Basics

**Base URLs (stage `test`):**
| Lambda | Base URL |
|---|---|
| Faculty API | `https://n8lrf35g44.execute-api.ap-south-1.amazonaws.com/test` |
| Student API | `https://gyep8eszlj.execute-api.ap-south-1.amazonaws.com/test` |

Region `ap-south-1`. For prod, swap the API id + stage; paths are identical.

**Auth:** every request needs the platform JWT:

```
Authorization: Bearer <token>
```

Faculty routes → faculty token; student routes → student token. Missing/invalid → `401`. (In the curls below, `$FTOK` = faculty token, `$STOK` = student token.)

**Response envelope — ALWAYS this shape:**

```json
{ "status": 200, "message": "…", "data": { … } }
```

- Read `status` from the **body** (200/400/403/404/409/422/500/503). `data` is `null` on any non-200.

**Content-Type:** `application/json` on every POST. There is **no multipart** anywhere — document upload goes straight to S3 via a presigned URL (see 1.3).

**Numeric enums:**
| Field | Values |
|---|---|
| `status` (assessment) | 0 draft · 1 scheduled · 2 live · 3 ended (rows also carry `status_label`) |
| `source_kind` | 1 document (uploaded) · 2 topic (auto-generated reading) |
| `submission_status` (roster) | 0 not_started · 1 writing · 2 submitted |
| `doc_status` | 0 pending · 1 generating · 2 ready · 3 failed |
| `scope` (share) | 1 faculty · 2 department · 3 hod · 4 college |
| `reason` (submit) | button · timer · flag |

**Scoring (applies everywhere):** Relevance 0–10, Depth 0–10, Bloom = level **1–6** (Remember/Understand/Apply/Analyze/Evaluate/Create), per-question `score` and per-student `total_score` 0–10. All computed by the backend — just render them. Faculty `R·B·D` roster column = `relevance_avg · blooms_avg · depth_avg` (blooms_avg is a 1.0–6.0 decimal).

---

# 1. FACULTY API — 16 endpoints

Base: `https://n8lrf35g44.execute-api.ap-south-1.amazonaws.com/test`

---

## 1.1 GET `/getCuriosityList` — Library

Full URL: `…/test/getCuriosityList`
Query (all optional): `status=live|scheduled|draft|ended`, `college_subject_mapping_id`, `section_id`, `q` (search).

```bash
curl -X GET "https://n8lrf35g44.execute-api.ap-south-1.amazonaws.com/test/getCuriosityList?status=live" \
  -H "Authorization: Bearer $FTOK"
```

**Response:**

```json
{
  "status": 200,
  "message": "Data retrieved successfully.",
  "data": {
    "items": [
      {
        "id": 2,
        "name": "SQLi Primer",
        "description": "…",
        "source_kind": 1,
        "status": 2,
        "status_label": "live",
        "college_subject_mapping_id": 72884,
        "question_count": 5,
        "timelimit": 30,
        "start_time": null,
        "doe": "2026-07-05T21:36:05",
        "doc_name": "primer.txt",
        "doc_pages": null,
        "doc_status": 2,
        "submitted_count": 0,
        "avg_composite": 0.0,
        "created_at": "…",
        "modified_at": "…"
      }
    ],
    "counts": { "all": 6, "live": 2, "scheduled": 1, "drafts": 1, "ended": 2 },
    "filters": { "subjects": [72884, 72880], "sections": [1508] }
  }
}
```

Rows pre-sorted live→scheduled→draft→ended. `counts` = the status tabs. `filters.subjects` = distinct `college_subject_mapping_id`s.

---

## 1.2 GET `/getCuriosityById` — open one (Compose prefill / Reading+Topics drawer)

Query: `id` (required).

```bash
curl -X GET "https://n8lrf35g44.execute-api.ap-south-1.amazonaws.com/test/getCuriosityById?id=8" \
  -H "Authorization: Bearer $FTOK"
```

**Response:**

```json
{
  "status": 200,
  "message": "Data retrieved successfully.",
  "data": {
    "id": 8,
    "name": "TOPIC: Intro to AI curiosity",
    "description": null,
    "source_kind": 2,
    "status": 2,
    "status_label": "live",
    "college_subject_mapping_id": 72884,
    "subject_semester_id_new": 5391,
    "subject_id": 1920,
    "question_count": 5,
    "timelimit": 20,
    "start_time": null,
    "doe": "…",
    "rubric_relevance": 4,
    "rubric_blooms": 3,
    "rubric_depth": 3,
    "is_named": 1,
    "doc_status": 2,
    "doc_name": "Artificial Intelligence and Intelligent Agents",
    "doc_pages": null,
    "doc_size_bytes": null,
    "doc_view_url": "https://…s3…/reading.pdf?X-Amz-…", // presigned ~1h, null if none
    "doc_source_url": null,
    "submitted_count": 0,
    "avg_composite": 0.0,
    "topics": [
      {
        "topic_id": 82013,
        "topic_type": "GGrandTopic",
        "topic_code": "D200B01GT303",
        "topic_name": "Introduction to AI"
      }
    ],
    "sections": [{ "section_id": 1508, "student_count": 42 }]
  }
}
```

Internal S3 keys never returned — only presigned `doc_view_url`/`doc_source_url`.

---

## 1.3 GET `/getCuriosityUploadUrl` — presigned upload (document mode)

Document upload is **direct-to-S3**. Step 1 of the doc-mode save.
Query: `filename` (required; ext ∈ pdf/doc/docx/ppt/pptx/xls/xlsx/png/jpg/txt).

```bash
# 1) get the presigned PUT url
curl -X GET "https://n8lrf35g44.execute-api.ap-south-1.amazonaws.com/test/getCuriosityUploadUrl?filename=primer.pdf" \
  -H "Authorization: Bearer $FTOK"
# -> { "status":200, "data": { "presigned_url":"https://…s3…", "s3_key":"curiosity_assessment/uploads/6310/…_primer.pdf" } }

# 2) PUT the file straight to S3 (no auth header, url valid 15 min)
curl -X PUT "$PRESIGNED_URL" --data-binary @primer.pdf

# 3) pass the returned s3_key to saveCuriosity as doc_s3_key (see 1.4)
```

**Response:** `{ "status": 200, "message": "Upload URL generated.", "data": { "presigned_url": "...", "s3_key": "..." } }`

---

## 1.4 POST `/saveCuriosity` — create / update (draft · schedule · launch)

Full URL: `…/test/saveCuriosity`. JSON body.

**Fields:** `action` (`save_draft`|`schedule`|`launch`) · `id` (on edit) · `name` · `description?` · `source_kind` (1|2) · `college_subject_mapping_id`, `subject_semester_id_new`, `subject_id`, `college_id?` · `question_count?` (default 5) · `timelimit?` (min) · `start_time?`, `doe?` (`YYYY-MM-DD HH:MM:SS`) · `rubric_relevance`+`rubric_blooms`+`rubric_depth` (**sum=10**) · **doc mode:** `doc_s3_key`+`doc_name` · **topic mode:** `topics[]` · `student_ids[]` (FE-resolved final audience) · `section_ids[]?` (tracking) · `student_sections[]?` (`[{student_id,section_id}]` for chip counts).

`topics[]` items: `{ "topic_id", "topic_type", "topic_code", "topic_name" }` — `topic_type` ∈ `GGrandTopic|GTopic|GSubTopic` (required; topic_id alone is ambiguous).

**Curl — document mode (launch):**

```bash
curl -X POST "https://n8lrf35g44.execute-api.ap-south-1.amazonaws.com/test/saveCuriosity" \
  -H "Authorization: Bearer $FTOK" -H "Content-Type: application/json" \
  -d '{
    "action":"launch","name":"SQLi Primer","description":"Ask sharp questions.",
    "source_kind":1,"doc_s3_key":"curiosity_assessment/uploads/6310/…_primer.pdf","doc_name":"primer.pdf",
    "college_subject_mapping_id":72884,"subject_semester_id_new":5391,"subject_id":1920,
    "question_count":5,"timelimit":30,"doe":"2026-07-06 21:00:00",
    "rubric_relevance":4,"rubric_blooms":3,"rubric_depth":3,
    "student_ids":[66554],"student_sections":[{"student_id":66554,"section_id":1508}]
  }'
```

**Curl — topic mode (launch):**

```bash
curl -X POST "https://n8lrf35g44.execute-api.ap-south-1.amazonaws.com/test/saveCuriosity" \
  -H "Authorization: Bearer $FTOK" -H "Content-Type: application/json" \
  -d '{
    "action":"launch","name":"Intro to AI curiosity","source_kind":2,
    "topics":[{"topic_id":82013,"topic_type":"GGrandTopic","topic_code":"D200B01GT303","topic_name":"Introduction to AI"}],
    "college_subject_mapping_id":72884,"subject_semester_id_new":5391,"subject_id":1920,
    "question_count":5,"timelimit":20,"doe":"2026-07-06 21:00:00",
    "rubric_relevance":4,"rubric_blooms":3,"rubric_depth":3,"student_ids":[66554]
  }'
```

**Response:** `{ "status": 200, "message": "Saved successfully.", "data": { "id": 8 } }`

**Validation (schedule/launch; draft is lenient) — `400` with exact message:** `"name is required."`, `"source_kind must be 1 (document) or 2 (topic)."`, `"A reading document is required for document mode."`, `"At least one topic is required for topic mode."`, `"An audience is required."`, `"Rubric weights must sum to 10 (got 11)."`

**doc_status behavior:** document mode → text extracted at save, `doc_status=2` immediately. Topic mode → `doc_status=0` (pending); the worker generates the reading. Students get `409 "reading is still being prepared"` until `doc_status=2` — poll `getCuriosityById`; show a "preparing…" state.

---

## 1.5 POST `/deleteCuriosity` — move to trash

```bash
curl -X POST "https://n8lrf35g44.execute-api.ap-south-1.amazonaws.com/test/deleteCuriosity" \
  -H "Authorization: Bearer $FTOK" -H "Content-Type: application/json" -d '{"id":8}'
```

**Response:** `{ "status": 200, "message": "Moved to trash.", "data": { "id": 8 } }`

## 1.6 POST `/duplicateCuriosity` — Duplicate / Duplicate & re-run

```bash
curl -X POST "https://n8lrf35g44.execute-api.ap-south-1.amazonaws.com/test/duplicateCuriosity" \
  -H "Authorization: Bearer $FTOK" -H "Content-Type: application/json" -d '{"id":8}'
```

**Response:** `{ "status": 200, "message": "Duplicated successfully.", "data": { "id": 57 } }` (new **draft** id — open in Compose)

## 1.7 POST `/endCuriosity` — End early

```bash
curl -X POST "https://n8lrf35g44.execute-api.ap-south-1.amazonaws.com/test/endCuriosity" \
  -H "Authorization: Bearer $FTOK" -H "Content-Type: application/json" -d '{"id":9}'
```

**Response:** `{ "status": 200, "message": "Assessment ended.", "data": { "id": 9 } }` (analytics compute on the next worker run, ~a minute)

---

## 1.8 GET `/getCuriosityRoster` — Monitor KPIs+roster / Ended Students roster

Query: `id` (required); `submission_status=0|1|2?`, `band_lo`+`band_hi?` (score-band filter).

```bash
curl -X GET "https://n8lrf35g44.execute-api.ap-south-1.amazonaws.com/test/getCuriosityRoster?id=2" \
  -H "Authorization: Bearer $FTOK"
```

**Response:**

```json
{
  "status": 200,
  "message": "Data retrieved successfully.",
  "data": {
    "assessment": {
      "id": 2,
      "name": "SQLi Primer",
      "status": 2,
      "status_label": "live",
      "question_count": 5,
      "timelimit": 30,
      "doe": "2026-07-05T21:36:05"
    },
    "kpis": { "submitted": 1, "writing": 0, "not_started": 0, "avg_so_far": 7.5, "total": 1 },
    "roster": [
      {
        "student_id": 66554,
        "student_name": "Aarav Menon",
        "roll_number": "21CSE042",
        "submission_status": 2,
        "questions_submitted": 2,
        "time_elapsed_seconds": 15,
        "started_at": "2026-07-05T18:36:10",
        "submitted_at": "2026-07-05T18:36:25",
        "relevance_avg": 8.5,
        "depth_avg": 7.5,
        "blooms_avg": 4.0,
        "total_score": 7.5
      }
    ]
  }
}
```

Ordered scored-first, highest total first. Still-writing rows have `null` avgs.

## 1.9 GET `/getCuriosityActivity` — Monitor "Live activity" feed (POLL ~3-5s)

Query: `id` (required); `since=<epoch>?` (from the previous response's `now`).

```bash
curl -X GET "https://n8lrf35g44.execute-api.ap-south-1.amazonaws.com/test/getCuriosityActivity?id=2&since=1783276000" \
  -H "Authorization: Bearer $FTOK"
```

**Response:**

```json
{
  "status": 200,
  "message": "Data retrieved successfully.",
  "data": {
    "events": [
      {
        "type": "submitted_question_leading",
        "student_id": 66554,
        "student_name": "Aarav Menon",
        "question_number": 2,
        "question": "…",
        "score": 7.1,
        "timestamp": "2026-07-05T18:36:23"
      },
      {
        "type": "started_writing",
        "student_id": 66554,
        "student_name": "Aarav Menon",
        "timestamp": "2026-07-05T18:36:10"
      }
    ],
    "now": 1783276585
  }
}
```

`type` ∈ `started_writing` · `submitted_question` · `submitted_question_leading` (now rank 1) · `submitted_assessment`. Pass returned `now` as next `since`.

## 1.10 GET `/getCuriosityReview` — one student's full submission (Monitor detail / Ended review drawer)

Query: `id` + `student_id` (both required).

```bash
curl -X GET "https://n8lrf35g44.execute-api.ap-south-1.amazonaws.com/test/getCuriosityReview?id=2&student_id=66554" \
  -H "Authorization: Bearer $FTOK"
```

**Response:**

```json
{
  "status": 200,
  "message": "Data retrieved successfully.",
  "data": {
    "student": {
      "student_id": 66554,
      "student_name": "Aarav Menon",
      "roll_number": "21CSE042",
      "submission_status": 2,
      "questions_submitted": 2,
      "relevance_avg": 8.5,
      "depth_avg": 7.5,
      "blooms_avg": 4.0,
      "total_score": 7.5,
      "coach_takeaway": "…",
      "faculty_feedback": null,
      "submitted_at": "2026-07-05T18:36:25"
    },
    "questions": [
      {
        "question_number": 1,
        "question_text": "…",
        "relevance_score": 9.0,
        "depth_score": 8.0,
        "blooms_score": 4,
        "score": 7.8,
        "verdict": "Strong, specific…",
        "ai_feedback": "Strong, specific…",
        "nudge": "Probe whether…",
        "stronger_rewrite": "…",
        "top_question": 1,
        "submitted_at": "…"
      }
    ]
  }
}
```

Faculty see the coaching (`nudge`/`stronger_rewrite`) here; students don't get it until their results.

## 1.11 POST `/sendCuriosityFeedback` — free-text → student inbox

Body: `id`, `student_id`, `feedback` (≤2000 chars).

```bash
curl -X POST "https://n8lrf35g44.execute-api.ap-south-1.amazonaws.com/test/sendCuriosityFeedback" \
  -H "Authorization: Bearer $FTOK" -H "Content-Type: application/json" \
  -d '{"id":2,"student_id":66554,"feedback":"Nice probe — push to Evaluate next time."}'
```

**Response:** `{ "status": 200, "message": "Feedback sent.", "data": { "student_id": 66554 } }`

---

## 1.12 GET `/getCuriosityOverview` — Ended · Overview tab

Query: `id`. `404 "Analytics not ready yet."` until the worker end-pass runs.

```bash
curl -X GET "https://n8lrf35g44.execute-api.ap-south-1.amazonaws.com/test/getCuriosityOverview?id=9" \
  -H "Authorization: Bearer $FTOK"
```

**Response:**

```json
{
  "status": 200,
  "message": "Data retrieved successfully.",
  "data": {
    "id": 3,
    "curiosity_assessment_id": 9,
    "number_sent": 1,
    "number_submitted": 1,
    "number_missed": 0,
    "questions_asked_total": 3,
    "class_avg_composite": 6.3,
    "top_score": 6.3,
    "median_time_seconds": 30,
    "avg_relevance": 8.3,
    "avg_depth": 6.0,
    "avg_blooms": 3.0,
    "score_distribution": [
      { "bin": "9-10", "count": 0 },
      { "bin": "8-9", "count": 0 },
      { "bin": "7-8", "count": 0 },
      { "bin": "6-7", "count": 1 },
      { "bin": "5-6", "count": 0 }
    ]
  }
}
```

## 1.13 GET `/getCuriosityTopQuestions` — Ended · Top questions tab

Query: `id`; `limit?` (default 6).

```bash
curl -X GET "https://n8lrf35g44.execute-api.ap-south-1.amazonaws.com/test/getCuriosityTopQuestions?id=9&limit=6" \
  -H "Authorization: Bearer $FTOK"
```

**Response:**

```json
{
  "status": 200,
  "message": "Data retrieved successfully.",
  "data": [
    {
      "id": 21,
      "question_text": "…",
      "relevance_score": 9.0,
      "depth_score": 8.0,
      "blooms_score": 4,
      "score": 6.7,
      "similar_count": 5
    }
  ]
}
```

`similar_count` = distinct **other students** who asked something near this question (its k-NN neighbours) = the **N** in "See N similar". If `0`, hide the button.

## 1.14 GET `/getCuriositySimilar` — "See N similar" drawer

Pass the clicked top-question's `id`. Returns that question's **nearest neighbours (k-NN by embedding cosine) from OTHER students**, ranked by `similarity` — the source question's author is excluded (main question + any of their own). `similar_count` on the top-question (1.13) is exactly this count.
Query: `id` (assessment) + `question_id` (the clicked question's `id`) — both required.

```bash
curl -X GET "https://n8lrf35g44.execute-api.ap-south-1.amazonaws.com/test/getCuriositySimilar?id=9&question_id=21" \
  -H "Authorization: Bearer $FTOK"
```

**Response** (other students' similar questions, most-similar first; empty `[]` if no one else asked anything near it):

```json
{
  "status": 200,
  "message": "Data retrieved successfully.",
  "data": [
    {
      "id": 34,
      "question_text": "…",
      "relevance_score": 9.0,
      "depth_score": 8.0,
      "blooms_score": 4,
      "score": 6.7,
      "student_id": 70012,
      "student_name": "Nidhi Joshi",
      "roll_number": "21CSE018",
      "similarity": 0.84
    }
  ]
}
```

`similarity` = cosine 0..1 (higher = closer). Ranked descending.

## 1.15 GET `/exportCuriosity` — Ended · Export modal

Query: `id`; `format=csv|xlsx|pdf?` (default csv); `columns=?` (csv of column keys).

```bash
curl -X GET "https://n8lrf35g44.execute-api.ap-south-1.amazonaws.com/test/exportCuriosity?id=9&format=csv" \
  -H "Authorization: Bearer $FTOK"
```

**Response:**

```json
{
  "status": 200,
  "message": "Data retrieved successfully.",
  "data": {
    "rows": [
      {
        "name": "Aarav Menon",
        "roll_number": "21CSE042",
        "section_id": 1508,
        "total_score": 6.3,
        "relevance_avg": 8.3,
        "blooms_avg": 3.0,
        "depth_avg": 6.0,
        "questions_submitted": 3,
        "submitted_at": "…",
        "submission_status": 2
      }
    ],
    "columns": null,
    "format": "csv"
  }
}
```

Backend returns rows; client renders the file.

## 1.16 POST `/shareCuriosity` — Ended · Share modal

Body: `id`, `scope` (1-4), `emails[]?`.

```bash
curl -X POST "https://n8lrf35g44.execute-api.ap-south-1.amazonaws.com/test/shareCuriosity" \
  -H "Authorization: Bearer $FTOK" -H "Content-Type: application/json" \
  -d '{"id":9,"scope":2,"emails":["hod@college.edu"]}'
```

**Response:** `{ "status": 200, "message": "Shared successfully.", "data": { "share_url": "/assessments/curiosity/9/results?t=Ak_O5BZC…" } }`

---

# 2. STUDENT API — 4 endpoints

Base: `https://gyep8eszlj.execute-api.ap-south-1.amazonaws.com/test`
(The list of assigned Curiosity Checks comes from the existing student dashboard feed, `launch: curiosity | curiosityresults` — not this lambda.)

---

## 2.1 GET `/getCuriosityAttempt` — Intro (preview) / enter Take (live)

Query: `id` (required); `mode=preview|live` (default preview).

```bash
# preview (Intro/Instructions — no writes)
curl -X GET "https://gyep8eszlj.execute-api.ap-south-1.amazonaws.com/test/getCuriosityAttempt?id=2&mode=preview" \
  -H "Authorization: Bearer $STOK"
# live (enter the attempt — anchors timer, flips to writing)
curl -X GET "https://gyep8eszlj.execute-api.ap-south-1.amazonaws.com/test/getCuriosityAttempt?id=2&mode=live" \
  -H "Authorization: Bearer $STOK"
```

**Response (mode=live):**

```json
{
  "status": 200,
  "message": "ok",
  "data": {
    "id": 2,
    "name": "SQLi Primer",
    "description": "…",
    "question_count": 5,
    "timelimit": 30,
    "questions_submitted": 1,
    "seconds_remaining": 1799,
    "reading_url": "https://…s3…/reading.pdf?X-Amz-…",
    "reading_text": "What an attacker sees when they look at your login form. …",
    "cards": [
      {
        "question_number": 1,
        "question_text": "…",
        "relevance_score": 8.0,
        "depth_score": 4.5,
        "blooms_score": 2,
        "score": 5.4,
        "verdict": "Solid mechanism probe."
      }
    ]
  }
}
```

`cards[]` are already-scored questions this attempt (on refresh) — **no `nudge`/`stronger` here** (coaching is results-only).
**Errors:** `409 "The reading is still being prepared…"` (topic-mode not ready), `409 "This assessment is not open for submissions."`, `409 "You have already submitted this assessment."`, `403` (not assigned), `preview` returns only `{id,name,description,question_count,timelimit,status}`.

## 2.2 POST `/gradeCuriosityQuestion` — submit one question → SYNC AI grade

Body: `id`, `question`. Blocks until scored (~2-6s; show the "grading…" animation).

```bash
curl -X POST "https://gyep8eszlj.execute-api.ap-south-1.amazonaws.com/test/gradeCuriosityQuestion" \
  -H "Authorization: Bearer $STOK" -H "Content-Type: application/json" \
  -d '{"id":2,"question":"If the app uses parameterised queries but builds ORDER BY from user input, is it still injectable?"}'
```

**Response (success — the live card, NO coaching):**

```json
{
  "status": 200,
  "message": "Question scored.",
  "data": {
    "question_number": 2,
    "question_text": "…",
    "relevance_score": 9.2,
    "depth_score": 7.0,
    "blooms_score": 4,
    "blooms_label": "Analyze",
    "score": 6.8,
    "verdict": "Sharp comparative move."
  }
}
```

**Error cases (handle distinctly):**
| status | meaning | UX |
|---|---|---|
| `422` | rejected by a guard — **no slot consumed**. Messages: `"Question is empty."`, `"That is too short to be a question. Add a bit more."`, `"That is too long. Ask one focused question."`, `"That does not look like a question. Try asking something."`, `"You already asked that. Try a different angle."` | show inline; let them edit & retry; don't decrement remaining |
| `409` | `"You have reached the question limit for this assessment."` / `"This assessment is closed."` / `"You have already submitted."` | stop input |
| `503` | `"Scoring is temporarily unavailable. Please try again."` — slot returned | allow retry |
Gaming attempts (injection / passage-copy / off-topic phrased as a question) are **graded, and scored low** — they can't inflate the score.

## 2.3 POST `/submitCuriosity` — end the attempt

Body: `id`, `reason` (`button`|`timer`|`flag`; `flag` = proctoring auto-submit).

```bash
curl -X POST "https://gyep8eszlj.execute-api.ap-south-1.amazonaws.com/test/submitCuriosity" \
  -H "Authorization: Bearer $STOK" -H "Content-Type: application/json" -d '{"id":2,"reason":"button"}'
```

**Response:** `{ "status": 200, "message": "Submitted.", "data": { "questions_submitted": 2 } }` (or `{ "already": true }`). Generates the coach takeaway; then route to results.

## 2.4 GET `/getCuriosityResults` — Results (coaching revealed)

Query: `id`. `409 "Results are available after you submit."` if not submitted.

```bash
curl -X GET "https://gyep8eszlj.execute-api.ap-south-1.amazonaws.com/test/getCuriosityResults?id=2" \
  -H "Authorization: Bearer $STOK"
```

**Response:**

```json
{
  "status": 200,
  "message": "ok",
  "data": {
    "name": "SQLi Primer",
    "description": "…",
    "reading_url": "https://…s3…",
    "questions_submitted": 2,
    "relevance_avg": 8.5,
    "depth_avg": 7.5,
    "blooms_avg": 4.0,
    "total_score": 7.5,
    "best_submission_id": 1,
    "coach_takeaway": "You did well by focusing on a real security scenario…",
    "faculty_feedback": null,
    "time_elapsed_seconds": 15,
    "questions": [
      {
        "id": 1,
        "question_number": 1,
        "question_text": "…",
        "relevance_score": 9.0,
        "depth_score": 8.0,
        "blooms_score": 4,
        "score": 7.8,
        "verdict": "Strong, specific…",
        "nudge": "Now compare: would ' OR 1=1 -- still work against a parameterised query?",
        "stronger_rewrite": "How does OR 1=1 transform the boolean evaluation…",
        "top_question": 1
      }
    ]
  }
}
```

**Only** place with `nudge` + `stronger_rewrite` + `coach_takeaway`. `best_submission_id` = the student's top question ("BEST" highlight); `total_score` = hero ring.

---

# 3. WORKER (cron) — reading generation + end-pass analytics

**Lambda name:** `curiosity_assessment_worker` (no HTTP; invoke directly or via EventBridge schedule).

**Invoke event (staging):**

```json
{ "stage": "test" }
```

Prod: `{ "stage": "prod" }`. That's the whole payload.

**What it does each run (both sweeps):**

- **Topic-mode reading generation** — finds `doc_status=0` topic assessments → generates the reading → `doc_status` 1→2 (or 3 on failure).
- **End-pass analytics** — finds ended / window-closed assessments with `analytics_calculated=0` → computes Overview (`getCuriosityOverview`) + clusters questions (for `getCuriositySimilar`) → done.

**Response:** `{ "status": 200, "message": "worker cycle complete", "data": { "readings": 1, "endpasses": 3 } }`

**Recommended:** an **EventBridge schedule every ~30–60s** with the `{"stage":"<stage>"}` payload, so topic readings are ready within ~a minute of launch and ended analytics compute automatically. Until scheduled, trigger it manually with that event.

---

# 4. Two full flows (copy-paste order)

**Document-mode assessment (faculty → student):**

1. `GET /getCuriosityUploadUrl?filename=x.pdf` → `presigned_url`, `s3_key`
2. `PUT $presigned_url --data-binary @x.pdf`
3. `POST /saveCuriosity` (action=launch, source_kind=1, `doc_s3_key`, `student_ids`) → `id`
4. student `GET /getCuriosityAttempt?id=&mode=live` → reading
5. student `POST /gradeCuriosityQuestion` (repeat up to question_count)
6. student `POST /submitCuriosity` → `GET /getCuriosityResults`
7. faculty `GET /getCuriosityRoster` / `/getCuriosityActivity` (poll) / `/getCuriosityReview`
8. faculty `POST /endCuriosity` → worker runs → `GET /getCuriosityOverview` / `/getCuriosityTopQuestions` / `/getCuriositySimilar`

**Topic-mode:** same, but step 1-2 skipped; `POST /saveCuriosity` with `source_kind=2` + `topics[]`. After save, `doc_status=0` until the **worker** generates the reading (poll `getCuriosityById` for `doc_status=2`), then students can enter.
