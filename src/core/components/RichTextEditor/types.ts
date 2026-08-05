// Shared types + wire protocol for the RN <-> WebView (Froala) bridge behind
// <RichTextEditor />. Froala is a *web* editor with no native RN build, so it runs
// inside a WebView; the app talks to it only through the ref handle + callbacks.
//
//  - Web -> RN : the page calls window.ReactNativeWebView.postMessage(JSON.stringify(BridgeMessage))
//  - RN -> Web : RN calls webviewRef.injectJavaScript(...) -> window.__rte.*

import type { ViewStyle } from 'react-native';

/** Message kinds the WebView posts back up to React Native. */
export enum BridgeEvent {
  /** Froala finished initializing; editor is interactive. payload: { version } */
  READY = 'READY',
  /** Content changed (Froala `contentChanged`). payload: { html } */
  CHANGE = 'CHANGE',
  /** Response to a getHtml() request. payload: { requestId, html } */
  HTML = 'HTML',
  /** A named lifecycle event fired (e.g. overlay open/close, image-request). payload: { name, ... } */
  EVENT = 'EVENT',
  /** Editing area gained focus. payload: {} */
  FOCUS = 'FOCUS',
  /** Editing area lost focus. payload: {} */
  BLUR = 'BLUR',
  /** Generic diagnostic log line from the page. payload: { message } */
  LOG = 'LOG',
  /** Something threw inside the page. payload: { message } */
  ERROR = 'ERROR',
}

export interface BridgeMessage<T = Record<string, unknown>> {
  type: BridgeEvent;
  payload: T;
}

/**
 * Colors the WebView chrome consumes. A `@core` component cannot import a module's
 * theme (ESLint boundary), so the palette is passed IN — the same pattern the core
 * QuestionPicker uses. A module maps its own tokens onto these (e.g. Objective
 * Assessment passes oaColors). All values are plain CSS colors (hex/rgba).
 */
export interface RichTextEditorTokens {
  colors: {
    surface: string;
    surfaceAlt: string;
    ink: string;
    ink2: string;
    muted: string;
    mutedSoft: string;
    line: string;
    chip: string;
    primary: string;
    /** Faint primary tint — toolbar "on" background (e.g. primary @ 8%). */
    primarySoft: string;
    /** Stronger primary — focus-ring border (e.g. primary @ 38%). */
    primaryBorder: string;
  };
  /** fr-box border radius (px). Default 11. */
  boxRadius?: number;
  /** Editor content font size (px). Default 14. */
  fontSizePx?: number;
}

/** Imperative handle exposed by <RichTextEditor /> via ref. */
export interface RichTextEditorHandle {
  /** Replace the editor content. */
  setHtml: (html: string) => void;
  /** Resolve with the current editor HTML. */
  getHtml: () => Promise<string>;
  /** Run a Froala command (bold, italic, undo, …); optional value arg. */
  exec: (cmd: string, value?: string) => void;
  /** Focus the editing area. */
  focus: () => void;
  /** Blur the editing area (resigns first responder → dismisses the OS keyboard). */
  blur: () => void;
  /** Close the topmost in-editor overlay (a sheet), if any. */
  closeOverlay: () => void;
}

export interface RichTextEditorProps {
  /** Controlled HTML value. Applied as the initial content; see caret-safe note in the component. */
  value: string;
  /** Fires on every content change with the serialized HTML. */
  onChange: (html: string) => void;
  /** Empty-state placeholder. */
  placeholder?: string;
  /** Palette for the toolbar/editor chrome. Omit for a neutral default. */
  tokens?: RichTextEditorTokens;
  /**
   * When provided, the in-editor image tool asks RN to pick an image (instead of
   * the WebView's own file input). Return a local URI or a data: URI; the component
   * inlines it into the content so it always renders. Return null to cancel.
   */
  onRequestImage?: () => Promise<string | null>;
  /**
   * Toolbar action ids to omit (e.g. `'sheet:video'`, `'codeView'`, `'codeBlock'`).
   * The button is dropped from the toolbar; a group left empty collapses (no dangling
   * separator). Lets a consumer trim the toolset to what its use-case needs while the
   * core component keeps the full default set.
   */
  hiddenTools?: string[];
  /** Total WebView height in px (toolbar + editing area). Default 210. */
  height?: number;
  /** Froala license key. Empty ⇒ trial mode. */
  licenseKey?: string;
  /** Focus the editing area as soon as Froala initializes (for tap-to-edit mounts). */
  autoFocus?: boolean;
  /** Fires once Froala initializes. */
  onReady?: (version: string) => void;
  /** Fires when the editing area gains focus. */
  onFocus?: () => void;
  /**
   * Fires when the editing area loses focus. NOTE: opening a native tool-sheet or the
   * image picker transiently blurs the WebView; the component suppresses `onBlur`
   * while either is active, so this only fires on a real tap-away.
   */
  onBlur?: () => void;
  /** Every bridge message (logs, overlay state, errors). */
  onEvent?: (message: BridgeMessage) => void;
  style?: ViewStyle;
}
