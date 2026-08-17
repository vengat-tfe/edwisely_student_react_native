# Realtime (WebSockets / Centrifugo) — Developer Handoff

How to add real-time features (backend → browser/mobile) on the Edwisely platform.
Audiences: **backend (Flask/Lambda)**, **web frontend (React)**, **mobile (iOS/Android/Flutter/RN)**.

Read **§1–§4 (core)** once, then jump to your role: **§5 backend**, **§6 web**, **§7 mobile**.

---

## 1. Mental model (read this first)

Centrifugo is a **loudspeaker / pub-sub server**:

- Clients (browser or mobile) hold **one** WebSocket to Centrifugo and **subscribe** to channels.
- Your **backend** does its normal work (auth, DB write) and then **publishes** an event to a channel over Centrifugo's HTTP API.
- Centrifugo instantly pushes that event to every client subscribed to the channel.

**Two hard rules, always:**

1. **MySQL is the source of truth.** A realtime event is a _fast nudge_ for the UI, never the system of record. If a client misses an event, it re-reads truth from your REST API.
2. **Publishing is best-effort / non-fatal.** A realtime failure must **never** break the business operation. Always publish _after_ the DB commit, wrapped so it can't raise.

```
 Client (React / mobile)  ──1 WebSocket──►  Centrifugo  ◄──HTTP publish──  Backend (Flask/Lambda)
        subscribes to channels                                                     │
        receives events                                                          MySQL (truth)
```

---

## 2. The 4 things every feature shares

### 2.1 Channels (the "address")

Format: **`{feature}:{env}.{college_id}.{scope}.{scope_id}`**

`subjective:staging.67.activity.2021`

- **feature** (before `:`) = the Centrifugo _namespace_ (also selects history/recovery config). e.g. `subjective`, `mcq`, `coding`, `notify`, `chat`, `dashboard`.
- **env** = `dev` | `staging` | `prod` — keeps environments apart.
- **college_id** = tenant isolation (a college can't see another college's events).
- **scope** = `activity` | `user` | `section` | `dm` … (what kind of thing).
- **scope_id** = the concrete id (test_id, section_id, …).

**Personal / user-limited channels** use a `#` boundary so only listed users can subscribe:
`notify:staging.67.user#66556` (only user 66556) · `chat:staging.67.dm#12,66556` (only those two).

> Publisher (backend) and subscriber (client) must build the **identical** string — same env,
> same college. That's why both get `env` + `college_id` from the backend (never hard-code them
> on the client).

### 2.2 Event envelope (the "message")

Every event is published with this shape:

```json
{
  "event_id": "uuid",          // idempotent dedupe key
  "type": "monitor.student_update",
  "entity_id": "2021",
  "ts": 1784009588,            // unix seconds
  "version": 11,               // OPTIONAL — only for critical/ordered events
  "epoch": "e1",               // OPTIONAL — bumps => client must full-reconcile
  "payload": { ... }           // your feature-specific data
}
```

Clients dedupe on `event_id`; for critical events they use `version`/`epoch` to detect a
missed message and re-fetch truth.

### 2.3 Tokens (auth)

Clients never connect anonymously. Two short-lived JWTs (HS256, ~20 min TTL), both minted by **your app backend**:

