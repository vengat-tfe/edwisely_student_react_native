/**
 * LaTeX text helpers for shared PPT Engine decks — the same helpers the Faculty
 * app's PPT Engine uses, so a deck typesets math identically for faculty and student.
 *
 * Backend-generated formula blocks / prose sometimes carry LaTeX (e.g.
 * `\(E = mc^2\)`, `$$A = \frac{z_{11}}{z_{21}}$$`). Plain <Text> can't lay out
 * fractions / subscripts / Greek, so anything math-bearing is typeset with KaTeX
 * (see `components/MathText`). These helpers detect math and provide a readable
 * plain-text fallback for undelimited / unparseable snippets.
 */
const ESC = String.fromCharCode(0x1b); // ANSI escape (control) byte

// Junk control + replacement chars that leak into generated text. Built via
// new RegExp with string escapes so no literal control byte sits in this source.
/* eslint-disable no-control-regex -- intentional: strip junk control/replacement chars */
const JUNK = new RegExp(
  '[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F-\\u009F\\u2400-\\u2426\\uFFFC\\uFFFD]',
  'g',
);
/* eslint-enable no-control-regex */

/** Strip ANSI escapes + junk control chars that leak into generated text. */
export const stripAnsi = (s: string): string =>
  s
    .replace(new RegExp(ESC + '\\[[0-9;]*[A-Za-z]', 'g'), '')
    .replace(/\\u001b\[[0-9;]*[A-Za-z]/g, '')
    .replace(new RegExp(ESC, 'g'), '')
    .replace(/\\u001b/g, '')
    .replace(JUNK, '');

/** Convert a LaTeX snippet to readable plain text (fallback when KaTeX fails). */
export const latexToReadable = (s: string): string =>
  stripAnsi(s)
    .replace(/\\\(|\\\)|\\\[|\\\]|\$\$|\$/g, '') // delimiters
    .replace(/\\begin\{[a-z]*matrix\}/gi, '[')
    .replace(/\\end\{[a-z]*matrix\}/gi, ']')
    .replace(/\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '($1)/($2)')
    .replace(/\\sqrt\s*\{([^{}]*)\}/g, '√($1)')
    .replace(/\\ddot\s*\{([^{}]*)\}/g, '$1̈')
    .replace(/\\dot\s*\{([^{}]*)\}/g, '$1̇')
    .replace(/\\hat\s*\{([^{}]*)\}/g, '$1̂')
    .replace(/\\bar\s*\{([^{}]*)\}/g, '$1̄')
    .replace(/\\vec\s*\{([^{}]*)\}/g, '$1⃗')
    .replace(
      /\\(?:text|textbf|textit|textrm|emph|mathrm|mathbf|mathit|mathbb|mathcal|mathsf|mathfrak|boldsymbol|operatorname)\s*\{([^{}]*)\}/g,
      '$1',
    )
    .replace(/\\lceil|\\rceil|\\lfloor|\\rfloor/g, '')
    .replace(/\^\{?2\}?/g, '²')
    .replace(/\^\{?3\}?/g, '³')
    .replace(/[_^]\{([^{}]*)\}/g, '$1')
    .replace(/[_^]([A-Za-z0-9])/g, '$1')
    .replace(/\\Omega/g, 'Ω')
    .replace(/\\Delta/g, 'Δ')
    .replace(/\\alpha/g, 'α')
    .replace(/\\beta/g, 'β')
    .replace(/\\theta/g, 'θ')
    .replace(/\\lambda/g, 'λ')
    .replace(/\\omega/g, 'ω')
    .replace(/\\mu/g, 'µ')
    .replace(/\\pi/g, 'π')
    .replace(/\\times/g, '×')
    .replace(/\\cdot/g, '·')
    .replace(/\\leq/g, '≤')
    .replace(/\\geq/g, '≥')
    .replace(/\\approx/g, '≈')
    .replace(/\\pm/g, '±')
    .replace(/\\(?:to|rightarrow|implies|Rightarrow)/g, '→')
    .replace(/\\(?:gets|leftarrow|Leftarrow)/g, '←')
    .replace(/\\(?:leftrightarrow|iff|Leftrightarrow)/g, '↔')
    .replace(/\\infty/g, '∞')
    .replace(/\\gamma/g, 'γ')
    .replace(/\\delta/g, 'δ')
    .replace(/\\(?:varepsilon|epsilon)/g, 'ε')
    .replace(/\\sigma/g, 'σ')
    .replace(/\\(?:varphi|phi)/g, 'φ')
    .replace(/\\Gamma/g, 'Γ')
    .replace(/\\Sigma/g, 'Σ')
    .replace(/\\div/g, '÷')
    .replace(/\\(?:neq|ne)\b/g, '≠')
    .replace(/\\equiv/g, '≡')
    .replace(/\\partial/g, '∂')
    .replace(/\\sum/g, 'Σ')
    .replace(/\\prod/g, 'Π')
    .replace(/\\(?:int|oint)/g, '∫')
    .replace(/\\(?:cdots|ldots|dotsc|dotsb|dots)/g, '…')
    .replace(
      /\\(arcsin|arccos|arctan|sinh|cosh|tanh|sin|cos|tan|cot|sec|csc|log|ln|exp|lim|max|min|det|dim|deg|gcd|arg|sup|inf|mod)\b/g,
      '$1',
    )
    .replace(
      /\\(?:left|right|bigl|bigr|big|Bigl|Bigr|Big|biggl|biggr|bigg|Biggl|Biggr|Bigg)\b/g,
      '',
    )
    .replace(/\\([%#&_])/g, '$1')
    .replace(/\\(?:quad|qquad)/g, '  ')
    .replace(/\\[,;!:> ]/g, ' ')
    .replace(/\\\\/g, '; ')
    .replace(/&/g, ', ')
    .replace(/\\[a-zA-Z]+/g, '')
    .replace(/\\/g, '')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Does the string carry backslash math delimiters (\( \) or \[ \])? */
export const hasDelimiters = (s: string): boolean => /\\[()[\]]/.test(s);

/** Does the string carry dollar math delimiters ($…$ or $$…$$)? */
export const hasDollarMath = (s: string): boolean => /\$\$?[^$\n]+\$\$?/.test(s);

/** Cheap detector: any LaTeX (delimited or bare commands) we might typeset. */
export const hasMath = (s: string | null | undefined): boolean =>
  !!s && /\\[([]|\\\]|\\\)|\\[a-zA-Z]+|[_^]\{/.test(s);

/**
 * Should this string be sent to KaTeX (the WebView) rather than plain text?
 * True when it has real delimiters (\(…\) / \[…\] / $…$ / $$…$$) that KaTeX's
 * auto-render can find. Undelimited stray LaTeX is handled via latexToReadable.
 */
export const shouldTypeset = (s: string): boolean => hasDelimiters(s) || hasDollarMath(s);

/** Convert `\(…\)` → `$…$` and `\[…\]` → `$$…$$` for KaTeX auto-render. */
export const toDollarDelimiters = (s: string): string =>
  s.replace(/\\\[/g, '$$$$').replace(/\\\]/g, '$$$$').replace(/\\\(/g, '$').replace(/\\\)/g, '$');
