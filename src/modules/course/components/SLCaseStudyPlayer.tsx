// Self-learning CASE STUDY player (handoff §11.7). If the case must be chosen
// (`needs_selection`), a picker calls POST /pl/caseStudy/select. Otherwise: the case (collapsible),
// the task checklist, and a tutor chat (POST /pl/caseStudy/chat) with a turn counter. Submit is
// disabled until the student has sent a message (the server also refuses with `no_discussion`);
// the dialog lists tasks not yet covered. After the tutor concludes (or the turn limit), the chat
// closes and the student submits. Graded by AI after submit.
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { useSLAttempt } from '../hooks/useSLAttempt';
import type { SLCase, SLCaseStudyPayload, SLCaseTask, SLCaseTurn } from '../selflearn/types';
import { selfLearnApi, slErrorCode, slErrorMessage } from '../services/selfLearnApi';
import { FONTS, ST, T, type Tone } from '../theme';
import { SLAttemptFrame, SLSubmitSheet } from './SLAttemptFrame';
import { mBody, mk, SLButton, SLStepIcon, slStyles } from './SLAtoms';

const CHAT_ERRORS: Record<string, string> = {
  too_short: 'Write a little more — a few words at least.',
  too_long: 'That message is too long. Keep it under 1000 characters.',
  concluded: 'This discussion is complete — submit when you’re ready.',
  tutor_unavailable: 'The tutor is unavailable right now. Try again in a moment.',
  rate_limited: 'Too many messages in a short time. Wait a moment and try again.',
  needs_selection: 'Choose a case first.',
};

const isStudent = (role: string): boolean => role === 'student' || role === 'user';

