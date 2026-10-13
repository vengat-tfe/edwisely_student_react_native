# `extra_details` — the full list of strings the app sends

The mobile app now sends an `extra_details` string on **every** `recordProctorAction` call.
It says WHICH detection or reason the event was, because `proctor_event_id` alone can't:

- **23 different device detections** all share the single `warningIssued` code
- **all five auto-submit paths** share the single `autoSubmitTriggered` code

`action` and `proctor_event_id` are **unchanged** — this is a new, additive field only.

## Where it is sent

| Endpoint                                            | Body                            | Modules                                  |
| --------------------------------------------------- | ------------------------------- | ---------------------------------------- |
| `POST /objective/recordProctorAction`               | JSON — `extra_details`          | objective, adaptive (`adaptive_test: 1`) |
| `POST /questionnaireSubjective/recordProctorAction` | form field `extra_details`      | subjective                               |
| `POST /codingAssessment/recordProctorAction`        | multipart field `extra_details` | coding                                   |

Always sent. When an event has nothing to add it is the **empty string**, so the body shape never
varies. Longest value today is 24 characters (`PERMISSION_REVOKED_PHONE_STATE` is 30).

## The complete list of values

Exact, case-sensitive, ASCII, no spaces. These are the only strings the app can send.

### Device detections — sent with `action: "warningIssued"` (and a few others)

```
APP_BACKGROUNDED              HOME_BUTTON_PRESSED           RECENT_APPS_PRESSED
SPLIT_SCREEN_DETECTED         BACK_BUTTON_PRESSED           SCREENSHOT_TAKEN
SCREEN_RECORD_STARTED         SCREEN_MIRROR_DETECTED        SCREEN_SHARING_DETECTED
EXTERNAL_DISPLAY_DETECTED     WIFI_DISABLED_DURING_EXAM     SUSPICIOUS_APP_FOREGROUND
AI_APP_DETECTED               AI_API_CALL_DETECTED          AI_CLIPBOARD_CONTENT
AI_ACCESSIBILITY_SERVICE      USB_DEBUG_ENABLED             ADB_CONNECTION_DETECTED
DEVELOPER_OPTIONS_ENABLED     MULTI_TOUCH_SUSPICIOUS        DEVICE_NOT_SECURE
VOICE_ASSISTANT_TRIGGERED     PHONE_CALL_DETECTED           OVERLAY_APP_DETECTED
VPN_DETECTED                  BLUETOOTH_DEVICE_CONNECTED    PHYSICAL_KEYBOARD_DETECTED
MOCK_LOCATION_DETECTED        APP_CLONER_DETECTED           HOTSPOT_SHARING_DETECTED
EMULATOR_DETECTED             APP_INTEGRITY_COMPROMISED     VOIP_CALL_DETECTED
KIOSK_DISABLED
```

> **`HOTSPOT_SHARING_DETECTED` is currently suppressed in the app** and will not be sent — the
> detection is still in the library but is no longer dispatched (`SUPPRESSED_VIOLATIONS`, see
> EXAM_GUARD.md). The token is listed so it's recognised if the suppression is ever lifted.

34 values — the exam-guard SDK's `ViolationType` names, sent verbatim. The first 11 of these go
out with a dedicated code (`tabHidden`/`tab_switch`, `navigationAttempted`,
`screenCaptureAttempted`, `multiMonitorDetected`, `networkDisconnected`); the remaining 23 are the
ones that all land on `warningIssued`.

Suggested display names are in `src/modules/assessments/proctorLog.ts` (`LABELS`), e.g.
`VPN_DETECTED` → "VPN detected", `DEVICE_NOT_SECURE` → "Device not secured".

### Auto-submit reasons — sent with `action: "autoSubmitTriggered"`

| Value                      | Meaning                                                                              |
| -------------------------- | ------------------------------------------------------------------------------------ |
| `TIMER_EXPIRED`            | The countdown reached zero while the student was in the app                          |
| `TIMER_EXPIRED_WHILE_AWAY` | The clock ran out while the app was backgrounded; noticed on return (objective only) |
| `TAB_SWITCH_LIMIT`         | The student exceeded `tab_switch_threshold`                                          |
| `CALL_ANSWERED`            | The student answered a phone call, which pushed them over the threshold              |
| `FACULTY_ENDED`            | Faculty ended the test / removed the student over realtime                           |

