// The single screen hosting the whole attempt→results flow IN PLACE (no navigation
// between phases — per the module spec and the CaseStudyScreen pattern). Phase logic
// lives in useTestRunner; this file renders the right phase view + confirm overlays.
import { useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Loader } from '@core/components';

import { GhostButton, PrimaryButton } from '../components';
import { ExamConfirmModal, ProctorWarningModal } from '../components/RunnerModals';
import { useCourses } from '../hooks/usePracticeTests';
import { useTestRunner } from '../hooks/useTestRunner';
import { COURSE_TONES, FONTS, T, TONE, type Tone } from '../theme';
import type { PracticeTestsStackParamList } from '../types';
import { ExamPhase } from './ExamPhase';
import { ResultsPhase } from './ResultsPhase';

type Nav = NativeStackNavigationProp<PracticeTestsStackParamList>;
type Rt = RouteProp<PracticeTestsStackParamList, 'TestRunner'>;

export const TestRunnerScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Rt>();
  const insets = useSafeAreaInsets();
  const coursesQ = useCourses();

  const runner = useTestRunner({
    practiceId: params.practiceId,
    csm: params.csm,
    topics: params.topics,
    totalQuestions: params.totalQuestions,
  });
  const [sheet, setSheet] = useState<'exit' | 'end' | null>(null);

  const tone: Tone = (() => {
    const i = (coursesQ.data ?? []).findIndex((c) => c.csm === params.csm);
    return i < 0 ? TONE : COURSE_TONES[i % COURSE_TONES.length]!;
  })();

  const leave = (): void => {
    // When the runner was deep-linked from another stack (e.g. the course page pushes
    // straight to TestRunner), this practice-tests stack holds only this one screen, so
    // goBack() bubbles to the parent and returns to the caller (the course). In the
    // standalone flow the stack also has PracticeHome/pickers beneath, so popToTop() lands
    // back on the practice hub. (Fixes results "Done" dropping the user on Home.)
    if (navigation.getState().routes.length <= 1) navigation.goBack();
    else navigation.popToTop();
  };

  // ⚠️ PLATFORM: Android-only — hardware back. During the live test the NATIVE back action is
  // DISABLED: on the question view it does nothing (return true = consume, don't leave), so the
  // ONLY way out is the on-screen back arrow (→ exit confirm). An open overlay still closes on
  // back (dismiss the sheet / proctor warning — that's not leaving the test). iOS has no hardware
  // back and swipe-back is disabled on this route (routes.tsx gestureEnabled:false).
  const backRef = useRef<() => boolean>(() => false);
  backRef.current = () => {
    if (runner.phase === 'exam' || runner.phase === 'boot') {
      if (sheet) {
        setSheet(null);
        return true;
      }
      if (runner.proctorWarningVisible) {
        runner.dismissProctorWarning();
        return true;
      }
      return true; // native back disabled on the question view — exit only via the arrow
    }
    if (runner.phase === 'submitting') return true; // swallow while endTest is in flight
    return false; // bootError / submitError / results → normal pop
  };
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => backRef.current());
    return () => sub.remove();
  }, []);

  return (
    <View style={styles.screen}>
      {runner.phase === 'boot' ? (
        <View style={[styles.center, { paddingTop: insets.top }]}>
          <Loader />
        </View>
      ) : null}

      {runner.phase === 'bootError' ? (
        <View style={[styles.center, styles.errorPad, { paddingTop: insets.top }]}>
          <Text style={styles.errorTitle}>Couldn’t load the test</Text>
          <Text style={styles.errorBody}>
            Check your connection and try again — your progress is saved.
          </Text>
          <PrimaryButton
            label="Retry"
            onPress={runner.boot}
            height={44}
            fontSize={14}
            style={{ alignSelf: 'stretch' }}
          />
          <GhostButton
            label="Go back"
            onPress={leave}
            height={44}
            style={{ alignSelf: 'stretch' }}
          />
        </View>
      ) : null}

      {runner.phase === 'exam' ? (
        <ExamPhase
          runner={runner}
          subjectName={params.subjectName}
          scopeLabel={params.scopeLabel}
          topics={params.topics}
          tone={tone}
          onExit={() => setSheet('exit')}
          onEnd={() => setSheet('end')}
        />
      ) : null}

      {runner.phase === 'submitting' ? (
        <View style={[styles.center, { paddingTop: insets.top }]}>
          <Loader />
        </View>
      ) : null}

      {runner.phase === 'submitError' ? (
        <View style={[styles.center, styles.errorPad, { paddingTop: insets.top }]}>
          <Text style={styles.errorTitle}>Couldn’t submit the test</Text>
          <Text style={styles.errorBody}>
            Your answers are saved. Retry the submission — or leave and resume later; the test
            finalizes on your next attempt.
          </Text>
          <PrimaryButton
            label="Retry submit"
            onPress={() => runner.finishTest(runner.submissionType ?? 3)}
            height={44}
            fontSize={14}
            style={{ alignSelf: 'stretch' }}
          />
          <GhostButton label="Leave" onPress={leave} height={44} style={{ alignSelf: 'stretch' }} />
        </View>
      ) : null}

      {runner.phase === 'results' ? (
        <ResultsPhase
          practiceId={runner.practiceId}
          csm={params.csm}
          subjectName={params.subjectName}
          scopeLabel={params.scopeLabel}
          topics={params.topics}
          tone={tone}
          submissionType={runner.submissionType}
          onDone={leave}
          onRetake={runner.retake}
        />
      ) : null}

      {sheet ? (
        <ExamConfirmModal
          kind={sheet}
          answeredCount={Math.max(0, runner.questionNumber - 1)}
          tone={tone}
          onConfirm={() => {
            const kind = sheet;
            setSheet(null);
            if (kind === 'exit') leave();
            else runner.finishTest(3);
          }}
          onDismiss={() => setSheet(null)}
        />
      ) : null}

      {runner.proctorWarningVisible && runner.phase === 'exam' ? (
        <ProctorWarningModal
          count={runner.tabSwitchCount}
          tone={tone}
          onDismiss={runner.dismissProctorWarning}
        />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  errorPad: { paddingHorizontal: 24, gap: 10 },
  errorTitle: { fontSize: 17, fontFamily: FONTS.serif, color: T.ink },
  errorBody: {
    fontSize: 13,
    color: T.muted,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 8,
  },
});
