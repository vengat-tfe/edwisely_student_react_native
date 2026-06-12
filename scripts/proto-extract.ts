/**
 * proto-extract — turn a prototype HTML/CSS file into an EXACT per-element
 * property table + a starter React Native StyleSheet, so prototype-driven screens
 * are TRANSCRIBED from the spec instead of eyeballed.
 *
 * This is the tooling behind the rule in CLAUDE.md → "Building UI from a prototype"
 * (⛔ transcribe the CSS, never eyeball a render). It resolves `:root` variables,
 * computes `color-mix()` to hex/rgba, converts unitless `line-height` to pixels,
 * maps `font-weight`/`font-family` to the actual RN font file, and expands
 * shorthand padding/margin/border so every value is explicit and reviewable.
 *
 * Usage:
 *   npm run proto:extract -- <prototype.html> [selectorSubstring]
 *
 *   <prototype.html>     path to the prototype file
 *   [selectorSubstring]  optional — only emit rules whose selector contains this
 *                        string (e.g. "text-wrap", ".section", "recip-empty")
 *
 * Output (stdout): for each matched rule, a property table (CSS → RN) followed by
 * a ready-to-paste RN StyleSheet entry. ALWAYS review each value against the
 * prototype — computed colors are marked, and unsupported props are flagged.
 */
import { readFileSync } from 'fs';

// ── Font mapping: CSS family + weight → the RN font FILE (never use fontWeight) ──
const FONT_FILES: Record<'sans' | 'mono' | 'serif', Record<string, string>> = {
  sans: {
    '400': 'Inter_400Regular',
    '500': 'Inter_500Medium',
    '600': 'Inter_600SemiBold',
    '700': 'Inter_700Bold',
  },
  mono: {
    '400': 'JetBrainsMono_400Regular',
    '500': 'JetBrainsMono_500Medium',
    '700': 'JetBrainsMono_700Bold',
  },
  serif: { '400': 'InstrumentSerif_400Regular' },
};
const SERIF_ITALIC = 'InstrumentSerif_400Regular_Italic';

function familyKey(v: string): 'sans' | 'mono' | 'serif' | null {
  if (/Inter/i.test(v)) return 'sans';
  if (/JetBrains|mono/i.test(v)) return 'mono';
  if (/Instrument|serif/i.test(v)) return 'serif';
  return null;
}

// ── CSS parsing ─────────────────────────────────────────────────────────────
interface Rule {
  selector: string;
  decls: { prop: string; value: string }[];
}

function extractCss(html: string): string {
  const blocks = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]);
  return blocks.join('\n');
}

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

/** Brace-aware parser: returns flat style rules, recursing into at-rule blocks. */
function parseRules(css: string): Rule[] {
  const rules: Rule[] = [];
  let i = 0;
  const n = css.length;
  let buf = '';
  while (i < n) {
    const ch = css[i];
    if (ch === '{') {
      const selector = buf.trim();
      // find matching close brace
      let depth = 1;
      let j = i + 1;
      while (j < n && depth > 0) {
        if (css[j] === '{') depth++;
        else if (css[j] === '}') depth--;
        if (depth === 0) break;
        j++;
      }
      const body = css.slice(i + 1, j);
      if (selector.startsWith('@')) {
        // at-rule (e.g. @media): recurse into its inner rules
        rules.push(...parseRules(body));
      } else {
        rules.push({ selector, decls: parseDecls(body) });
      }
      buf = '';
      i = j + 1;
    } else {
      buf += ch;
      i++;
    }
  }
  return rules;
}

function parseDecls(body: string): { prop: string; value: string }[] {
  return body
    .split(';')
    .map((d) => d.trim())
    .filter(Boolean)
    .filter((d) => !d.includes('{')) // skip any stray nested content
    .map((d) => {
      const idx = d.indexOf(':');
      return { prop: d.slice(0, idx).trim(), value: d.slice(idx + 1).trim() };
    })
    .filter((d) => d.prop && d.value);
}

