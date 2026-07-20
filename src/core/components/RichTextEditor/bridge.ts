// RN-side helpers that turn intents into the tiny JS snippets injected into the
// WebView, plus a safe parser for messages coming back. Kept free of React so the
// wire protocol is easy to reason about and unit-test.
import type { BridgeMessage } from './types';
import { BridgeEvent } from './types';

/** JSON-encode an argument for safe inlining into an injected-JS string. */
const enc = (v: unknown): string => JSON.stringify(v ?? null);

/**
 * Every injected snippet ends with `true;` — otherwise iOS WKWebView warns about a
 * non-serializable evaluation result. Each targets `window.__rte.*` in the page.
 */
export const injected = {
  setHtml: (html: string): string => `window.__rte.setHtml(${enc(html)}); true;`,
  getHtml: (requestId: string): string => `window.__rte.getHtml(${enc(requestId)}); true;`,
  exec: (cmd: string, value?: string): string =>
    `window.__rte.exec(${enc(cmd)}, ${enc(value)}); true;`,
  focus: (): string => `window.__rte.focus(); true;`,
  blur: (): string => `window.__rte.blur(); true;`,
  closeOverlay: (): string => `window.__rte.closeOverlay(); true;`,
  /** Insert an image (data: or file: URI) at the saved selection. */
  insertImage: (uri: string): string => `window.__rte.insertImage(${enc(uri)}); true;`,
  /**
   * Apply a tool-sheet result back into the editor at the saved selection. `kind` is
   * the sheet id (e.g. 'textColor', 'fontSize', 'link', 'table'); `value`/`extra`
   * carry the picked payload (colour, size, url+text, rows+cols).
   */
  toolSheet: (kind: string, value: string | number, extra?: string | number): string =>
    `window.__rte.toolSheet(${enc(kind)}, ${enc(value)}, ${enc(extra)}); true;`,
};

/** Parse a raw WebView message string into a typed BridgeMessage, or null. */
export function parseMessage(raw: string): BridgeMessage | null {
  try {
    const data = JSON.parse(raw);
    if (data && typeof data.type === 'string' && data.type in BridgeEvent) {
      return data as BridgeMessage;
    }
  } catch {
    // Non-JSON messages (e.g. injected console noise) are ignored.
  }
  return null;
}
