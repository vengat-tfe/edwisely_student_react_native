// Run output — a submission_type=1 response has NO test_results, only raw
// output/stderr/cmpinfo + metrics. We show exactly that (the prototype's per-case
// grid only applies to a graded Submit), keeping the UI honest.
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyState, Touchable } from '@core/components';
import { useAppSelector } from '@store/hooks';

import { Eyebrow, PageHeader, PrimaryButton, cardStyle } from '../components';
import { Icon } from '../Icons';
import { STATUS_ACCEPTED, SUBMISSION_TYPE } from '../constants';
import { useQuestionDetails, useSubmitQuestion } from '../hooks/useGoCode';
import { selectGoCodeState, selectRunResult } from '../store/slice';
import { FONTS, ST, T, TONE } from '../theme';
import type { GoCodeStackParamList } from '../types';
import {
  buildSubmitBody,
  formatMemory,
  formatRuntime,
  resolveLanguage,
  verdictMeta,
} from '../utils';

type Nav = NativeStackNavigationProp<GoCodeStackParamList>;
type Rt = RouteProp<GoCodeStackParamList, 'RunOutput'>;

export const RunOutputScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Rt>();
  const result = useAppSelector(selectRunResult(params.questionId));
  const details = useQuestionDetails(params.categoryLevelId, params.questionId);
  const submit = useSubmitQuestion(params.categoryLevelId, params.questionId);
  const { draftByQuestion, languageByQuestion, editorStartedAt } =
    useAppSelector(selectGoCodeState);
  const [submitting, setSubmitting] = useState(false);
  const [running, setRunning] = useState(false);

  // The code/language/timer come from the editor's draft (Redux), so Submit here
  // grades exactly what was run — it no longer just returns to the editor (#14).
  const d = details.data;

  // A RUN only executes the code against the SAMPLE input — it is NOT graded on the
  // hidden test cases (that happens on Submit). Sphere-Engine status 15 for a run means
  // "executed without a compile/runtime error", NOT "correct output" — so showing it as
  // "Accepted" made EVERY run that merely compiled look passed. Instead: if we have the
  // expected sample output, compare it to decide pass/fail; otherwise present the run
  // neutrally. Submit stays the sole authority on real acceptance. (Bug #8)
  const ran = result?.status_code === STATUS_ACCEPTED; // compiled + executed, no runtime error
  const norm = (s?: string | null): string =>
    (s ?? '')
      .replace(/\r\n/gu, '\n')
      .split('\n')
      .map((l) => l.replace(/[ \t]+$/gu, ''))
      .join('\n')
      .replace(/\n+$/gu, '')
      .trim();
  const expected = norm(d?.sample_output);
  const canCompare = ran && expected.length > 0;
  const matches = canCompare && norm(result?.output) === expected;
  const errored = !!result && !ran; // compile / runtime / TLE etc.
  const runMeta = matches
    ? { label: 'Matches sample output', fg: ST.success }
    : errored
      ? { label: verdictMeta(result!.status_name, false).label, fg: ST.danger }
      : canCompare
        ? { label: 'Differs from sample output', fg: ST.warning }
        : { label: 'Executed', fg: T.ink };
  // GC_017 — resolve the language exactly as the editor does (explicit pick → last
  // submitted → first), so Submit here uses the SAME compiler_id as the Run that produced
  // this screen, instead of always falling back to languages[0] (C).
  const language = resolveLanguage(d, languageByQuestion[params.questionId]);
  // GC_039 — drafts are per question AND per language, so read the one for the language this
  // run was made in.
  const code =
    (language ? draftByQuestion[params.questionId]?.[language.se_language_id] : undefined) ??
    d?.last_submitted_source ??
    language?.boiler_plate ??
    '';
  const startedAt = editorStartedAt[params.questionId];
  const timeSpent = (): number =>
    startedAt ? Math.max(0, Math.round((Date.now() - startedAt) / 1000)) : 0;
  const busy = submitting || running;

  // GC_015 — iOS swipe-back is disabled app-wide; keep it off here too. GC_023 —
  // `busy` still blocks programmatic/hardware back (beforeRemove) while in flight.
  useEffect(() => {
    navigation.setOptions({ gestureEnabled: false });
  }, [navigation]);
  useEffect(() => {
    if (!busy) return;
    // Block user-initiated back (Android hardware) while in flight, but let our own
    // programmatic reset on submit success through.
    return navigation.addListener('beforeRemove', (e) => {
      if (e.data.action.type === 'GO_BACK' || e.data.action.type === 'POP') e.preventDefault();
    });
  }, [navigation, busy]);

  // GC_020 — "Run again" re-triggers the SAME run (submission_type=1 against the sample
  // input) and refreshes the result in place, rather than navigating back to the editor.
  // Actions are disabled while a run/submit is in flight.
  const onRunAgain = (): void => {
    if (!d || busy) return;
    setRunning(true);
    submit.mutate(
      buildSubmitBody({
        submissionType: SUBMISSION_TYPE.Run,
        inputData: d.sample_input ?? '',
        source: code,
        details: d,
        language,
        categoryLevelId: params.categoryLevelId,
        questionId: params.questionId,
        timeSpent: timeSpent(),
      }),
      { onSettled: () => setRunning(false) },
    );
  };

  const onSubmit = (): void => {
    if (!d || busy) return;
    setSubmitting(true);
    submit.mutate(
      buildSubmitBody({
        submissionType: SUBMISSION_TYPE.Submit,
        inputData: '',
        source: code,
        details: d,
        language,
        categoryLevelId: params.categoryLevelId,
        questionId: params.questionId,
        timeSpent: timeSpent(),
      }),
      {
        onSuccess: () =>
          // GC_021/022 — collapse the editor/run stack: land SubmitSuccess on top of just
          // [Home, TrackDetail] so back from the result (6→2) goes to the track, and
          // "Next problem" (replace) leaves [Home, TrackDetail, ProblemDetail] (3→2).
          navigation.reset({
            index: 2,
            routes: [
              { name: 'GoCodeHome' },
              { name: 'TrackDetail', params: { categoryLevelId: params.categoryLevelId } },
              {
                name: 'SubmitSuccess',
                params: {
                  categoryLevelId: params.categoryLevelId,
                  questionId: params.questionId,
                },
              },
            ],
          }),
        onSettled: () => setSubmitting(false),
      },
    );
  };

  return (
    <View style={styles.fill}>
      <PageHeader
        topInset={insets.top}
        title="Run results"
        subtitle={details.data ? `${details.data.title} · ${language?.language ?? ''}` : undefined}
        // GC_018 — the back arrow is dimmed + inert while a run/submit is in flight.
        backDisabled={busy}
        onBack={() => {
          if (!busy) navigation.goBack();
        }}
      />
      {!result ? (
        <EmptyState title="No run yet" body="Run your code from the editor to see output here." />
      ) : (
        <>
          <ScrollView
            contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24, gap: 14 }}
            showsVerticalScrollIndicator={false}
          >
            <View style={[cardStyle, styles.headCard]}>
              <View
                style={[
                  styles.headIcon,
                  {
                    backgroundColor: matches
                      ? ST.successSoft
                      : errored
                        ? ST.dangerSoft
                        : ST.warningSoft,
                  },
                ]}
              >
                {matches ? (
                  <Icon.check size={18} color={ST.success} />
                ) : (
                  <Icon.info size={18} color={errored ? ST.danger : ST.warning} />
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Eyebrow>Test run</Eyebrow>
                <Text style={[styles.verdict, { color: runMeta.fg }]}>{runMeta.label}</Text>
              </View>
              <Text style={styles.metrics}>
                {formatRuntime(result)} · {formatMemory(result)}
              </Text>
            </View>

            <OutBlock label="Input" value={d?.sample_input || '(none)'} tone="neutral" />
            <OutBlock
              label="Your output"
              value={result.output || '(no output)'}
              tone={matches ? 'good' : canCompare ? 'bad' : 'neutral'}
            />
            {/* Show the expected sample output so the student can compare when it differs. */}
            {expected.length > 0 && !matches ? (
              <OutBlock label="Expected output" value={d?.sample_output || ''} tone="good" />
            ) : null}
            {result.error ? <OutBlock label="Stderr" value={result.error} tone="bad" /> : null}
            {result.cmpinfo ? (
              <OutBlock label="Compiler" value={result.cmpinfo} tone="bad" />
            ) : null}
          </ScrollView>

          <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
            <Touchable
              accessibilityLabel="Run again"
              onPress={onRunAgain}
              disabled={busy || !d}
              style={[styles.runAgain, { opacity: busy || !d ? 0.6 : 1 }]}
            >
              <Icon.refresh size={13} color={TONE.solid} />
              <Text style={styles.runAgainText}>{running ? 'Running…' : 'Run again'}</Text>
            </Touchable>
            <PrimaryButton
              label={submitting ? 'Submitting…' : 'Submit'}
              leftIcon="check"
              onPress={onSubmit}
              disabled={busy || !d}
              loading={submitting}
              height={46}
              style={{ flex: 1.4 }}
            />
          </View>
        </>
      )}
    </View>
  );
};

const OutBlock = ({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: 'neutral' | 'good' | 'bad';
}): JSX.Element => {
  const fg = tone === 'good' ? ST.success : tone === 'bad' ? ST.danger : T.ink;
  const bg = tone === 'good' ? ST.successSoft : tone === 'bad' ? ST.dangerSoft : T.surfaceAlt;
  return (
    <View>
      <Text style={styles.outLabel}>{label.toUpperCase()}</Text>
      <View style={[styles.outBox, { backgroundColor: bg }]}>
        <Text style={[styles.outText, { color: fg }]}>{value}</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: T.bg },
  headCard: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verdict: { fontFamily: FONTS.serif, fontSize: 16, marginTop: 2 },
  metrics: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  outLabel: {
    fontSize: 9,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    letterSpacing: 0.4,
    marginBottom: 4,
  },
  outBox: { borderRadius: 9, padding: 12 },
  outText: { fontFamily: FONTS.mono, fontSize: 12.5, lineHeight: 20 },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  runAgain: {
    flex: 1,
    height: 46,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: TONE.solid,
    backgroundColor: TONE.soft,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  runAgainText: { fontFamily: FONTS.sansBold, fontSize: 14, color: TONE.ink },
});
