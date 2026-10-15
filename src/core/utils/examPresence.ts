// Is an exam screen on screen RIGHT NOW? A tiny module-level store, like the loader/toast seams.
//
// Used to hold back anything that would yank a student out of a live exam — today the push
// notification tap (usePushNotificationRedirect) and the in-app notification banner. The tap is
// DEFERRED, never dropped: the pending payload survives and opens the moment the exam is over,
// so the student still gets where the notification was taking them.
//
// Registered by <GuidedAccessExamMarker/>, which every exam screen already renders inside its
// <ExamSessionGuard> — objective, adaptive, subjective, coding and curiosity. Counted rather
// than a boolean so a momentary remount (a loading swap, a resume) can't leave it stuck on.
//
// ⚠️ Cross-platform, unlike the Guided-Access arming in that same component, which is iOS-only:
// a notification interrupting an exam is just as disruptive on Android.
let mountedExams = 0;
const listeners = new Set<() => void>();

/** Mark an exam screen as on screen. Returns the unregister function for an effect cleanup. */
export const enterExamScreen = (): (() => void) => {
  mountedExams += 1;
  listeners.forEach((l) => l());
  let released = false;
  return () => {
    if (released) return; // a double-invoked cleanup must not drive the count negative
    released = true;
    mountedExams = Math.max(0, mountedExams - 1);
    listeners.forEach((l) => l());
  };
};

/** True while any exam screen is mounted. */
export const isExamOnScreen = (): boolean => mountedExams > 0;

/** Subscribe to changes — shaped for `useSyncExternalStore`. */
export const subscribeExamPresence = (onChange: () => void): (() => void) => {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
};
