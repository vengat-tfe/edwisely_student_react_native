# Feature handling (runtime feature restriction)

How to turn a feature (screens, cards, buttons, nav entries) **on/off at runtime** based on a
combination of a **brand default** and a **backend flag** — without a rebuild.

The first feature wired this way is **attendance**; **course registration** is the second and
follows the same pattern (see the worked example at the end).

---

## The idea in one line

> A feature is **ON** = the last value the API gave us (mirrored to storage), and **only if the
> API has never answered** do we fall back to the **brand default**.

- **Brand default** — a compile-time flag per brand (`flavor.featureFlags`). Just the fallback
  before/without the API. It is **not** a hard gate: the API can turn a feature on even if the
  brand default is off, and off even if the brand default is on.
- **API value** — the runtime source of truth (e.g. dashboard stats `attendance_enabled`). It
  overrides the brand default whenever present.

### Resolution contract

```
useFeature('attendance') =
     stored mirror value   (true/false — the last API value; survives GC / other screens / cold start)
  ?? brand default         (only when the API has NEVER answered on this device)
```

- API `true` → **true**, API `false` → **false** (an explicit `false` is honoured, not a fallback).
- API **missing the key** (`undefined`) or **not loaded yet** → stored mirror → **brand default**.
- On **logout** the mirror is cleared, so a fresh login shows the **brand default** briefly, then
  the new user's real API value. No cross-user leak.

> Why storage (MMKV) and not Redux: this app has **no redux-persist**, and its rule is
> "server/API data lives in TanStack Query, not Redux." The mirror is a small MMKV value written
> from the owning query and read reactively — global, offline-safe, and query-consistent.

---

## Where the pieces live

| Concern                         | File                                                                                              |
| ------------------------------- | ------------------------------------------------------------------------------------------------- |
| Brand-default flag (type)       | `src/core/config/flavor.ts` → `FeatureFlags`                                                      |
| Brand-default value (per brand) | `brands/<id>/flavor.config.ts` → `featureFlags` **+** `current-brand/flavor.config.ts`            |
| Resolver + mirror + clear       | `src/core/hooks/useFeature.ts` (`useFeature`, `mirrorFeature`, `clearFeatureFlags`, `FeatureKey`) |
| Reactive storage read           | `src/core/storage/mmkv.ts` → `useStoredBoolean`                                                   |
| Mirror WRITE (attendance)       | `src/modules/dashboard/screens/HomeScreen.tsx` (effect off `statsQ.data`)                         |
| API mapping (attendance)        | `src/modules/dashboard/services/dashboardApi.ts` (`attendanceEnabled`, `isShown`)                 |
| Clear on logout                 | `src/modules/auth/hooks/useLogout.ts` **and** `useSessionBootstrap.ts`                            |

`useFeature` reads only `@core` (env + storage), so it has **no `@modules` import** and can be used
from any module.

---

## Adjusting an EXISTING feature (e.g. attendance)

- **Change the runtime value** → the backend. Attendance is driven by
  `getDashboardSectionData?tab=student_home&section=stats&view=full` → `data.stats.attendance_enabled`.
  No app change needed — the mirror + `useFeature` pick it up on the next stats fetch and update
  every gated surface reactively.