// ── Variable + color-mix resolution ──────────────────────────────────────────
function buildVars(rules: Rule[]): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const r of rules) {
    if (!r.selector.split(',').some((s) => s.trim() === ':root')) continue;
    for (const d of r.decls) if (d.prop.startsWith('--')) vars[d.prop] = d.value;
  }
  return vars;
}

interface RGBA {
  r: number;
  g: number;
  b: number;
  a: number;
}

function parseColor(raw: string): RGBA | null {
  const s = raw.trim().toLowerCase();
  if (s === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  if (s === 'white') return { r: 255, g: 255, b: 255, a: 1 };
  if (s === 'black') return { r: 0, g: 0, b: 0, a: 1 };
  let m = /^#([0-9a-f]{6})$/i.exec(s);
  if (m) {
    const h = m[1];
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
      a: 1,
    };
  }
  m = /^#([0-9a-f]{3})$/i.exec(s);
  if (m) {
    const h = m[1];
    return {
      r: parseInt(h[0] + h[0], 16),
      g: parseInt(h[1] + h[1], 16),
      b: parseInt(h[2] + h[2], 16),
      a: 1,
    };
  }
  m = /^rgba?\(([^)]+)\)$/i.exec(s);
  if (m) {
    const p = m[1].split(',').map((x) => parseFloat(x));
    return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 };
  }
  return null;
}

function toCss(c: RGBA): string {
  const hex = (x: number): string =>
    Math.round(Math.min(255, Math.max(0, x)))
      .toString(16)
      .padStart(2, '0');
  if (c.a >= 1) return `#${hex(c.r)}${hex(c.g)}${hex(c.b)}`.toUpperCase();
  return `rgba(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)}, ${Number(c.a.toFixed(3))})`;
}

/**
 * color-mix(in <space>, <A> <pct>%, <B>). We mix sRGB channels — verified to
 * match this project's hand-computed tints to ±1. When B is transparent, the
 * result is A at <pct> alpha (premultiplied), e.g. primary 14% → rgba(primary,.14).
 */
function colorMix(expr: string, resolve: (s: string) => string): string | null {
  const m = /^color-mix\(\s*in\s+[\w-]+\s*,\s*(.+)\)\s*$/i.exec(expr.trim());
  if (!m) return null;
  const parts = splitTop(m[1]);
  if (parts.length !== 2) return null;
  const [aRaw, bRaw] = parts;
  const aMatch = /^(.*?)(\d+(?:\.\d+)?)%\s*$/.exec(aRaw.trim());
  const aColorStr = resolve((aMatch ? aMatch[1] : aRaw).trim());
  const aPct = aMatch ? parseFloat(aMatch[2]) / 100 : 0.5;
  const bColorStr = resolve(
    bRaw
      .trim()
      .replace(/(\d+(?:\.\d+)?)%\s*$/, '')
      .trim(),
  );
  const A = parseColor(aColorStr);
  const B = parseColor(bColorStr);
  if (!A || !B) return null;
  if (B.a === 0) return toCss({ r: A.r, g: A.g, b: A.b, a: A.a * aPct });
  const bPct = 1 - aPct;
  return toCss({
    r: A.r * aPct + B.r * bPct,
    g: A.g * aPct + B.g * bPct,
    b: A.b * aPct + B.b * bPct,
    a: A.a * aPct + B.a * bPct,
  });
}

/** split on top-level commas (not inside parens) */
function splitTop(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let buf = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) {
      out.push(buf);
      buf = '';
    } else buf += ch;
  }
  if (buf.trim()) out.push(buf);
  return out;
}

function makeResolver(vars: Record<string, string>): (v: string) => string {
  const resolve = (value: string, seen = 0): string => {
    if (seen > 20) return value;
    let v = value;
    // var(--name, fallback)
    v = v.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^)]+))?\)/g, (_m, name: string, fb?: string) => {
      const raw = vars[name];
      if (raw != null) return resolve(raw, seen + 1);
      return fb != null ? resolve(fb, seen + 1) : _m;
    });
    // color-mix(...)
    if (/color-mix\(/i.test(v)) {
      const mixed = colorMix(v, (s) => resolve(s, seen + 1));
      if (mixed) v = mixed;
    }
    return v.trim();
  };
  return (v: string) => resolve(v);
}

