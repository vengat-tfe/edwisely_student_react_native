// Answer encoding for the nine kinds — screen shape (SurveyAnswer) ↔ the Firestore
// answer doc ↔ submitAnswer bodies — plus the class tally. The encoding decides
// which MySQL column an answer lands in, so it follows the contract exactly:
//   mcq-single → option_id · mcq-multi → Firestore answer_text = JSON array of
//   option ids + one REST call per option · yes-no → "Yes"/"No" · rating-5,
//   likert-5, emoji → "1"…"5" (1-based POSITION, never the label) · nps → "0"…"10"
//   · word-cloud / short-text → trimmed text.
import { rewriteHtmlImageUrls } from '@core/utils';

import { SV_EMOJI, SV_LIKERT } from './scales';
import type {
  SubmitAnswerBody,
  SurveyAnswerDoc,
  SurveyQuestionDoc,
  SurveyResultQuestion,
} from './services/liveSurveyTypes';
import type { SurveyAnswer, SurveyKind, SurveyQuestion, SurveyTally, SurveyWord } from './types';
import { tsToMillis } from './services/liveSurveyApi';

const KINDS: SurveyKind[] = [
  'mcq-single',
  'mcq-multi',
  'yes-no',
  'rating-5',
  'likert-5',
  'emoji',
  'nps',
  'word-cloud',
  'short-text',
];

const ENTITIES: Record<string, string> = {
  '&nbsp;': ' ',
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
};

