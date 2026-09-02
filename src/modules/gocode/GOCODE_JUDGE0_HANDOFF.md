# GoCode: Sphere Engine → Judge0 execution

GoCode code execution now runs on judge0 with the **same async architecture as coding
assessments**: `POST → 202 + ticket_id` → judge0 grades → webhook persists → result pushed
over the shared **judge0 Centrifugo channel** (`judge0:{env}.{college}.ticket.{ticket_id}`).

Everything else about GoCode is unchanged.

---

## 0. Where it stands (verified 2026-08-19)

|                 |                                                                                                                                                                                                                                                                                                        |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Flask backend   | on `production` branch only (**= staging env**). Not on `master_production` (**= prod**).                                                                                                                                                                                                              |
| DB migration    | **applied on both staging and prod** (`gocode_question_submissions.judge0_ticket_id` + `idx_gqs_judge0_ticket` present on each).                                                                                                                                                                       |
| Staging traffic | **50 real judge0 submissions**, 2026-08-10 17:34 → 08-12 09:34, `executing=1` left over: **0**. Status mix: Accepted 17, Compilation Error 11+7, custom-run "Executed" 8, Wrong Answer 6, TLE 1 — i.e. graded submit, custom run, CE, WA and TLE paths all exercised end to end.                       |
| Prod traffic    | **2 800 GoCode submissions since 2026-08-01, 100 % Sphere Engine** (`sphere_engine_submission_id` set on every row, `judge0_ticket_id` on none). Prod is still on the lambda.                                                                                                                          |
| Frontend        | judge0 submit path landed in `22b9b50` (2026-08-18, bundled into a LogTab commit) and is on `origin/student_production`, `alliance_student_production`, `galgotias_student_production`, `sastra_student_production`, `intermediate`. **Not** on `sairam_student_production` / `su_student_production`. |

**Deploy-ordering risk — read before shipping a student-web build.** The frontend on
`student_production` (and the three tenant branches above) posts GoCode submissions to Flask
`/goCode/judge0/submitCode`, but that route exists only on Flask `production` (staging). If one
of those builds goes out against prod Flask before `master_production` gets the blueprint,
**every GoCode Run/Submit on that tenant 404s**. Prod's traffic pattern says no such build is
live yet (submissions are still flowing through Sphere Engine as of 2026-08-19 04:47), but the
merge is already sitting on the branch. Backend to prod first, frontend second.

> **UPDATE 2026-09-01 — the frontend gate has been REMOVED.** The React-Native app used to
> self-gate this with `JUDGE0_EXECUTION = env.appEnv !== 'production'` (staging → judge0, prod →
> Sphere) in `hooks/useGoCode.ts`. That constant is now deleted and `useSubmitQuestion` calls
> `runCodeAndAwaitResult` **unconditionally in every environment, prod included**. There is no
> longer any client-side fallback to Sphere. **This makes backend-first ordering mandatory, not
> advisory:** the Flask judge0 blueprint MUST be live on `master_production` before (or with) this
> build reaches prod, or every GoCode Run/Submit 404s with no safety net. The rollback is now a
> code revert (restore the gate / call `gocodeApi.submitQuestion`), not a config flip.

---

## 1. Why execution moved out of the lambda

GoCode's backend is the `student_gocode_apis` lambda, which executed Sphere Engine
**synchronously** (recursive 125 ms poll until done). Judge0 cannot be driven that way:

- Judge0 exposes only `POST /submit` and an **SSE** stream — no polling endpoint — and it
  queues. Its own load tests (`Judge_0/load_test_report_*.json`, where `latency_ms` is
  measured end-to-end from submit through `StreamResult`) show:

  | Concurrent | p50        | p95         | p99     | Notes                                                                                                       |
  | ---------- | ---------- | ----------- | ------- | ----------------------------------------------------------------------------------------------------------- |
  | 100        | 5 ms       | 14 ms       | 22 ms   | **all 100 were dedup cache hits** (`duplicate_idempotent: 100`, `peak_in_flight_jobs: 1`) — no real grading |
  | 500        | 117 ms     | **124.6 s** | 127.2 s | 184 real gradings                                                                                           |
  | 1000       | **95.5 s** | 173.5 s     | 179.7 s | 1000 real, `peak_in_flight_jobs: 882`                                                                       |

