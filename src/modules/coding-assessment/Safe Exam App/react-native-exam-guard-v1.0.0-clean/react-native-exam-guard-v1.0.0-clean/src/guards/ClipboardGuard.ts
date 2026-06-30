// ─────────────────────────────────────────────────────────────────────────────
// ClipboardGuard.ts — Blocks all copy/paste during exam
// ─────────────────────────────────────────────────────────────────────────────

import { NativeModules, NativeEventEmitter } from 'react-native';

// Prefer the standalone package; fall back to the deprecated core shim.
// Consumer apps should install @react-native-clipboard/clipboard.
const Clipboard: { getString: () => Promise<string>; setString: (s: string) => void } = (() => {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@react-native-clipboard/clipboard').default;
  } catch {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return (require('react-native') as { Clipboard: { getString: () => Promise<string>; setString: (s: string) => void } }).Clipboard;
  }
})();
import { violationBus } from '../utils/ViolationEventBus';

const { ExamGuardNative } = NativeModules;

export class ClipboardGuard {
  private lastClipboardContent = '';
  private pollInterval: ReturnType<typeof setInterval> | null = null;
  private nativeEventSubscriptions: Array<{ remove: () => void }> = [];

  start(): void {
    // Snapshot current clipboard so the first poll doesn't false-fire
    Clipboard.getString()
      .then((content) => { this.lastClipboardContent = content; })
      .catch(() => {});

    // Poll clipboard every 2 seconds for changes
    this.pollInterval = setInterval(this.checkClipboard, 2000);

    // Also listen for native paste events if the native module supports it
    if (ExamGuardNative) {
      const emitter = new NativeEventEmitter(ExamGuardNative);
      const pasteSub = emitter.addListener('onPasteEvent', this.handlePasteEvent);
      this.nativeEventSubscriptions.push(pasteSub);
    }
  }

  stop(): void {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
    this.nativeEventSubscriptions.forEach((s) => s.remove());
    this.nativeEventSubscriptions = [];
  }

  private checkClipboard = async (): Promise<void> => {
    try {
      const content = await Clipboard.getString();
      if (content && content !== this.lastClipboardContent) {
        this.lastClipboardContent = content;
        this.inspectContent(content, 'clipboard_poll');
      }
    } catch {
      // Clipboard access may be restricted on some OS versions
    }
  };

  private handlePasteEvent = (event: { content?: string }): void => {
    const content = event?.content ?? '';
    if (content) {
      this.lastClipboardContent = content; // prevent double-fire from poll
      this.inspectContent(content, 'paste_event');
    }
  };

  private inspectContent(content: string, source: string): void {
    // Any clipboard change during exam is a violation — block all copy/paste
    violationBus.emit(
      'AI_CLIPBOARD_CONTENT',
      `Copy/paste detected and blocked (${content.length} chars)`,
      { source, contentLength: content.length },
      'high'
    );

    // Clear clipboard immediately to prevent pasting
    try {
      Clipboard.setString('');
      this.lastClipboardContent = '';
    } catch { /* ignore */ }
  }
}
