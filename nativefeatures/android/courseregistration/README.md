# Course registration — Android

**Not ported.** Course registration is iOS-only today.

The iOS implementation is a UIKit port of the legacy iOS student app
(`nativefeatures/ios/courseregistration/`), so there is nothing here to reuse: Android
needs either its own Kotlin port or — the better option — a React Native/TypeScript
implementation that would then serve both platforms and let the iOS pod be retired.

What Android would need to reimplement, in rough order of effort:

1. **Firestore trees** — `course_registration_division_group_students`,
   `course_registration_subjects`, `course_registration_students`, all keyed
   `{collegeId}_{academicYearId}_{semesterId}`. Includes a realtime group listener and
   the multi-document enrolment **transaction**.
2. **Slot counters** — the three stage-scoped Lambdas in
   `Sources/Shared/APIs.swift` (read every 5s, atomic claim on submit, and the
   individually-reopened migration). All three are called unauthenticated.
3. **Bucket / elective rules** — `bucket_available`, `bucket_is_elective`,
   `bucket_rule_min`/`max`, `group_slots` and `section_selection` ordering drive both
   the grouping of subjects into cards and the submit validation.

The JS seam (`src/modules/course-registration/services/courseRegistrationNative.ts`)
already degrades with a clear "iOS only right now" error on Android, so shared JS —
nav lists, feature gates, the dashboard card — can reference the module safely.