/** MCQ prompts/options arrive as rich-text HTML — flatten to readable plain text. */
export const plainText = (html: string | null | undefined): string =>
  (html ?? '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(nbsp|amp|lt|gt|quot|#39|apos);/g, (m) => ENTITIES[m] ?? m)
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();

/**
 * Does this authored body need the rich renderer? Faculty text always arrives wrapped in
 * `<p>`/`<div>`/`<br>`/`<span>` even when it's just words — that must stay in the survey's own
 * (bold prompt) text style. Only real content plain text can't show goes rich: code, LaTeX,
 * images, tables, lists, inline formatting (bold/italic/sub/sup/…).
 */
/**
 * Per-word and per-answer character limits. The same numbers the faculty app enforces, because
 * an answer longer than the faculty's own field accepts is one the host can type but a student
 * cannot — and the stored column is shared.
 */
export const WORD_MAX = 20;
export const TEXT_MAX = 300;

/**
 * Words a word cloud takes when the question does not say.
 *
 * The faculty editor has always SHOWN two as the chosen chip, so two is what an author who never
 * touched the control believes they set; older questions simply never had it written down.
 */
export const DEFAULT_MAX_WORDS = 2;

/**
 * The first `<img>` src in an authored body, with the same URL fixing the renderer applies, so
 * the preview opens exactly the picture that is on screen. Null when the body has no image.
 */
export const firstImageSrc = (html: string | null | undefined): string | null => {
  if (!html) return null;
  const m = /<img[^>]+src\s*=\s*["']([^"']+)["']/i.exec(rewriteHtmlImageUrls(html));
  return m?.[1] ?? null;
};

export const needsRichRender = (html: string | null | undefined): boolean => {
  const s = html ?? '';
  if (/\$[^$]+\$|\\\(|\\\[|data-latex|katex/i.test(s)) return true; // LaTeX
  // Strip the structural wrappers + entities; any tag left is real formatting / media / code.
  const rest = s
    .replace(/<\/?(p|div|span|br)\b[^>]*>/gi, '')
    .replace(/&(?:nbsp|amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);/gi, '');
  return /<\/?[a-z][a-z0-9]*\b[^>]*>/i.test(rest);
};

/** Firestore question doc → screen model. Unknown kinds are dropped. */
export const toQuestion = (d: SurveyQuestionDoc): SurveyQuestion | null => {
  const kind = KINDS.find((k) => k === d.kind);
  if (!kind || d.id == null) return null;
  return {
    id: d.id,
    kind,
    order: d.order ?? 0,
    prompt: plainText(d.name),
    // Raw body kept alongside the flattened text so the screens can render code / LaTeX /
    // tables / images exactly as authored (same renderer as Live Interactive Teaching).
    promptHtml: d.name ?? '',
    image: d.question_img || d.question_image || undefined,
    options: (d.options ?? [])
      .filter(
        (o): o is { id: number; name?: string; option_img?: string; option_image?: string } =>
          o.id != null,
      )
      .map((o) => ({
        id: o.id,
        label: plainText(o.name),
        html: o.name ?? '',
        image: o.option_img || o.option_image || undefined,
      })),
    labelMin: d.config?.labelMin || undefined,
    labelMax: d.config?.labelMax || undefined,
    placeholder: d.config?.placeholder || undefined,
    maxWords: d.config?.maxWords || undefined,
    timelimit: d.timelimit ?? 0,
    publishedAt: tsToMillis(d.ques_published_time),
    isPaused: d.is_paused === true,
    pausedAt: tsToMillis(d.paused_at),
  };
};

/** Something was actually picked / typed. */
export const hasAnswer = (a: SurveyAnswer): boolean =>
  a != null && !(Array.isArray(a) && a.length === 0) && !(typeof a === 'string' && !a.trim());

/** Screen answer → the Firestore answer doc's two fields. */
export const encodeDoc = (
  q: SurveyQuestion,
  a: SurveyAnswer,
): { option_id: number | null; answer_text: string | null } => {
  const text = (answer_text: string) => ({ option_id: null, answer_text });
  switch (q.kind) {
    case 'mcq-single':
      return { option_id: q.options[a as number]?.id ?? null, answer_text: null };
    case 'mcq-multi': {
      const ids = (a as number[]).map((i) => q.options[i]?.id).filter((x) => x != null);
      return text(JSON.stringify(ids));
    }
    case 'yes-no':
      return text(a === 0 ? 'Yes' : 'No');
    case 'rating-5':
    case 'nps':
      return text(String(a));
    case 'likert-5':
    case 'emoji':
      return text(String((a as number) + 1));
    default:
      return text(String(a).trim());
  }
};

/** Screen answer → one or more submitAnswer bodies (mcq-multi = one per option). */
export const encodeRest = (
  surveyId: number,
  q: SurveyQuestion,
  a: SurveyAnswer,
  timetaken: number,
): SubmitAnswerBody[] => {
  const base = { survey_id: surveyId, question_id: q.id, timetaken };
  if (q.kind === 'mcq-multi') {
    return (a as number[])
      .map((i) => q.options[i]?.id)
      .filter((id): id is number => id != null)
      .map((option_id) => ({ ...base, option_id }));
  }
  const doc = encodeDoc(q, a);
  return doc.option_id != null
    ? [{ ...base, option_id: doc.option_id }]
    : [{ ...base, answer_text: doc.answer_text ?? '' }];
};

const scaleIndex = (text: string, labels: readonly string[]): number | null => {
  const n = Number(text);
  if (Number.isInteger(n) && n >= 1 && n <= labels.length) return n - 1;
  // Older rows stored the label itself.
  const i = labels.findIndex((l) => l.toLowerCase() === text.trim().toLowerCase());
  return i >= 0 ? i : null;
};

/** Firestore answer doc → screen answer (null for a skipped record or an unreadable value). */
export const decodeDoc = (q: SurveyQuestion, d: SurveyAnswerDoc): SurveyAnswer => {
  const text = d.answer_text;
  switch (q.kind) {
    case 'mcq-single': {
      const i = q.options.findIndex((o) => o.id === d.option_id);
      return i >= 0 ? i : null;
    }
    case 'mcq-multi': {
      if (!text) return null;
      try {
        const ids = JSON.parse(text) as unknown;
        if (!Array.isArray(ids)) return null;
        const idx = ids
          .map((id) => q.options.findIndex((o) => o.id === Number(id)))
          .filter((i) => i >= 0);
        return idx.length ? idx : null;
      } catch {
        return null;
      }
    }
    case 'yes-no':
      return text === 'Yes' ? 0 : text === 'No' ? 1 : null;
    case 'rating-5': {
      const n = Number(text);
      return text && Number.isInteger(n) && n >= 1 && n <= 5 ? n : null;
    }
    case 'nps': {
      const n = Number(text);
      return text != null && text !== '' && Number.isInteger(n) && n >= 0 && n <= 10 ? n : null;
    }
    case 'likert-5':
      return text ? scaleIndex(text, SV_LIKERT) : null;
    case 'emoji':
      return text
        ? scaleIndex(
            text,
            SV_EMOJI.map((e) => e.l),
          )
        : null;
    default:
      return text && text.trim() ? text : null;
  }
};

const bucketCount = (q: SurveyQuestion): number => {
  switch (q.kind) {
    case 'mcq-single':
    case 'mcq-multi':
      return q.options.length;
    case 'yes-no':
      return 2;
    case 'nps':
      return 11;
    case 'rating-5':
    case 'likert-5':
    case 'emoji':
      return 5;
    default:
      return 0;
  }
};

/** Everyone else's answers for one question → distribution (own doc excluded by the caller). */
export const tally = (q: SurveyQuestion, docs: SurveyAnswerDoc[]): SurveyTally => {
  const dist = Array.from({ length: bucketCount(q) }, () => 0);
  const words: SurveyWord[] = [];
  const samples: string[] = [];
  let respondents = 0;
  for (const d of docs) {
    const a = decodeDoc(q, d);
    if (a == null) continue;
    respondents += 1;
    if (Array.isArray(a)) {
      for (const i of a) dist[i] = (dist[i] ?? 0) + 1;
    } else if (typeof a === 'number') {
      // rating-5 answers are 1–5; every other scale is already a 0-based index.
      const i = q.kind === 'rating-5' ? a - 1 : a;
      dist[i] = (dist[i] ?? 0) + 1;
    } else if (q.kind === 'word-cloud') {
      const w = words.find((x) => x.t.toLowerCase() === a.trim().toLowerCase());
      if (w) w.n += 1;
      else words.push({ t: a.trim(), n: 1 });
    } else {
      samples.push(a);
    }
  }
  words.sort((x, y) => y.n - x.n);
  return { dist, words, samples, respondents };
};

/** One question of the final results, in the shape the results renderer takes. */
export interface ResultView {
  question: SurveyQuestion;
  mine: SurveyAnswer;
  tally: SurveyTally;
}

const asDoc = (option_id: number | null, answer_text: string | null): SurveyAnswerDoc => ({
  id: '',
  option_id,
  answer_text,
  time_spent: 0,
});

/**
 * getLiveSurveyResult question → question + this student's answer + class counts.
 * The counts already include this student. Returns null for a kind the app doesn't render.
 */
export const toResultView = (r: SurveyResultQuestion, index: number): ResultView | null => {
  const question = toQuestion({
    id: r.id,
    kind: r.kind,
    name: r.prompt,
    order: index + 1,
    options: r.options.map((o) => ({ id: o.id, name: o.name })),
  });
  if (!question) return null;

  const { option_id, answer_text } = r.my_answer;
  let mine = decodeDoc(question, asDoc(option_id, answer_text));
  if (question.kind === 'mcq-multi' && mine == null) {
    // A multi-select answer may come back as a single option id or a plain id list.
    const ids =
      option_id != null
        ? [option_id]
        : (answer_text ?? '')
            .split(/[^0-9]+/)
            .filter(Boolean)
            .map(Number);
    const idx = ids
      .map((id) => question.options.findIndex((o) => o.id === id))
      .filter((i) => i >= 0);
    mine = idx.length ? idx : null;
  }

  const dist = Array.from({ length: bucketCount(question) }, () => 0);
  const words: SurveyWord[] = [];
  const samples: string[] = [];
  if (question.kind === 'mcq-single' || question.kind === 'mcq-multi') {
    r.options.forEach((o, i) => {
      dist[i] = o.response_count;
    });
  } else {
    for (const { text, count } of r.text_responses) {
      if (question.kind === 'word-cloud') {
        words.push({ t: text, n: count });
      } else if (question.kind === 'short-text') {
        samples.push(text);
      } else {
        const a = decodeDoc(question, asDoc(null, text));
        if (typeof a !== 'number') continue;
        const i = question.kind === 'rating-5' ? a - 1 : a;
        dist[i] = (dist[i] ?? 0) + count;
      }
    }
  }
  return { question, mine, tally: { dist, words, samples, respondents: r.total_answered } };
};
