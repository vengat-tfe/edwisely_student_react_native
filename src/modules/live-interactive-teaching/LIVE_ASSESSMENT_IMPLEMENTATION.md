# Live Interactive Teaching — backend implementation plan

Wiring the existing UI (this module) to the real backend. Source specs:

- **REST reference:** `live_assessment_student_handoff.md` (web frontend).
- **Full flow + Firestore model:** `STUDENT_LIVE_ASSESSMENT_FLOW.md` (iOS native).

Both describe **one feature: Live Assessment (`assementType 1`) = Firestore-driven + REST for
lifecycle.** Our module has two flows; per the product owner **both now run on Firestore** (the
old Ably survey path is retired):

| Our flow                                        | Backend          | Notes                              |
| ----------------------------------------------- | ---------------- | ---------------------------------- |
| **Lesson** (LessonLobby → LessonLive → results) | Firestore + REST | = "Live Assessment" (graded)       |
| **Survey** (SurveyLobby → SurveyLive)           | Firestore + REST | same model, poll/anonymous variant |

> The docs only detail the **assessment**; the **survey** uses the same Firestore layout with
> survey-specific fields (anonymous, no correctness, more question kinds). Confirm survey field
> shapes against a live survey doc before wiring that flow.

## Decisions (locked)

1. **Results endpoint:** Flask `live_assessment/getLiveAssessmentResult` (Doc-1), real JWT auth (no hardcoded `user_id`).
2. **Results auth:** proper `@jwt_authorize` in our calls; test later.
3. **serverTimestamp:** added as a method on the `@core/firebase` Firestore seam. ✅ (done)
4. **Firebase build:** config already includes Firebase; needs a Firebase-enabled binary (`prebuild --clean` + run).
5. **Survey/Ably:** no Ably — survey is Firestore, same as assessment.

## Backends

| Layer                       | Endpoints                                                                                       | Base                                                                           |
| --------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Lambda (lifecycle)          | `validateCode`, `updateseenstatus`, `endStudentTest`                                            | `https://ycngba0n0j.execute-api.ap-south-1.amazonaws.com/{env}/liveAssessment` |
| Flask (persistence/results) | `questionnaire/v2/submitLiveQuestion` (form-encoded), `live_assessment/getLiveAssessmentResult` | main API base                                                                  |
| Firestore (real-time)       | question delivery, `current_question`, answer capture, status                                   | `live_assessments/{test_id}_{code}`                                            |

## Firestore model — doc id = `"{test_id}_{code}"` (both from validateCode)

```
live_assessments/{test_id}_{code}
├─ metadata/info      LISTEN  current_question, status, auto_result, publish_answer, title, subject
├─ Questions/{qid}    READ+LISTEN  name, question_image, questions_options[], timelimit, ques_published_time, order
│   └─ students/{uid} WRITE  answered_at(serverTS), is_correct, selected_option(null=none), time_spent, id
└─ students/{uid}     WRITE  status("joined"|"completed"|"auto_submitted"), name, roll_number, section_*, …
```

## Our stack mapping

- **REST → `@core/api`** multi-host via `apiFor(baseURL)` + `pickByEnv({staging,production})` — mirror `src/modules/assessments/services/objectiveApi.ts` (two hosts). One `apiFor` for the Lambda base; shared `api` for Flask.
- **Firestore → `@core/firebase`** seam only (`getDoc/setDoc/onDoc/onCollection/queryCollection/serverTimestamp`). NEVER `@react-native-firebase` directly (ESLint-banned in modules).

## Status — IMPLEMENTED ✅ (all phases; module typecheck + lint clean)

- **Phase 0:** ✅ `serverTimestamp` on the seam (`@core/firebase`).
- **Phase 1:** ✅ `services/liveTypes.ts`, `services/liveAssessmentApi.ts` (2-host REST + Firestore ops), `hooks/useLiveAssessment.ts` (orchestration).
- **Phase 2:** ✅ nav params (`LiveJoinParams`), `JoinSessionScreen` (validateCode → write `joined` → route by `test_type`), `LessonLobby`/`SurveyLobby` (listen `metadata/info` → auto-advance).
- **Phase 3:** ✅ `RichContent.tsx` (HTML + LaTeX + question/option images, full-screen viewer) + `LessonScreen` rewrite (faculty-paced, timer from `ques_published_time` + live extensions, submit → Firestore + REST, reveal on `publish_answer`, live chips).
- **Phase 4:** ✅ anti-cheat (2nd+ background → auto-submit + end) in the live screens.
- **Phase 5:** ✅ results (on `completed` → `getLiveAssessmentResult` → results view).
- **Survey:** ✅ `SurveyScreen` rewrite — same hook, no correctness/reveal, options + text fallback, "thanks" done screen.
- **QR:** ✅ real camera scanning via `expo-camera` → same `validateCode` + join + route as manual entry.

## Known caveats / TODO

1. **Firebase-enabled binary required** — none of this runs until `prebuild --clean` + rebuild (older builds predate Firebase).
2. **Free-text survey answers** (word-cloud / short-text) render + submit as participation, but the text isn't persisted to Firestore yet — field name unknown (`TODO` in `SurveyScreen`). Option-based questions persist fully.
3. **Multi-select MCQ** (`multiple_answers`) submits the single selected option only.
4. **Survey live poll aggregates** (`dist` bars after each question) not rendered — surveys show "submitted, waiting".
5. **serverTimestamp** is the only seam extension needed; `queryCollection` has no orderBy so Questions are sorted client-side by `order`.

## Rules to preserve (Doc-2 §10)

1. Doc id `{test_id}_{code}`. 2. Sort Questions by `order`; indexes are 1-based (`idx−1`). 3. Correctness computed client-side from `is_answer`. 4. `selected_option = null` = unanswered. 5. Auto-submit writes an empty answer even if an option was tapped-not-submitted (decide to keep). 6. All writes are `merge`. 7. Two submit sinks (Firestore + REST). 8. Completion detected via `metadata/info` listener. 9. `updateSeenStatus` fires once. 10. Remove all listeners on teardown.