- API Gateway REST caps the lambda response at **29 s** (default; raisable only by AWS quota
  request). So a class-wide practice drive would fail most submissions — and fail them
  _after_ judge0 graded them successfully, with nothing to persist the result, because the
  only code holding the ticket was the lambda that just got killed. Points and streaks lost
  silently.

- A lambda also cannot receive the judge0 callback or publish to Centrifugo.

Flask (`edwisely_student_python`) already has the webhook receiver and the realtime publisher
that the coding assessment flow uses, so only the **submit path** moved.

---

## 2. What changed

### Backend — `edwisely_student_python` (new)

| File                              | Contents                                                               |
| --------------------------------- | ---------------------------------------------------------------------- |
| `api/views/gocode_judge0.py`      | Blueprint `goCode` (`url_prefix='/goCode'`) — 3 routes                 |
| `api/views/gocode_judge0_data.py` | Submit / webhook / status logic, status mapping, points + streak       |
| `api/__init__.py`                 | import + `register_blueprint(gocode_judge0.goCode)` (line ~150 / ~221) |

```
POST /goCode/judge0/submitCode                → 202 { data: { ticket_id } }     @jwt_authorize
POST /goCode/judge0/webhook                   ← judge0 EC2, unauthenticated
GET  /goCode/judge0/getSubmissionStatus/<tid> → 202 while executing, 200 when done  @jwt_authorize
```

`submitCode` body: `question_id`, `category_level_id`, `compiler_id`, `source`,
`submission_type`, `time_spent`, `input_data`. The first five are required (422 otherwise).

### Realtime — Centrifugo, tenant-scoped

judge0 was moved out of `_SOCKETIO_FEATURES` in `api/core/realtime.py`, so
`publish_realtime("judge0", "result", ticket_id, payload, college_id=…)` now goes to
Centrifugo, not Redis + `app_socket.py`. Channel:

```
judge0:{env}.{college}.ticket.{ticket_id}        # api/realtime/channels.py: build_channel / exam_channel
```

Publisher and subscriber must agree on `college_id` or the channel names don't match, so the
webhook resolves it from the student:

```python
_student_college_id(student_id)   # SELECT college_id FROM student_college_details … ; 0 on failure
```

It is passed on both publish sites — the webhook result and `_republish_completed(ticket_id,
user_id)` (the duplicate-submit re-push). The `judge0` namespace already exists in the
Centrifugo config because coding assessments use it; no new server config.

### Migration (**applied**)

`gocode_judge0_migration.sql` — additive only, already run on staging and prod:

```sql
ALTER TABLE `gocode_question_submissions`
    ADD COLUMN `judge0_ticket_id` VARCHAR(64) DEFAULT NULL AFTER `sphere_engine_submission_id`,
    ADD KEY `idx_gqs_judge0_ticket` (`judge0_ticket_id`);
```

Needed because judge0 identifies a job by UUID and `sphere_engine_submission_id` is a
`BIGINT`. Mirrors `coding_problem_submissions.judge0_ticket_id`.

### Frontend — `edwisely-student-frontend`

| File                                       | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `services/judge0Socket.ts`                 | `waitForJudge0Result<T extends { ticket_id: string }>` — now subscribes over Centrifugo (`subscribeByIntent({ scope: "ticket", ticket_id })`) instead of the old Socket.IO namespace, and takes the caller's `fetchStatus` so GoCode and coding assessments share one helper with different REST endpoints. `onSubscribed` fires a one-shot status read to cover the webhook-lands-before-subscribe race (a fresh Centrifugo subscription replays no history). |
| `services/goCodeApi.ts`                    | `submitGoCodeQuestion` posts to Flask via the shared `api` instance, then awaits the result (`GRADING_TIMEOUT_MS = 90_000`), with a final HTTP `getSubmissionStatus` read before reporting a timeout. Signature and `ApiSubmissionResult` return type unchanged. `sphere_engine_problem_id` / `language_id` dropped from the payload.                                                                                                                          |
| `features/GoCode/components/SolveView.tsx` | Two call sites updated for the smaller payload. No UI change.                                                                                                                                                                                                                                                                                                                                                                                                  |

