// Self-learning CURIOSITY player (handoff §11.6). The student reads a passage and asks up to
// `question_cap` questions; each is graded live by POST /pl/curiosity/ask (score 0–10,
// relevance, depth, Bloom's level). "End test" is disabled until one question is asked.
// Score = sum of question scores ÷ (cap × 10), graded inline on submit.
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

import { useSLAttempt } from '../hooks/useSLAttempt';
import type { SLCuriosityQuestion } from '../selflearn/types';
import { selfLearnApi, slErrorCode, slErrorMessage } from '../services/selfLearnApi';
import { FONTS, ST, T, type Tone } from '../theme';
import { SLAttemptFrame, SLSubmitSheet } from './SLAttemptFrame';
import { mBody, mk, SLButton, slStyles } from './SLAtoms';

const ASK_ERRORS: Record<string, string> = {
  length: 'Questions need to be 3–80 words long.',
  not_a_question: 'That doesn’t read as a question. Try rephrasing it as something you’d ask.',
  duplicate: 'You’ve already asked something very similar. Try a different angle.',
  unfinished: 'Your question looks unfinished — complete the thought before submitting.',
  question_limit: 'You’ve used all your question slots.',
  grader_unavailable: 'The grader is busy right now. Try again — this didn’t use up a slot.',
  rate_limited: 'Too many questions in a short time. Wait a moment and try again.',
};

const scoreCol = (s: number): string => (s >= 7 ? ST.success : s >= 4 ? ST.warning : ST.danger);

export const SLCuriosityPlayer = ({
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
  const cur = A.payload?.curiosity;
  const [asked, setAsked] = useState<SLCuriosityQuestion[]>([]);
  const [remaining, setRemaining] = useState(0);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const noPaste = !!A.payload?.proctoring.enabled && !!A.payload?.proctoring.block_copy_paste;

  useEffect(() => {
    if (!cur) return;
    setAsked(cur.asked ?? []);
    setRemaining(cur.remaining ?? cur.question_cap);
  }, [cur]);

  const ask = async (): Promise<void> => {
    const ref = A.getRef();
    const qt = text.trim();
    if (!ref || !qt || busy) return;
    setBusy(true);
    setErr(null);
    const secs = A.takeTime();
    try {
      const r = await selfLearnApi.curiosityAsk(ref, {
        question_text: qt,
        time_spent_sec: secs,
      });
      setAsked((a) => [...a, r]);
      setRemaining(r.remaining);
      setText('');
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
    } catch (e) {
      if (A.guard(e)) return;
      // The ask didn't land — keep its time for the next write (ISS_025).
      A.giveBackTime(secs);
      const code = slErrorCode(e);
      if (code === 'question_limit') setRemaining(0);
      setErr((code && ASK_ERRORS[code]) || slErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const paragraphs = (cur?.reading.text ?? '').split(/\n{2,}/).filter((s) => s.trim());
  const cap = cur?.question_cap ?? 5;

  const body = (
    <ScrollView
      ref={scrollRef}
      style={{ flex: 1 }}
      contentContainerStyle={styles.body}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
    >
      {cur ? (
        <Pressable accessible={false} onPress={Keyboard.dismiss} style={slStyles.card}>
          <Text style={mk(T.mutedSoft)}>Read, then ask</Text>
          <Text style={styles.readTitle}>{cur.reading.title}</Text>
          {paragraphs.map((para, k) => (
            <Text key={k} selectable={!noPaste} style={styles.para}>
              {para.trim()}
            </Text>
          ))}
        </Pressable>
      ) : null}
      <Text style={[mk(T.muted), { marginTop: 4 }]}>
        Your questions · {asked.length} of {cap}
      </Text>
      {asked.map((q) => (
        <View key={q.seq_no} style={[slStyles.card, { gap: 6 }]}>
          <Text style={styles.qText}>{q.question_text}</Text>
          <View style={styles.chips}>
            <Text
              style={[styles.chip, { color: scoreCol(q.score), borderColor: scoreCol(q.score) }]}
            >
              {q.score}/10
            </Text>
            {q.relevance != null ? <Text style={styles.chip}>Relevance {q.relevance}</Text> : null}
            {q.depth != null ? <Text style={styles.chip}>Depth {q.depth}</Text> : null}
            {q.bloom_label ? <Text style={styles.chip}>{q.bloom_label}</Text> : null}
          </View>
          {q.verdict ? <Text style={mBody(12)}>{q.verdict}</Text> : null}
        </View>
      ))}
      {remaining > 0 ? (
        <View style={styles.composer}>
          <TextInput
            value={text}
            onChangeText={setText}
            multiline
            maxLength={600}
            editable={!busy}
            placeholder="Ask a question about the passage..."
            placeholderTextColor={T.mutedSoft}
            contextMenuHidden={noPaste}
            // The composer is below the passage: bring it above the keyboard (ISS_021).
            onFocus={() =>
              setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 250)
            }
            style={styles.input}
          />
          {err ? <Text style={[mBody(12), { color: ST.danger }]}>{err}</Text> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={[mBody(11.5), { flex: 1 }]}>
              {remaining} question{remaining === 1 ? '' : 's'} left
            </Text>
            {busy ? <ActivityIndicator color={tone.solid} size="small" /> : null}
            <SLButton
              label="Ask"
              color={tone.solid}
              h={38}
              fs={13}
              disabled={busy || !text.trim()}
              onPress={() => void ask()}
            />
          </View>
        </View>
      ) : (
        <Text style={[mBody(12), { textAlign: 'center' }]}>
          You’ve used all your question slots.
        </Text>
      )}
    </ScrollView>
  );

  return (
    <SLAttemptFrame
      A={A}
      onSkipped={onSkipped}
      startingText="Preparing your reading. This can take a moment."
      tone={tone}
      insets={insets}
      kicker={kicker}
      title={title}
      graded={graded}
      onClose={onClose}
      body={body}
      foot={
        <SLButton
          label="End test"
          color={tone.solid}
          disabled={asked.length === 0 || busy}
          onPress={() => setSheet(true)}
          style={{ flex: 1 }}
        />
      }
      sheets={
        sheet ? (
          <SLSubmitSheet
            title="Submit your questions?"
            sub="You won’t be able to ask more after submitting."
            insets={insets}
            tone={tone}
            onCancel={() => setSheet(false)}
            onSubmit={() => {
              setSheet(false);
              void A.submit();
            }}
          >
            <Text style={mBody()}>
              You’ve asked {asked.length} of {cap}. Unasked slots count as 0.
            </Text>
          </SLSubmitSheet>
        ) : null
      }
    />
  );
};

const styles = StyleSheet.create({
  body: { padding: 14, gap: 10 },
  readTitle: {
    fontSize: 16,
    fontFamily: FONTS.sansBold,
    color: T.ink,
    marginTop: 4,
    marginBottom: 6,
  },
  para: { fontSize: 14, lineHeight: 22, fontFamily: FONTS.sans, color: T.ink, marginBottom: 10 },
  qText: { fontSize: 13.5, lineHeight: 19, fontFamily: FONTS.sansSemibold, color: T.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    color: T.muted,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 999,
    paddingVertical: 2,
    paddingHorizontal: 8,
    overflow: 'hidden',
  },
  composer: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    padding: 10,
    gap: 8,
  },
  input: {
    minHeight: 70,
    maxHeight: 160,
    fontSize: 14,
    lineHeight: 20,
    fontFamily: FONTS.sans,
    color: T.ink,
    textAlignVertical: 'top',
  },
});