// ── CSS value → RN value helpers ─────────────────────────────────────────────
function px(v: string): number | string {
  const m = /^(-?\d+(?:\.\d+)?)px$/.exec(v.trim());
  if (m) return parseFloat(m[1]);
  const n = /^(-?\d+(?:\.\d+)?)$/.exec(v.trim());
  if (n) return parseFloat(n[1]);
  return v.trim();
}

function expandBox(value: string): [string, string, string, string] {
  const p = value.trim().split(/\s+/);
  if (p.length === 1) return [p[0], p[0], p[0], p[0]];
  if (p.length === 2) return [p[0], p[1], p[0], p[1]];
  if (p.length === 3) return [p[0], p[1], p[2], p[1]];
  return [p[0], p[1], p[2], p[3]];
}

interface RNProp {
  rn: string;
  value: string;
  note?: string;
}

// ── Build the per-rule mapping ───────────────────────────────────────────────
function mapRule(rule: Rule, resolve: (v: string) => string): RNProp[] {
  const out: RNProp[] = [];
  const fontSizePx = (() => {
    const fs = rule.decls.find((d) => d.prop === 'font-size');
    if (!fs) return null;
    const v = px(resolve(fs.value));
    return typeof v === 'number' ? v : null;
  })();
  const fontFamilyVal = rule.decls.find((d) => d.prop === 'font-family');
  const fontWeightVal = rule.decls.find((d) => d.prop === 'font-weight');
  const fontStyleVal = rule.decls.find((d) => d.prop === 'font-style');

  const add = (rn: string, value: string | number, note?: string): void => {
    out.push({ rn, value: typeof value === 'number' ? String(value) : `'${value}'`, note });
  };
  const addRaw = (rn: string, value: string, note?: string): void => {
    out.push({ rn, value, note });
  };

  const dim = (v: string): string => {
    const p = px(v);
    return typeof p === 'number' ? String(p) : `'${v.trim()}'`;
  };

  for (const d of rule.decls) {
    const prop = d.prop.toLowerCase();
    const val = resolve(d.value);
    if (val === 'inherit' || val === 'initial' || val === 'unset') continue;
    switch (prop) {
      case 'color':
        add('color', val);
        break;
      case 'background':
      case 'background-color':
        add('backgroundColor', val);
        break;
      case 'font-size':
        addRaw('fontSize', String(px(val)));
        break;
      case 'line-height': {
        const m = /^(-?\d+(?:\.\d+)?)$/.exec(val); // unitless multiplier
        if (m && fontSizePx != null) {
          addRaw(
            'lineHeight',
            String(Math.round(fontSizePx * parseFloat(m[1]))),
            `${val} × ${fontSizePx}px`,
          );
        } else {
          addRaw('lineHeight', String(px(val)), m ? 'unitless — needs fontSize' : undefined);
        }
        break;
      }
      case 'letter-spacing':
        addRaw('letterSpacing', String(px(val)));
        break;
      case 'text-align':
        add('textAlign', val);
        break;
      case 'text-transform':
        add('textTransform', val);
        break;
      case 'font-style':
        if (/italic/i.test(val))
          addRaw(
            'fontFamily',
            `'${SERIF_ITALIC}'`,
            'italic → italic font file (set on the serif element)',
          );
        break;
      case 'opacity':
        addRaw('opacity', String(px(val)));
        break;
      case 'width':
      case 'height':
      case 'min-width':
      case 'min-height':
      case 'max-width':
      case 'max-height': {
        const rn = prop.replace(/-([a-z])/g, (_x, c: string) => c.toUpperCase());
        addRaw(rn, dim(val));
        break;
      }
      case 'padding':
      case 'margin': {
        const [t, r, b, l] = expandBox(val).map((x) => String(px(x)));
        const cap = prop === 'padding' ? 'padding' : 'margin';
        addRaw(`${cap}Top`, t);
        addRaw(`${cap}Right`, r);
        addRaw(`${cap}Bottom`, b);
        addRaw(`${cap}Left`, l);
        break;
      }
      case 'padding-top':
      case 'padding-right':
      case 'padding-bottom':
      case 'padding-left':
      case 'margin-top':
      case 'margin-right':
      case 'margin-bottom':
      case 'margin-left': {
        const rn = prop.replace(/-([a-z])/g, (_x, c: string) => c.toUpperCase());
        addRaw(rn, String(px(val)));
        break;
      }
      case 'border-radius': {
        const p = val.trim().split(/\s+/);
        if (p.length === 1) addRaw('borderRadius', String(px(p[0])));
        else {
          const [tl, tr, br, bl] = expandBox(val).map((x) => String(px(x)));
          addRaw('borderTopLeftRadius', tl);
          addRaw('borderTopRightRadius', tr);
          addRaw('borderBottomRightRadius', br);
          addRaw('borderBottomLeftRadius', bl);
        }
        break;
      }
      case 'border':
      case 'border-top':
      case 'border-bottom':
      case 'border-left':
      case 'border-right': {
        const side =
          prop === 'border' ? '' : prop.split('-')[1].replace(/^./, (c) => c.toUpperCase());
        const widthM = /(-?\d+(?:\.\d+)?)px/.exec(val);
        const styleM = /\b(solid|dashed|dotted)\b/.exec(val);
        const colorM = val
          .replace(/(-?\d+(?:\.\d+)?)px/, '')
          .replace(/\b(solid|dashed|dotted)\b/, '')
          .trim();
        if (widthM) addRaw(`border${side}Width`, widthM[1]);
        if (styleM) add('borderStyle', styleM[1]);
        if (colorM) add(`border${side}Color`, colorM);
        break;
      }
      case 'border-color':
      case 'border-top-color':
      case 'border-bottom-color':
      case 'border-left-color':
      case 'border-right-color': {
        const rn = prop.replace(/-([a-z])/g, (_x, c: string) => c.toUpperCase());
        add(rn, val);
        break;
      }
      case 'border-width':
      case 'border-top-width':
      case 'border-bottom-width':
      case 'border-left-width':
      case 'border-right-width': {
        const rn = prop.replace(/-([a-z])/g, (_x, c: string) => c.toUpperCase());
        addRaw(rn, String(px(val)));
        break;
      }
      case 'border-style':
        add('borderStyle', val);
        break;
      case 'display':
        if (val !== 'flex') addRaw('// display', `'${val}'`, 'RN is flex by default; check this');
        break;
      case 'flex-direction':
        add('flexDirection', val);
        break;
      case 'align-items':
        add(
          'alignItems',
          val,
          val === 'baseline' ? 'RN has no baseline — use flex-end' : undefined,
        );
        break;
      case 'justify-content':
        add('justifyContent', val);
        break;
      case 'flex-wrap':
        add('flexWrap', val);
        break;
      case 'gap':
        addRaw('gap', String(px(val)));
        break;
      case 'flex':
        addRaw('flex', String(px(val)));
        break;
      case 'flex-shrink':
        addRaw('flexShrink', String(px(val)));
        break;
      case 'flex-grow':
        addRaw('flexGrow', String(px(val)));
        break;
      case 'position':
        add('position', val);
        break;
      case 'top':
      case 'right':
      case 'bottom':
      case 'left':
        addRaw(prop, String(px(val)));
        break;
      case 'overflow':
        add('overflow', val);
        break;
      case 'z-index':
        addRaw('zIndex', String(px(val)));
        break;
      case 'white-space':
        addRaw('// white-space', `'${val}'`, 'nowrap → <Text numberOfLines={1}>');
        break;
      case 'text-overflow':
        addRaw('// text-overflow', `'${val}'`, 'ellipsis → <Text numberOfLines/ellipsizeMode>');
        break;
      case 'font-family':
      case 'font-weight':
      case 'cursor':
      case 'transition':
      case 'user-select':
      case 'outline':
      case 'box-sizing':
      case 'content':
      case '-webkit-font-smoothing':
        break; // handled below or N/A in RN
      default:
        addRaw(`// ${prop}`, `'${val}'`, 'no direct RN mapping — review');
    }
  }

  // CSS flex defaults to ROW; RN defaults to COLUMN. If the element is a flex
  // container with no explicit direction, emit flexDirection:'row' so it matches.
  const isFlex = rule.decls.some(
    (d) => d.prop.toLowerCase() === 'display' && resolve(d.value) === 'flex',
  );
  const hasDir = rule.decls.some((d) => d.prop.toLowerCase() === 'flex-direction');
  if (isFlex && !hasDir)
    out.unshift({
      rn: 'flexDirection',
      value: `'row'`,
      note: 'CSS flex = row; RN default is column',
    });

  // font-family + weight + style → a single fontFamily (font FILE)
  if (fontFamilyVal) {
    const fam = familyKey(resolve(fontFamilyVal.value));
    const weight = fontWeightVal ? resolve(fontWeightVal.value).trim() : '400';
    const italic = fontStyleVal ? /italic/i.test(resolve(fontStyleVal.value)) : false;
    if (fam) {
      let file = FONT_FILES[fam][weight] ?? FONT_FILES[fam]['400'];
      if (fam === 'serif' && italic) file = SERIF_ITALIC;
      // put fontFamily first
      out.unshift({
        rn: 'fontFamily',
        value: `'${file}'`,
        note: `${fam} ${weight}${italic ? ' italic' : ''}`,
      });
    }
  }
  return out;
}

