# Live Integration — implemented flow (step by step)

How the wired student flow actually runs, end to end. Companion to
`LIVE_ASSESSMENT_IMPLEMENTATION.md` (the plan/architecture). This is the runtime sequence.

**Files:** `JoinSessionScreen` · `QrScanner` · `LessonLobbyScreen` / `SurveyLobbyScreen` ·
`LessonScreen` / `SurveyScreen` · `hooks/useLiveAssessment` · `services/liveAssessmentApi` ·
`@core/firebase`.

**Legend:** REST = HTTP call · FS = Firestore read/write/listen · doc id = `"{test_id}_{code}"`.

---

## A. JOIN — code/QR → validate → Firestore join → route

1. **Enter code or scan QR.**
   - Manual: type in `JoinPanel` → `onJoin(code)`.
   - QR: Scan → `QrScanner` (`expo-camera` CameraView, QR type) decodes → `onScanned(code)`.
   - **Both call the same `join(code)` handler** in `JoinSessionScreen`.
2. **`validateCode` (REST · Lambda).** `showLoader('Joining…')` → `GET {lambda}/validateCode?code=…`.
   - `valid === false` → `showAlert(message)` and stop (invalid / completed / already-ended / max-attempts / not-enrolled).
   - `valid === true` → carries `test_id`, `code`, `test_type`, `student_id`, name/roll, section/dept, title.
3. **Build key + participation record.** `toJoinParams(res)` → `LiveJoinParams` (target doc id
   `{test_id}_{code}` + a `student` record).
4. **Firestore join write (FS).**
   `setDoc live_assessments/{id}/students/{uid} { status:"joined", …profile }` (merge) —
   faculty now sees the student joined.
5. **Route by type.** `test_type === 2` → `SurveyLobby`, else → `LessonLobby` (with params). `hideLoader()`.

## B. LOBBY — the entry gate (Firestore-driven)

6. **On mount:** read `Questions` (FS) → `bank`; attach the `metadata/info` listener. The lobby is
   the single waiting surface — there is **no manual "Enter"**.
7. **Gate per snapshot (`decideEntry`).** For the current question `N = current_question`, read
   THIS student's answer doc and compute `remainingSecFor` (`timelimit − (now − ques_published_time)`),
   then:
   - `status == completed` → **enter** (results).
   - `N == 0` → hold · _"Waiting for your faculty to start…"_.
   - `N>0`, **unanswered & time remaining** → **enter** the runner (answer it live, timer resumes).
   - `N>0`, **answered & answer published** (`auto_result==1 && publish_answer==N`) → **enter** (reveal).
   - `N>0`, **answered & not yet published** → hold · _"Answer locked in — waiting…"_.
   - `N>0`, **unanswered & timed out** (missed it) → hold · _"Waiting for your faculty to load the next
     question…"_ (neutral copy — the student may have just joined after it expired, so no "time's up").
     Enter = `navigation.replace('LessonLive' | 'SurveyLive')`. The listener keeps the gate live, so a
     faculty advance / publish re-runs it. (Mid-session race: if the first snapshot beats the async
     bank read, the gate replays once the bank loads.)

## C. LIVE — faculty-paced (all in `useLiveAssessment`)

8. **On mount:** read `Questions` (FS `queryCollection`) → **sort by `order`** → `bank`; attach
   the **master `metadata/info` listener**.
9. **Master listener reacts:**
   - `status === "completed"` → **completed** (→ results).
   - `current_question = N` → `question = bank[N-1]`; if a new question arrives while the prior is
     unsubmitted → **auto-submit prior**; first real question → **`updateSeenStatus` (REST) once**.
   - `auto_result === 1` and `publish_answer` advanced → **reveal** (faculty-published path — a
     backup to the timer-driven reveal below).
