// Rich-text editor for the checkpoint Written Response — TenTap (TipTap running in a
// WebView). Outputs HTML to match the web's submit_checkpoint `abstract` payload.
//
// Toolbar formatters: Bold, Italic, Underline, Heading, Bullet list, Numbered list,
// Blockquote, and Code. Two web formatters are intentionally DEFERRED — TenTap's
// prebuilt editor can't produce them without a custom web bundle (verified against the
// shipped bundle: no code-block toggle, no KaTeX, editor not globally reachable):
//   • Code renders as INLINE <code> here, not the web's <pre><code> black block.
//   • Σ Equation is not offered — matching the web's
//     <span class="pr-eq pr-eq-katex" data-latex="…">$…$</span> needs a custom node.
// FOLLOW-UP to reach 1:1 web parity: build a custom TenTap editor bundle (RichText
// `customSource`) that adds a CodeBlock bridge + a KaTeX equation node, then test on
// device. Everything else here matches the web's HTML output.
//
// ⚠️ WebView-based: this must be run and tuned on a device/simulator (editor height,
//    keyboard interplay). It can't be exercised by tsc/lint alone.
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  CoreBridge,
  RichText,
  TenTapStartKit,
  useBridgeState,
  useEditorBridge,
  useEditorContent,
} from '@10play/tentap-editor';
import type { BridgeState, EditorBridge } from '@10play/tentap-editor';

import { Touchable } from '@core/components';

import { RichTextPreview } from './RichTextPreview';
import { FONTS, PT, T } from './theme';

interface ToolbarButton {
  key: string;
  label: string;
  active: (s: BridgeState) => boolean;
  run: (e: EditorBridge) => void;
}

// Only these formatters are offered (matches the web toolbar).
const BUTTONS: ToolbarButton[] = [
  { key: 'bold', label: 'B', active: (s) => !!s.isBoldActive, run: (e) => e.toggleBold() },
  { key: 'italic', label: 'I', active: (s) => !!s.isItalicActive, run: (e) => e.toggleItalic() },
  {
    key: 'underline',
    label: 'U',
    active: (s) => !!s.isUnderlineActive,
    run: (e) => e.toggleUnderline(),
  },
  {
    key: 'heading',
    label: 'H',
    active: (s) => s.headingLevel === 3,
    run: (e) => e.toggleHeading(3),
  },
  {
    key: 'bullet',
    label: '•',
    active: (s) => !!s.isBulletListActive,
    run: (e) => e.toggleBulletList(),
  },
  {
    key: 'ordered',
    label: '1.',
    active: (s) => !!s.isOrderedListActive,
    run: (e) => e.toggleOrderedList(),
  },
  {
    key: 'quote',
    label: '“',
    active: (s) => !!s.isBlockquoteActive,
    run: (e) => e.toggleBlockquote(),
  },
  { key: 'code', label: '</>', active: (s) => !!s.isCodeActive, run: (e) => e.toggleCode() },
];