- **Connection token** — authenticates the socket. `POST /realtime/connection-token` (with the user's normal app JWT). Returns `{ token, ws_url, env, college_id, auto_channels }`.
- **Subscription token** — send **intent**, not a channel string: `POST /realtime/subscription-token { feature_id, scope, activity_id, student_id }`. The backend resolves the feature name (from the `features` table), **builds the channel, authorizes it, and returns `{ channel, token }`** (or `403`/`422`). Clients subscribe to the returned `channel` — **channel formatting lives only on the backend** so web/iOS/Android can't drift. (A pre-built `{ channel }` is still accepted for backward compatibility.)

The SDK calls these automatically on connect and on token expiry — you don't manage refresh.

> **Two secrets, and they MUST match the server.** The connection token is signed with
> `CENTRIFUGO_TOKEN_SECRET`, the subscription token with `CENTRIFUGO_SUB_SECRET`. These must equal
> Centrifugo's `client.token.hmac_secret_key` and `client.subscription_token.hmac_secret_key`
> respectively. If the sub secret is wrong, **connect succeeds but every subscribe fails with
> `error 103 permission denied`** — a real trap we hit (see §5.6, §10).

> **`ws_url` is currently returned empty.** The endpoint reads `app.config["CENTRIFUGO_WS_URL"]`,
> which nothing sets today, so clients fall back to their own configured URL (`VITE_CENTRIFUGO_URL`
> on web; a constant on mobile). Fine for now; set `CENTRIFUGO_WS_URL` in Flask config if you want
> the server to hand clients the URL (recommended for mobile — see §7).

### 2.4 Delivery guarantees

- **Non-critical** (notifications, live counts, dashboards): immediate publish, fire-and-forget.
- **Critical** (exam control: extend / pause / force-submit): **transactional outbox + relay**
  so the event survives a Centrifugo outage, **plus** a monotonic `version` so a client that
  missed one re-syncs from MySQL. Use this only when a lost event is unacceptable.

---

## 3. Environments & endpoints

The current single-EC2 deployment (`13.235.20.55`) serves the `staging` env. Centrifugo listens on
**8000** (public WebSocket) and **9000** (internal HTTP API). An **nginx reverse proxy on the same
box terminates TLS** and exposes the public `wss://` endpoint, reusing the existing
`*.edwisely.com` wildcard cert.

|                                    | Browser/mobile connect to                                          | Backend publishes to                        |
| ---------------------------------- | ------------------------------------------------------------------ | ------------------------------------------- |
| **Deployed (HTTPS apps)**          | `wss://socketcomm.edwisely.com/connection/websocket`               | `http://13.235.20.55:9000/api/*` (internal) |
| **Local dev (`http://localhost`)** | `ws://13.235.20.55:8000/connection/websocket`                      | same                                        |
| Engine                             | memory (single node) — Valkey for scale-out (`PROD_CENTRIFUGO.md`) |                                             |
| `env` value                        | `staging`                                                          |                                             |

```
Browser (wss://socketcomm.edwisely.com)
   └─► nginx :443  (TLS, *.edwisely.com wildcard cert)  ──►  Centrifugo :8000   (public WS)
Backend (Flask)  ──HTTP publish──►  Centrifugo :9000 (internal API, never public)
```

- **`socketcomm.edwisely.com`** (note the double `m`) → A record to `13.235.20.55`. TLS via nginx
  (`centrifugo/nginx-centrifugo.conf`, deployed as the `socketcomm` site) — **no certbot**, it
  reuses `/etc/ssl/certs/edwisely.crt` (`*.edwisely.com`, valid to Feb 2027).
- Token endpoints live on **each app backend** (faculty & student): `/realtime/connection-token`,
  `/realtime/subscription-token`.
- The client learns **env + college** from the connection-token response; it uses its **own
  configured URL** (`VITE_CENTRIFUGO_URL` / mobile constant) since `ws_url` is empty today (§2.3).
- **Mixed-content rule:** an **HTTPS** page can ONLY use **`wss://` + a real domain**. Plain
  `ws://13.235.20.55:8000` works _only_ from an `http://localhost` page (local dev). `wss://` to a
  bare IP is impossible (no cert for an IP). This is why the domain exists.
- **Allowed origins (§10):** Centrifugo rejects any connection whose `Origin` isn't allow-listed.
  The deployed web apps are hosted on **AWS Amplify** (`*.amplifyapp.com`), so that origin is
  allow-listed alongside `*.edwisely.com` and `localhost`.

---

## 4. Golden rules (all roles)

1. **Never hand-format channel strings.** Clients get the channel from the backend — send intent
   (`feature_id`+`scope`+ids) to `/realtime/subscription-token` and subscribe to the returned
   `channel`. Backend code builds channels via `api.realtime.channels` helpers only.
2. Publishing is **after commit** and **non-fatal** (wrapped in try/except; failures logged, swallowed).
3. **A new feature = a new namespace.** Add it to `centrifugo/config.json` (§5.4) or Centrifugo rejects the channel.
4. Don't put secrets or large blobs in payloads — events are broadcast to all channel subscribers. Send ids + minimal data; the client fetches details from REST if needed.
5. One socket per client. Subscribe/unsubscribe channels as the user navigates; don't open multiple sockets.
6. `CENTRIFUGO_ENV` (backend) **must equal** the client env — mismatched envs = channels never meet.
   Faculty and student backends must agree too (they publish/subscribe to the same activity channel).
7. The site's **serving origin must be allow-listed** in Centrifugo (`allowed_origins`) or the socket
   is rejected with `403` before it opens — regardless of a valid token (§10).
8. The two **HMAC secrets on the backend must match the Centrifugo server** (§2.3) — a wrong sub
   secret passes connect but fails every subscribe with `103 permission denied`.

---

## 5. Backend developers (Flask / Lambda)

### 5.1 The simple case — publish an event

The shared helper (already wired into both repos as `api/realtime/`, exposed via
`api.core.realtime`) — same call other test types use:

```python
from api.core.realtime import publish_realtime

# publish_realtime(feature, event_type, entity_id, payload, college_id=<tenant>)
publish_realtime("notify", "notify.new", user_id,
                 {"title": "Results published", "test_id": 2021},
                 college_id=college_id, user_limited=[user_id])   # user_limited -> #boundary
```

This builds the channel, wraps the payload in an envelope, and publishes. It **never raises**.

### 5.2 Custom channels (per-entity + per-sub-entity, like the subjective monitor)

```python
from api.realtime.channels import build_channel, exam_channel, activity_student_channel
from api.realtime.publisher import publish as rt_publish

ch = build_channel("dashboard", section_id, scope="section", college_id=cid)
rt_publish(ch, "dashboard.update", section_id, {"online": 42})
```

Worked example (student → faculty subjective monitor): see
`api/views/subjective_monitor.py` — two channels (`…activity.{test_id}` and
`…activity.{test_id}.student.{student_id}`), non-fatal, re-queries counts itself.

### 5.3 Critical events (must-not-lose) — outbox + version

Only for things like exam control. In the **same DB transaction** as your change:

```python
from api.core.realtime import enqueue_critical   # writes realtime_outbox row + bumps version
# ... your UPDATE ... ; enqueue_critical(db.session.execute, feature, event_type, entity_id,
#                                        payload, version=v, epoch=e, college_id=cid)
# db.session.commit()   # commits business change + outbox row together
```

The `outbox_relay.py` worker delivers it with retry. Requires migrations
`001_realtime_outbox.sql` + `002_realtime_activity_version.sql`. (See
`common_data.py::_rt_publish_exam_event` for the extend-duration example, which also does an
immediate publish for speed + marks the row sent.)

### 5.4 Adding a NEW feature namespace (required)

**Namespaces that already exist** (deployed — reuse before inventing one):
`exam`, `subjective`, `mcq`, `coding`, `assignment`, `adaptive`, `video`, `curiosity`,
`assessment` (generic fallback), `notify` (personal), `chat` + `discussion` (messaging, presence),
`dashboard`, `judge0`. The `ACTIVITY_FEATURE` map (`channels.py` / `realtimeClient.ts`) routes
test_type → namespace: `1→mcq, 3→subjective, 4→coding, 5→assignment, 32→adaptive, 36→video,
44→curiosity` (anything else → `assessment`).

For a genuinely new feature, add it to **both** `centrifugo/config.json` (local dev) and
`centrifugo/config.ec2.json` (deployed) → `channel.namespaces`, then reload Centrifugo:

```jsonc
{
  "name": "myfeature",
  "history_size": 50,
  "history_ttl": "300s",
  "force_recovery": true,
  "allow_subscribe_for_client": false,
}
```

(`history_size:0` for pure fire-and-forget with no replay.) Without this, `myfeature:…`
channels are rejected.

### 5.5 Authorization — who may subscribe

Add your rule in `api/realtime/policy.py::authorize` (runs when the backend mints a
subscription token). Baseline guards already there: **tenant** (college must match),
**identity** (user-limited `#` channels), **role** (faculty-only namespaces), and a pluggable
**membership hook** (e.g. "is this student enrolled in this test"). Tighten per feature.

### 5.5.1 Server-side channel building (the subscription-token endpoint)

Clients send **intent**, not a channel string. `realtime_token.py::subscription_token` builds the
channel with `channels.channel_for(feature_name, scope, activity_id, student_id, feature_id, college_id)`
and returns `{ channel, token }`. `feature_name` comes from `_resolve_feature_name(feature_id)` →
`SELECT name FROM features WHERE id = :fid`, **lowercased** (falls back to the raw `feature_id` if no
row). This makes the backend the single source of truth for channel format across all clients.

```
{feature_id, scope=activity, activity_id}            -> {feature}:{env}.{col}.activity.{activity_id}
{feature_id, scope=student, activity_id, student_id} -> {feature}:{env}.{col}.activity.{activity_id}.student.{student_id}
{feature_id, scope=feature}                          -> {feature}:{env}.{col}.feature.{feature_id}
```

**Discussions** (`feature_id 47` → namespace `discussion`) are special-cased in `channel_for` to
match the `discussions_data.py` publishers — the backend injects the authenticated `user_id`:

```
{feature_id=47, scope=feature}               -> discussion:{env}.{col}.feature#{user_id}   (user-limited feed)
{feature_id=47, scope=activity, activity_id} -> discussion:{env}.{col}.room.{activity_id}   (room; note 'room' segment)
```

> **Invariant — must hold or channels go silent:** `features.name` (lowercased) for a given id **must
> equal** (a) the Centrifugo namespace in `config.json`, **and** (b) what the **publisher** builds.
> Publishers map `test_type → feature` via the `ACTIVITY_FEATURE` dict in `channels.py`
> (`1→mcq, 3→subjective, 36→video, 44→curiosity`, …). Because the DB `name` column held display
> labels, four rows were renamed to the slugs so they match: **`id 1 Objective→mcq`,
> `36 Video Assessment→video`, `44 Curiosity Assessment→curiosity`, `47 discussions→discussion`**
> (ids 3/4/5/26/32 already matched once lowercased). If you add a realtime feature: set
> `features.name` to the slug **and** add that slug as a Centrifugo namespace **and**, if it's an
> activity type, to `ACTIVITY_FEATURE`. Verify by calling the endpoint and checking the returned
> `channel` namespace matches the publisher's.

### 5.6 Config / secrets each backend needs

Resolved in `api/realtime/config.py` with precedence: **env var → AWS Secrets Manager
(`CENTRIFUGO_SECRET_ID`, opt-in) → hardcoded default**. Every value **must match the Centrifugo
server** (`centrifugo/config.ec2.json`):

```
CENTRIFUGO_ENV=staging                           # MUST equal the client env AND the other backend
CENTRIFUGO_API_URL=http://13.235.20.55:9000      # internal publish endpoint (port 9000, NOT 8000)
CENTRIFUGO_API_KEY=dev-api-key                   # == http_api.key
CENTRIFUGO_TOKEN_SECRET=dev-token-secret         # == client.token.hmac_secret_key
CENTRIFUGO_SUB_SECRET=dev-sub-secret             # == client.subscription_token.hmac_secret_key
```

> **Current state (2026-07):** these exact values are **hardcoded as the defaults in
> `config.py`**, because the deployed app servers weren't reliably loading `CENTRIFUGO_*` env (the
> `start-with-sso.sh` flow regenerates `docker-compose.yml` and dropped `env_file`, wiping inline
> vars). So the backend works even with no env set. **Move back to env / Secrets Manager once
> deployment injects them reliably**, and rotate `dev-*` to real secrets before real production.