Nothing else in the GoCode feature moved — `SolveView` is the only submit site.

---

## 3. Deploy order (remaining work: prod)

1. Migration — **done** on staging and prod. Nothing to run.
2. Merge the Flask blueprint into **`master_production`** and confirm env vars on the prod
   Flask box (both already exist for coding assessments, no new ones):
   - `JUDGE0_EC2_URL` (e.g. `http://<judge0-ip>:5000`)
   - `JUDGE0_WEBHOOK_URL` (e.g. `https://studenthackathon.edwisely.com`) — the callback is
     built as `{JUDGE0_WEBHOOK_URL}/goCode/judge0/webhook`
   - Centrifugo publish credentials (shared with the coding-assessment path)
3. Restart prod Flask. `app_socket.py` needs no change — nothing in the GoCode path touches it
   any more.
4. **Then** deploy the student-web build per tenant. See the ordering risk in §0.
5. Prod judge0 capacity: prod GoCode is doing ~2 800 submissions in under three weeks against
   a judge0 whose p95 is 124.6 s at 500 concurrent — watch the queue on the first cohort day.

Rollback: revert the frontend. The lambda's `/submitGoCodeQuestion` route is untouched and
still works on Sphere Engine.

---

## 4. Design decisions worth knowing

**GoCode keeps its own `submission_type` semantics** — deliberately _not_ aligned to the
coding assessment's (where 1 = submit):

- `1` = custom-input run → one judge0 test case, `stdin_text = input_data`, `expected = ""`.
  A mismatch is not a failure; only real execution errors surface. No grading, no stats.
  Reads back as status_name `Executed`.
- `2` = graded submit → every `active = 1` row from `gocode_question_has_testcases`.

**Status codes stay on the Sphere Engine scale** (15 Accepted / 11 WA / 12 TLE / 13 MLE /
14 RE / 3 CE) via the same `_JUDGE0_TC_STATUS` + `_TC_STATUS_SEVERITY` maps the coding
assessment uses. This is what lets the lambda's read APIs
(`getQuestionSubmissionHistory`, `getRecentActivities`, the analytics cron) and the
frontend's `isAcceptedStatus` keep working with zero changes.

**`compiler_id` is still the wire format** (10 Java / 11 C / 44 C++ / 116 Python). Every
submission row stores it and the editor keys its per-language source cache off it
(`SolveView.latestSourceForLang`). The backend maps it to a judge0 slug
(`_COMPILER_TO_JUDGE0`) — GoCode's four languages map 1:1 onto `java/c/cpp/python` and GoCode
has no JavaScript.

**Rows are written at submit, completed at webhook.** The pending
`gocode_question_submissions` row (`executing=1`, status `Executing`) plus its
`gocode_student_question_submissions` mapping are inserted on submit so the webhook can
resolve the student from the ticket alone. `marked_completed` is promoted to 1 only when a
graded run comes back at 100%. Points/streak logic (`_update_stats`) is ported verbatim,
including "no re-credit on a repeat solve".

**Duplicate submits write no row.** When judge0 answers the submit with
`status: "duplicate"`, the insert is skipped and `_republish_completed` re-pushes the cached
result onto the ticket channel so a subscriber still gets an event.

**`html.unescape` on the source is preserved** from the Sphere Engine path — without it any
code containing `<` or `&` fails to compile. Compiler harness noise is stripped from error
text (`_strip_harness_noise`).

---

## 5. Behavioural deltas to expect

1. **This React-Native app moved to judge0 (2026-09-01).** `useSubmitQuestion` now calls the Flask
   `/goCode/judge0/submitCode` path in every environment — the `env.appEnv !== 'production'` gate
   was removed (see §0 UPDATE). The lambda's `/submitGoCodeQuestion` (Sphere) route is unchanged and
   kept as the code-revert rollback. NOTE: if a SEPARATE native-mobile consumer exists
   (`getGoCodeDashboard` → `getMobileGoCodeDashboard`), that one may still be on Sphere — this note
   only covers this repo's frontend.