10. **Get-ready + timer + reveal (faculty-paced).** Attach `onDoc Questions/{qid}` (live `timelimit`
    extensions). The faculty publishes `ques_published_time` **~10 s ahead** (a lead-in they also
    show), so `value = timelimit − (now − ques_published_time)` drives BOTH phases:
    - **Get-ready** while `value > timelimit` → a full-screen _"Question N starts in… / \<count\> /
      Get ready"_ interstitial; countdown = `value − timelimit` (= `ques_published_time − now`). Late
      joiners (already `value ≤ timelimit`) skip it.
    - **Answering** while `0 < value ≤ timelimit` → question + options; remaining timer = `value`. At
      **0**: a real selection auto-submits (locks), no selection records the empty
      `selected_option: null` timeout.
    - **Reveal** — gated on metadata **`auto_result === 1`** (this — NOT `test_type` — is what makes a
      test "graded, shows the answer" vs a plain poll; a `test_type: 2` survey with `auto_result: 1`
      reveals too), triggered by metadata **`publish_answer`** (the faculty publishes the finished
      question's **1-based index**, usually arriving at that question's timer-end — NOT the student's
      own countdown). When `publish_answer` advances → show that question's correct answer CLIENT-SIDE
      for answered / wrong / not-answered alike. Chip **Correct** / **Not quite** / **No answer**;
      options recolour; `presentation_notes` → "Why". The reveal **STAYS** until the faculty advances
      `current_question` (→ the next question's get-ready) or ends. **Rendered on BOTH runners** —
      `LessonScreen` and `SurveyScreen` (`PollReveal`) — so the reveal follows `auto_result`, not the
      screen. `auto_result 0` → no reveal (timed-out question shows the blocked "time's up" state;
      correctness only on results / never for a poll). The advance ALWAYS wins over a pending reveal,
      so the next question can never freeze the flow.
    - **Between-questions pause** — the "Next question in Ns" countdown ticks off the SHARED metadata
      **`reveal_ends_at`** timestamp (faculty writes it when a question locks; `tsToMillis` → `pauseLeft`
      in `useLiveAssessment`, `Math.ceil((reveal_ends_at − now)/1000)`). NOTHING is computed locally —
      faculty + every student read the one clock (same pattern as get-ready, per
      `LIVE_ASSESSMENT_REVEAL_TIMING.md`). It's the SAME countdown for both the answer-reveal hold and
      the next-question gate (one pause, never two): shown in the reveal / answered-waiting / timeout
      footers while `pauseLeft > 0`. **Last question** → no `reveal_ends_at` → _"Wrapping up…"_ (no
      countdown). When it hits 0 the faculty republishes with buffer 0 (`ques_published_time = now`),
      so the next question is live immediately with no get-ready.
11. **Render.** `name` (HTML via `RichText` / plain) + `question_image` (tap → `ImageViewer`);
    options from `questions_options` (letter, HTML/plain `name`, `option_image` tap → viewer).
12. **Select + submit.** `select(optionId)` → **Submit**: - correctness decided **client-side** (`is_answer === 1`); - **FS answer write** `setDoc Questions/{qid}/students/{uid} { answered_at: serverTimestamp(),
is_correct, selected_option (null if none), time_spent, id }` (merge); - **REST** `submitLiveQuestion` (form-encoded, fire-and-forget).
13. **Live score chips.** Read all `Questions` + each `students/{uid}` answer → Correct/Wrong
    (`auto_result 1`) or Attempted/Unattempted (`auto_result 0`).
14. **Anti-cheat.** `AppState` background: **2nd+** while a question is active → auto-submit +
    `end(isExit, autoSubmitted=true)` → exit.

## D. END + RESULTS

15. **End.** Faculty `status:"completed"` → completed. `end()` → `POST endStudentTest` (REST) →
    `setDoc students/{uid} { status:"completed" | "auto_submitted" }` (merge).
16. **Results.** Assessment → `getLiveAssessmentResult` (REST) → **score hero** (accuracy ring +
    `right/total correct` + wrong/skipped) over an **Overview / Questions** tab bar (1:1 with the
    prototype layout): _Overview_ = accuracy message + You/percentile tiles + ahead/behind-class
    line + Correct/Wrong/Skipped breakdown; _Questions_ = per-question review cards (correct option
    green, your pick red, class response-distribution bar, time spent). Survey → **"All done —
    thank you!"** (no graded result). _Prototype's Analysis tab (topic / Bloom bars) is omitted —
    the REST payload carries no topic/Bloom fields; the prototype's points/XP line is replaced by
    the percentile, likewise the only class-relative datum the endpoint returns._
17. **Teardown.** All listeners (`metadata/info`, `Questions/{qid}`) + timer removed on unmount.

---

## Sequence diagram

```
 Student app            Lambda REST        Flask REST         Firestore (live_assessments/{test_id}_{code})
 ───────────            ───────────        ──────────         ───────────────────────────────────────────
   │ enter code / scan QR
   ├──── validateCode ──►│
   │◄─── test_id, code, student, test_type ──┤
   │                                          │
   ├──────────────── setDoc students/{uid} {status:"joined"} ─────────────────►│
   │  (route: test_type 2 → SurveyLobby, else LessonLobby)
   │
   │  LOBBY
   ├──────────────── onDoc metadata/info (LISTEN) ────────────────────────────►│
   │◄──────────────  current_question = 0  → "waiting for faculty"  ───────────┤
   │◄──────────────  current_question > 0  ─────────────────────────────────── ┤  (faculty starts)
   │  auto-advance → LIVE
   │
   │  LIVE
   ├──────────────── queryCollection Questions (READ, sort by order) ─────────►│
   ├──────────────── onDoc metadata/info (LISTEN) ────────────────────────────►│
   │◄──────────────  current_question = N  → show bank[N-1] ──────────────────┤
   ├──────────────── onDoc Questions/{qid} (LISTEN timelimit) ────────────────►│
   │   timer = timelimit − (now − ques_published_time)
   │   first question:  ── updateSeenStatus ─►│ (once)
   │
   │  SUBMIT (manual / auto)
   ├──────────────── setDoc Questions/{qid}/students/{uid} {answered_at:serverTS,…} ►│
   ├──────────────────────────────── submitLiveQuestion (form) ─►│  (fire-and-forget)
   │◄──── auto_result==1 & publish_answer advances → REVEAL correct/wrong ─────┤
   │
   │  END
   │◄──────────────  status = "completed"  ──────────────────────────────────┤ (faculty ends)
   ├──────────────────────────────── endStudentTest ─►│ (Lambda)   [note: JSON body]
   ├──────────────── setDoc students/{uid} {status:"completed"|"auto_submitted"} ►│
   ├──────────────────────────────── getLiveAssessmentResult ─►│ (assessment only)
   │◄─── results ──────────────────────────────────────────────┤
   │  → results screen (assessment)  /  "thank you" (survey)
```

---

## Notes / caveats (see LIVE_ASSESSMENT_IMPLEMENTATION.md §Known caveats)

- Needs a **Firebase + camera enabled binary** (`prebuild --clean` + run).
- Free-text survey answers (word-cloud / short-text): captured, not yet persisted (field unknown).
- Multi-select MCQ submits the single selected option.
- **Answered-waiting placeholder** (both screens, matches the prototype's locked state): after submit
  the options are replaced by an "Answer locked in" chip + a placeholder card + a "closes/next in
  m:ss · your faculty sets the pace" footer. Assessment: immediate (`auto_result 1`) vs reveal-at-end
  (`auto_result 0`) copy. Survey: always the results-hidden "Your response is in" variant (below).
- **Timeout with NO selection** does NOT show the "Answer locked in" placeholder (nothing was locked).
  The timer auto-**locks** only when an option was actually picked. With no selection it instead
  **records** the timeout — an empty answer on both sinks (Firestore `selected_option:null` + REST
  `submitLiveQuestion answer=0`), faithful to spec §10 #5 — but WITHOUT flipping `isSubmitted`, so the
  question stays on screen **blocked** (options disabled, no submit, "Time's up · waiting for your
  faculty to move on") until the faculty advances / reveals. This empty write is safe (only fires from
  the countdown for the active, un-answered question — never overwrites a real answer).
- **Two auto-submit paths, one guard.** The **countdown** timeout records an empty answer (see the
  timeout note above). The **other** auto-submit path — the master listener locking a still-unanswered
  question when the faculty advances/reveals — deliberately writes **nothing** for an empty answer, so
  a blank lock can never overwrite a real answer written on an earlier visit (rejoin / reveal).
  "Answered" everywhere (gate + restore) is keyed on `selected_option != null` (a real pick), so the
  empty timeout doc is never mistaken for an answer. On entering a question the runner restores any
  prior REAL answer (`isSubmitted` + selection) so it's never served blank or answerable twice.
- **Live score chips** (Correct/Wrong or Attempted/Unattempted running counts) are **computed in
  `useLiveAssessment` (`refreshChips`) but intentionally NOT rendered** — the prototype has no such
  header. The logic is kept so a future header/summary can surface it without re-deriving.
- Survey live poll aggregates (`dist` bars) not rendered — so the survey locked state always shows the
  prototype's _results-hidden_ placeholder. Wiring poll aggregates + a faculty "reveal" flag would let
  the `showResults` (live class-results bars) branch replace it.
