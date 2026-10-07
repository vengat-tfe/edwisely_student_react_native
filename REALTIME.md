# Realtime (Centrifugo) — the `@core/realtime` seam

Live server events (exam control, notifications, …) over **one** WebSocket to Centrifugo.
All of it lives ONCE in `src/core/realtime` behind a typed seam. Modules call
`useRealtimeSubscription(...)` from `@core/realtime` — they **never** import the
`centrifuge` SDK (ESLint bans it inside `src/modules`). Backend platform contract:
`SOCKET_CENTRIFUGO_HANDOFF_REALTIME_MOBILE_Updated.md`.

## Two rules that never change

1. **REST is the source of truth.** An event is a fast **nudge** to update the UI, never
   the record. Miss one? Re-fetch from the normal REST API.
2. **Realtime is best-effort.** Never block a user flow on the socket — if it's down, the
   app works off REST.

## The seam

| Piece                                                 | What it does                                                                                                         |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `realtime` (client)                                   | the ONE Centrifugo client for the app session (connect/disconnect/subscribe). You rarely touch this directly.        |
| `useRealtimeSubscription(intent, handlers, enabled?)` | subscribe a channel **while a screen is focused**; auto-unsubscribes on blur/unmount. **This is what features use.** |
| `useRealtimeLifecycle(isAuthed)`                      | app-wide connect/disconnect — mounted ONCE in `RootNavigator`. Don't call elsewhere.                                 |
| `realtime.onNotify(handler)`                          | subscribe to the personal `notify:` stream (server-auto-subscribed). App-wide use.                                   |

## Channels — you send INTENT, the backend builds them

You **never** format channel strings. You pass an intent; the backend resolves the
namespace (from `feature_id`), builds + authorizes the channel, and returns it:

```ts
{ featureId: 3, scope: 'activity', activityId: testId }   // → subjective:{env}.{col}.activity.{testId}
{ featureId: 3, scope: 'student',  activityId: testId, studentId }
{ featureId: 3, scope: 'feature' }
{ scope: 'ticket', ticketId }                             // → judge0:{env}.{col}.ticket.{ticketId}
```

`featureId` = the activity-type id (e.g. `1` = objective/MCQ, `3` = subjective, `32` =
adaptive). `scope` ∈ `activity | student | feature | ticket`.

**`scope: 'ticket'` is special** — it carries **no `featureId`** (the namespace is always
`judge0`) and addresses ONE code-execution result. Those channels are **single-use**:
subscribe when you submit, unsubscribe the moment the result lands. Don't use it directly —
`modules/coding-assessment/services/judge0Execution.ts` wraps the whole
submit → subscribe → result → unsubscribe dance behind a single awaitable call.

`result` events carry **no `version`/`epoch`** (one terminal result, nothing to order), so
`onGap` never fires for them. The recovery mechanism there is `onSubscribed` instead: a result
can be published _before_ the subscribe completes and Centrifugo replays no history, so read
the REST status **once** on `onSubscribed`. That's a one-shot safety net — never a poll.

## Who's on it today

| Screen                                                | Intent                                 | Events handled                                                                                                                                                                                   |
| ----------------------------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `modules/subjective/screens/SubjectiveScreen.tsx`     | `featureId 3` — `activity` + `student` | `exam.ended` · `exam.time_updated` · `exam.student_removed`                                                                                                                                      |
| `modules/assessments/screens/ObjectiveExamScreen.tsx` | `featureId 1` — `activity` + `student` | `exam.paused` · `exam.resumed` · `exam.duration_extended` · `exam.end_time_extended` · `exam.ended` / `exam.force_submit` (→ submit type 5) · `exam.student_removed` (→ 2) · `exam.time_updated` |

Objective payloads **verified on device** (test 61540, staging) — note these differ from the
web handoff doc, which is wrong about the end-time event:

| Event                    | Real payload                                                                                         |
| ------------------------ | ---------------------------------------------------------------------------------------------------- |
| `exam.paused`            | `{test_id, test_type, paused_at}`                                                                    |
| `exam.resumed`           | `{test_id, test_type, new_doe: null, pause_seconds}`                                                 |
| `exam.duration_extended` | `{test_id, test_type, extra_seconds, new_doe: null}`                                                 |
| `exam.end_time_extended` | `{test_id, test_type, new_doe: "YYYY-MM-DD HH:mm:ss"}` — its OWN event, NOT `exam.resumed + new_doe` |

`monitor.student_update` / `student.detail_update` are faculty-monitor signals — a student
screen must filter strictly by `e.type` and ignore them.

## Using it in a screen (the pattern)