> **The trap:** if `CENTRIFUGO_SUB_SECRET` is absent, `config.py` used to fall back to the _token_
> secret → sub tokens signed with the wrong key → **connect works, every subscribe returns `103
permission denied`**. The default is now pinned to `dev-sub-secret` to prevent this. When you set
> real secrets, set **both** and keep them distinct.

If you prefer env over the hardcoded defaults, keep them in a **`.env` file** loaded via `env_file`
(docker-compose) or `EnvironmentFile=` (systemd), NOT inline. Optionally set `CENTRIFUGO_WS_URL` in
Flask config so the connection-token response hands clients the URL (useful for mobile).

### 5.7 Backend checklist for a new realtime feature

- [ ] Namespace added to `centrifugo/config.json` (+ reload).
- [ ] Publish **after commit**, non-fatal.
- [ ] Channel built via helpers, includes `college_id`.
- [ ] Subscribe rule added to `policy.py` if not covered by tenant/identity defaults.
- [ ] Critical? → outbox + version + relay. Else immediate publish.
- [ ] Payload = ids + minimal data (no secrets/blobs).

---

## 6. Web frontend developers (React)

Everything is in `src/services/realtimeClient.ts` (one shared socket) + `src/hooks/`. You
mostly use a hook and never touch the socket directly.