**This is the field that answers "why was this attempt auto-submitted?"** — previously
unanswerable from the proctor log, because all five paths looked identical.

### Permission revoked mid-exam — sent with `action: "warningIssued"`

| Value                            | Meaning                                           |
| -------------------------------- | ------------------------------------------------- |
| `PERMISSION_REVOKED_DND`         | Do Not Disturb access was revoked during the exam |
| `PERMISSION_REVOKED_PHONE_STATE` | READ_PHONE_STATE was revoked during the exam      |

### Lockdown lost mid-exam — subjective only

Sent verbatim as the reason: `UNPINNED`, `DEVICE_ADMIN_OFF`, `GUIDED_ACCESS_OFF`.
(`GUIDED_ACCESS_OFF` goes with `action: "guidedAccessExited"`; the other two with
`warningIssued`.)

## What we need back

Return `extra_details` in `getObjectiveTestResults` → `proctor_events[]`, alongside the existing
`kind` / `msg` / `at` / `severity`. The app already reads it and renders it beside the action
text — "Security warning · VPN detected" instead of a bare "Security warning". Until it is
returned the field is simply absent and the row renders exactly as it does today.

## Second ask — collapse repeated rows (upsert)

`extra_details` says WHAT each row is; it does not reduce how MANY rows there are. A persistent
device condition (VPN on, hotspot on) is re-detected every 3 seconds and still produces roughly
one row every 12 seconds for the whole exam — ~300 identical rows in a 1-hour test.

Please change `recordProctorAction` from an insert to an **upsert**, keyed on:

```
(student_id, questionnaire_id, proctor_event_id, extra_details)
```

On a repeat: `occurrence_count = occurrence_count + 1`, `last_seen_at = NOW()`.

`extra_details` must be part of the key — VPN and an AI app both arrive as
`warningIssued`/19, so keying without it would merge two different detections into one row.

### ⚠️ Collapse ONLY these 20 values — nothing else

These are the detections the app polls: it re-checks the device every few seconds and reports
again for as long as the condition holds, which is what produces the repeats.

```
VPN_DETECTED                 HOTSPOT_SHARING_DETECTED     MOCK_LOCATION_DETECTED
PHYSICAL_KEYBOARD_DETECTED   OVERLAY_APP_DETECTED         SCREEN_SHARING_DETECTED
APP_CLONER_DETECTED          SPLIT_SCREEN_DETECTED        SCREEN_RECORD_STARTED
AI_APP_DETECTED              SUSPICIOUS_APP_FOREGROUND    VOICE_ASSISTANT_TRIGGERED
AI_ACCESSIBILITY_SERVICE     USB_DEBUG_ENABLED            ADB_CONNECTION_DETECTED
DEVELOPER_OPTIONS_ENABLED    DEVICE_NOT_SECURE            EMULATOR_DETECTED
APP_INTEGRITY_COMPROMISED    BLUETOOTH_DEVICE_CONNECTED
```

**Every other value must keep inserting a new row.** A back-button press, a screenshot, a tab
switch, a phone call, a paste — each occurrence is a separate event, and merging two
back-button presses into "Back button pressed ×2" would hide exactly the behaviour faculty
need to see. The app makes the same distinction in its own on-device log.

Then return these three in `getObjectiveTestResults.proctor_events[]`:

| Field              | Meaning                                          |
| ------------------ | ------------------------------------------------ |
| `occurrence_count` | How many times this exact detection was reported |
| `first_seen_at`    | When it was first reported                       |
| `last_seen_at`     | When it was last reported                        |

**The app already reads all three** and renders "Security warning · VPN detected ×146" with the
first → last span. All are optional: while they're absent, rows render exactly as they do today.

Two notes:

- **`occurrence_count` is the number of REPORTS, not detections.** The app throttles to one
  report per 10 s, so a VPN held for a whole exam reads ~×300, not the ~1200 times it was
  actually detected. The useful number for faculty is the **first → last span** (the condition
  was up for that long); treat the count as secondary. Once the upsert is live the app will drop
  to a 60-second heartbeat for persistent conditions, cutting these calls ~6×.
- **Decide whether to keep the raw per-occurrence rows underneath** and collapse only in the read
  API. A proctoring log is evidence; collapsing loses the interleaving (that the VPN was live
  _across_ the student's back-button presses), which may matter for a disciplinary case.