2. **Runtime / memory are now per-submission, not per-test-case.** Judge0's `tc_results`
   carry no timing (`core/output_parser.py: TCResult`); the webhook payload carries
   `time_taken_s` / `memory_kb` for the run as a whole. Stored as ms and MB, which is what
   the history UI already labelled them.
3. **Identical resubmits inside 2 h return the cached judge0 result and write no new row**
   (judge0 `IDEM_TTL_S = 7200`). The student sees a correct result instantly but that attempt
   won't appear in history. Same as coding assessments today.
4. **A stuck submission reads as "Executing" in history** if the webhook never fires, rather
   than erroring. Same property as coding assessments (which handle it client-side with
   `STALE_EXECUTING_MS`); GoCode has no equivalent staleness cutoff yet. Staging's 50
   submissions left zero rows stuck, so this is theoretical so far.
5. **Grading can outrun the 90 s wait** at high concurrency (see §1). The student gets
   "Still grading — check your submissions in a moment", but the submission is _not_ lost —
   the webhook persists it regardless, so it lands in history and stats.
6. **A wrong `college_id` silently loses the push.** If `student_college_details` has no row
   for the student, `_student_college_id` returns 0 and the result publishes to
   `judge0:{env}.0.ticket.…` while the browser subscribes on its real college channel. The
   90 s timeout then falls back to the HTTP status read, so the student still sees the
   result — just slower, and only after the fallback fires.

---

## 6. Verification

```bash
# 1. submit (expect 202 + ticket_id)
curl -sS -X POST https://<flask-host>/goCode/judge0/submitCode \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"question_id":<qid>,"category_level_id":<clid>,"compiler_id":116,
       "source":"n=int(input())\nprint(n*2)","submission_type":2,"time_spent":30,"input_data":""}'

# 2. poll status (202 while executing, then 200 with the full result)
curl -sS https://<flask-host>/goCode/judge0/getSubmissionStatus/<ticket_id> \
  -H "Authorization: Bearer $TOKEN"

# 3. confirm the row landed
#    SELECT id, judge0_ticket_id, executing, status_code, status_name, score,
#           time_taken, memory, submission_type
#    FROM gocode_question_submissions WHERE judge0_ticket_id = '<ticket_id>';

# 4. nothing left mid-flight after a test run
#    SELECT COUNT(*) FROM gocode_question_submissions
#    WHERE judge0_ticket_id IS NOT NULL AND executing = 1;

# 5. history via the lambda should show it unchanged
curl -sS "https://vkowkw6j4k.execute-api.ap-south-1.amazonaws.com/$ENV/getQuestionSubmissionHistory?category_level_id=<clid>&question_id=<qid>&assignment_type_id=1" \
  -H "Authorization: Bearer $TOKEN"
```

Browser checks: Run Code → passing/failing test-case dots, points chip and streak on a first
100% solve; Custom input → output panel; compile error → error text in the results panel;
language switch → per-language source cache intact; Submissions tab → the new attempt with
correct runtime/memory and "View code". In devtools, confirm the Centrifugo subscription on
`judge0:{env}.{college}.ticket.<ticket_id>` receives a `result` event — if the result only
appears after ~90 s, the push is missing and the HTTP fallback is carrying it.

---

## 7. Open items

- **Backend is now the ONLY gate.** The frontend gate was removed on 2026-09-01 (see the UPDATE
  in §0): the app calls judge0 unconditionally in every environment. So the Flask blueprint MUST be
  live on `master_production` before this build ships to prod — there is no longer a client-side
  fallback to Sphere. Confirm `/goCode/judge0/*` responds on prod Flask before releasing.
- ~~Mobile still calls the lambda's Sphere Engine route.~~ **No longer true** — `useSubmitQuestion`
  now calls `runCodeAndAwaitResult` (judge0) in all envs. The lambda's `/submitGoCodeQuestion`
  (Sphere) is untouched and remains the manual rollback via a frontend code revert.
- No staleness cutoff for a GoCode submission stuck in `executing = 1`.
- Prod-scale judge0 load never exercised for GoCode (staging run was 50 submissions).
- Docstrings in `api/views/gocode_judge0.py` (~line 9) and `api/core/realtime.py` (~line 11) still
  describe the `/judge0` Socket.IO room; the code publishes to Centrifugo.