### 6.1 Subscribe to a channel (generic)

```tsx
import { useRealtimeChannel } from '@/hooks/useRealtimeChannel';
import { buildExamChannel } from '@/services/realtimeClient';
import { useEffect, useState } from 'react';
import { ensureRealtimeContext } from '@/services/realtimeClient';

function useMyChannel(testId: number) {
  const [channel, setChannel] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    // resolves env + college_id from the backend so the channel matches the publisher
    ensureRealtimeContext().then(() => alive && setChannel(buildExamChannel(3, testId)));
    return () => {
      alive = false;
    };
  }, [testId]);

  useRealtimeChannel(channel, {
    onEvent: (e) => {
      if (e.type === 'monitor.student_update') updateGrid(e.payload);
    },
    // for critical/ordered streams only:
    onReconcile: () => refetchFromRest(),
    track: 'version',
  });
}
```

The hook: subscribes on mount, **unsubscribes on unmount**, dedupes by `event_id`, and (with
`track:"version"`) calls `onReconcile` on a gap so you re-fetch truth. The shared socket stays up.

### 6.2 Channels — prefer server-built (intent), client helpers are legacy

The backend now builds channels from **intent** so web/iOS/Android share one implementation. New
code should POST intent and subscribe to the **returned** channel instead of formatting it:

```ts
// { channel, token } — subscribe to `channel`, feed `token` to the SDK.
const { channel, token } = (
  await api.post('/realtime/subscription-token', {
    feature_id: 3,
    scope: 'activity',
    activity_id: testId,
  })
).data;
// student scope: { feature_id: 3, scope: "student", activity_id: testId, student_id }
```

**Already migrated:** `useRealtimeChannel(intent, options)` now takes a `ChannelIntent`
(`{ feature_id, scope, activity_id?, student_id? }`), resolves the channel via the backend
(`subscribeByIntent` in `realtimeClient.ts`), and subscribes to the returned channel. The feature
hooks pass intent:

```ts
useExamRealtime(testType, testId, {...})                    // -> { feature_id: testType, scope: "activity", activity_id: testId }
useSubjectiveMonitor(testId, onEvent)                       // -> { feature_id: 3, scope: "activity", activity_id: testId }
useStudentDetail(testId, studentId, onEvent)               // -> { feature_id: 3, scope: "student", activity_id: testId, student_id }
```

The legacy `buildExamChannel` / `buildStudentChannel` and `subscribeChannel(channel, …)` remain in
`realtimeClient.ts` for the Discussions feature (its own `room` scope) and backward compatibility —
don't add new `test_type→feature` logic on the client.

### 6.3 Worked example (subjective live monitor — polling replaced)

`features/SubjectiveAssessment/hooks/useSubjectiveLive.ts` + `components/Live.tsx`:

- `useSubjectiveMonitor(testId, onEvent)` → Channel 1, updates the grid on
  `monitor.student_update`.
- `useStudentDetail(testId, studentId, onEvent)` → Channel 2 (only while a student tab is
  open), refreshes the answer panel on `student.detail_update`.
- The old `setInterval(fetchLiveData, 15000)` **was removed** — the grid is now live.

### 6.4 Env & the URL-resolution order (important)

`realtimeClient.ts` picks the WS URL as: **`VITE_CENTRIFUGO_URL` → `ws_url` from backend (empty
today) → `LOCAL_WS` (`ws://localhost:8000`, fallback)**. So set `VITE_CENTRIFUGO_URL` explicitly or
it silently falls back to `localhost` and loops.

