// --- Global blocking-loader seam ------------------------------------------
// showLoader/hideLoader/withLoader stay UI-free here; <LoaderHost/> (mounted once
// at the app root) registers the handler and renders an absolute-fill overlay that
// blocks the whole screen IDENTICALLY on iOS + Android — same idea as <ToastHost/>
// and <DialogHost/>. Deliberately NOT a native <Modal>: root Modals render
// inconsistently over react-native-screens on the New Architecture (so the
// Modal-based <LoadingOverlay/> sometimes never painted).
//
// Use for the wait on ANY action API call (save / complete / delete / log / …):
//   const res = await withLoader('Saving…', () => api.post('/x', body));
// Calls are reference-counted, so overlapping actions keep the overlay until the
// last one finishes. If no host is mounted yet, these are harmless no-ops.
//
// ⚠️ CAVEAT (identical to showToast/showAlert): a <LoaderHost/> is a JS overlay, so
// on BOTH iOS and Android it renders BELOW a native <Modal>. The root host therefore
// can't paint over a NATIVE-Modal bottom sheet. The seam broadcasts to EVERY mounted
// host, so a native-Modal sheet can render its OWN <LoaderHost/> inside it and the
// loader will show there, above the sheet. (Better still: build sheets as absolute-
// fill overlays per the project rule — then the root host already covers them.)

export interface LoaderCommand {
  visible: boolean;
  label?: string;
  /** Optional smaller second line under the label (e.g. "3.2 MB of 105.0 MB"). */
  detail?: string;
}
type LoaderHandler = (cmd: LoaderCommand) => void;

const handlers = new Set<LoaderHandler>();
let loaderCount = 0;
let current: LoaderCommand = { visible: false };

/** Mount-time registration for a <LoaderHost/>. Returns an unsubscribe. Multiple
 *  hosts may be registered (e.g. one at the app root + one inside a native-Modal
 *  sheet); the active command is broadcast to all so whichever is on top is seen. */
export const registerLoaderHandler = (handler: LoaderHandler): (() => void) => {
  handlers.add(handler);
  handler(current); // sync a newly-mounted host to the current state
  return () => {
    handlers.delete(handler);
  };
};

const broadcast = (cmd: LoaderCommand): void => {
  current = cmd;
  handlers.forEach((h) => h(cmd));
};

/** Show the global blocking loader (reference-counted). */
export const showLoader = (label = 'Please wait…', detail?: string): void => {
  loaderCount += 1;
  broadcast({ visible: true, label, detail });
};

/** Hide one showLoader — the overlay closes only when the last one is hidden. */
export const hideLoader = (): void => {
  if (loaderCount === 0) return;
  loaderCount -= 1;
  if (loaderCount === 0) broadcast({ visible: false });
};

/** Run async work behind the global blocking loader; always hides when settled. */
export const withLoader = async <T>(
  label: string,
  work: Promise<T> | (() => Promise<T>),
): Promise<T> => {
  showLoader(label);
  try {
    return await (typeof work === 'function' ? work() : work);
  } finally {
    hideLoader();
  }
};
