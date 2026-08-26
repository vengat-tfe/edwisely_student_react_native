// CS-STU-048: paste detection for the case-study chat composer.
//
// `contextMenuHidden` hides the long-press copy/paste bubble, but the keyboard clipboard strip
// (Gboard / iOS QuickType) and a hardware ⌘V bypass it — so the paste must also be detected on
// the text change itself. The old length-only heuristic (a change adding ≥24 chars) let SHORT
// clipboard text through, which is exactly what QA reported ("copy-pasting works for some
// particular text").
//
// The reliable detector is a CONTENT match: a paste drops the whole clipboard in as one
// contiguous inserted run, while typing / gesture-typing / autocorrect never insert a run equal
// to the clipboard. Same approach already proven in the subjective exam composer.
//
// ⚠️ PLATFORM: on iOS 16+ READING the clipboard (getStringAsync) shows the system "Allow Paste"
// prompt, so the per-change listener is ANDROID-only; iOS reads on entry + foreground instead,
// which bounds the prompt to at most once per screen entry / return. The length fallback in the
// screen still guards a large paste if the cache is stale.
import { useEffect, useRef, type MutableRefObject } from 'react';
import { AppState, Platform } from 'react-native';
import * as Clipboard from 'expo-clipboard';

/**
 * The contiguous run of characters a change INSERTED, via a common prefix/suffix diff. A paste
 * inserts the whole clipboard as one such run (even when it replaces a selection).
 */
export const insertedRun = (before: string, after: string): string => {
  let p = 0;
  while (p < before.length && p < after.length && before[p] === after[p]) p += 1;
  let s = 0;
  while (
    s < after.length - p &&
    s < before.length - p &&
    before[before.length - 1 - s] === after[after.length - 1 - s]
  ) {
    s += 1;
  }
  return after.slice(p, after.length - s);
};

/**
 * Keeps a cached copy of the clipboard text for the paste guard, refreshed on activation, on app
 * foreground, and (Android only) whenever the OS clipboard changes. Returns a ref so reading it
 * in `onChangeText` stays synchronous.
 *
 * @param active only maintain the cache while a chat composer is on screen.
 */
export const useClipboardCache = (active: boolean): MutableRefObject<string> => {
  const clip = useRef('');
  useEffect(() => {
    if (!active) return undefined;
    let alive = true;
    const refresh = (): void => {
      Clipboard.getStringAsync()
        .then((s) => {
          if (alive) clip.current = (s ?? '').trim();
        })
        .catch(() => {});
    };
    refresh();
    // Live clipboard-change listener: ANDROID ONLY (an iOS read prompts, so we can't read on
    // every change). Guarded: if expo-clipboard isn't in the native build yet this throws — the
    // entry / foreground refresh + the screen's length fallback still guard pastes.
    let clipSub: { remove: () => void } | null = null;
    if (Platform.OS === 'android') {
      try {
        clipSub = Clipboard.addClipboardListener(refresh);
      } catch {
        /* native module unavailable — the length fallback still guards pastes */
      }
    }
    const appSub = AppState.addEventListener('change', (st) => {
      if (st === 'active') refresh();
    });
    return () => {
      alive = false;
      clipSub?.remove();
      appSub.remove();
    };
  }, [active]);
  return clip;
};
