// Rich-text editor for the checkpoint Written Response. A thin adapter over the shared
// @core Froala editor (RichTextEditor).
//
//   props  { initialHtml?, onChange:(html)=>void, minHeight? }
//   handle { blur():void }   ← dismisses the keyboard on an outside tap / scroll
//
// Output stays HTML (matches the web's submit_checkpoint `abstract` payload). The @core
// editor is theme-agnostic and takes a token palette; we build one from the Projects
// module theme (plum) so the toolbar/field match the surrounding Projects screen.
//
// ── Instant, flicker-free launch ────────────────────────────────────────────────
// The @core editor is Froala inside a WebView. A WebView can't paint on frame 1 and boots
// in visible stages (a spinner while its assets load → a blank page → Froala init → the
// saved HTML appears), which read as slowness + flicker on revisit. So we cover the whole
// editor box with a PIXEL-MATCHED native placeholder (a @core RichHtml render of the saved
// response — no WebView, paints immediately) and keep it up until the editor fires onReady.
// By then the WebView has initialized with its content baked in (buildEditorHtml seeds
// initialHtml), so we cross-fade the placeholder out and the live editor is already
// populated — no blank flash, no shift. The placeholder mirrors the editor's exact chrome
// (surface box, 40px toolbar strip, 11/12 content padding) so the swap is invisible.
// autoFocus is left OFF, so the keyboard stays down until the student actually taps the field.
//
// ⚠️ WebView-based: run/tune on a device/simulator; can't be exercised by tsc/lint alone.
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  RichTextEditor as CoreEditor,
  type RichTextEditorHandle as CoreHandle,
  type RichTextEditorTokens,
} from '@core/components';

import { pickEditorImage } from './pickers';
import { RichTextView } from './RichTextView';
import { ORANGE, PRIMARY, T } from './theme';

// Projects (plum) palette mapped onto the shared editor's tokens. Module-scoped = stable
// ref, so the WebView editor page isn't rebuilt on every render.
const RTE_TOKENS: RichTextEditorTokens = {
  colors: {
    surface: T.surface,
    surfaceAlt: T.surfaceAlt,
    ink: T.ink,
    ink2: T.ink,
    muted: T.muted,
    mutedSoft: T.mutedSoft,
    line: T.line,
    chip: T.chip,
    primary: PRIMARY,
    primarySoft: ORANGE.soft,
    primaryBorder: '#B79BC2', // plum-tinted focus ring
  },
  boxRadius: 12,
  fontSizePx: 14,
};

// Trim the shared editor's toolset to what a written response needs: no video embed, no
// raw-HTML source view. The Image tool IS kept (ISS_26 — web's editor has it): it asks RN for
// a camera/gallery pick (pickEditorImage) and the image is inlined into the response HTML.
const RTE_HIDDEN_TOOLS = ['sheet:video', 'codeView'];

// Editor chrome dimensions, mirrored 1:1 from the @core editor page CSS (editorHtml.ts) so the
// placeholder is indistinguishable from the resting editor:
//   • toolbar `.rte-tb` = 29px button + 5px×2 padding + 1px bottom border = 40px
//   • content `.fr-element` padding = 11px vertical / 12px horizontal
const TOOLBAR_H = 40;
const BOX_RADIUS = 12;

const PLACEHOLDER_TEXT = 'Write something …';

/** True when the HTML carries no actual content (an empty editor still emits `<p></p>`).
 *  Embedded media counts as content, so an image-only response still paints (#35). */
const isEmptyHtml = (html: string): boolean =>
  !/<(img|video|iframe|svg|table)\b/i.test(html) &&
  html
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, '')
    .trim().length === 0;

// Safety net: reveal the live editor even if onReady never arrives, so the placeholder can't
// get stuck over a broken WebView.
const READY_FALLBACK_MS = 2500;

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
>(({ initialHtml, onChange, minHeight = 240 }, ref) => {
  const coreRef = useRef<CoreHandle>(null);
  // Seed the controlled value ONCE (matches the previous editor's one-time initialContent).
  // Holding it in a ref keeps `value` a stable prop, so the core editor's caret-safe
  // controlled-sync never re-applies it while the student types — edits flow out via onChange.
  const initialRef = useRef(initialHtml ?? '');

  // Placeholder overlay: FULLY OPAQUE and shown until the WebView editor is ready, then removed
  // in one step. Deliberately NOT a cross-fade — while an opacity animation runs, the overlay
  // goes semi-transparent and the booting editor shows THROUGH it, so its placeholder and the
  // overlay's both appear at once (the doubled "Write something…"). A hard swap over an opaque
  // cover never exposes the editor mid-boot.
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    // Safety: reveal even if onReady never arrives, so a broken WebView can't stay covered.
    const t = setTimeout(() => setRevealed(true), READY_FALLBACK_MS);
    return () => clearTimeout(t);
  }, []);

  // Reveal a beat AFTER onReady: 'initialized' fires before Froala has actually painted the
  // toolbar/content, so a short settle lets the live editor rasterize behind the cover first —
  // then the swap shows a fully-formed editor instead of a blank frame.
  const onReady = (): void => {
    setTimeout(() => setRevealed(true), 120);
  };

  // Forward the projects blur() contract to the core editor's blur (dismisses the keyboard
  // on an outside tap / scroll drag — a WebView doesn't blur on an outside tap by itself).
  useImperativeHandle(ref, () => ({ blur: () => coreRef.current?.blur() }), []);

  const hasInitial = !isEmptyHtml(initialRef.current);

  return (
    <View style={{ height: minHeight }}>
      <CoreEditor
        ref={coreRef}
        value={initialRef.current}
        onChange={onChange}
        placeholder={PLACEHOLDER_TEXT}
        tokens={RTE_TOKENS}
        hiddenTools={RTE_HIDDEN_TOOLS}
        height={minHeight}
        onReady={onReady}
        onRequestImage={pickEditorImage}
      />
      {revealed ? null : (
        // Opaque cover over the booting editor. pointerEvents:'none' so an early tap passes
        // through to the editor (focus → keyboard) rather than being swallowed. Only saved
        // CONTENT is drawn here (instantly, natively); an EMPTY response draws nothing but the
        // chrome — otherwise the overlay's "Write something…" would collide with the editor's own.
        <View style={[StyleSheet.absoluteFill, styles.phBox]} pointerEvents="none">
          <View style={styles.phToolbar} />
          <View style={styles.phContent}>
            {hasInitial ? <RichTextView html={initialRef.current} /> : null}
          </View>
        </View>
      )}
    </View>
  );
});
RichTextEditor.displayName = 'RichTextEditor';

const styles = StyleSheet.create({
  // Mirrors `.rte` — the editor's resting box.
  phBox: {
    flex: 1,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: BOX_RADIUS,
    overflow: 'hidden',
  },
  // Mirrors `.rte-tb` — the toolbar strip (empty here; the real buttons arrive with the editor).
  phToolbar: {
    height: TOOLBAR_H,
    backgroundColor: T.surfaceAlt,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
  },
  // Mirrors `.fr-element` padding so the placeholder text lines up with the editor's text.
  phContent: { flex: 1, paddingTop: 11, paddingHorizontal: 12 },
});
