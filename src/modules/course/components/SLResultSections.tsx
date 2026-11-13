// Per-type result sections under the result head (handoff §13 "per-type data"), matching the web's
// result pages on a phone. All fields are optional — older attempts may lack them.
//   objective  → summary tiles, tabs: Review / Topics / Bloom's / Time / Integrity
//   coding     → per problem: the problem, verdict, passed/total, test cases, what to fix, run
//                history, the graded code
//   curiosity  → Asked / Best / Avg / Bloom / Topics / Time tiles, coach takeaway, topic coverage,
//                each question the student asked with score, nudge and stronger phrasing
//   subjective → flag banner, what you did well / what was missing, per-question flag, feedback,
//                rubric, files, model answer (when revealed)
//   case_study → the case, tutor summary, strengths / areas to improve, criteria, tasks, the
//                conversation with separate student and tutor counts
//   video      → per-question feedback and transcript
// Plus, for every type: "Since your last attempt" and "Topics to revise".
import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import Svg, { Line } from 'react-native-svg';

import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { fmtDur, fmtMarks, pctRound, resultTotalSec, type TopicScore } from '../selflearn/flow';
import type { SLCase, SLResult, SLResultItem } from '../selflearn/types';
import { verdictLabel } from '../services/slCodeRun';
import { FONTS, ST, T, TEAL, type Tone } from '../theme';
import { mBody, mk, SLStepIcon, slStyles } from './SLAtoms';
import { caseLines, cleanCaseText, SLCaseBody } from './SLCaseStudyPlayer';
import { SLRich } from './SLRich';
import { itemOutcome, SLBars, SLReviewAnswers } from './SLStepParts';

const FLAG_COPY: Record<string, string> = {
  screenshot:
    'Your uploaded answer looks like a screenshot from an AI tool or a web page. Only your own handwritten answers are allowed, so this answer was not marked.',
  not_handwritten:
    'Only handwritten answers are allowed. Write your answer on paper and upload a photo or scan of it; typed or printed pages are not marked.',
};

const Collapsible = ({ label, children }: { label: string; children: ReactNode }): JSX.Element => {
  const [open, setOpen] = useState(false);
  return (
    <View>
      <Touchable
        accessibilityLabel={label}
        onPress={() => setOpen((v) => !v)}
        style={styles.toggle}
      >
        <Text style={styles.toggleText}>{label}</Text>
        {open ? (
          <Icon.chevronUp size={14} color={T.muted} />
        ) : (
          <Icon.chevronDown size={14} color={T.muted} />
        )}
      </Touchable>
      {open ? <View style={{ marginTop: 6 }}>{children}</View> : null}
    </View>
  );
};

const Card = ({ title, children }: { title: string; children: ReactNode }): JSX.Element => (
  <View style={[slStyles.card, { gap: 8 }]}>
    <Text style={styles.h13}>{title}</Text>
    {children}
  </View>
);

const List = ({
  label,
  items,
  color,
}: {
  label: string;
  items?: string[] | null;
  color: string;
}): JSX.Element | null =>
  items?.length ? (
    <View style={{ gap: 3 }}>
      <Text style={mk(color)}>{label}</Text>
      {items.map((s, k) => (
        <Text key={k} style={mBody(12)}>
          • {s}
        </Text>
      ))}
    </View>
  ) : null;

/** Spelled out: a bare "1/15" next to "Question 1" reads like a question count (ISS_027). */
const marks = (it: SLResultItem): string =>
  it.marks_awarded != null
    ? `${fmtMarks(Math.round(it.marks_awarded * 10) / 10)}/${fmtMarks(it.max_marks)} marks`
    : 'Awaiting evaluation';

const Tiles = ({ rows }: { rows: [string, string][] }): JSX.Element => (
  <View style={[slStyles.card, styles.tiles]}>
    {rows.map(([k, v]) => (
      <View key={k} style={styles.tile}>
        <Text style={styles.big}>{v}</Text>
        <Text style={mk(T.mutedSoft)}>{k}</Text>
      </View>
    ))}
  </View>
);

/** Why the student lost marks, from the run's own results (web "What to fix"). */
const whatToFix = (c: NonNullable<SLResultItem['coding']>): string[] => {
  const v = (c.verdict ?? '').toLowerCase();
  if (v.startsWith('compil'))
    return ['Your code didn’t compile — check the error when you run it.'];
  const failed = (c.testcases ?? []).filter((t) => t.status?.toLowerCase() !== 'accepted');
  const count = (k: string): number =>
    failed.filter((t) => t.status?.toLowerCase().startsWith(k)).length;
  const cases = (n: number): string => `${n} ${n === 1 ? 'case' : 'cases'}`;
  const out: string[] = [];
  if (c.passed > 0 && c.total > c.passed)
    out.push(`You passed ${c.passed} of ${cases(c.total)} — handle the remaining cases.`);
  if (count('wrong'))
    out.push(
      `Your output didn’t match on ${cases(count('wrong'))} — check edge cases like empty input, single values or the largest inputs.`,
    );
  if (count('time'))
    out.push('Your solution is too slow for the larger cases — look for a faster approach.');
  if (count('runtime'))
    out.push(
      `Your code crashed on ${cases(count('runtime'))} — check indexes, empty inputs and type conversions.`,
    );
  return out;
};

const rubricRows = (
  it: SLResultItem,
): { name: string; score?: number; max?: number; evidence?: string }[] =>
  Array.isArray(it.rubric_scores)
    ? it.rubric_scores.map((r) => ({
        name: r.name ?? r.criterion ?? '',
        ...(r.score != null ? { score: r.score } : {}),
        ...(r.max != null ? { max: r.max } : {}),
        ...(r.evidence ? { evidence: r.evidence } : {}),
      }))
    : [];

