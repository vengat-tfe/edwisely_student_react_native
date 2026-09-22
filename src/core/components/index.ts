export { Screen } from './Screen';
export { Button } from './Button';
export { Touchable } from './Touchable';
export type { ButtonVariant } from './Button';
export { Input } from './Input';
export { Loader } from './Loader';
export { LoadingOverlay } from './LoadingOverlay';
export { Skeleton } from './Skeleton';
export { Modal } from './Modal';
export { EmptyState } from './EmptyState';
export { ErrorState } from './ErrorState';
export { ErrorBoundary } from './ErrorBoundary';
export { OfflineBanner } from './OfflineBanner';
export { ErrorAlert } from './ErrorAlert';
export { GlobalErrorHost } from './GlobalErrorHost';
export { ToastHost } from './ToastHost';
export { DialogHost } from './DialogHost';
export { LoaderHost } from './LoaderHost';
export { NotificationBanner } from './NotificationBanner';
export { FacultyEndedNotice } from './FacultyEndedNotice';
export type { FacultyEndedVariant } from './FacultyEndedNotice';
export { ExamCallOverlay } from './ExamCallOverlay';
export type { ExamCallPhase } from './ExamCallOverlay';
// iOS Guided Access helpers (all no-ops / pass-through on Android).
export { GuidedAccessGuide } from './GuidedAccessGuide';
export type { GuidedAccessGuideVariant } from './GuidedAccessGuide';
export { GuidedAccessSetupPanel } from './GuidedAccessSetupPanel';
export {
  GuidedAccessExitHost,
  GuidedAccessExamMarker,
  GuidedAccessIntroMarker,
} from './GuidedAccessExitHost';
export { WebViewScreen } from './WebViewScreen';
export { DateTimeModal } from './DateTimeModal';

// Code-editor symbol strip for above the keyboard. Theme-agnostic — the palette is passed in,
// so each module keeps its own exact colours. Used by coding-assessment and gocode.
export { SymbolBar } from './SymbolBar';
export type { SymbolBarColors, SymbolBarFonts, CaretDirection } from './SymbolBar';
export { CodeMirrorEditor } from './CodeMirror6';
export type {
  CodeMirrorEditorHandle,
  CodeMirrorLanguage,
  CodeMirrorTheme,
  CodeMirrorFonts,
} from './CodeMirror6';

// Rich text: Froala WebView editor (authoring) + react-native-render-html renderer
// (display). Theme-agnostic — palettes/fonts are passed IN as tokens.
export { RichTextEditor, RichTextField, RichTextFieldGroup, BridgeEvent } from './RichTextEditor';
export type {
  RichTextEditorProps,
  RichTextEditorHandle,
  RichTextEditorTokens,
  RichTextFieldProps,
  BridgeMessage,
} from './RichTextEditor';
export { RichHtml, prefetchHtmlImageRatios, prefetchImageUrl } from './RichHtml';
export type { RichHtmlProps, RichHtmlFonts, RichHtmlColors } from './RichHtml';
