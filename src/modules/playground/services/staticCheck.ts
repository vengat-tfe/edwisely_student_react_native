// Offline syntax probe + compiler-message shaping for the SIMULATED runner.
//
// Verbatim port of the prototype's `pgStaticCheck` / `pgCompileMessage` / `pgPyTrace`. It is a
// deliberately shallow check — a missing Python colon, unbalanced brackets, a missing C-family
// semicolon — whose only job is to make an offline "Compile error" look and read like the real
// toolchain's, including the caret line and the "Jump to line N" targets parsed back out of it.
//
// None of this runs once a real engine is wired up: judge0 returns the compiler's own output.
import { langOf } from '../constants';
import type { LangId } from '../types';

export type StaticErrKind = 'colon' | 'unmatched' | 'unclosed' | 'semicolon';

export interface StaticErr {
  line: number;
  col: number;
  kind: StaticErrKind;
  ch?: string;
}

const HASH_COMMENT: LangId[] = ['python'];
/** Languages where `/…/` can be a regex literal rather than division — none of the four. */
const JS_LIKE: LangId[] = [];
const C_FAMILY: LangId[] = ['c', 'cpp', 'java'];
const CLOSERS: Record<string, string> = { ')': '(', ']': '[', '}': '{' };

/** 1-based line number of the first line matching `re`, or 1 (prototype `pgLineOf`). */
export const lineOf = (code: string, re: RegExp): number => {
  const i = code.split('\n').findIndex((l) => re.test(l));
  return i < 0 ? 1 : i + 1;
};

/** A Python traceback pointing at the line that matches `re` (prototype `pgPyTrace`). */
export const pyTrace = (code: string, re: RegExp, err: string): string => {
  const n = lineOf(code, re);
  const src = (code.split('\n')[n - 1] ?? '').trim();
  return `Traceback (most recent call last):\n  File "main.py", line ${n}, in <module>\n    ${src}\n${err}\n`;
};

export const staticCheck = (lang: LangId, code: string): StaticErr | null => {
  const lines = code.split('\n');
  const hashComment = HASH_COMMENT.includes(lang);

  if (lang === 'python') {
    for (let i = 0; i < lines.length; i++) {
      const t = (lines[i] ?? '').replace(/#.*$/, '').trim();
      if (
        /^(if|elif|else|for|while|def|class|try|except|finally|with)\b/.test(t) &&
        !t.includes(':') &&
        !/[\\(,]$/.test(t)
      ) {
        return { line: i + 1, col: (lines[i] ?? '').length + 1, kind: 'colon' };
      }
    }
  }

  const stack: { ch: string; line: number; col: number }[] = [];
  const jsLike = JS_LIKE.includes(lang);
  for (let i = 0; i < lines.length; i++) {
    const s = lines[i] ?? '';
    let q: string | null = null;
    for (let k = 0; k < s.length; k++) {
      const ch = s[k] ?? '';
      if (q) {
        if (ch === '\\') {
          k++;
          continue;
        }
        if (ch === q) q = null;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === '`') {
        q = ch;
        continue;
      }
      if (hashComment && ch === '#') break;
      if (!hashComment && ch === '/' && s[k + 1] === '/') break;
      // A regex literal is not a pair of brackets — skip to its closing slash.
      if (
        jsLike &&
        ch === '/' &&
        s[k + 1] !== '*' &&
        /(^|[(,=:[!&|?{};])\s*$/.test(s.slice(0, k))
      ) {
        let inClass = false;
        k++;
        for (; k < s.length; k++) {
          if (s[k] === '\\') {
            k++;
            continue;
          }
          if (s[k] === '[') inClass = true;
          else if (s[k] === ']') inClass = false;
          else if (s[k] === '/' && !inClass) break;
        }
        continue;
      }
      if ('([{'.includes(ch)) {
        stack.push({ ch, line: i + 1, col: k + 1 });
      } else if (CLOSERS[ch]) {
        const top = stack.pop();
        if (!top) return { line: i + 1, col: k + 1, kind: 'unmatched', ch };
        if (top.ch !== CLOSERS[ch])
          return { line: top.line, col: top.col, kind: 'unclosed', ch: top.ch };
      }
    }
  }
  if (stack.length) {
    const o = stack[stack.length - 1];
    if (o) return { line: o.line, col: o.col, kind: 'unclosed', ch: o.ch };
  }

  if (C_FAMILY.includes(lang)) {
    const re =
      /^\s*(return\b[^;{}]*[^;{}\s]|[A-Za-z_][\w[\].]*\s*(=|\+=|-=|\*=|\/=|\+\+|--)[^;{}]*[^;{},(\s]|(printf|scanf|puts|cout|cin|System\.out\.\w+|Console\.Write\w*)\b[^;{}]*[^;{}\s])\s*$/;
    for (let i = 0; i < lines.length; i++) {
      const t = (lines[i] ?? '').replace(/\/\/.*$/, '');
      if (re.test(t) && !/^\s*#/.test(t)) {
        return { line: i + 1, col: t.replace(/\s+$/, '').length + 1, kind: 'semicolon' };
      }
    }
  }
  return null;
};

/** Shape a {@link StaticErr} like the language's real compiler would print it. */
export const compileMessage = (lang: LangId, err: StaticErr, code: string): string => {
  const f = langOf(lang).file;
  const src = code.split('\n')[err.line - 1] ?? '';
  const n = err.line;
  const c = err.col;
  const caret = `${' '.repeat(Math.max(0, c - 1))}^`;

  if (lang === 'python') {
    const msg =
      err.kind === 'colon'
        ? "expected ':'"
        : err.kind === 'unclosed'
          ? `'${err.ch}' was never closed`
          : `unmatched '${err.ch}'`;
    const lead = src.length - src.trimStart().length;
    return `  File "main.py", line ${n}\n    ${src.trim()}\n    ${' '.repeat(
      Math.max(0, c - 1 - lead),
    )}^\nSyntaxError: ${msg}\n`;
  }
  if (lang === 'java') {
    const msg =
      err.kind === 'semicolon'
        ? "';' expected"
        : err.kind === 'unclosed'
          ? 'reached end of file while parsing'
          : 'class, interface, enum, or record expected';
    return `${f}:${n}: error: ${msg}\n${src}\n${caret}\n1 error\n`;
  }
  if (lang === 'c' || lang === 'cpp') {
    const closer = err.ch === '{' ? '}' : err.ch === '(' ? ')' : ']';
    const msg =
      err.kind === 'semicolon'
        ? "expected ';' before '}' token"
        : err.kind === 'unclosed'
          ? `expected '${closer}' at end of input`
          : `expected statement before '${err.ch}' token`;
    return `${f}: In function 'main':\n${f}:${n}:${c}: error: ${msg}\n ${String(n).padStart(
      4,
    )} | ${src}\n      | ${caret}\n`;
  }
  const msg =
    err.kind === 'unclosed'
      ? `unclosed '${err.ch}'`
      : err.kind === 'semicolon'
        ? "expected ';'"
        : `unexpected '${err.ch}'`;
  return `${f}:${n}:${c}: error: ${msg}\n${src}\n${caret}\n`;
};