// ── Output ───────────────────────────────────────────────────────────────────
function toStyleKey(selector: string): string {
  return (
    selector
      .replace(/[.#>:]+/g, ' ')
      .trim()
      .split(/\s+/)
      .map((p, i) => (i === 0 ? p : p.replace(/^./, (c) => c.toUpperCase())))
      .join('')
      .replace(/[^a-zA-Z0-9]/g, '') || 'style'
  );
}

function main(): void {
  const file = process.argv[2];
  const filter = process.argv[3];
  if (!file) {
    console.error('Usage: npm run proto:extract -- <prototype.html> [selectorSubstring]');
    process.exit(1);
  }
  const html = readFileSync(file, 'utf8');
  const css = stripComments(extractCss(html));
  const rules = parseRules(css);
  const vars = buildVars(rules);
  const resolve = makeResolver(vars);

  const matched = rules.filter(
    (r) =>
      r.selector !== ':root' &&
      !r.selector.startsWith('@') &&
      (!filter || r.selector.toLowerCase().includes(filter.toLowerCase())),
  );

  if (matched.length === 0) {
    console.error(`No rules matched${filter ? ` for "${filter}"` : ''}.`);
    process.exit(1);
  }

  console.log(`# proto-extract — ${file}${filter ? `  (filter: "${filter}")` : ''}`);
  console.log(
    `# ${matched.length} rule(s). TRANSCRIBE these into RN; computed colors marked, review every value.\n`,
  );

  for (const rule of matched) {
    const mapped = mapRule(rule, resolve);
    console.log(`\n## ${rule.selector}`);
    console.log('| CSS | resolved | RN prop | RN value | note |');
    console.log('|---|---|---|---|---|');
    for (const d of rule.decls) {
      console.log(`| ${d.prop}: ${d.value} | ${resolve(d.value)} |  |  |  |`);
    }
    console.log('\n```ts');
    console.log(`${toStyleKey(rule.selector)}: {`);
    for (const m of mapped) {
      const note = m.note ? `  // ${m.note}` : '';
      console.log(`  ${m.rn}: ${m.value},${note}`);
    }
    console.log('},');
    console.log('```');
  }
}

main();
