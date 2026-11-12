// The notebook's tiny markdown parser — the prototype's `pgMdBlocks` / `pgMdInline`.
//
// Deliberately minimal: headings (1–3), bullet lists, paragraphs, and inline **bold** / `code`.
// That is exactly what the design's markdown cells use, and it keeps a markdown cell on the
// NATIVE render path — no WebView, which is the first of the three rich-content rules in
// CLAUDE.md (only LaTeX may reach a WebView).
export type MdBlock = { t: 'h1' | 'h2' | 'h3' | 'p'; text: string } | { t: 'ul'; items: string[] };

export const mdBlocks = (src: string): MdBlock[] => {
  const out: MdBlock[] = [];
  let para: string[] = [];
  let list: string[] = [];
  const flush = (): void => {
    if (para.length) {
      out.push({ t: 'p', text: para.join(' ') });
      para = [];
    }
    if (list.length) {
      out.push({ t: 'ul', items: list });
      list = [];
    }
  };
  src.split('\n').forEach((l) => {
    const h = l.match(/^(#{1,3})\s+(.*)$/);
    const b = l.match(/^\s*[-*]\s+(.*)$/);
    if (h) {
      flush();
      out.push({ t: `h${h[1]?.length ?? 1}` as 'h1' | 'h2' | 'h3', text: h[2] ?? '' });
    } else if (b) {
      if (para.length) {
        out.push({ t: 'p', text: para.join(' ') });
        para = [];
      }
      list.push(b[1] ?? '');
    } else if (!l.trim()) {
      flush();
    } else {
      if (list.length) {
        out.push({ t: 'ul', items: list });
        list = [];
      }
      para.push(l.trim());
    }
  });
  flush();
  return out;
};

export type MdSpan = { b: string } | { c: string } | { t: string };

export const mdInline = (text: string): MdSpan[] =>
  text
    .split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
    .filter(Boolean)
    .map((p) =>
      p.startsWith('**')
        ? { b: p.slice(2, -2) }
        : p.startsWith('`')
          ? { c: p.slice(1, -1) }
          : { t: p },
    );