/** Case text arrives escaped / as JSON-array strings / wrapped in brackets (web cleanCaseText). */
export const cleanCaseText = (s: string | null | undefined): string => {
  let t = (s ?? '').trim();
  if (t.startsWith('[') && t.endsWith(']')) {
    try {
      const arr = JSON.parse(t) as unknown;
      if (Array.isArray(arr)) t = arr.map(String).join('\n\n');
    } catch {
      t = t.slice(1, -1);
    }
  }
  return t
    .replace(/\\n/g, '\n')
    .replace(/\\"/g, '"')
    .replace(/\\'/g, '’')
    .replace(/^"|"$/g, '')
    .trim();
};

/** A section's `content` / key facts arrive as a string, a list, or a JSON-array string (web YG). */
export const caseLines = (v: unknown): string[] => {
  if (Array.isArray(v)) return v.flatMap(caseLines);
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return caseLines(o.text ?? o.content ?? o.body ?? o.value ?? '');
  }
  if (typeof v !== 'string' && typeof v !== 'number') return [];
  const t = cleanCaseText(String(v));
  return t ? [t] : [];
};

/** The case, readable both during the attempt and on the result page. */
export const SLCaseBody = ({ c, selectable }: { c: SLCase; selectable?: boolean }): JSX.Element => {
  const sections = [...(c.sections ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const facts = caseLines(c.key_facts);
  const goals = caseLines(c.learning_objectives);
  const block = (head: string | null, lines: string[], bullet = false): JSX.Element | null =>
    lines.length ? (
      <View key={head ?? lines[0]}>
        {head ? <Text style={styles.secHead}>{head}</Text> : null}
        {lines.map((l, k) => (
          <Text key={k} selectable={selectable} style={styles.caseText}>
            {bullet ? `• ${l}` : l}
          </Text>
        ))}
      </View>
    ) : null;
  return (
    <View style={{ gap: 10 }}>
      {block('Scenario', caseLines(c.scenario))}
      {block('Context', caseLines(c.context))}
      {sections.map((sec) =>
        block(
          cleanCaseText(sec.title ?? sec.heading) || null,
          caseLines(sec.content ?? sec.body ?? sec.text),
        ),
      )}
      {block('Key facts', facts, true)}
      {block('Learning objectives', goals, true)}
    </View>
  );
};

export const SLCaseStudyPlayer = ({
  blockId,
  graded,
  tone,
  insets,
  kicker,
  title,
  onSubmitted,
  onClose,
  onSkipped,
}: {
  blockId: number;
  graded: boolean;
  tone: Tone;
  insets: EdgeInsets;
  kicker: string;
  title: string;
  onSubmitted: (attemptId: number) => void;
  onClose: () => void;
  /** Catch-up practice with no questions (`no_questions`): it counts as done — go on. */
  onSkipped?: () => void;
}): JSX.Element => {
  const A = useSLAttempt(blockId, onSubmitted);
  const cs: SLCaseStudyPayload | undefined = A.payload?.case_study;
  const [turns, setTurns] = useState<SLCaseTurn[]>([]);
  const [tasks, setTasks] = useState<SLCaseTask[]>([]);
  const [used, setUsed] = useState(0);
  const [limit, setLimit] = useState(25);
  const [concluded, setConcluded] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [caseOpen, setCaseOpen] = useState(true);
  const [sheet, setSheet] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const noPaste = !!A.payload?.proctoring.enabled && !!A.payload?.proctoring.block_copy_paste;

  useEffect(() => {
    if (!cs) return;
    setTurns(cs.turns ?? []);
    setTasks(cs.tasks ?? []);
    setUsed(cs.turns_used ?? 0);
    setLimit(cs.turn_limit ?? 25);
    setConcluded(!!cs.concluded);
    if ((cs.turns ?? []).length) setCaseOpen(false);
  }, [cs]);

  const select = async (plQuestionId: number): Promise<void> => {
    const ref = A.getRef();
    if (!ref) return;
    setBusy(true);
    try {
      A.replacePayload(await selfLearnApi.caseStudySelect(ref, plQuestionId));
    } catch (e) {
      if (!A.guard(e)) A.setError(slErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const send = async (): Promise<void> => {
    const ref = A.getRef();
    const m = msg.trim();
    if (!ref || !m || busy) return;
    setBusy(true);
    setErr(null);
    setTurns((t) => [...t, { role: 'student', text: m }]);
    setMsg('');
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
    const secs = A.takeTime();
    try {
      const r = await selfLearnApi.caseStudyChat(ref, { message: m, time_spent_sec: secs });
      setTurns((t) => [...t, { role: 'tutor', text: r.reply }]);
      setTasks(r.tasks ?? tasks);
      setUsed(r.turns_used);
      setLimit(r.turn_limit);
      setConcluded(r.concluded);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
    } catch (e) {
      if (A.guard(e)) return;
      // The message didn't count — keep its time for the next write (ISS_079).
      A.giveBackTime(secs);
      const code = slErrorCode(e);
      if (code === 'concluded') setConcluded(true);
      // The message didn't count — put it back for editing.
      setTurns((t) => t.slice(0, -1));
      setMsg(m);
      setErr((code && CHAT_ERRORS[code]) || slErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const studentTurns = turns.filter((t) => isStudent(t.role)).length;
  const uncovered = tasks.filter((t) => t.status !== 'covered');

  let body: JSX.Element;
  if (cs?.needs_selection) {
    body = (
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.body}>
        <Text style={mk(T.muted)}>Choose a case</Text>
        {(cs.options ?? []).map((o) => (
          <Touchable
            key={o.pl_question_id}
            accessibilityLabel={o.title}
            disabled={busy}
            onPress={() => void select(o.pl_question_id)}
            style={slStyles.card}
          >
            <Text style={styles.caseTitle}>{cleanCaseText(o.title)}</Text>
            {o.scenario ? (
              <Text style={[mBody(12), { marginTop: 4 }]} numberOfLines={4}>
                {cleanCaseText(o.scenario)}
              </Text>
            ) : null}
          </Touchable>
        ))}
        {busy ? <ActivityIndicator color={tone.solid} /> : null}
      </ScrollView>
    );
  } else {
    const c = cs?.case;
    body = (
      <View style={{ flex: 1 }}>
        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          {c ? (
            <View style={slStyles.card}>
              <Touchable
                accessibilityLabel="Toggle the case"
                onPress={() => setCaseOpen((v) => !v)}
                style={styles.caseHead}
              >
                <Text style={[styles.caseTitle, { flex: 1 }]}>{cleanCaseText(c.title)}</Text>
                {caseOpen ? (
                  <Icon.chevronUp size={15} color={T.muted} />
                ) : (
                  <Icon.chevronDown size={15} color={T.muted} />
                )}
              </Touchable>
              {caseOpen ? (
                <View style={{ marginTop: 8 }}>
                  <SLCaseBody c={c} selectable={!noPaste} />
                </View>
              ) : null}
            </View>
          ) : null}
          {tasks.length ? (
            <View style={slStyles.card}>
              <Text style={mk(T.muted)}>Tasks</Text>
              {tasks.map((t) => (
                <View key={t.index} style={styles.task}>
                  <SLStepIcon
                    state={
                      t.status === 'covered'
                        ? 'done'
                        : t.status === 'in_progress'
                          ? 'current'
                          : 'todo'
                    }
                    tone={tone}
                    size={16}
                  />
                  <Text style={[mBody(12), { flex: 1, color: T.ink }]}>
                    {cleanCaseText(t.text)}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
          {turns.map((t, k) => {
            const me = isStudent(t.role);
            return (
              <View
                key={k}
                style={[
                  styles.bubble,
                  me ? [styles.me, { backgroundColor: tone.soft }] : styles.tutor,
                ]}
              >
                <Pressable accessible={false} onPress={Keyboard.dismiss}>
                  <Text style={mk(me ? tone.ink : T.mutedSoft)}>{me ? 'You' : 'Tutor'}</Text>
                  <Text style={styles.bubbleText}>{t.text}</Text>
                </Pressable>
              </View>
            );
          })}
          {busy ? (
            <View
              style={[
                styles.bubble,
                styles.tutor,
                { flexDirection: 'row', gap: 8, alignItems: 'center' },
              ]}
            >
              <ActivityIndicator size="small" color={tone.solid} />
              <Text style={mBody(12)}>Tutor is thinking…</Text>
            </View>
          ) : null}
          {concluded ? (
            <Text style={[mBody(12), { textAlign: 'center' }]}>
              This discussion is complete — submit when you’re ready.
            </Text>
          ) : null}
        </ScrollView>
        {!concluded ? (
          <View style={styles.composer}>
            {err ? <Text style={[mBody(12), { color: ST.danger }]}>{err}</Text> : null}
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
              <TextInput
                value={msg}
                onChangeText={setMsg}
                multiline
                maxLength={1000}
                editable={!busy}
                placeholder="Share your analysis or answer the tutor…"
                placeholderTextColor={T.mutedSoft}
                contextMenuHidden={noPaste}
                onFocus={() =>
                  setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 250)
                }
                style={styles.input}
              />
              <SLButton
                label="Send"
                color={tone.solid}
                h={40}
                fs={13}
                disabled={busy || !msg.trim()}
                onPress={() => void send()}
              />
            </View>
            <Text style={[mBody(10.5), { color: T.mutedSoft }]}>
              Turn {used} of {limit}
            </Text>
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <SLAttemptFrame
      A={A}
      onSkipped={onSkipped}
      tone={tone}
      insets={insets}
      kicker={kicker}
      title={title}
      graded={graded}
      onClose={onClose}
      body={body}
      foot={
        cs?.needs_selection ? null : (
          <SLButton
            label="Submit case study"
            color={tone.solid}
            disabled={!cs?.case || studentTurns === 0 || busy}
            onPress={() => setSheet(true)}
            style={{ flex: 1 }}
          />
        )
      }
      sheets={
        sheet ? (
          <SLSubmitSheet
            title="Submit your case study?"
            sub="You won’t be able to continue the discussion after submitting."
            insets={insets}
            tone={tone}
            onCancel={() => setSheet(false)}
            onSubmit={() => {
              setSheet(false);
              void A.submit();
            }}
          >
            {uncovered.length ? (
              <View style={{ gap: 4 }}>
                <Text style={mBody()}>Tasks not covered yet:</Text>
                {uncovered.map((t) => (
                  <Text key={t.index} style={mBody(12)}>
                    • {cleanCaseText(t.text)}
                  </Text>
                ))}
              </View>
            ) : (
              <Text style={mBody()}>Every task is covered.</Text>
            )}
          </SLSubmitSheet>
        ) : null
      }
    />
  );
};

const styles = StyleSheet.create({
  body: { padding: 14, gap: 10 },
  caseHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  caseTitle: { fontSize: 15, fontFamily: FONTS.sansBold, color: T.ink },
  caseText: { fontSize: 13, lineHeight: 20, fontFamily: FONTS.sans, color: T.ink },
  secHead: { fontSize: 12.5, fontFamily: FONTS.sansBold, color: T.ink, marginBottom: 2 },
  task: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', paddingVertical: 4 },
  bubble: { borderRadius: 12, padding: 10, maxWidth: '88%', gap: 3 },
  me: { alignSelf: 'flex-end' },
  tutor: {
    alignSelf: 'flex-start',
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
  },
  bubbleText: { fontSize: 13.5, lineHeight: 20, fontFamily: FONTS.sans, color: T.ink },
  composer: {
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 6,
    gap: 4,
    backgroundColor: T.surface,
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
  },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 120,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13.5,
    fontFamily: FONTS.sans,
    color: T.ink,
  },
});
