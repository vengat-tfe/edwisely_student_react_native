// Submitted — 1:1 with the prototype's Submitted (the flow ends here; no results
// screen). Dark tone hero, success state, evaluation-in-progress card.
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FacultyEndedNotice } from '@core/components';

import { cardStyle, GradientHeader, PrimaryButton } from '../components';
import { ADP, OBJ } from '../data/assessments';
import { Icon } from '../Icons';
import {
  clearAdpProctorLog,
  clearObjProctorLog,
  readAdpProctorLog,
  readObjProctorLog,
  type ObjProctorLogEntry,
} from '../proctorLog';
import type { AssessmentsStackParamList } from '../types';
import { FONTS, inkOn, ST, T, toneOf } from '../theme';

export const SubmittedScreen = (): JSX.Element => {
  const navigation = useNavigation<NativeStackNavigationProp<AssessmentsStackParamList>>();
  const insets = useSafeAreaInsets();
  const { params } = useRoute<RouteProp<AssessmentsStackParamList, 'AssessmentsSubmitted'>>();
  const A = params.kind === 'obj' ? OBJ : ADP;
  const tone = toneOf(A.kind);
  const n = params.answered;
  // Real assessment name from the exam; the fake/demo flow (no title) falls back to the mock.
  const heroTitle = params.title ?? A.title;

  // Objective/Adaptive proctoring log (device events tracked during the attempt). Read ONCE into
  // state on mount so it survives the storage clear below; then clear the store so a later attempt
  // of the same test starts clean. (Subjective shows its own server-sourced log on the receipt.)
  const [proctorLog] = useState<ObjProctorLogEntry[]>(() => {
    if (params.testId == null) return [];
    const read = params.kind === 'adp' ? readAdpProctorLog : readObjProctorLog;
    const clear = params.kind === 'adp' ? clearAdpProctorLog : clearObjProctorLog;
    const log = read(params.testId);
    clear(params.testId);
    return log;
  });
  // Occurrences across all rows (each row carries its own count since the collapse).
  const logTotal = proctorLog.reduce((n, e) => n + (e.count ?? 1), 0);

  return (
    <View style={styles.screen}>
      <GradientHeader
        from={tone.ink}
        to={tone.solid}
        style={{ paddingTop: insets.top + 22, paddingHorizontal: 20, paddingBottom: 26 }}
      >
        <Text style={styles.heroEyebrow}>{A.kindLabel.toUpperCase()}</Text>
        <Text style={styles.heroTitle}>{heroTitle}</Text>
      </GradientHeader>

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <View style={styles.checkWrap}>
          <Icon.check size={38} color={ST.success} strokeWidth={2.6} />
        </View>
        <Text style={styles.submitted}>Submitted.</Text>
        <Text style={styles.para}>
          Your {n} answered question{n !== 1 ? 's have' : ' has'} been submitted for evaluation.
          Results will appear in your assessments once grading is complete.
        </Text>
        <View style={[cardStyle, styles.evalCard]}>
          <View style={styles.evalIcon}>
            <Icon.clock size={17} color={ST.warning} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.evalTitle}>Evaluation in progress</Text>
            <Text style={styles.evalSub}>
              We&apos;ll notify you when your results are ready to view.
            </Text>
          </View>
        </View>

        {/* Faculty ended / removed the student over realtime — shown above the proctoring log. */}
        {params.endedByFaculty ? (
          <View style={{ width: '100%', marginTop: 14 }}>
            <FacultyEndedNotice variant={params.endedByFaculty} />
          </View>
        ) : null}

        {/* Proctoring log — device events tracked during the attempt (monitored tests only).
            Hidden entirely on a clean / open-book attempt, so there's never an empty card. */}
        {proctorLog.length > 0 ? (
          <View style={[cardStyle, styles.logCard]}>
            <View style={styles.logHead}>
              <Icon.shield size={15} color={T.muted} />
              <Text style={styles.logLabel}>PROCTORING LOG</Text>
              {/* TOTAL occurrences, not rows — rows are collapsed by label, so counting rows
                  would under-report an attempt where one condition fired 100 times. */}
              <Text style={styles.logCount}>
                {logTotal} event{logTotal !== 1 ? 's' : ''}
              </Text>
            </View>
            {/* Rows are collapsed by label and ordered most-recent-first (see appendLog): a
                condition that keeps being detected is ONE row whose count rises and that moves
                back to the top, not hundreds of identical lines. `×N` and the "from" time only
                appear once it has actually repeated. */}
            {proctorLog.map((e, i) => (
              <View key={i} style={styles.logRow}>
                <View style={styles.logDot} />
                <Text style={styles.logMsg} numberOfLines={1}>
                  {e.label}
                  {(e.count ?? 1) > 1 ? ` ×${e.count}` : ''}
                </Text>
                {/* Last-seen time only. A "first – last" range is stored (firstAt) but not shown
                    here: this row is label + time on one line, and a range would ellipsize the
                    label on a narrow phone. The faculty results screen has the room for it. */}
                <Text style={styles.logAt}>{e.at}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <PrimaryButton
          label="Back to assessments"
          bg={tone.solid}
          height={50}
          fontSize={15}
          full
          trailing={<Icon.arrowRight size={15} color={inkOn(tone.solid)} />}
          // Return to wherever the flow was launched from. An external launcher (activity
          // wall / dashboard, marked by `origin`) PUSHED this whole assessments flow onto the
          // ROOT stack, so pop it back OFF via the parent (root) navigator — that reveals the
          // launcher underneath AND removes the test screens from history, so Back from the
          // launcher won't re-enter Submitted. (`navigate(origin)` would leave the flow in the
          // stack — the bug this replaces.) The internal inbox flow has no origin → popToTop()
          // to the assessments inbox (unchanged).
          onPress={() => {
            const parent = navigation.getParent() as { goBack: () => void } | undefined;
            if (params.origin && parent) parent.goBack();
            else navigation.popToTop();
          }}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  heroEyebrow: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    letterSpacing: 0.5,
    color: 'rgba(255,255,255,0.85)',
  },
  heroTitle: {
    fontFamily: FONTS.serif,
    fontSize: 24,
    color: '#fff',
    letterSpacing: -0.4,
    lineHeight: 27,
    marginTop: 6,
  },
  body: { paddingVertical: 28, paddingHorizontal: 20, alignItems: 'center' },
  checkWrap: {
    width: 74,
    height: 74,
    borderRadius: 22,
    backgroundColor: ST.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: ST.success,
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.3,
    shadowRadius: 18,
    elevation: 4,
  },
  submitted: {
    fontFamily: FONTS.serif,
    fontSize: 25,
    color: T.ink,
    letterSpacing: -0.4,
    marginTop: 18,
  },
  para: {
    fontSize: 13.5,
    color: T.muted,
    lineHeight: 22,
    marginTop: 8,
    maxWidth: 300,
    textAlign: 'center',
  },
  evalCard: { marginTop: 22, width: '100%', flexDirection: 'row', gap: 12, alignItems: 'center' },
  evalIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: ST.warningSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  evalTitle: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink },
  evalSub: { fontSize: 11.5, color: T.muted, marginTop: 1, lineHeight: 16 },

  // Proctoring-log card (mirrors the subjective receipt's log styling).
  logCard: { marginTop: 14, width: '100%', padding: 0, overflow: 'hidden' },
  logHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
  },
  logLabel: { fontFamily: FONTS.monoBold, fontSize: 10.5, color: T.muted, letterSpacing: 0.4 },
  logCount: { marginLeft: 'auto', fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 15,
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
  },
  logDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: T.mutedSoft },
  logMsg: { flex: 1, fontSize: 12, color: T.muted },
  logAt: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.mutedSoft },
  footer: {
    paddingTop: 12,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
});
