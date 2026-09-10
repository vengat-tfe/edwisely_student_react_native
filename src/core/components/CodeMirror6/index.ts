// CodeMirror 6 running inside a WebView — the app's code editor (SGC-24).
//
// Promoted to @core when the GoCode module needed the same editor the coding-assessment test
// screen uses. Theme-agnostic: the palette is passed IN, so each prototype-driven module keeps
// its own exact colours (same contract as RichHtml / RichTextEditor / SymbolBar).
export { CodeMirrorEditor } from './CodeMirrorEditor';
export type { CodeMirrorEditorHandle } from './CodeMirrorEditor';
export type { CodeMirrorLanguage, CodeMirrorTheme, CodeMirrorFonts } from './codeMirrorHtml';