// Universal, cross-platform styling for the editor CONTENT (one WebView → renders the
// same on iOS + Android). Fixes the two visible problems: no padding (so the caret was
// glued to the leading edge) and no element styling (so code/blockquote/lists/headings
// didn't read as formatted). This is the standard TenTap way to theme the editor.
// ⚠️ NO webfont @import here. It previously pulled Inter + JetBrains Mono from the Google
// Fonts CDN, and a CSS @import is RENDER-BLOCKING: the editor could not paint until that
// round-trip finished (and offline it waited for the timeout), which is what made the
// written response appear noticeably later than the rest of the screen (#017). The system
// stacks below are metrically close enough for body copy and cost nothing.
const EDITOR_CSS = `
  .ProseMirror {
    /* TenTap sizes .ProseMirror to min-height:100% of the scroll area. Count our padding
       INSIDE that 100% (border-box) — otherwise 100% + 24px of padding overflows the
       viewport, so the empty field scrolls/bounces before any text is entered. With
       border-box it only scrolls once the actual content exceeds the visible height. */
    box-sizing: border-box;
    padding: 12px 14px;
    color: ${T.ink};
    /* System sans — see the note above the CSS block on why Inter is not fetched here. */
    font-family: -apple-system, 'Roboto', 'Segoe UI', sans-serif;
    font-size: 14px;
    line-height: 1.55;
    caret-color: ${PT.solid};
    -webkit-tap-highlight-color: transparent;
  }
  .ProseMirror:focus { outline: none; }
  .ProseMirror > * + * { margin-top: 8px; }
  .ProseMirror p { margin: 0; }
  .ProseMirror h1, .ProseMirror h2, .ProseMirror h3 {
    margin: 0; font-weight: 700; line-height: 1.3; color: ${T.ink};
  }
  .ProseMirror h3 { font-size: 17px; }
  .ProseMirror ul, .ProseMirror ol { margin: 0; padding-left: 22px; }
  .ProseMirror li { margin: 2px 0; }
  .ProseMirror blockquote {
    margin: 0; padding-left: 12px; border-left: 3px solid ${T.line}; color: ${T.muted};
  }
  .ProseMirror code {
    font-family: 'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace;
    font-size: 0.88em; background: ${T.surfaceAlt}; padding: 2px 5px; border-radius: 5px;
  }
  .ProseMirror pre {
    font-family: 'JetBrains Mono', ui-monospace, Menlo, monospace;
    background: #1c1a17; color: #f4f1eb; padding: 12px 14px; border-radius: 8px; overflow-x: auto;
  }
  .ProseMirror pre code { background: none; padding: 0; color: inherit; }
`;

export interface RichTextEditorHandle {
  /** Blur the underlying WebView editor to dismiss the keyboard. */
  blur: () => void;
}

export const RichTextEditor = forwardRef<
  RichTextEditorHandle,
  {
    /** Existing response (HTML or plain text) to prefill when viewing/editing. */
    initialHtml?: string;
    /** Called with the current HTML whenever the content changes. */
    onChange: (html: string) => void;
    minHeight?: number;
  }
>(({ initialHtml, onChange, minHeight = 180 }, ref) => {
  const editor = useEditorBridge({
    autofocus: false,
    avoidIosKeyboard: true,
    initialContent: initialHtml || '',
    // Pin the WebView background to the editor's surface colour so it always matches the
    // container (no colour flash while the WebView paints). The remaining iOS flicker is
    // a WebView *remount* (below), not a background issue.
    theme: { webview: { backgroundColor: T.surface } },
    // Append the configured CoreBridge after the start kit so its CSS wins.
    bridgeExtensions: [...TenTapStartKit, CoreBridge.configureCSS(EDITOR_CSS)],
  });
  const editorState = useBridgeState(editor);
  const html = useEditorContent(editor, { type: 'html' });

  // A WebView editor can't paint instantly (it boots a JS runtime + the TipTap bundle,
  // and remounts once on iOS), so the saved response — though already in memory — used to
  // stay hidden behind an empty "Write something …" cover until that boot finished. We
  // derive a fast, NATIVE plain-text preview of the existing HTML here (tags/entities
  // stripped, line breaks + bullets kept) and show it in the cover instead, so the text is
  // on screen the instant the screen mounts. The live editor (identical text) then takes
  // over seamlessly when it's ready. Pure JS/RN — same on iOS + Android. Computed once per
  // initialHtml so per-keystroke re-renders (editorState/html) don't re-run it.
  const initialText = useMemo(() => {
    if (!initialHtml) return '';
    return initialHtml
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(?:p|div|h[1-6]|li|blockquote|pre)>/gi, '\n')
      .replace(/<li[^>]*>/gi, '• ')
      .replace(/<[^>]*>/g, '')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&#39;/gi, "'")
      .replace(/&quot;/gi, '"')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }, [initialHtml]);

  // Let the parent dismiss the keyboard on an outside tap — the editor is a WebView, so
  // a tap elsewhere can't blur it the way it blurs a native TextInput; the parent calls
  // this to blur it explicitly.
  useImperativeHandle(ref, () => ({ blur: () => editor.blur() }), [editor]);

  // iOS flicker fix: TenTap remounts its WebView once, right after the first load, as a
  // workaround for a react-native-webview blank-view bug (RichText.tsx → the `key` swap
  // to 'webview_reloaded'). That remount tears down the painted editor and reloads it —
  // the flash. We hold a static, identical-looking cover over the field until the load
  // that FOLLOWS the remount (the 2nd load on iOS; Android loads once and never remounts),
  // so the remount happens invisibly. A short settle lets the editor paint before the
  // cover lifts; a safety timer guarantees the cover can never get stuck.
  const [contentReady, setContentReady] = useState(false);
  const loadsRef = useRef(0);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const onWebviewLoad = (): void => {
    loadsRef.current += 1;
    if (loadsRef.current >= (Platform.OS === 'ios' ? 2 : 1)) {
      timersRef.current.push(setTimeout(() => setContentReady(true), 120));
    }
  };
  useEffect(() => {
    timersRef.current.push(setTimeout(() => setContentReady(true), 2000));
    const timers = timersRef.current;
    return () => timers.forEach(clearTimeout);
  }, []);

  // Report content upward without re-subscribing when the parent's callback changes.
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  useEffect(() => {
    if (html != null) onChangeRef.current(html);
  }, [html]);

  return (
    <View style={styles.wrap}>
      <View style={styles.toolbarWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="always"
          contentContainerStyle={styles.toolbar}
        >
          {BUTTONS.map((b) => {
            const on = b.active(editorState);
            return (
              <Touchable
                key={b.key}
                accessibilityLabel={b.key}
                onPress={() => b.run(editor)}
                style={[styles.btn, on ? styles.btnOn : null]}
              >
                <Text style={[styles.btnText, on ? styles.btnTextOn : null]}>{b.label}</Text>
              </Touchable>
            );
          })}
        </ScrollView>
      </View>
      <View style={[styles.editor, { minHeight }]}>
        {/* nestedScrollEnabled (Android): without it the WebView swallows every vertical
            drag that starts over the editor, so the page behind it could not be scrolled at
            all — the field looked stuck. With it, the WebView scrolls its own content first
            and hands the gesture to the parent ScrollView at its bounds. RichText extends
            WebViewProps and spreads them onto the WebView. No-op on iOS. */}
        <RichText editor={editor} onLoad={onWebviewLoad} nestedScrollEnabled />
        {!contentReady ? (
          <View style={styles.loadCover} pointerEvents="none">
            {initialText ? (
              <RichTextPreview html={initialHtml ?? ''} />
            ) : (
              <Text style={styles.loadPlaceholder}>Write something …</Text>
            )}
          </View>
        ) : null}
      </View>
    </View>
  );
});
RichTextEditor.displayName = 'RichTextEditor';

