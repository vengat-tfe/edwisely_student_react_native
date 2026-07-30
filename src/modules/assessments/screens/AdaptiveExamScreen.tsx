// Adaptive (IRT) exam runner — wired to the real adaptive Lambda via useAdaptiveRunner.
// The engine serves ONE question at a time (forward-only, no going back); the backend
// grades, so the client never shows correctness. Timer, options (SCQ) and the end sheet
// keep the prototype look; difficulty is not exposed per-question (the fallback badge and
// topic replace the mock difficulty pill).
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ErrorState, Loader, Touchable } from '@core/components';
import { useKeepScreenAwake } from '@core/hooks';
import { ensureOnline } from '@core/utils';

import { Bar, PrimaryButton } from '../components';
import { Icon } from '../Icons';
import { isRichContent, RichText } from '../RichContent';
import { useAdaptiveRunner, type AdaptiveSubmitReasonKey } from '../hooks/useAdaptiveRunner';
import type { AssessmentsStackParamList } from '../types';
import { clockOf, FONTS, inkOn, ST, T, TEAL } from '../theme';

export const AdaptiveExamScreen = (): JSX.Element => {
  const navigation = useNavigation<NativeStackNavigationProp<AssessmentsStackParamList>>();
  const { params } = useRoute<RouteProp<AssessmentsStackParamList, 'AdaptiveExam'>>();
  const insets = useSafeAreaInsets();
  const tone = TEAL;

  // Screen stays ON for the whole exam — the display must never dim/lock mid-question.
  // Released on unmount (submit / exit) → normal auto-lock returns.
  useKeepScreenAwake(true, 'adaptive-exam');

  const testId = params?.testId ?? 0;
  const runner = useAdaptiveRunner(testId);
  const meta = runner.init.data;
  const current = runner.current;

  const [sel, setSel] = useState<number | null>(null); // selected option id (SCQ)
  const [secs, setSecs] = useState<number | null>(null);
  const [sheet, setSheet] = useState<'end' | null>(null);
  const selRef = useRef<number | null>(null);
  selRef.current = sel;
  const finishingRef = useRef(false);

  // New question → clear the selection.
  useEffect(() => {
    setSel(null);
  }, [current?.id]);

  // Seed the countdown once the test meta loads (timelimit × 60).
  useEffect(() => {
    if (secs == null && meta) setSecs(meta.durationSec);
  }, [meta, secs]);

  // Final submit (stable — reads the latest selection via ref) → receipt.
  const submitFinal = useCallback(
    async (trigger: AdaptiveSubmitReasonKey): Promise<void> => {
      if (finishingRef.current) return;
      finishingRef.current = true;
      const res = await runner.finalSubmit(selRef.current != null ? [selRef.current] : [], trigger);
      navigation.replace('AssessmentsSubmitted', {
        kind: 'adp',
        answered: res.submittedCount || runner.count,
        origin: params?.origin,
      });
    },
    [runner, navigation, params?.origin],
  );

  // Whole-test countdown; auto-submit (timeout) at 0.
  useEffect(() => {
    if (secs == null) return undefined;
    if (secs <= 0) {
      void submitFinal('timeout');
      return undefined;
    }
    const t = setTimeout(() => setSecs((s) => (s == null ? s : s - 1)), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- per-tick effect
  }, [secs]);

  // Proctoring: log every backgrounding (fire-and-forget, adaptive host).
  useEffect(() => {
    const s = AppState.addEventListener('change', (next) => {
      if (next === 'background' || next === 'inactive') runner.logTabSwitch();
    });
    return () => s.remove();
  }, [runner]);

  const onPrimary = (): void => {
    if (runner.advancing || runner.submitting) return;
    // Offline guard: bail cleanly before the submit/advance action (shows the shared
    // "No internet" alert). If offline the api seam would reject anyway — this avoids the flash.
    if (!ensureOnline()) return;
    if (runner.noMore) void submitFinal('manual');
    else void runner.advance(sel != null ? [sel] : []);
  };

  // ── loading / error / guards ──
  if (!testId) {
    return (
      <View style={styles.center}>
        <Text style={styles.errText}>This adaptive test couldn&apos;t be opened.</Text>
      </View>
    );
  }
  if (runner.init.isLoading || secs == null) {
    return (
      <View style={styles.screen}>
        <Loader
          label="Loading your test…"
          color={tone.solid}
          labelStyle={{ fontFamily: FONTS.serif }}
        />
      </View>
    );
  }
  if (runner.init.isError || !meta) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top + 40 }]}>
        <ErrorState error={runner.init.error} onRetry={() => void runner.init.refetch()} />
      </View>
    );
  }
  if (!current) {
    return (
      <View style={styles.screen}>
        <Loader label="Preparing your question…" color={tone.solid} />
      </View>
    );
  }

  const lowTime = secs <= 30;
  const total = Math.max(1, meta.durationSec);
  const busy = runner.advancing || runner.submitting;

  return (
    <View style={styles.screen}>
      {/* top bar */}
      <View style={[styles.topBar, { paddingTop: insets.top + 12 }]}>
        <View style={styles.topRow}>
          <Touchable
            accessibilityLabel="End"
            onPress={() => setSheet('end')}
            style={styles.iconBtn}
          >
            <Icon.chevronLeft size={16} color={T.muted} />
          </Touchable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.topTitle} numberOfLines={1}>
              {meta.name}
            </Text>
            <Text style={styles.topSub}>Question {runner.count}</Text>
          </View>
          <View style={[styles.timer, lowTime ? { backgroundColor: ST.dangerSoft } : null]}>
            <Icon.clock size={12} color={lowTime ? ST.danger : T.muted} />
            <Text style={[styles.timerText, { color: lowTime ? ST.danger : T.ink }]}>
              {clockOf(secs)}
            </Text>
          </View>
        </View>
        <View style={styles.progRow}>
          <Text style={styles.progLabel}>TIME</Text>
          <View style={{ flex: 1 }}>
            <Bar
              value={((total - secs) / total) * 100}
              color={lowTime ? ST.danger : tone.solid}
              height={5}
              track={T.surfaceAlt}
            />
          </View>
          <Text style={styles.progNote}>NO FIXED TOTAL</Text>
        </View>
      </View>

      {/* question */}
      <ScrollView contentContainerStyle={styles.qBody} showsVerticalScrollIndicator={false}>
        <View style={styles.qHead}>
          <View style={[styles.qNum, { backgroundColor: tone.soft }]}>
            <Text style={[styles.qNumText, { color: tone.ink }]}>{runner.count}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.qHeadTitle}>Question {runner.count}</Text>
            {current.topicCode ? <Text style={styles.qHeadTopic}>{current.topicCode}</Text> : null}
          </View>
          {current.isAiPicker ? (
            <View style={styles.fallbackBadge}>
              <Text style={styles.fallbackText}>Fallback</Text>
            </View>
          ) : null}
        </View>

        {isRichContent(current.name) ? (
          <View style={{ marginBottom: 18 }}>
            <RichText value={current.name} fontSize={16} />
          </View>
        ) : (
          <Text style={styles.qText}>{current.name}</Text>
        )}

        <View style={{ gap: 10 }}>
          {current.options.map((opt, k) => {
            const on = sel === opt.id;
            return (
              <Touchable
                key={opt.id}
                accessibilityLabel={opt.name}
                onPress={() => setSel(opt.id)}
                style={[
                  styles.opt,
                  {
                    borderColor: on ? tone.solid : T.line,
                    backgroundColor: on ? tone.soft : T.surface,
                  },
                ]}
              >
                <View
                  style={[styles.optLetter, { backgroundColor: on ? tone.solid : T.surfaceAlt }]}
                >
                  <Text style={[styles.optLetterText, { color: on ? inkOn(tone.solid) : T.muted }]}>
                    {String.fromCharCode(65 + k)}
                  </Text>
                </View>
                {isRichContent(opt.name) ? (
                  <View style={{ flex: 1 }}>
                    <RichText value={opt.name} />
                  </View>
                ) : (
                  <Text style={styles.optText}>{opt.name}</Text>
                )}
              </Touchable>
            );
          })}
        </View>

        <View style={styles.hintRow}>
          <Icon.info size={13} color={T.mutedSoft} />
          <Text style={styles.hintText}>
            Submit to get the next question — you can&apos;t go back.
          </Text>
        </View>
      </ScrollView>

      {/* footer */}
      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <PrimaryButton
          label={runner.noMore ? 'Submit test' : 'Submit & next'}
          bg={tone.solid}
          height={48}
          fontSize={14.5}
          full
          disabled={busy}
          trailing={
            runner.noMore ? undefined : <Icon.arrowRight size={15} color={inkOn(tone.solid)} />
          }
          onPress={onPrimary}
        />
      </View>

      {/* ── end confirm ── */}
      {sheet === 'end' ? (
        <>
          <Touchable
            accessibilityLabel="Close"
            onPress={() => setSheet(null)}
            style={styles.backdrop}
          >
            <View />
          </Touchable>
          <View style={[styles.sheet, { paddingBottom: insets.bottom + 22 }]}>
            <View style={styles.grabber} />
            <View style={[styles.endIcon, { backgroundColor: tone.soft }]}>
              <Icon.flag size={19} color={tone.solid} />
            </View>
            <Text style={styles.confirmTitle}>Are you sure you want to end?</Text>
            <Text style={styles.confirmSub}>
              Your answered questions will be submitted for evaluation. You can&apos;t go back to
              add more.
            </Text>
            <View style={{ gap: 9, marginTop: 18 }}>
              <Touchable
                accessibilityLabel="End test"
                onPress={() => {
                  setSheet(null);
                  void submitFinal('manual');
                }}
                style={styles.leaveBtn}
              >
                <Text style={styles.leaveText}>Yes, end the test</Text>
              </Touchable>
              <Touchable
                accessibilityLabel="Keep going"
                onPress={() => setSheet(null)}
                style={styles.keepBtn}
              >
                <Text style={styles.keepText}>Keep going</Text>
              </Touchable>
            </View>
          </View>
        </>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg, position: 'relative' },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: T.bg,
    padding: 24,
  },
  errText: { fontSize: 14, color: T.muted, textAlign: 'center', fontFamily: FONTS.sansMedium },
  topBar: {
    paddingHorizontal: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: { fontSize: 13, fontFamily: FONTS.sansBold, color: T.ink },
  topSub: { fontSize: 10, fontFamily: FONTS.mono, color: T.mutedSoft },
  timer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: T.surfaceAlt,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  timerText: { fontFamily: FONTS.monoBold, fontSize: 13.5 },
  progRow: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 9 },
  progLabel: { fontSize: 10.5, fontFamily: FONTS.monoBold, color: T.muted },
  progNote: { fontSize: 9.5, fontFamily: FONTS.mono, color: T.mutedSoft, letterSpacing: 0.3 },
  qBody: { paddingTop: 16, paddingHorizontal: 16, paddingBottom: 18 },
  qHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
    flexWrap: 'wrap',
  },
  qNum: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  qNumText: { fontFamily: FONTS.monoBold, fontSize: 13 },
  qHeadTitle: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink, lineHeight: 15 },
  qHeadTopic: {
    fontSize: 10,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginTop: 2,
  },
  fallbackBadge: {
    marginLeft: 'auto',
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: 8,
    backgroundColor: ST.warningSoft,
  },
  fallbackText: { fontSize: 11, fontFamily: FONTS.monoBold, color: ST.warning },
  qText: {
    fontSize: 16,
    color: T.ink,
    lineHeight: 24,
    marginBottom: 18,
    fontFamily: FONTS.sansMedium,
  },
  opt: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  optLetter: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optLetterText: { fontFamily: FONTS.monoBold, fontSize: 12.5 },
  optText: { flex: 1, fontSize: 14.5, color: T.ink, lineHeight: 21, paddingTop: 2 },
  hintRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 18 },
  hintText: { fontSize: 11, color: T.mutedSoft, fontFamily: FONTS.mono },
  footer: {
    paddingHorizontal: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(18,16,14,0.5)',
    zIndex: 60,
  },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 70,
    backgroundColor: T.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
  },
  grabber: {
    width: 40,
    height: 5,
    borderRadius: 5,
    backgroundColor: T.line,
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 14,
  },
  endIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  confirmTitle: { fontFamily: FONTS.serif, fontSize: 21, color: T.ink },
  confirmSub: { fontSize: 13, color: T.muted, marginTop: 6, lineHeight: 20 },
  leaveBtn: {
    height: 48,
    borderRadius: 12,
    backgroundColor: ST.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  leaveText: { fontFamily: FONTS.sansBold, fontSize: 14.5, color: '#fff' },
  keepBtn: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keepText: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: T.ink },
});
