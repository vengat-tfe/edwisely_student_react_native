// Adaptive practice player — full-screen quiz over the /adaptive/* flow:
// startTest → getNextQuestion → logResponse (per answer) → endTest → result.
// Self-contained overlay (like DeckViewer); the parent refetches practice tests on close.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { isOfflineError } from '@core/api';
import { DialogHost, Touchable } from '@core/components';
import { ensureOnline, showAlert } from '@core/utils';
// SC-054/SC-055: reuse the shared rich renderer (HTML + LaTeX + embedded <img>) that the
// Quizzes-&-tests runner uses, so Practice questions/options render markup instead of raw tags.
import { isRichContent, RichText } from '@modules/assessments';

import { Icon } from '../Icons';
import { adaptiveApi } from '../services/adaptivePracticeApi';
import { FONTS, gradeColor, ST, T, type Tone } from '../theme';
import type { AdaptiveNext, AdaptiveResult, AdaptiveTopic } from '../types';
import { SolidButton } from './atoms';

type Phase = 'starting' | 'question' | 'submitting' | 'ending' | 'result';

const clock = (secs: number): string => {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

export const PracticePlayer = ({
  csmId,
  topics,
  title,
  resumeId,
  tone,
  insets,
  onClose,
}: {
  csmId: number;
  /** Topics to seed startTest (from a recommendation). */
  topics: AdaptiveTopic[];
  title: string;
  /** Set → continue this exact in-progress test (skip startTest, go straight to
   * getNextQuestion) instead of starting a new one over the same topics. */
  resumeId?: number;
  tone: Tone;
  insets: EdgeInsets;
  /** completed = a test was started (parent should refetch practice tests). */
  onClose: (completed: boolean) => void;
}): JSX.Element => {
  const [phase, setPhase] = useState<Phase>('starting');
  const [next, setNext] = useState<AdaptiveNext | null>(null);
  const [result, setResult] = useState<AdaptiveResult | null>(null);
  const [selected, setSelected] = useState<number | string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const practiceIdRef = useRef<number | null>(null);
  const qShownAtRef = useRef(Date.now());
  const startedRef = useRef(false); // a test was created → parent refetches on close

  // Whole-test elapsed clock.
  useEffect(() => {
    if (phase === 'result') return;
    const t = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  const fail = useCallback(
    (e: unknown): void => {
      if (isOfflineError(e)) {
        // The network dropped mid-test. Previously we exited silently, so the student
        // saw the test vanish with no explanation. Tell them clearly. Answers already
        // submitted this set are logged server-side against this practice_id, so the
        // test now sits in "in progress" — reopening it from the Practice tab's Resume
        // button continues from the next unanswered question (see the mount effect
        // below); only an immediate in-app retry from this exact dropped session can't
        // resume without leaving and re-entering.
        showAlert('Connection lost — check your internet and try again.');
        onClose(startedRef.current);
        return;
      }
      showAlert('Something went wrong with the practice test. Please try again.');
      onClose(startedRef.current);
    },
    [onClose],
  );

  const endTest = useCallback((): void => {
    const pid = practiceIdRef.current;
    if (pid == null) {
      onClose(startedRef.current);
      return;
    }
    setPhase('ending');
    adaptiveApi
      .end(pid)
      .then((r) => {
        setResult(r);
        setPhase('result');
      })
      .catch(fail);
  }, [fail, onClose]);

  const loadNext = useCallback((): void => {
    const pid = practiceIdRef.current;
    if (pid == null) return;
    setPhase('submitting');
    adaptiveApi
      .next(pid)
      .then((n) => {
        if (n.test_complete || !n.question) {
          endTest();
          return;
        }
        setNext(n);
        setSelected(null);
        qShownAtRef.current = Date.now();
        setPhase('question');
      })
      .catch(fail);
  }, [endTest, fail]);

  // Start (or resume) the test on mount.
  useEffect(() => {
    if (!ensureOnline()) {
      onClose(false);
      return;
    }
    setPhase('starting');
    if (resumeId != null) {
      // Continue the existing in-progress test — getNextQuestion picks up wherever
      // the student left off (question N+1), so skip startTest entirely.
      practiceIdRef.current = resumeId;
      startedRef.current = true;
      loadNext();
      return;
    }
    adaptiveApi
      .start(csmId, topics)
      .then((s) => {
        practiceIdRef.current = s.practice_id;
        startedRef.current = true;
        loadNext();
      })
      .catch(fail);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on mount
  }, []);

  const submit = (skip: boolean): void => {
    const pid = practiceIdRef.current;
    const q = next?.question;
    if (pid == null || !q) return;
    const timeSpent = Math.round((Date.now() - qShownAtRef.current) / 1000);
    setPhase('submitting');
    adaptiveApi
      .logResponse({
        practiceId: pid,
        questionId: q.question_id,
        selectedOptionId: skip ? null : selected,
        timeSpent,
      })
      .then(loadNext)
      .catch(fail);
  };

  const confirmEnd = (): void => {
    setPhase('ending');
    endTest();
  };

  const busy = phase === 'starting' || phase === 'submitting' || phase === 'ending';
  const q = next?.question;

  return (
    <Modal
      visible
      transparent
      animationType="slide"
      onRequestClose={() => onClose(startedRef.current)}
    >
      <View style={[styles.root, { paddingTop: insets.top }]}>
        {/* header */}
        <View style={styles.header}>
          <Touchable
            accessibilityLabel="Close"
            onPress={() => onClose(startedRef.current)}
            style={styles.iconBtn}
          >
            <Icon.x size={17} color={T.ink} />
          </Touchable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.hTitle} numberOfLines={1}>
              {title}
            </Text>
            <Text style={styles.hSub}>
              {phase === 'result'
                ? 'Practice complete'
                : next
                  ? `Question ${next.question_number} of ${next.total_questions}${q?.blooms_name ? ` · ${q.blooms_name}` : ''}`
                  : 'Preparing…'}
            </Text>
          </View>
          <View style={styles.clock}>
            <Icon.clock size={13} color={T.muted} />
            <Text style={styles.clockText}>{clock(elapsed)}</Text>
          </View>
          {phase !== 'result' ? (
            <Touchable accessibilityLabel="End test" onPress={confirmEnd} style={styles.endBtn}>
              <Text style={styles.endBtnText}>End</Text>
            </Touchable>
          ) : null}
        </View>

        {/* body */}
        {phase === 'result' && result ? (
          <ScrollView
            style={styles.flex1}
            contentContainerStyle={[styles.resultWrap, { paddingBottom: insets.bottom + 20 }]}
          >
            <View
              style={[
                styles.resultRing,
                { borderColor: gradeColor(Math.round(result.performance)) },
              ]}
            >
              <Text
                style={[styles.resultPct, { color: gradeColor(Math.round(result.performance)) }]}
              >
                {Math.round(result.performance)}%
              </Text>
            </View>
            <Text style={styles.resultTitle}>
              {result.correct_questions}/{result.total_questions} correct
            </Text>
            <View style={styles.resultStats}>
              <View style={styles.resultStat}>
                <Text style={[styles.resultStatV, { color: ST.success }]}>
                  {result.correct_questions}
                </Text>
                <Text style={styles.resultStatL}>Correct</Text>
              </View>
              <View style={styles.resultStat}>
                <Text style={[styles.resultStatV, { color: ST.danger }]}>
                  {result.wrong_questions}
                </Text>
                <Text style={styles.resultStatL}>Wrong</Text>
              </View>
              <View style={styles.resultStat}>
                <Text style={[styles.resultStatV, { color: T.mutedSoft }]}>
                  {result.unattempted_questions}
                </Text>
                <Text style={styles.resultStatL}>Skipped</Text>
              </View>
            </View>
            <SolidButton
              label="Done"
              tone={tone.solid}
              height={46}
              fontSize={14.5}
              onPress={() => onClose(true)}
              style={{ alignSelf: 'stretch', marginTop: 24 }}
            />
          </ScrollView>
        ) : busy && !q ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={tone.solid} />
            <Text style={styles.loadingText}>
              {phase === 'ending' ? 'Scoring your test…' : 'Preparing your questions…'}
            </Text>
          </View>
        ) : q ? (
          <>
            <ScrollView style={styles.flex1} contentContainerStyle={styles.qWrap}>
              <View style={styles.seriesRow}>
                <Text style={styles.seriesText}>
                  {next?.progress?.correct_count ?? 0} correct so far
                </Text>
              </View>
              {/* SC-054/SC-055: render HTML / LaTeX / embedded images, not raw tags. */}
              {isRichContent(q.question_text) ? (
                <RichText
                  key={q.question_id}
                  value={q.question_text}
                  color={T.ink}
                  fontSize={16}
                  showLoadingPlaceholder
                />
              ) : (
                <Text style={styles.qText}>{q.question_text}</Text>
              )}
              {q.question_img ? (
                <Image source={{ uri: q.question_img }} style={styles.qImg} resizeMode="contain" />
              ) : null}
              <View style={{ gap: 10, marginTop: 4 }}>
                {q.options.map((opt, k) => {
                  const on = selected === opt.option_id;
                  return (
                    <Touchable
                      key={String(opt.option_id)}
                      accessibilityLabel={opt.option_text || `Option ${k + 1}`}
                      disabled={busy}
                      onPress={() => setSelected(opt.option_id)}
                      style={[
                        styles.option,
                        on
                          ? { borderColor: tone.solid, backgroundColor: tone.soft }
                          : { borderColor: T.line, backgroundColor: T.surface },
                      ]}
                    >
                      <View
                        style={[
                          styles.optBadge,
                          { backgroundColor: on ? tone.solid : T.surfaceAlt },
                        ]}
                      >
                        <Text style={[styles.optBadgeText, { color: on ? '#fff' : T.muted }]}>
                          {String.fromCharCode(65 + k)}
                        </Text>
                      </View>
                      {opt.option_text ? (
                        isRichContent(opt.option_text) ? (
                          // SC-054/SC-055: option HTML / LaTeX / images render, not raw tags.
                          <View style={styles.optRich}>
                            <RichText value={opt.option_text} color={T.ink} fontSize={14} />
                          </View>
                        ) : (
                          <Text style={styles.optText}>{opt.option_text}</Text>
                        )
                      ) : null}
                      {opt.option_img ? (
                        <Image
                          source={{ uri: opt.option_img }}
                          style={styles.optImg}
                          resizeMode="contain"
                        />
                      ) : null}
                    </Touchable>
                  );
                })}
              </View>
            </ScrollView>
            {/* footer */}
            <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
              <Text style={styles.footerNote}>
                Submit to get the next question — you can&apos;t go back.
              </Text>
              <View style={styles.footerBtns}>
                <Touchable
                  accessibilityLabel="Skip"
                  disabled={busy}
                  onPress={() => submit(true)}
                  style={styles.skipBtn}
                >
                  <Text style={styles.skipText}>Skip</Text>
                </Touchable>
                <View style={{ flex: 1 }}>
                  <SolidButton
                    label="Submit & next"
                    tone={tone.solid}
                    trailingIcon={Icon.arrowRight}
                    height={44}
                    disabled={busy || selected == null}
                    loading={busy}
                    onPress={() => submit(false)}
                  />
                </View>
              </View>
            </View>
          </>
        ) : (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={tone.solid} />
          </View>
        )}
        {/* JS overlays render below a native Modal — mount a host so alerts show above. */}
        <DialogHost />
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  flex1: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 },
  loadingText: { fontSize: 12.5, color: T.muted },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hTitle: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink },
  hSub: { fontSize: 10, fontFamily: FONTS.mono, color: T.mutedSoft, marginTop: 1 },
  clock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 5,
    paddingHorizontal: 9,
    borderRadius: 8,
    backgroundColor: T.surfaceAlt,
  },
  clockText: { fontSize: 12, fontFamily: FONTS.monoBold, color: T.ink },
  endBtn: {
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 9,
    backgroundColor: `${ST.danger}14`,
  },
  endBtnText: { fontSize: 12, fontFamily: FONTS.sansBold, color: ST.danger },
  // question
  qWrap: { padding: 18, gap: 14 },
  seriesRow: { flexDirection: 'row', justifyContent: 'flex-end' },
  seriesText: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  qText: { fontSize: 16, fontFamily: FONTS.sansSemibold, color: T.ink, lineHeight: 23 },
  qImg: { width: '100%', height: 160, borderRadius: 10, backgroundColor: T.surfaceAlt },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 13,
    paddingHorizontal: 13,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  optBadge: {
    width: 24,
    height: 24,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optBadgeText: { fontSize: 11.5, fontFamily: FONTS.monoBold },
  optText: { flex: 1, fontSize: 14, color: T.ink, lineHeight: 20 },
  // SC-054/SC-055: wrapper so the rich (HTML/LaTeX) option fills the row like optText.
  optRich: { flex: 1, minWidth: 0 },
  optImg: { flex: 1, height: 60 },
  // footer
  footer: {
    paddingHorizontal: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
    gap: 10,
  },
  footerNote: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  footerBtns: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  skipBtn: {
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipText: { fontSize: 13.5, fontFamily: FONTS.sansSemibold, color: T.muted },
  // result
  resultWrap: { padding: 24, alignItems: 'center', gap: 6 },
  resultRing: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
    marginTop: 12,
  },
  resultPct: { fontSize: 30, fontFamily: FONTS.monoBold },
  resultTitle: { fontSize: 17, fontFamily: FONTS.sansBold, color: T.ink },
  resultStats: { flexDirection: 'row', gap: 28, marginTop: 18 },
  resultStat: { alignItems: 'center', gap: 3 },
  resultStatV: { fontSize: 22, fontFamily: FONTS.monoBold },
  resultStatL: {
    fontSize: 9.5,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
});