const Feedback = ({ it }: { it: SLResultItem }): JSX.Element | null => {
  const f = it.feedback;
  const rubric = rubricRows(it);
  if (!f && !rubric.length) return null;
  return (
    <View style={{ gap: 6 }}>
      {f?.verdict || f?.summary ? (
        <Text style={[mBody(12), { color: T.ink }]}>{f.verdict ?? f.summary}</Text>
      ) : null}
      <List label="Strengths" items={f?.strengths} color={ST.success} />
      <List label="To improve" items={f?.improvements} color={ST.warning} />
      {rubric.length ? (
        <View style={{ gap: 4 }}>
          <Text style={mk(T.muted)}>Rubric</Text>
          {rubric.map((r, k) => (
            <View key={k} style={styles.rubricRow}>
              <Text style={[mBody(12), { flex: 1, color: T.ink }]}>{r.name}</Text>
              {r.score != null ? (
                <Text style={styles.mono}>
                  {r.score}
                  {r.max != null ? `/${r.max}` : ''}
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
      {f?.transcript ? (
        <Collapsible label="Transcript">
          <Text style={mBody(12)}>{f.transcript}</Text>
        </Collapsible>
      ) : null}
    </View>
  );
};

// ───── per type ─────

const Coding = ({ r }: { r: SLResult }): JSX.Element => (
  <>
    {(r.items ?? []).map((it, k) => {
      const c = it.coding;
      // A problem never run comes back with an empty run: nulls, not numbers (ISS_015).
      const ran = !!c && c.verdict != null && c.total != null;
      const ok = c?.verdict?.toLowerCase() === 'accepted';
      const q = it.question;
      const fixes = c && ran ? whatToFix(c) : [];
      return (
        <Card key={it.pl_question_id} title={`${k + 1}. ${q?.title || `Problem ${k + 1}`}`}>
          <Text style={[styles.verdict, { color: ran ? (ok ? ST.success : ST.danger) : T.muted }]}>
            {ran
              ? `${verdictLabel(c.verdict)} · ${c.passed}/${c.total} test cases`
              : 'Not attempted'}{' '}
            · {marks(it)}
          </Text>
          {q?.text ? (
            <Collapsible label="The problem">
              <View style={{ gap: 6 }}>
                <SLRich html={q.text} style={mBody(12.5)} background={T.surface} />
                {q.constraints?.input ? (
                  <Text style={mBody(12)}>Input: {q.constraints.input}</Text>
                ) : null}
                {q.constraints?.output ? (
                  <Text style={mBody(12)}>Output: {q.constraints.output}</Text>
                ) : null}
                {q.constraints?.general ? (
                  <Text style={mBody(12)}>{q.constraints.general}</Text>
                ) : null}
              </View>
            </Collapsible>
          ) : null}
          {ran && c.testcases?.length ? (
            <Collapsible label={`Test cases · ${c.passed}/${c.total} passed`}>
              <View style={{ gap: 6 }}>
                {c.testcases.map((t) => {
                  const pass = t.status?.toLowerCase() === 'accepted';
                  return (
                    <View key={t.no} style={{ gap: 2 }}>
                      <Text style={[styles.caseHead, { color: pass ? ST.success : ST.danger }]}>
                        #{t.no} {t.is_sample ? 'sample' : 'hidden'} · {verdictLabel(t.status)}
                      </Text>
                      {t.input != null ? (
                        <Text style={styles.monoSmall}>Input: {t.input}</Text>
                      ) : null}
                      {t.expected != null ? (
                        <Text style={styles.monoSmall}>Expected: {t.expected}</Text>
                      ) : null}
                      {t.got != null ? <Text style={styles.monoSmall}>Got: {t.got}</Text> : null}
                    </View>
                  );
                })}
              </View>
            </Collapsible>
          ) : null}
          <List label="What to fix" items={fixes} color={ST.warning} />
          {c?.submissions?.length ? (
            <Collapsible label={`Run history · ${c.submissions.length}`}>
              {c.submissions.map((s, j) => (
                <Text key={j} style={mBody(11.5)}>
                  {new Date(s.at).toLocaleTimeString()} ·{' '}
                  {s.mode === 'all' ? 'Submit code' : s.mode} · {verdictLabel(s.verdict)} ·{' '}
                  {s.passed}/{s.total}
                </Text>
              ))}
            </Collapsible>
          ) : null}
          {it.response?.code ? (
            <Collapsible
              label={`Your code${it.response.language ? ` · ${it.response.language}` : ''}`}
            >
              <Text style={styles.code}>{it.response.code}</Text>
            </Collapsible>
          ) : null}
        </Card>
      );
    })}
  </>
);

const BLOOM = ['Remember', 'Understand', 'Apply', 'Analyse', 'Evaluate', 'Create'];

/** The topic the grader tagged the question with, and whether it went off topic (ISS_075). */
const curiosityTopic = (it: SLResultItem): { name: string | null; off: boolean } => {
  const o = (
    it.rubric_scores && !Array.isArray(it.rubric_scores) ? it.rubric_scores : {}
  ) as Record<string, unknown>;
  const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
  return {
    name: str(o.topic_name) ?? str(o.topic_code) ?? it.meta?.topic_name ?? null,
    off: o.off_topic === true,
  };
};

const curiosityScores = (
  it: SLResultItem,
): { relevance?: number; depth?: number; bloom?: number } => {
  const o = (
    it.rubric_scores && !Array.isArray(it.rubric_scores) ? it.rubric_scores : {}
  ) as Record<string, unknown>;
  const num = (v: unknown): number | undefined => (typeof v === 'number' ? v : undefined);
  const relevance = it.curiosity?.relevance ?? num(o.relevance);
  const depth = it.curiosity?.depth ?? num(o.depth);
  const bloom = it.curiosity?.bloom_level ?? num(o.bloom_level) ?? num(o.bloom);
  return {
    ...(relevance != null ? { relevance } : {}),
    ...(depth != null ? { depth } : {}),
    ...(bloom != null ? { bloom } : {}),
  };
};

const Curiosity = ({ r }: { r: SLResult }): JSX.Element => {
  const c = r.curiosity;
  const items = r.items ?? [];
  const scores = items.map((it) => it.marks_awarded).filter((m): m is number => m != null);
  const best = items.find((it) => it.seq_no === c?.best_seq_no)?.marks_awarded;
  const bestScore = best ?? (scores.length ? Math.max(...scores) : null);
  const avg =
    c?.avg?.score ?? (scores.length ? scores.reduce((x, y) => x + y, 0) / scores.length : null);
  const bloomN = c?.avg?.bloom != null ? Math.min(6, Math.max(1, Math.round(c.avg.bloom))) : null;
  const topics = c?.topics ?? [];
  const unexplored = c?.unexplored_topics ?? [];
  const nTopics = topics.length + unexplored.length;
  return (
    <>
      <Tiles
        rows={[
          [
            'Asked',
            c?.cap ? `${c.asked ?? items.length}/${c.cap}` : String(c?.asked ?? items.length),
          ],
          ['Best', bestScore != null ? bestScore.toFixed(2) : '–'],
          ['Avg score', avg != null ? avg.toFixed(2) : '–'],
          [bloomN ? `Bloom · ${BLOOM[bloomN - 1]}` : 'Bloom', bloomN ? `L${bloomN}` : '–'],
          ...(nTopics ? ([['Topics', `${topics.length}/${nTopics}`]] as [string, string][]) : []),
          // Same total as the time card above — it read only time_spent_sec before (ISS_025).
          ['Time spent', resultTotalSec(r) ? fmtDur(resultTotalSec(r)) : '–'],
        ]}
      />
      {c?.coach_takeaway ? (
        <Card title="Coach’s takeaway">
          <Text style={mBody(12.5)}>{c.coach_takeaway}</Text>
        </Card>
      ) : null}
      {c?.avg ? (
        <View style={[slStyles.card, { flexDirection: 'row', gap: 8 }]}>
          {(
            [
              ['Relevance', c.avg.relevance],
              ['Depth', c.avg.depth],
              ['Bloom’s', c.avg.bloom],
            ] as [string, number | undefined][]
          ).map(([k, v]) => (
            <View key={k} style={{ flex: 1 }}>
              <Text style={mk(T.mutedSoft)}>{k}</Text>
              <Text style={styles.big}>{v != null ? Math.round(v * 10) / 10 : '–'}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {nTopics ? (
        <Card title="Topic coverage">
          {topics.map((t, k) => (
            <View key={`${t.topic_code ?? k}`} style={styles.rubricRow}>
              <Text style={[mBody(12), { flex: 1, color: T.ink }]}>
                {t.topic_name ?? t.topic_code}
              </Text>
              <Text style={styles.mono}>
                {t.asked ?? 0} asked{t.avg_score != null ? ` · avg ${t.avg_score.toFixed(1)}` : ''}
              </Text>
            </View>
          ))}
          {unexplored.map((t, k) => (
            <View key={`u${t.topic_code ?? k}`} style={styles.rubricRow}>
              <Text style={[mBody(12), { flex: 1 }]}>{t.topic_name ?? t.topic_code}</Text>
              <Text style={[styles.mono, { color: T.mutedSoft }]}>Not explored</Text>
            </View>
          ))}
        </Card>
      ) : null}
      {items.map((it, k) => {
        // What the student asked lives in response.question_text (ISS_022).
        const qText =
          it.response?.question_text ??
          it.response?.text ??
          it.curiosity?.question_text ??
          it.question?.text;
        const s = curiosityScores(it);
        const topic = curiosityTopic(it);
        const isBest = c?.best_seq_no != null && it.seq_no === c.best_seq_no;
        return (
          <Card
            key={`${it.pl_question_id}-${k}`}
            title={`Question ${k + 1} · ${it.marks_awarded != null ? `${it.marks_awarded}/10` : 'Awaiting evaluation'}${isBest ? ' · Best question' : ''}`}
          >
            <SLRich html={qText} style={[mBody(12.5), { color: T.ink }]} background={T.surface} />
            {topic.name || topic.off ? (
              <View style={styles.chipRow}>
                {topic.name && !topic.off ? <Text style={styles.tag}>{topic.name}</Text> : null}
                {topic.off ? (
                  <Text style={[styles.tag, { color: ST.warning, borderColor: ST.warning }]}>
                    Off topic
                  </Text>
                ) : null}
              </View>
            ) : null}
            {s.relevance != null || s.depth != null || s.bloom != null ? (
              <Text style={mBody(11.5)}>
                Relevance {s.relevance ?? '–'} · Depth {s.depth ?? '–'}
                {it.curiosity?.bloom_label || s.bloom
                  ? ` · ${it.curiosity?.bloom_label ?? `Bloom L${s.bloom}`}`
                  : ''}
              </Text>
            ) : null}
            {it.feedback?.verdict ? <Text style={mBody(12)}>{it.feedback.verdict}</Text> : null}
            {it.feedback?.nudge ? (
              <Text style={mBody(12)}>
                <Text style={{ fontFamily: FONTS.sansBold, color: T.ink }}>Push further: </Text>
                {it.feedback.nudge}
              </Text>
            ) : null}
            {it.feedback?.stronger_rewrite ? (
              <Text style={mBody(12)}>
                <Text style={{ fontFamily: FONTS.sansBold, color: T.ink }}>
                  Stronger phrasing:{' '}
                </Text>
                {it.feedback.stronger_rewrite}
              </Text>
            ) : null}
          </Card>
        );
      })}
    </>
  );
};

const flagCopy = (it: SLResultItem): string | null =>
  it.feedback?.flag
    ? (FLAG_COPY[it.feedback.flag] ??
      it.feedback.flag_reason ??
      'This answer was flagged and not marked.')
    : null;

const uniq = (a: (string | null | undefined)[]): string[] => {
  const seen = new Set<string>();
  return a
    .map((x) => (x ?? '').trim())
    .filter((x) => {
      const k = x.toLowerCase();
      if (!x || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
};

const Written = ({ r }: { r: SLResult }): JSX.Element => {
  const items = r.items ?? [];
  const flagged = items.filter((it) => it.feedback?.flag).length;
  const n =
    typeof r.subjective?.flagged === 'number' ? Math.max(r.subjective.flagged, flagged) : flagged;
  const clean = items.filter((it) => !it.feedback?.flag);
  const good = uniq(
    r.subjective?.strengths?.length
      ? r.subjective.strengths
      : clean.flatMap((it) => it.feedback?.strengths ?? []),
  );
  const missing = uniq(
    r.subjective?.improvements?.length
      ? r.subjective.improvements
      : clean.flatMap((it) => it.feedback?.improvements ?? []),
  );
  return (
    <>
      {n > 0 ? (
        <View
          style={[slStyles.card, { backgroundColor: ST.dangerSoft, borderColor: `${ST.danger}55` }]}
        >
          <Text style={[mBody(12.5), { color: T.ink }]}>
            <Text style={{ fontFamily: FONTS.sansBold }}>
              {n === 1 ? '1 answer was flagged' : `${n} answers were flagged`} and not marked.{' '}
            </Text>
            Only your own handwritten work is accepted — screenshots and typed or printed pages
            score zero. See the flagged question below for why.
          </Text>
        </View>
      ) : null}
      {good.length || missing.length ? (
        <Card title="Overall feedback">
          <Text style={mBody(11.5)}>
            The evaluator’s view of your answers. Model answers aren’t shown for written questions.
          </Text>
          <List label="What you did well" items={good} color={ST.success} />
          <List label="What was missing" items={missing} color={ST.warning} />
        </Card>
      ) : null}
      {items.map((it, k) => {
        const flag = flagCopy(it);
        return (
          <Card key={it.pl_question_id} title={`Question ${k + 1} · ${marks(it)}`}>
            {flag ? (
              <View style={styles.flag}>
                <Icon.info size={14} color={ST.danger} style={{ marginTop: 1 }} />
                <Text style={[mBody(12), { flex: 1, color: T.ink }]}>{flag}</Text>
              </View>
            ) : null}
            <SLRich
              html={it.question?.text}
              style={[mBody(12.5), { color: T.ink }]}
              background={T.surface}
            />
            {it.response?.text ? (
              <Collapsible label="Your answer">
                <SLRich html={it.response.text} style={mBody(12.5)} background={T.surface} />
              </Collapsible>
            ) : null}
            {it.files?.length ? (
              <Text style={mBody(11.5)}>Files: {it.files.map((f) => f.name).join(', ')}</Text>
            ) : null}
            {flag ? null : <Feedback it={it} />}
            {r.answers_revealed && it.answer_key?.model_answer ? (
              <Collapsible label="Model answer">
                <SLRich
                  html={it.answer_key.model_answer}
                  style={mBody(12.5)}
                  background={T.surface}
                />
              </Collapsible>
            ) : null}
          </Card>
        );
      })}
    </>
  );
};

const LEVEL_COL: Record<string, string> = {
  Exceeded: ST.success,
  Met: ST.success,
  Approaching: ST.warning,
  'Not Met': ST.danger,
};

const CaseStudy = ({ r, tone }: { r: SLResult; tone: Tone }): JSX.Element => {
  const cs = r.case_study;
  const it = r.items?.[0];
  const q = it?.question as (SLCase & { title?: string }) | null | undefined;
  const fb = it?.feedback;
  const title = cleanCaseText(cs?.case?.title ?? q?.title) || 'Case study';
  const caseData: SLCase = { ...q, title, scenario: q?.scenario ?? cs?.case?.scenario ?? null };
  const hasCase =
    caseLines(caseData.scenario).length > 0 ||
    caseLines(caseData.context).length > 0 ||
    (caseData.sections?.length ?? 0) > 0;
  const turns = cs?.turns ?? [];
  const mine = turns.filter((t) => t.role === 'student' || t.role === 'user').length;
  const tasks = cs?.tasks ?? [];
  const criteria = cs?.criteria ?? [];
  const met = criteria.filter((c) => c.level === 'Exceeded' || c.level === 'Met').length;
  const stats: [string, string][] = [
    ...(mine ? ([['Your messages', String(mine)]] as [string, string][]) : []),
    ...(tasks.length
      ? ([
          [
            'Tasks covered',
            `${tasks.filter((t) => t.status === 'covered').length}/${tasks.length}`,
          ],
        ] as [string, string][])
      : []),
    ...(criteria.length
      ? ([['Criteria met', `${met}/${criteria.length}`]] as [string, string][])
      : []),
  ];
  return (
    <>
      {stats.length ? <Tiles rows={stats} /> : null}
      {hasCase ? (
        <View style={slStyles.card}>
          <Collapsible label={`The case · ${title}`}>
            <SLCaseBody c={caseData} />
          </Collapsible>
        </View>
      ) : null}
      {fb?.summary || fb?.strengths?.length || fb?.improvements?.length ? (
        <Card title="Feedback">
          {fb.summary ? (
            <Text style={[mBody(12.5), { color: T.ink }]}>
              <Text style={{ fontFamily: FONTS.sansBold }}>Tutor summary. </Text>
              {fb.summary}
            </Text>
          ) : null}
          <List label="Strengths" items={fb.strengths} color={ST.success} />
          <List label="Areas to improve" items={fb.improvements} color={ST.warning} />
        </Card>
      ) : null}
      {criteria.length ? (
        <Card title="How you did">
          {criteria.map((c) => (
            <View key={c.name} style={{ gap: 2, paddingVertical: 4 }}>
              <View style={styles.rubricRow}>
                <Text style={[mBody(12.5), { flex: 1, color: T.ink }]}>{c.name}</Text>
                <Text style={[styles.mono, { color: LEVEL_COL[c.level ?? ''] ?? T.ink }]}>
                  {c.level ?? ''} · {c.score}/{c.scale ?? 10}
                </Text>
              </View>
              {c.evidence ? <Text style={mBody(11.5)}>{c.evidence}</Text> : null}
            </View>
          ))}
        </Card>
      ) : null}
      {tasks.length ? (
        <Card title="Tasks">
          {tasks.map((t) => (
            <View key={t.index} style={styles.rubricRow}>
              <SLStepIcon state={t.status === 'covered' ? 'done' : 'todo'} tone={tone} size={15} />
              <Text style={[mBody(12), { flex: 1, color: T.ink }]}>{cleanCaseText(t.text)}</Text>
            </View>
          ))}
        </Card>
      ) : null}
      {turns.length ? (
        <View style={slStyles.card}>
          {/* Counted separately — a combined number read like the student's own count (ISS_038). */}
          <Collapsible label={`The conversation · You ${mine} · Tutor ${turns.length - mine}`}>
            {turns.map((t, k) => {
              const me = t.role === 'student' || t.role === 'user';
              return (
                <View
                  key={k}
                  style={[
                    styles.turn,
                    me ? { alignSelf: 'flex-end', backgroundColor: tone.soft } : styles.turnTutor,
                  ]}
                >
                  <Text style={mk(me ? tone.ink : T.mutedSoft)}>{me ? 'You' : 'Tutor'}</Text>
                  <Text style={mBody(12.5)}>{t.text}</Text>
                </View>
              );
            })}
          </Collapsible>
        </View>
      ) : null}
    </>
  );
};

/** Rubric scores as bars — a list ({name, score, max}) or an object of numbers. */
const rubricBars = (it: SLResultItem): { name: string; score: number; max: number }[] => {
  const rows = rubricRows(it);
  if (rows.length)
    return rows
      .filter((x) => x.score != null)
      .map((x) => ({ name: x.name, score: x.score ?? 0, max: x.max ?? 10 }));
  const o = (
    it.rubric_scores && !Array.isArray(it.rubric_scores) ? it.rubric_scores : {}
  ) as Record<string, unknown>;
  return Object.entries(o)
    .filter(([, v]) => typeof v === 'number')
    .map(([k, v]) => ({
      name: k.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()),
      score: v as number,
      max: 10,
    }));
};

const VideoTake = ({ uri }: { uri: string }): JSX.Element => {
  const player = useVideoPlayer(uri);
  return <VideoView player={player} style={styles.take} nativeControls contentFit="contain" />;
};

/** Like the web: one question at a time (chips), the graded take, rubric bars, what went well /
 *  what to add next time, the evaluator's note, the transcript (ISS_083). */
const Video = ({ r, tone }: { r: SLResult; tone: Tone }): JSX.Element => {
  const items = r.items ?? [];
  const [sel, setSel] = useState(0);
  const it = items[Math.min(sel, Math.max(0, items.length - 1))];
  if (!it) return <Text style={mBody()}>There’s nothing to review for this attempt.</Text>;
  const takes = (it.files ?? []).filter((f) => f.kind === 'video_take');
  const take = takes.find((f) => f.is_selected) ?? takes[0];
  const bars = rubricBars(it);
  const flag = flagCopy(it);
  return (
    <>
      {items.length > 1 ? (
        <View style={styles.objTabs}>
          {items.map((x, k) => (
            <Touchable
              key={`${x.pl_question_id}-${k}`}
              accessibilityLabel={`Question ${k + 1}`}
              onPress={() => setSel(k)}
              style={[
                styles.objTab,
                k === sel ? { backgroundColor: tone.soft, borderColor: tone.solid } : null,
              ]}
            >
              <Text style={[styles.objTabText, k === sel ? { color: tone.ink } : null]}>
                Question {k + 1}
              </Text>
            </Touchable>
          ))}
        </View>
      ) : null}
      <Card title={`Question ${sel + 1} · ${marks(it)}`}>
        {flag ? (
          <View style={styles.flag}>
            <Icon.info size={14} color={ST.danger} style={{ marginTop: 1 }} />
            <Text style={[mBody(12), { flex: 1, color: T.ink }]}>{flag}</Text>
          </View>
        ) : null}
        <SLRich
          html={it.question?.text}
          style={[mBody(12.5), { color: T.ink }]}
          background={T.surface}
        />
        {take?.url ? <VideoTake key={take.file_id} uri={take.url} /> : null}
        {bars.length ? (
          <View style={{ gap: 7 }}>
            <Text style={mk(T.muted)}>Rubric</Text>
            {bars.map((b) => (
              <View key={b.name} style={{ gap: 3 }}>
                <View style={styles.rubricRow}>
                  <Text style={[mBody(12), { flex: 1, color: T.ink }]}>{b.name}</Text>
                  <Text style={styles.mono}>
                    {fmtMarks(b.score)}/{fmtMarks(b.max)}
                  </Text>
                </View>
                <View style={styles.timeBarTrack}>
                  <View
                    style={{
                      width: `${Math.min(100, (b.score / (b.max || 1)) * 100)}%`,
                      height: '100%',
                      borderRadius: 3,
                      backgroundColor: tone.solid,
                    }}
                  />
                </View>
              </View>
            ))}
          </View>
        ) : null}
        {flag ? null : (
          <>
            <List label="What you did well" items={it.feedback?.strengths} color={ST.success} />
            <List label="Next time, add" items={it.feedback?.improvements} color={ST.warning} />
            {it.feedback?.summary ? (
              <Text style={mBody(12)}>
                <Text style={{ fontFamily: FONTS.sansBold, color: T.ink }}>Evaluator’s note. </Text>
                {it.feedback.summary}
              </Text>
            ) : null}
          </>
        )}
        {it.feedback?.transcript ? (
          <Collapsible label="Transcript">
            <Text style={mBody(12)}>{it.feedback.transcript}</Text>
          </Collapsible>
        ) : null}
      </Card>
    </>
  );
};

// ───── Objective / adaptive (Review, Topics, Bloom's, Time, Integrity) ─────

type ObjTab = 'review' | 'topics' | 'bloom' | 'time' | 'integrity';

const INTEGRITY_LABEL: Record<string, string> = {
  tab_switch: 'Left the app',
  fullscreen_exit: 'Left full screen',
  copy_paste: 'Copy / paste attempt',
  auto_submit: 'Submitted automatically',
  offline: 'Went offline',
  no_face: 'Face not visible',
  multi_face: 'More than one face',
  diff_face: 'A different person',
  off_centre: 'Not centred',
};

/** Proctoring tallies + log. Only for proctored activities — a catch-up practice isn't (ISS_061). */
export const SLIntegrity = ({ r }: { r: SLResult }): JSX.Element => {
  const counts = Object.entries(r.proctor?.counts ?? {}).filter(([, v]) => Number(v) > 0);
  const events = (r.proctor?.events ?? []).filter(Boolean);
  const any = counts.length > 0 || events.length > 0;
  return (
    <Card title={any ? 'Proctoring events logged' : 'Clean attempt'}>
      {any ? (
        <>
          {counts.map(([k, v]) => (
            <View key={k} style={styles.rubricRow}>
              <Text style={[mBody(12), { flex: 1, color: T.ink }]}>{INTEGRITY_LABEL[k] ?? k}</Text>
              <Text style={styles.mono}>×{String(v)}</Text>
            </View>
          ))}
          {events.map((e, k) => (
            <Text key={`${e.at}-${k}`} style={mBody(11.5)}>
              {new Date(e.at).toLocaleTimeString()} · {INTEGRITY_LABEL[e.type] ?? e.type}
              {e.detail ? ` · ${e.detail}` : ''}
            </Text>
          ))}
        </>
      ) : (
        <Text style={mBody(12)}>No proctoring flags were recorded during this attempt.</Text>
      )}
    </Card>
  );
};

// The web's "Time distribution" chart colours (ISS_059). The bars, legend and avg line reuse theme
// tokens (success / danger / line / TEAL.solid = #9A6AA8); only the avg pill's fill + text are new.
const AVG_LINE = TEAL.solid;
const AVG_PILL_BG = '#F2ECF4';
const AVG_PILL_INK = '#6F4C79';
const BAR_AREA = 106;
const OUTCOME_COL: Record<ReturnType<typeof itemOutcome>, string> = {
  correct: ST.success,
  wrong: ST.danger,
  partial: ST.warning,
  skipped: T.line,
};
const OUTCOME_LABEL: Record<ReturnType<typeof itemOutcome>, string> = {
  correct: 'Correct',
  wrong: 'Wrong',
  partial: 'Partial',
  skipped: 'Skipped',
};

/** A 1px dashed rule. SVG, not `borderStyle: 'dashed'` — a dashed border on one side only doesn't
 *  render dashed on iOS (RN draws dashes only with a uniform border on every side). */
const DashLine = (): JSX.Element => (
  <Svg width="100%" height={1}>
    <Line
      x1="0"
      y1="0.5"
      x2="100%"
      y2="0.5"
      stroke={AVG_LINE}
      strokeWidth={1}
      strokeDasharray="4 3"
    />
  </Svg>
);

/** Time per question — the web's Time section (ISS_059): Total / Avg / Fastest / Slowest tiles, a
 *  column per question coloured by outcome, a dashed average line, bars that ran over it outlined,
 *  the legend and a one-line pace summary. Was text tiles + plain horizontal bars on mobile. */
const TimeSection = ({
  items,
  totalTime,
  answered,
  timeLimitSec,
}: {
  items: SLResultItem[];
  totalTime: number;
  answered: number;
  timeLimitSec: number | null | undefined;
}): JSX.Element => {
  const rows = items.map((it, k) => ({
    k: k + 1,
    sec: Math.max(0, Math.round(it.time_spent_sec ?? 0)),
    out: itemOutcome(it),
  }));
  const timed = rows.filter((x) => x.sec > 0);
  const avg = timed.length ? timed.reduce((x, y) => x + y.sec, 0) / timed.length : 0;
  const max = Math.max(1, ...rows.map((x) => x.sec));
  const fastest = timed.reduce<(typeof rows)[number] | null>(
    (a, x) => (!a || x.sec < a.sec ? x : a),
    null,
  );
  const slowest = timed.reduce<(typeof rows)[number] | null>(
    (a, x) => (!a || x.sec > a.sec ? x : a),
    null,
  );
  const n = rows.length;
  // Narrower gaps as questions grow (adaptive tests run up to 50); label every 5th past 12.
  const gap = n <= 10 ? 8 : n <= 20 ? 4 : 2;
  const showLabel = (k: number): boolean => n <= 12 || k === 1 || k === n || k % 5 === 0;
  const legend = (['correct', 'wrong', 'partial', 'skipped'] as const).filter(
    (o) => o !== 'partial' || rows.some((x) => x.out === 'partial'),
  );
  const uneven = !!slowest && avg > 0 && slowest.sec > avg * 2 && slowest.sec - avg >= 10;
  const pace = uneven
    ? `Q${slowest.k} took the longest at ${fmtDur(slowest.sec)}, well over your ${fmtDur(avg)} average.`
    : 'Your pace was fairly even across questions.';
  return (
    <>
      <Tiles
        rows={[
          ['Total time', fmtDur(totalTime)],
          ['Avg / question', answered ? fmtDur(totalTime / answered) : '–'],
          [`Fastest${fastest ? ` (Q${fastest.k})` : ''}`, fastest ? fmtDur(fastest.sec) : '–'],
          [`Slowest${slowest ? ` (Q${slowest.k})` : ''}`, slowest ? fmtDur(slowest.sec) : '–'],
          ...(timeLimitSec
            ? ([['Time limit', `${Math.round(timeLimitSec / 60)} min`]] as [string, string][])
            : []),
        ]}
      />
      {timed.length ? (
        <View style={slStyles.card}>
          <Text style={mk(T.mutedSoft)}>Time per question</Text>
          <Text style={styles.chartTitle}>Time distribution</Text>
          <View style={[styles.chartBars, { gap }]}>
            {rows.map((x) => {
              const over = x.sec > avg;
              return (
                <View
                  key={x.k}
                  accessible
                  accessibilityLabel={`Question ${x.k} · ${OUTCOME_LABEL[x.out]}, Time: ${fmtDur(x.sec)}, ${over ? `${fmtDur(x.sec - avg)} over your average` : 'At or under your average'}`}
                  style={styles.chartCol}
                >
                  <View
                    style={[
                      styles.chartBar,
                      {
                        height: Math.max(2, (x.sec / max) * BAR_AREA),
                        backgroundColor: OUTCOME_COL[x.out],
                      },
                      over ? styles.chartOver : null,
                    ]}
                  />
                </View>
              );
            })}
            <View
              pointerEvents="none"
              style={[styles.chartAvg, { bottom: (avg / max) * BAR_AREA }]}
            >
              <DashLine />
              <Text style={styles.chartAvgPill}>avg {fmtDur(avg)}</Text>
            </View>
          </View>
          <View style={[styles.chartLabels, { gap }]}>
            {rows.map((x) => (
              <Text key={x.k} style={styles.chartLabel} numberOfLines={1}>
                {showLabel(x.k) ? x.k : ''}
              </Text>
            ))}
          </View>
          <View style={styles.chartLegend}>
            {legend.map((o) => (
              <View key={o} style={styles.chartLegendItem}>
                <View style={[styles.chartSwatch, { backgroundColor: OUTCOME_COL[o] }]} />
                <Text style={styles.chartLegendText}>{OUTCOME_LABEL[o]}</Text>
              </View>
            ))}
            <View style={styles.chartLegendItem}>
              <View style={styles.chartLegendAvg}>
                <DashLine />
              </View>
              <Text style={styles.chartLegendText}>Avg · outlined bars ran over</Text>
            </View>
          </View>
        </View>
      ) : null}
      <View style={styles.paceRow}>
        <Icon.clock size={15} color={T.muted} />
        <Text style={[mBody(12.5), { flex: 1 }]}>
          Total time: {fmtDur(totalTime)}. {timed.length ? pace : ''}
        </Text>
      </View>
    </>
  );
};

export const SLObjectiveResult = ({
  r,
  tone,
  bars,
  pass,
  floor,
  proctored,
}: {
  r: SLResult;
  tone: Tone;
  bars: TopicScore[];
  pass: number;
  floor: number;
  /** Integrity only for a proctored activity (ISS_061). */
  proctored: boolean;
}): JSX.Element => {
  const items = r.items ?? [];
  const [tab, setTab] = useState<ObjTab>('review');
  const count = (k: ReturnType<typeof itemOutcome>): number =>
    items.filter((it) => itemOutcome(it) === k).length;
  const correct = r.summary?.correct ?? count('correct');
  const wrong = r.summary?.wrong ?? count('wrong');
  const partial = r.summary?.partial ?? count('partial');
  const skipped = r.summary?.skipped ?? count('skipped');
  const answered = correct + wrong + partial;
  const accuracy = r.summary?.accuracy_pct ?? (answered ? (correct / answered) * 100 : null);

  const blooms = new Map<string, TopicScore>();
  items.forEach((it) => {
    const name = it.meta?.blooms_label;
    if (!name) return;
    const b = blooms.get(name) ?? { name, correct: 0, total: 0 };
    b.total += 1;
    if (it.is_correct) b.correct += 1;
    blooms.set(name, b);
  });
  const bloomRows = [...blooms.values()];

  const totalTime = resultTotalSec(r);
  const answeredN = r.timing?.answered ?? answered;
  const nEvents = Math.max(
    (r.proctor?.events ?? []).filter(Boolean).length,
    Object.values(r.proctor?.counts ?? {}).reduce((x, v) => x + Number(v ?? 0), 0),
  );

  const tabs: [ObjTab, string][] = [
    ['review', 'Review'],
    ...(bars.length ? ([['topics', 'Topics']] as [ObjTab, string][]) : []),
    ...(bloomRows.length ? ([['bloom', 'Bloom’s']] as [ObjTab, string][]) : []),
    ['time', 'Time'],
    ...(proctored ? ([['integrity', 'Integrity']] as [ObjTab, string][]) : []),
  ];

  return (
    <>
      <Tiles
        rows={[
          ['Correct', String(correct)],
          ['Wrong', String(wrong)],
          ...(partial ? ([['Partial', String(partial)]] as [string, string][]) : []),
          ['Not answered', String(skipped)],
          ['Accuracy', accuracy != null ? `${pctRound(accuracy)}%` : '–'],
          // Time and integrity up front, not only behind their tabs (ISS_073, ISS_074).
          ['Time spent', totalTime ? fmtDur(totalTime) : '–'],
          ...(proctored
            ? ([['Integrity', nEvents ? `${nEvents} events` : 'Clean']] as [string, string][])
            : []),
        ]}
      />
      {r.adaptive?.difficulty_breakdown?.length ? (
        <Card title="By difficulty">
          {r.adaptive.difficulty_breakdown.map((d, k) => (
            <View key={k} style={styles.rubricRow}>
              <Text style={[mBody(12), { flex: 1, color: T.ink }]}>
                {d.label ?? `Level ${d.level}`}
              </Text>
              <Text style={styles.mono}>
                {d.correct ?? 0}/{d.attempted ?? 0}
              </Text>
            </View>
          ))}
        </Card>
      ) : null}
      <View style={styles.objTabs}>
        {tabs.map(([k, label]) => (
          <Touchable
            key={k}
            accessibilityLabel={label}
            onPress={() => setTab(k)}
            style={[
              styles.objTab,
              tab === k ? { backgroundColor: tone.soft, borderColor: tone.solid } : null,
            ]}
          >
            <Text style={[styles.objTabText, tab === k ? { color: tone.ink } : null]}>{label}</Text>
          </Touchable>
        ))}
      </View>
      {tab === 'review' ? (
        <SLReviewAnswers
          key={r.attempt_id}
          items={items}
          revealed={!!r.answers_revealed}
          tone={tone}
          defaultOpen
        />
      ) : tab === 'topics' ? (
        <SLBars rows={bars} heading="Topics" pass={pass} floor={floor} />
      ) : tab === 'bloom' ? (
        <SLBars rows={bloomRows} heading="Bloom’s taxonomy" pass={pass} floor={floor} />
      ) : tab === 'time' ? (
        <TimeSection
          items={items}
          totalTime={totalTime}
          answered={answeredN}
          timeLimitSec={r.timing?.time_limit_sec}
        />
      ) : (
        <SLIntegrity r={r} />
      )}
    </>
  );
};

// ───── Every type ─────

/** "Since your last attempt" (web): the change overall and per topic, biggest change first. */
export const SLSinceLast = ({ r }: { r: SLResult }): JSX.Element | null => {
  const prev = r.previous;
  if (!prev || prev.score_pct == null || r.score_pct == null) return null;
  const from = pctRound(prev.score_pct);
  const to = pctRound(r.score_pct);
  const d = to - from;
  const col = d > 0 ? ST.success : d < 0 ? ST.danger : T.muted;
  const line = (a: number, b: number): string =>
    b > a
      ? `Up from ${a}% to ${b}%`
      : b < a
        ? `Down from ${a}% to ${b}%`
        : `Same as last time (${b}%)`;
  const was = new Map((prev.topics ?? []).map((t) => [t.topic_id, t]));
  const rows = (r.topics ?? [])
    .flatMap((t) => {
      const p = was.get(t.id);
      if (p?.pct == null || t.pct == null) return [];
      return [
        { id: t.id, name: t.name ?? p.name ?? 'Topic', a: pctRound(p.pct), b: pctRound(t.pct) },
      ];
    })
    .sort((x, y) => Math.abs(y.b - y.a) - Math.abs(x.b - x.a))
    .slice(0, 5);
  return (
    <View style={[slStyles.card, { gap: 6 }]}>
      <Text style={mk(T.muted)}>Since your last attempt</Text>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
        <Text style={[styles.big, { color: col, marginTop: 0 }]}>
          {d > 0 ? '+' : ''}
          {d}%
        </Text>
        <Text style={mBody(12.5)}>{line(from, to)} overall</Text>
      </View>
      {rows.map((t) => (
        <View key={t.id} style={[styles.rubricRow, { paddingVertical: 4 }]}>
          <Text style={[mBody(12), { flex: 1, color: T.ink }]}>{t.name}</Text>
          <Text style={mBody(11.5)}>{line(t.a, t.b)}</Text>
        </View>
      ))}
    </View>
  );
};

/** "Topics to revise" (web next_steps), each with its study deck when there is one. */
export const SLNextSteps = ({
  r,
  onOpenDeck,
}: {
  r: SLResult;
  onOpenDeck?: (blockId: number) => void;
}): JSX.Element | null => {
  const steps = r.next_steps ?? [];
  if (!steps.length) return null;
  return (
    <View style={[slStyles.card, { gap: 6 }]}>
      <Text style={mk(T.muted)}>Topics to revise</Text>
      <Text style={styles.h13}>Go over these before your next step</Text>
      {steps.map((s) => {
        const deck = s.deck_block_id;
        return (
          <View key={s.topic_id} style={[styles.rubricRow, { paddingVertical: 5 }]}>
            <Text style={[mBody(12.5), { flex: 1, color: T.ink }]}>
              Revise <Text style={{ fontFamily: FONTS.sansBold }}>{s.name ?? 'this topic'}</Text>
              {s.pct != null ? ` (${pctRound(s.pct)}%)` : ''}
            </Text>
            {deck != null && onOpenDeck ? (
              <Touchable accessibilityLabel="Open study deck" onPress={() => onOpenDeck(deck)}>
                <Text style={styles.link}>Open study deck</Text>
              </Touchable>
            ) : null}
          </View>
        );
      })}
    </View>
  );
};

/** null for objective (SLObjectiveResult covers it). */
export const SLTypeResult = ({ r, tone }: { r: SLResult; tone: Tone }): JSX.Element | null => {
  switch (r.block_type) {
    case 'coding':
      return <Coding r={r} />;
    case 'curiosity':
      return <Curiosity r={r} />;
    case 'subjective':
      return <Written r={r} />;
    case 'case_study':
      return <CaseStudy r={r} tone={tone} />;
    case 'video':
      return <Video r={r} tone={tone} />;
    default:
      return null;
  }
};

const styles = StyleSheet.create({
  h13: { fontSize: 13, fontFamily: FONTS.sansBold, color: T.ink },
  big: { fontSize: 16, fontFamily: FONTS.sansBold, color: T.ink, marginTop: 3 },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  toggleText: { fontSize: 12.5, fontFamily: FONTS.sansSemibold, color: T.ink },
  verdict: { fontSize: 12.5, fontFamily: FONTS.sansSemibold },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  chip: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 2,
    paddingHorizontal: 7,
    overflow: 'hidden',
  },
  code: {
    fontFamily: FONTS.mono,
    fontSize: 11.5,
    lineHeight: 17,
    color: T.ink,
    backgroundColor: T.surfaceAlt,
    borderRadius: 8,
    padding: 10,
  },
  mono: { fontFamily: FONTS.monoBold, fontSize: 11.5, color: T.ink },
  rubricRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: {
    flexBasis: '30%',
    flexGrow: 1,
    alignItems: 'center',
    gap: 2,
    backgroundColor: T.surfaceAlt,
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 6,
  },
  monoSmall: { fontFamily: FONTS.mono, fontSize: 11, color: T.ink },
  caseHead: { fontSize: 12, fontFamily: FONTS.sansSemibold },
  flag: {
    flexDirection: 'row',
    gap: 8,
    borderRadius: 9,
    padding: 9,
    backgroundColor: ST.dangerSoft,
  },
  turn: { maxWidth: '92%', borderRadius: 10, padding: 9, marginTop: 6, gap: 2 },
  turnTutor: {
    alignSelf: 'flex-start',
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  tag: {
    fontSize: 10.5,
    fontFamily: FONTS.sansSemibold,
    color: T.muted,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 999,
    paddingVertical: 2,
    paddingHorizontal: 8,
    overflow: 'hidden',
  },
  take: { width: '100%', height: 220, borderRadius: 10, backgroundColor: '#000' },
  timeBarTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: T.surfaceAlt },
  // web Time distribution: 120px chart (bars + 2px gap + 9px mono labels), 3px top corners
  chartTitle: { fontSize: 14.5, fontFamily: FONTS.sansBold, color: T.ink, marginTop: 2 },
  chartBars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: BAR_AREA,
    marginTop: 22,
  },
  chartCol: { flex: 1, justifyContent: 'flex-end', height: '100%' },
  chartBar: { width: '100%', borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  chartOver: { borderWidth: 1, borderColor: AVG_LINE },
  chartAvg: { position: 'absolute', left: 0, right: 0, height: 1 },
  chartAvgPill: {
    position: 'absolute',
    right: 0,
    top: -16,
    paddingHorizontal: 6,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: AVG_PILL_BG,
    color: AVG_PILL_INK,
    fontFamily: FONTS.mono,
    fontSize: 9.5,
    lineHeight: 13,
  },
  chartLabels: { flexDirection: 'row', marginTop: 2 },
  chartLabel: {
    flex: 1,
    textAlign: 'center',
    fontFamily: FONTS.mono,
    fontSize: 9,
    lineHeight: 13,
    color: T.mutedSoft,
  },
  chartLegend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 4, marginTop: 10 },
  chartLegendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  chartSwatch: { width: 10, height: 10, borderRadius: 3 },
  chartLegendAvg: { width: 14, height: 1 },
  chartLegendText: { fontSize: 11, fontFamily: FONTS.sans, color: T.muted },
  paceRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  objTabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  objTab: {
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: T.surface,
  },
  objTabText: { fontSize: 12, fontFamily: FONTS.sansSemibold, color: T.muted },
  link: {
    fontSize: 12,
    fontFamily: FONTS.sansSemibold,
    color: T.ink,
    textDecorationLine: 'underline',
  },
});