const styles = StyleSheet.create({
  wrap: {
    borderWidth: 1.5,
    borderColor: T.line,
    borderRadius: 12,
    backgroundColor: T.surface,
    overflow: 'hidden',
  },
  // The divider must span the full field width, so it lives on a full-width View wrapper.
  // On the horizontal ScrollView's contentContainer it only spanned the buttons — a
  // partial line on iOS and nothing on Android.
  toolbarWrap: {
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 7,
  },
  btn: {
    minWidth: 34,
    height: 32,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnOn: { backgroundColor: PT.soft, borderColor: PT.solid },
  btnText: { fontSize: 13, fontFamily: FONTS.sansBold, color: T.muted },
  btnTextOn: { color: PT.ink },
  editor: { backgroundColor: T.surface },
  // Static stand-in shown over the field until the editor finishes loading (through the
  // iOS remount). Matches the real empty state — same surface, same Inter placeholder at
  // the same 12/14 padding — so lifting it is seamless and there's no visible flicker.
  loadCover: { ...StyleSheet.absoluteFillObject, backgroundColor: T.surface },
  loadPlaceholder: {
    paddingTop: 12,
    paddingLeft: 14,
    fontFamily: FONTS.sans,
    fontSize: 14,
    lineHeight: 22,
    color: T.mutedSoft,
  },
  // Native preview of the existing response shown in the cover while the WebView boots.
  // Mirrors the editor content's metrics (Inter 14 / lineHeight 22 / 12·14 padding / ink)
  // so the live editor paints over it with no visible jump. Right padding lets it wrap the
  // same way; overflow past the field is clipped by `wrap`'s overflow:hidden (transient).
  loadContent: {
    paddingTop: 12,
    paddingLeft: 14,
    paddingRight: 14,
    fontFamily: FONTS.sans,
    fontSize: 14,
    lineHeight: 22,
    color: T.ink,
  },
});
