// Rich-text editor for the checkpoint Written Response. A thin adapter over the shared
// @core Froala editor (RichTextEditor) — it replaces the previous TenTap/TipTap WebView
// editor while keeping this file's public contract byte-identical, so SubmitView is
// untouched:
//   props  { initialHtml?, onChange:(html)=>void, minHeight? }
//   handle { blur():void }   ← dismisses the keyboard on an outside tap / scroll
//
// Output stays HTML (matches the web's submit_checkpoint `abstract` payload). The @core
// editor is theme-agnostic and takes a token palette; we build one from the Projects
// module theme (plum) so the toolbar/field match the surrounding Projects screen while
// reusing the shared editor's design + behaviour.
//
// ⚠️ WebView-based: run/tune on a device/simulator; can't be exercised by tsc/lint alone.
import { forwardRef, useImperativeHandle, useRef } from 'react';

import {
  RichTextEditor as CoreEditor,
  type RichTextEditorHandle as CoreHandle,
  type RichTextEditorTokens,
} from '@core/components';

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

// Trim the shared editor's toolset to what a written response needs: no inline image (the
// response carries no image payload), no video embed, no raw-HTML source view.
const RTE_HIDDEN_TOOLS = ['image', 'sheet:video', 'codeView'];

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

  // Forward the projects blur() contract to the core editor's blur (dismisses the keyboard
  // on an outside tap / scroll drag — a WebView doesn't blur on an outside tap by itself).
  useImperativeHandle(ref, () => ({ blur: () => coreRef.current?.blur() }), []);

  return (
    <CoreEditor
      ref={coreRef}
      value={initialRef.current}
      onChange={onChange}
      placeholder="Write something …"
      tokens={RTE_TOKENS}
      hiddenTools={RTE_HIDDEN_TOOLS}
      height={minHeight}
    />
  );
});
RichTextEditor.displayName = 'RichTextEditor';
