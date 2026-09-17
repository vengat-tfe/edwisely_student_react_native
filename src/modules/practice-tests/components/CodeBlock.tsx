// Read-only syntax-highlighted code panel for question / solution snippets.
//
// Reuses the SAME editor the coding-assessment module uses
// (`@rivascva/react-native-code-editor` — see CodingAssessmentTestScreen), so a Java snippet in a
// practice test is coloured exactly like one in a coding test. Read-only: no caret, no keyboard.
//
// ⚠️ PLATFORM: identical on iOS + Android — the editor renders native <Text> spans (no WebView).
// The only platform note is the default monospace face, which we override with FONTS.mono on both.
import { memo, useMemo, useState, type ComponentProps } from 'react';
import { Dimensions, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import CodeEditor, { CodeEditorSyntaxStyles } from '@rivascva/react-native-code-editor';

import { FONTS } from '../theme';

const FONT_SIZE = 12.5;
const LINE_HEIGHT = 19;
const PADDING = 12;
// Line numbers are OFF. The editor's gutter width is a fixed 1.75×fontSize (≈22px) that CANNOT fit
// a 2-digit number at this font size, so "11"/"12"/"15" wrapped to two stacked digits — which both
// inflated those rows (the big vertical gaps) and made the real content taller than our height
// measurement (so the last lines were clipped / "not fully visible"). The web result page shows no
// line numbers either, so dropping them matches the design AND removes both bugs at the source.

// atomOneDark with every italic stripped. Same reasoning as coding-assessment: Inter/JetBrains
// Mono ship no italic face here, so `fontStyle:'italic'` would be SYNTHESISED (faux-oblique) and
// the comment lines would drift out of metric alignment with the rest of the panel.
const SYNTAX_STYLE = Object.fromEntries(
  Object.entries(CodeEditorSyntaxStyles.atomOneDark).map(([key, val]) => [
    key,
    val && typeof val === 'object' && (val as { fontStyle?: string }).fontStyle
      ? { ...val, fontStyle: 'normal' as const }
      : val,
  ]),
) as typeof CodeEditorSyntaxStyles.atomOneDark;

const BG = '#282C34'; // atomOneDark's own background — keeps the panel self-consistent.

// Derived from the component's own prop type, so an unsupported id can't reach the highlighter.
type Lang = ComponentProps<typeof CodeEditor>['language'];

/** `language-xxx` / `lang-xxx` / `brush: xxx` class tags → a supported highlighter id. An id NOT
 *  in this map falls through to sniffing rather than being passed along blindly. */
const TAG_TO_LANG: Record<string, Lang> = {
  java: 'java',
  js: 'javascript',
  javascript: 'javascript',
  ts: 'typescript',
  typescript: 'typescript',
  py: 'python',
  python: 'python',
  c: 'c',
  'c++': 'cpp',
  cpp: 'cpp',
  'c#': 'csharp',
  cs: 'csharp',
  csharp: 'csharp',
  sh: 'bash',
  bash: 'bash',
  shell: 'shell',
  sql: 'sql',
  kotlin: 'kotlin',
  swift: 'swift',
  go: 'go',
  php: 'php',
  ruby: 'ruby',
  rust: 'rust',
  scala: 'scala',
  perl: 'perl',
  r: 'r',
  html: 'xml',
  xml: 'xml',
  css: 'css',
  json: 'json',
  text: 'plaintext',
  plaintext: 'plaintext',
};

/** Pick the highlighter language for a snippet. Faculty rarely tag the block, so the fallback
 *  sniffs a few unmistakable markers and lands on Java — the dominant language in this question
 *  bank — when nothing matches. A wrong guess only costs colouring accuracy; the code itself
 *  still renders verbatim. */
export const detectLang = (hint: string, code: string): Lang => {
  const tagged = /(?:language|lang|brush:?)[-\s]([a-z0-9+#]+)/i.exec(hint);
  const mapped = tagged?.[1] ? TAG_TO_LANG[tagged[1].toLowerCase()] : undefined;
  if (mapped) return mapped;
  if (/#include\b|\bstd::|\bcout\s*<</.test(code)) return 'cpp';
  if (/^\s*(?:def|import|from|class)\s+\w+.*:\s*$/m.test(code) || /\bprint\s*\(/.test(code))
    return 'python';
  if (/\bSystem\.out\.|\bpublic\s+(?:static\s+)?(?:void|class)\b|\bString\[\]/.test(code))
    return 'java';
  if (/\bconsole\.log\b|=>|\bfunction\s*\(|\b(?:let|const|var)\s+\w+\s*=/.test(code))
    return 'javascript';
  if (/\bSELECT\b[\s\S]*\bFROM\b/i.test(code)) return 'sql';
  return 'java';
};

export interface CodeBlockProps {
  code: string;
  /** Class attribute (or any string) that may carry a `language-xxx` hint. */
  langHint?: string;
}

/** Rough height before the real measurement lands — line count with a monospace char-per-line
 *  estimate for wrapping. Only ever an INITIAL value: onLayout corrects it on the next frame. Its
 *  job is to make sure the panel is never zero-height, so a snippet can't silently vanish if the
 *  measuring pass is delayed or never fires. */
const estimateHeight = (body: string): number => {
  const inner = Dimensions.get('window').width - 32 - PADDING * 2;
  const perLine = Math.max(8, Math.floor(inner / (FONT_SIZE * 0.6))); // ~0.6em advance, monospace
  const rows = body.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / perLine)), 0);
  return rows * LINE_HEIGHT;
};

/** The editor sizes itself from `style.height` and its inner scroll view is `height:'100%'`, so it
 *  CANNOT auto-size to content — with no height it collapses to nothing, and with a guessed one it
 *  clips (the editor passes scrollEnabled={false}). So we measure: an invisible <Text> using the
 *  panel's exact font metrics and horizontal padding wraps identically to the rendered lines, and
 *  its onLayout height (+ vertical padding) is what we hand the editor. Until that lands we use
 *  estimateHeight, so the panel always has a sane size and the code is never invisible. */
export const CodeBlock = memo(function CodeBlock({ code, langHint = '' }: CodeBlockProps) {
  const body = code.replace(/\s+$/, '');
  const language = useMemo(() => detectLang(langHint, body), [langHint, body]);

  // Height is stored WITH the code it was measured for, so a different snippet can never render at
  // the previous one's height — it falls back to the estimate and remeasures instead of clipping.
  const [m, setM] = useState<{ code: string; h: number }>({ code: '', h: 0 });
  const measured = m.code === body ? m.h : 0;
  const contentH = measured || estimateHeight(body);

  // TWO heights, deliberately:
  //  • visibleHeight — what the panel actually occupies: the code + its top/bottom padding.
  //  • editorHeight  — what we hand the editor: GENEROUSLY taller. The editor overlays a
  //    multiline TextInput on the highlighted layer; if the box is even slightly shorter than the
  //    real content (the library appends a trailing "\n\n", and the input layer's line-height can
  //    differ from the highlighter's), iOS auto-scrolls that TextInput to fit — which pushed the
  //    FIRST lines off the top (the "code is scrolled, top not visible" bug). Making the editor
  //    taller than any possible content means it never needs to scroll, so line 1 stays put. The
  //    extra blank tail is then clipped by the visibleHeight wrapper (overflow:hidden), so it isn't
  //    seen as dead space. Result: top anchored, no trailing gap.
  const visibleHeight = contentH + PADDING * 2;
  const editorHeight = visibleHeight + LINE_HEIGHT * 3;

  // Editor mounted ONLY once the true height is known — otherwise it mounts at the estimate and,
  // if that's short, scrolls before correcting.
  const onMeasure = (e: LayoutChangeEvent): void => {
    const h = Math.ceil(e.nativeEvent.layout.height);
    if (h > 0 && (m.code !== body || m.h !== h)) setM({ code: body, h });
  };

  return (
    <View style={styles.wrap}>
      {/* Measuring pass — laid out but never painted (opacity 0, absolute so it adds no height). */}
      <Text style={styles.measure} onLayout={onMeasure}>
        {body}
      </Text>
      {/* Clips the editor's generous tail to the real content height. overflow:hidden here (not
          only on the card) so the extra editor height never shows as a gap.
          pointerEvents:'none' — the editor keeps a full-bleed TextInput mounted even when
          read-only, which would otherwise swallow drags meant for the question's ScrollView (and
          taps meant for an option row's Touchable). */}
      <View pointerEvents="none" style={{ height: visibleHeight, overflow: 'hidden' }}>
        {measured > 0 ? (
          <CodeEditor
            // The editor is UNCONTROLLED (useState(initialValue)) — it ignores a changed
            // initialValue, so a new snippet needs a remount to actually show.
            key={body}
            language={language}
            syntaxStyle={SYNTAX_STYLE}
            showLineNumbers={false}
            readOnly
            // THE fix for "code opens scrolled, top lines hidden": the library defaults
            // autoFocus to TRUE, so on mount its (invisible, read-only) TextInput focuses, iOS
            // scrolls the focused multiline field, and the editor's onScroll handler mirrors that
            // offset onto the visible highlighted layer via scrollTo — which works even though the
            // highlighter has scrollEnabled=false. No focus ⇒ no scroll ⇒ line 1 stays at the top.
            autoFocus={false}
            contextMenuHidden
            initialValue={body}
            style={{
              fontFamily: FONTS.mono,
              fontSize: FONT_SIZE,
              highlighterLineHeight: LINE_HEIGHT,
              padding: PADDING,
              backgroundColor: BG,
              height: editorHeight,
            }}
          />
        ) : null}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { borderRadius: 10, overflow: 'hidden', backgroundColor: BG },
  // Horizontal padding matches the editor's (padding:PADDING, no line-number gutter) so this Text
  // wraps at the SAME width as the rendered code — otherwise the measured height under-counts
  // wrapped lines and the panel clips.
  measure: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    opacity: 0,
    paddingHorizontal: PADDING,
    fontFamily: FONTS.mono,
    fontSize: FONT_SIZE,
    lineHeight: LINE_HEIGHT,
  },
});
