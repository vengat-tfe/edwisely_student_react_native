// `react-syntax-highlighter` ships no types and the repo doesn't pull @types for it, so this
// declares ONLY the surface the code editors use: the component with a custom `renderer`
// (which is how it renders to React Native <Text> instead of DOM nodes).
//
// The package is not listed in package.json — it arrives with
// `@rivascva/react-native-code-editor` (a declared dependency, used by the coding-assessment
// test screen), which is why it resolves. Worth promoting to an explicit dependency if a
// module ever imports it without that library also being installed.
declare module 'react-syntax-highlighter' {
  import type { ComponentType, ElementType, ReactNode } from 'react';

  /** hast node, as the custom renderer receives it (one top-level row per code line). */
  interface HighlighterNode {
    children?: HighlighterNode[];
    properties?: { className?: string[] };
    tagName?: string;
    type?: string;
    value?: string;
  }

  interface HighlighterProps {
    /** highlight.js language id, e.g. 'python' | 'cpp' | 'plaintext'. */
    language?: string;
    /** Token class → style map (an hljs theme). */
    style?: Record<string, unknown>;
    customStyle?: Record<string, unknown>;
    /** Replaced with a host component (a RN View) to keep the output off the DOM. The
     *  library hands these web style props, so they can't be narrowed to ViewProps. */
    PreTag?: ElementType;
    CodeTag?: ElementType;
    showLineNumbers?: boolean;
    wrapLines?: boolean;
    /** Given a `renderer`, the library turns `wrapLines` on, so `rows` are code LINES. */
    renderer?: (params: {
      rows: HighlighterNode[];
      stylesheet: Record<string, unknown>;
      useInlineStyles: boolean;
    }) => ReactNode;
    children?: string;
  }

  const SyntaxHighlighter: ComponentType<HighlighterProps>;
  export default SyntaxHighlighter;
  export type { HighlighterNode, HighlighterProps };
}