- **Change the brand default** (pre-API / offline fallback) → set `needAttendance` in the brand's
  `brands/<id>/flavor.config.ts`, then **re-sync the active copy**:
  ```bash
  npm run brand:switch <brand>
  ```
  (`@brand` points at the gitignored `current-brand/`; editing `brands/<id>/` alone isn't enough.)
- **Gate one more place** → call `const on = useFeature('attendance')` in that component and hide
  the UI when `!on` (see the Rules-of-Hooks note below).

### Attendance gate points (worked example)

All of these read `useFeature('attendance')`:

- Home **Attendance KPI card** — dropped by the API mapper (`isShown`, now brand-default-aware)
- Home **Today's timetable** section — `if (!attendanceOn) return null`
- Home **Timetable quick chip** — filtered out of `QUICK`
- Home **insight → attendance** deep-link — won't route when off
- **Nav drawer** "Attendance" item — filtered from its group
- **Profile** "Attend" hero stat — omitted from `heroStats`
- **Course detail** attendance block + KPI ring — `attendanceOn && attendance.available !== false`
- **Help** "Attendance" guide + FAQ — filtered at the screen
- (the old `DashboardScreen` tile is **retired/unused** — not gated)

---

## Adding a NEW gated feature

Say you want to gate `discussions` on a backend flag.

1. **Declare it in the resolver** — `src/core/hooks/useFeature.ts`:

   ```ts
   export type FeatureKey = 'attendance' | 'discussions';

   const STORAGE_KEY: Record<FeatureKey, string> = {
     attendance: 'feature:attendance',
     discussions: 'feature:discussions',
   };

   const brandDefault = (key: FeatureKey): boolean => {
     switch (key) {
       case 'attendance':
         return env.flavor.featureFlags.needAttendance;
       case 'discussions':
         return env.flavor.featureFlags.needDiscussions;
       default:
         return false;
     }
   };
   ```

   Adding the key to `STORAGE_KEY` also makes `clearFeatureFlags()` clear it on logout — nothing else to do there.

2. **Add the brand default** — `src/core/config/flavor.ts` (`FeatureFlags`), then set it in **every**
   `brands/<id>/flavor.config.ts` (TS forces all brands to provide it) and re-run
   `npm run brand:switch <active-brand>` so `current-brand/` is in sync.

3. **Write the mirror** wherever the API value arrives. Find the query that carries the flag and,
   on its data, call `mirrorFeature`:

   ```ts
   useEffect(() => {
     if (someQuery.data) mirrorFeature('discussions', someQuery.data.discussionsEnabled);
   }, [someQuery.data]);
   ```

   If the API omits the key, resolve it against the brand default in the mapper (mirror the
   `attendanceEnabled` pattern in `dashboardApi.ts`) so the mirror never stores a wrong `false`.

4. **Gate the UI** at each entry point:

   ```tsx
   const on = useFeature('discussions');
   ...
   {on ? <DiscussionsTile /> : null}
   ```

5. **Verify** — `npx tsc --noEmit` and `npx eslint <files>` clean.

---

## Course registration gate points (second worked example)

All of these read `useFeature('courseRegistration')`:

- Home **course-registration card** — `CourseRegistrationCard` returns `null` when off
  (`src/modules/course-registration/hooks/useCourseRegistrationCard.ts`)
- The **launch hook** — `useOpenCourseRegistration` re-checks the gate before pushing the
  session into the native layer, so a deep link can't reach the flow for a college that has
  it switched off. Gate first, native-availability second, so the reported reason is the gate.

Specifics that differ from attendance:

| Concern            | Course registration                                                                                                                    |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| Brand-default flag | `needCourseRegistration` — `true` only for `sail` (Sairam, college 107), matching the legacy iOS build                                 |
| API value          | `should_display_course_registration` from the registration-window endpoint                                                             |
| Mirror WRITE       | `src/modules/course-registration/hooks/useCourseRegistrationCard.ts` (effect off the window query)                                     |
| Platform           | **iOS only** — it's a UIKit port (see `nativefeatures/README.md`). Turning the flag on for a brand does NOT make it appear on Android. |

> ⚠️ The window endpoint is **not wired yet** (`CR_WINDOW_PATH` is `null` in
> `services/courseRegistrationApi.ts`). Until it ships, the query never runs, the mirror is
> never written, and the card resolves to the brand default and stays hidden.

## Gotchas

- **Rules of Hooks.** `useFeature` is a hook — call it at the **top of the component**, before any
  early `return`. For list/array gating, build the array with the hook value already in hand
  (e.g. `...(on ? [item] : [])`).
- **`current-brand/` sync.** Editing `brands/<id>/flavor.config.ts` without `npm run brand:switch`
  leaves the `@brand` copy stale → a TS "property missing" error and a wrong default at runtime.
- **`undefined` vs `false`.** Fall back to the brand default only when the API value is _missing_,
  never when it is an explicit `false`. Use `?? ` (nullish), not `|| `.
- **JS-only.** No native code changes — a **Metro reload** is enough; no `prebuild`/rebuild.
- **Don't scatter raw flag reads.** Everything goes through `useFeature(key)` so there is one
  source of truth and one place to change the rule.