`.env.staging` (this is what deploys — see build modes below):

```
VITE_CENTRIFUGO_URL=wss://socketcomm.edwisely.com/connection/websocket
VITE_CENTRIFUGO_ENV=staging     # initial fallback; backend's connection-token env overrides it
```

**Local dev against the EC2** — your page is `http://localhost`, which can't use the deployed
`wss://` and _can_ use plain `ws://` to the IP. Put that in a **gitignored** override so it never
ships:

```
# .env.staging.local  (Vite loads this ABOVE .env.staging; *.local is gitignored)
VITE_CENTRIFUGO_URL=ws://13.235.20.55:8000/connection/websocket
```

**Build modes — deploy the right bundle** (`VITE_*` is baked in at build time; a server config swap
does nothing without a rebuild):
| command | Vite mode | reads |
|---|---|---|
| `npm run dev` | staging | `.env.staging` (+ `.env.staging.local`) |
| `npm run build:staging` | staging | `.env.staging` ← **use this for the Amplify/staging deploy** |
| `npm run build` | production | `.env.production` |

`centrifuge` is already a dependency. On logout call `disconnectRealtime()`. After changing any
`VITE_*`, **restart `npm run dev`** (env is read once at startup) and hard-reload the browser.

### 6.5 Web checklist

- [ ] Use `useRealtimeChannel` (or a feature hook), not the raw socket.
- [ ] Build the channel via a helper after `ensureRealtimeContext()`.
- [ ] `onEvent` filters by `e.type`; treat events as UI nudges, keep REST as truth.
- [ ] Critical stream → `track:"version"` + `onReconcile` refetch.
- [ ] Remove any polling the realtime feed replaces.

---

## 7. Mobile developers (iOS / Android / Flutter / React Native)

> 📱 **Mobile team: use the dedicated, self-contained `HANDOFF_REALTIME_MOBILE.md`** — it has this
> section expanded with an RN example, reconnect/lifecycle, the origin behaviour, and a checklist.
> The summary below stays here for completeness.

The contract is **identical** to web — you just use the official Centrifugo client SDK for
your platform. **Do not hand-roll the WebSocket protocol.**

Official SDKs (Centrifugal): iOS **centrifuge-swift**, Android **centrifuge-java** (Kotlin-
friendly), Flutter/Dart **centrifuge-dart**, React Native **centrifuge** (JS, works with RN's
WebSocket).

> **URL:** connect to **`wss://socketcomm.edwisely.com/connection/websocket`**. `ws_url` in the
> connection-token response is empty today (§2.3), so hard-code the `wss://` URL as a build
> constant for now (or ask backend to populate `CENTRIFUGO_WS_URL` and read it from the response).
> Mobile **must** use `wss://` (ATS/cleartext blocked) — the raw-IP `ws://` is web-local-dev only.
>
> **Origin check & mobile (verified live):**
>
> - **Native SDKs** (swift/java/dart, or RN over the native WebSocket) send **no `Origin`** header →
>   Centrifugo skips the origin check → **allowed as-is, no `allowed_origins` change needed.**
> - **Hybrid/WebView apps** (Capacitor/Cordova/Ionic) run in a browser context and **do** send an
>   `Origin` (`capacitor://localhost`, `http://localhost`, `file://`, …) → **rejected `403`** until
>   that exact origin is added to `allowed_origins` (§10). Note `http://localhost` _without a port_
>   is NOT matched by the `http://localhost:*` entry — add it explicitly for hybrid Android.

### 7.1 The flow (same as web)

