/**
 * One JS-level "the student came back from the flow" signal, fed by whichever native
 * mechanism actually delivers.
 *
 * WHY A BUS: there are two native paths and neither is reliable alone.
 *   - `whenClosed()` is a promise settled by the bridge that created it, so it cannot be
 *     dropped — but it only exists for the CURRENT open, so only the launcher can await
 *     it, and the code that needs to react (the dashboard, which owns the stats query)
 *     is somewhere else entirely.
 *   - The `courseRegistrationClosed` EVENT can be subscribed to from anywhere, but is
 *     droppable: it needs a mounted listener and, on iOS, `addListener` to have reached
 *     the same module instance.
 *
 * So both feed this, subscribers listen here, and a token collapses the two into one
 * notification per close.
 */
type Listener = () => void;

const listeners = new Set<Listener>();

/**
 * Guards against the promise and the event both reporting the same close. Bumped by the
 * launcher when a flow opens; a notification is only delivered once per token.
 */
let openToken = 0;
let notifiedToken = -1;

/** Called by the launcher when the flow is presented, arming the next notification. */
export const armCourseRegistrationClose = (): void => {
  openToken += 1;
};

/** Called by either native path. Delivers at most once per open. */
export const notifyCourseRegistrationClosed = (): void => {
  if (notifiedToken === openToken) return;
  notifiedToken = openToken;
  listeners.forEach((fn) => fn());
};

/** Returns an unsubscribe. */
export const subscribeCourseRegistrationClosed = (listener: Listener): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