```ts
import { useRealtimeSubscription } from '@core/realtime';
import { useQueryClient } from '@tanstack/react-query';

const qc = useQueryClient();

useRealtimeSubscription(
  testId ? { featureId: 3, scope: 'activity', activityId: testId } : null, // null until id ready
  {
    // 1) APPLY the payload directly — the fast nudge.
    onEvent: (e) => {
      if (e.type === 'exam.duration_extended') addSecondsToTimer(e.payload.extra_seconds);
    },
    // 2) Only on a version/epoch GAP → SILENT REST refetch (cache-first keeps the UI stable).
    onGap: () => void qc.invalidateQueries({ queryKey }),
  },
);
```

**Apply-then-reconcile:** apply the event to the UI/cache; do **not** blanket-refetch.
The seam calls `onGap` only when a `version`/`epoch` gap (or an unrecoverable reconnect)
means messages were missed. Because reads are cache-first (`staleTime:0`), that refetch
runs in the background with the old data still on screen — no loader, no flicker — and
`<StaleBanner>` covers a refetch failure. The seam already **dedupes on `event_id`**.

## Presence (who is subscribed right now)

Pass **`onPresence`** to `useRealtimeSubscription` (or `realtime.subscribe`) to get Centrifugo's
native presence for that channel: the **de-duplicated list of `user` ids** subscribed right now
(one person on two devices counts once). Being subscribed **is** being present — there is no
join/leave call. The seam takes a fresh `presence()` snapshot on every (re)subscribe — so a
join/leave missed while disconnected can't leave the roster drifted — then updates on each
`join` / `leave`. It always hands you the **full** list: replace your set, don't merge.

```tsx
useRealtimeSubscription(intent, {
  onEvent: (e) => apply(e),
  onPresence: (userIds) => setOnline(new Set(userIds.map(Number))), // ids arrive as strings
});
```

Opt-in and free for everyone else: the snapshot call is made only for channels with a
`onPresence` subscriber. On a namespace without presence enabled the snapshot fails (logged as
`SOCKET: presence snapshot failed`) and `onPresence` never fires. Used by the case-study group
chat's "in the room" dots (CS-36).

## Lifecycle (already wired — don't re-wire)

Connect is driven by **"authenticated session present + app foreground,"** NOT the login
action — so the socket comes up fresh on **every** launch with a valid session (cold-start
restore or login), independent of when the user last logged in.

- App launch with a valid session / login → **connect** (+ personal `notify:`).
- App → background (30s grace) → **disconnect**; → foreground → **reconnect**.
- App killed → socket dies with the process.
- Logout → **disconnect** + unsubscribe-all (drops the old user's token immediately).

One client for the whole session; each screen subscribes/unsubscribes its own channel.

## Extending the seam

- **New channel/event:** just call `useRealtimeSubscription` with the right intent and
  branch `onEvent` on `e.type`. No seam change needed.
- **Need a method the client lacks:** add it to `RealtimeClient` in `types.ts` → implement
  in `client.ts`. Never reach around the seam.

## Gotchas (baked in)

- `wss://` is hard-coded (the token's `ws_url` is empty today).
- `getToken` callbacks re-hit the backend — that IS the refresh mechanism.
- `403` on subscribe = not authorized (no retry loop); `422` = bad intent params.
- Native RN sends no `Origin` → nothing to configure; the connection token is the gate.

## Case study — realtime only, no polling (2026-10-07)

`casestudy` is fully on this seam (its old `socket.io-client` stack was deleted backend-side;
both `centrifuge` and `socket.io-client` are ESLint-banned in modules). It does **not poll**: every
recurring `viewGroupDetails` / `studentViewCaseStudies` timer was removed after the combined
polling load spiked production DB CPU to 90%. What drives it instead:

| Signal                                       | Where                                        | App reaction                                           |
| -------------------------------------------- | -------------------------------------------- | ------------------------------------------------------ |
| `response` / `message` / `credits`           | group channel                                | apply directly (chat, credits)                         |
| `status`                                     | group channel                                | patch member status + refetch `viewGroupDetails`       |
| `assessment_closed`                          | group channel                                | force-submit the current phase (faculty close)         |
| `live` → `payload.type` `*_report_generated` | group channel                                | refetch `viewGroupDetails` (report ready)              |
| `live` → `payload.type` `schedule_updated`   | personal `notify:` (via `realtime.onNotify`) | refetch both queries if `assignment_id` matches        |
| `live` → `payload.type` `case_slots_updated` | personal `notify:` (via `realtime.onNotify`) | write `slots` into the cached picker list (no refetch) |
| `onGap`                                      | group channel                                | refetch `viewGroupDetails`                             |

The group channel is subscribed on the individual chat, group waiting and group chat screens (solo
too). The only timers left are one-shot: a re-fetch at the case's start time (+1 retry for clock
drift), and bounded re-checks after an individual-chat send drops its connection. ⚠️ "Groups are
being formed" has **no** socket signal on any platform — a student there advances only on re-open
or returning to the foreground.

`subjective` / `live-interactive-teaching` are fair game to build on this seam.