1. **Get a connection token** from your app backend (send the user's normal auth JWT):
   `POST {API}/realtime/connection-token` → `{ token, ws_url, env, college_id, auto_channels }`
   (use `env` + `college_id`; ignore the empty `ws_url` and use the `wss://` URL above).
2. **Connect** the SDK to the `wss://` URL using `token`; provide a `getToken`/refresh callback that
   re-hits the same endpoint on expiry.
3. **Get a channel by intent** — `POST {API}/realtime/subscription-token { feature_id, scope,
activity_id, student_id }` → `{ channel, token }` (or 403/422). The backend builds + authorizes
   the channel; you never format it. `scope` = `activity` | `student` | `feature`.
4. **Subscribe** to the returned `channel` using the returned `token` (wire it into the SDK's
   per-subscription `getToken`, which re-sends the same intent on refresh).
5. **On each publication**, read the envelope (§2.2). Dedupe by `event_id`. For critical
   streams, track `version`/`epoch` and, on a gap, re-fetch state from your REST API.

### 7.2 Token endpoint contracts (what mobile calls)

```
POST /realtime/connection-token          Authorization: Bearer <app JWT>
  200 -> { "token": "...", "ws_url": "...", "env": "staging", "college_id": 67,
           "auto_channels": ["notify:staging.67.user#<uid>"] }

POST /realtime/subscription-token         Authorization: Bearer <app JWT>
  body: { "feature_id": 3, "scope": "activity", "activity_id": 2021 }   # scope: activity|student|feature
         # student scope also needs "student_id"; legacy { "channel": "..." } still accepted
  200 -> { "channel": "subjective:staging.67.activity.2021", "token": "..." }
  403 -> { "status": 403, "message": "Not allowed to subscribe" }
  422 -> { "status": 422, "message": "activity_id required for scope=activity" }
```

### 7.3 Example (Flutter / centrifuge-dart, abbreviated)

```dart
final client = createClient('wss://socketcomm.edwisely.com/connection/websocket',
   ClientConfig(getToken: (e) async => await fetchConnectionToken()));
await client.connect();

// Ask the backend to build + authorize the channel from intent -> { channel, token }.
final intent = {'feature_id': 3, 'scope': 'activity', 'activity_id': testId};
final resolved = await postSubscriptionToken(intent);   // { channel, token }
final sub = client.newSubscription(resolved.channel,
   SubscriptionConfig(getToken: (e) async => (await postSubscriptionToken(intent)).token));
sub.publication.listen((p) => handleEvent(p.data));  // p.data = the envelope
await sub.subscribe();
```

iOS (centrifuge-swift), Android (centrifuge-java), and RN (centrifuge-js) follow the same
shape: `client(url, getToken) → connect → subscription-token(intent)=>{channel,token} →
newSubscription(channel, getToken) → on publication`. **No client-side channel formatting.**

### 7.4 Mobile specifics

- Must use **`wss://`** (App Transport Security / cleartext blocked) — so mobile testing needs
  the domain + TLS, not the raw-IP `ws://`.
- Handle reconnect on network changes / app foreground — the SDKs auto-reconnect and recover
  missed messages from history; on `recovered=false` (or a version gap), re-fetch from REST.
- Keep the single client for the app session; subscribe/unsubscribe per screen.
- Battery: unsubscribe channels when a screen closes; the SDK keeps one socket.

### 7.5 Mobile checklist

- [ ] Use the official Centrifugo SDK for the platform.
- [ ] Connection + subscription tokens from the app backend endpoints (§7.2).
- [ ] Channel obtained by **intent** (`feature_id`+`scope`+ids); subscribe to the **returned
      `channel`** — no client-side channel formatting.
- [ ] Envelope parsed; dedupe `event_id`; version-gap → REST refetch.
- [ ] `wss://` + reconnect/foreground handling.

---

## 8. Reference — the shipped example (extend-duration + subjective monitor)

| Direction                        | Channel(s)                                                             | Events                                            | Files                                                                        |
| -------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------- | ---------------------------------------------------------------------------- |
| Faculty → Student (exam control) | `subjective:{env}.{col}.activity.{test_id}`                            | `exam.duration_extended` (critical, versioned)    | faculty `common_data.py`, student `useSubjectiveExam.ts`                     |
| Student → Faculty (live monitor) | `…activity.{test_id}` (Ch1), `…activity.{test_id}.student.{sid}` (Ch2) | `monitor.student_update`, `student.detail_update` | student `subjective_monitor.py`, faculty `useSubjectiveLive.ts` / `Live.tsx` |

Deeper docs in this folder: `DEMO.md` (flows + diagrams), `DEPLOYMENT.md` (server),
`PROD_CENTRIFUGO.md` (scale-out), `SECURITY_REVIEW.md`, `EXTEND_DURATION_INTEGRATION.md`,
`CHAT_DISCUSSIONS_REALTIME.md` (chat/discussion feature — `chat` + `discussion` namespaces,
presence, room-membership auth hook), `centrifugo/nginx-centrifugo.conf` (the deployed TLS proxy),
`tests/loadtest/REPORT.md` (0% loss, p99 <200ms).

## 9. Do / Don't (quick)

- ✅ Publish after commit, non-fatal · ✅ ids + minimal payload · ✅ channels via helpers ·
  ✅ REST is truth, realtime is a nudge · ✅ add the namespace for a new feature.
- ❌ Don't block/fault the request on a publish failure · ❌ don't hard-code env/college on the
  client · ❌ don't put secrets/big blobs in events · ❌ don't open multiple sockets · ❌ don't
  use realtime as the source of truth.

## 10. Deployment & operations (current single-EC2 setup)

Everything below is on **`13.235.20.55`** (SSH `ubuntu@ec2-13-235-20-55…`, `flask-project.pem`).

**What runs where**
| Piece | Detail |
|---|---|
| Centrifugo | binary `/usr/local/bin/centrifugo`, systemd unit **`centrifugo`**, config `/etc/centrifugo/config.json` (from repo `centrifugo/config.ec2.json`). Ports 8000 (public WS) + 9000 (internal API/admin/health). |
| nginx | pre-existing (also serves other edwisely sites). Site `socketcomm` (`/etc/nginx/sites-available/socketcomm`) terminates TLS on 443 → proxies `/connection/websocket` to `127.0.0.1:8000`. Reuses `*.edwisely.com` wildcard cert. |
| Outbox relay (critical events) | `outbox_relay.py` / `outbox_relay.service` — run it wherever the backend DB is reachable. |

**Manage Centrifugo / nginx**

```bash
sudo systemctl reload centrifugo         # after editing /etc/centrifugo/config.json
sudo journalctl -u centrifugo -f         # logs
sudo nginx -t && sudo systemctl reload nginx
curl -s http://127.0.0.1:9000/health     # {} = healthy
```

**Allowed origins (why a valid token can still be rejected).** Centrifugo checks the browser
`Origin` against `client.allowed_origins` and returns **403 before the socket opens** if it's not
listed. Current list: `http://localhost:*`, `http://127.0.0.1:*`, `https://*.edwisely.com`,
`https://*.amplifyapp.com` (the Amplify-hosted web apps). To add an origin:

```bash
# on the box: edit /etc/centrifugo/config.json → client.allowed_origins, then
sudo systemctl reload centrifugo
```

Also update the repo `centrifugo/config.ec2.json` so a redeploy keeps it.

> Security note: `https://*.amplifyapp.com` is broad (any Amplify site may _attempt_ a connect — the
> token is still the real gate). Tighten for production: give the apps custom `*.edwisely.com`
> subdomains (already covered by the existing entry) and drop the amplify wildcard, or list the
> exact Amplify domains.

**Add a new namespace on the box** (mirror of §5.4): edit `channel.namespaces` in
`/etc/centrifugo/config.json`, `reload`, and update `config.ec2.json` in the repo.

**Security group:** 443 (public wss) and, while local dev uses the raw IP, 8000. 9000 must stay
private (internal API/admin). Once no client uses the raw IP you can close 8000 publicly (nginx
reaches it on localhost).

**Smoke tests**

```bash
# TLS + WS upgrade end-to-end (expect: HTTP/1.1 101 Switching Protocols)
curl -s --http1.1 --include -H 'Connection: Upgrade' -H 'Upgrade: websocket' \
  -H 'Sec-WebSocket-Version: 13' -H 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==' \
  -H 'Origin: https://studenthackathon.edwisely.com' \
  https://socketcomm.edwisely.com/connection/websocket | head -1
```

## 11. Getting access / questions

- WS URL is `wss://socketcomm.edwisely.com/connection/websocket`; token endpoints + `env`/
  `college_id` come from the backend. For a new namespace, origin, or secret, coordinate with the
  platform owner (edit `/etc/centrifugo/config.json` + repo `config.ec2.json`, adjust the Security
  Group, `systemctl reload centrifugo`).
