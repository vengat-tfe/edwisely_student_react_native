// Submitted — acknowledgement shown right after the attempt is finalized
// (prototype "Submitted"). Purely a static display of the submit response's
// own numbers — no polling for results here; the student goes to Results via
// Activity Wall once grading is actually done.
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GuidedAccessExitNote, Touchable } from '@core/components';

import { HeroBackground, cardStyle } from '../components';
import { Icon } from '../Icons';
import { FONTS, PRIMARY, ST, T } from '../theme';
import type { StuCuriosityAssessmentStackParamList } from '../types';

type Nav = NativeStackNavigationProp<StuCuriosityAssessmentStackParamList, 'Submitted'>;
type Route = RouteProp<StuCuriosityAssessmentStackParamList, 'Submitted'>;

export const SubmittedScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Route>();
  const insets = useSafeAreaInsets();
  const asked = params.asked;
  // Faculty closed the assessment (exam.ended) and the app submitted on the student's behalf —
  // say so, so landing here isn't mistaken for something the student did. This IS a real
  // submission (unlike a removal/takeover, which never reaches this screen).
  const facultyEnded = params.reason === 'facultyEnded';

  return (
    <View style={styles.screen}>
      <View style={[styles.hero, { paddingTop: insets.top + 22 }]}>
        <HeroBackground />
        <Text style={styles.heroEyebrow}>CURIOSITY CHECK</Text>
        <Text style={styles.heroTitle}>Assessment submitted</Text>
      </View>

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <View style={styles.checkCircle}>
          <Icon.check size={38} color={ST.success} strokeWidth={2.6} />
        </View>
        <Text style={styles.title}>Submitted.</Text>
        {facultyEnded ? (
          <Text style={styles.endedNote}>Your faculty ended this assessment.</Text>
        ) : null}
        <Text style={styles.body1}>
          {asked > 0
            ? `Your ${asked} response${asked !== 1 ? 's have' : ' has'} been sent for evaluation. `
            : ''}
          Results will appear in your assessments once grading is complete.
        </Text>

        <View style={[cardStyle(), styles.progressCard]}>
          <View style={styles.progressIcon}>
            <Icon.clock size={17} color={ST.warning} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.progressTitle}>Evaluation in progress</Text>
            <Text style={styles.progressBody}>
              We&rsquo;ll notify you when your results are ready to view.
            </Text>
          </View>
        </View>

        {/* iOS Guided Access exit help — shown above the button when still locked. */}
        <View style={{ width: '100%', marginTop: 14 }}>
          <GuidedAccessExitNote />
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <Touchable
          accessibilityLabel="Back to assessments"
          // `popToTop()` only pops within THIS module's own nested stack, which
          // lands on whatever screen the module happened to be entered at (e.g.
          // Intro, when opened directly from Activity Wall) — not "leave the
          // assessment flow" as intended. Popping the parent (root) route instead
          // exits the whole module, back to wherever the student came from.
          onPress={() => navigation.getParent()?.goBack()}
          style={styles.homeBtn}
        >
          <Text style={styles.homeBtnText}>Back to assessments</Text>
          <Icon.arrowRight size={15} color="#fff" />
        </Touchable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  hero: { overflow: 'hidden', paddingBottom: 26, paddingHorizontal: 20 },
  heroEyebrow: {
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    color: 'rgba(255,255,255,0.85)',
    letterSpacing: 0.5,
  },
  heroTitle: {
    fontFamily: FONTS.serif,
    fontSize: 24,
    color: '#fff',
    letterSpacing: -0.4,
    marginTop: 6,
  },
  body: { padding: 20, alignItems: 'center' },
  checkCircle: {
    width: 74,
    height: 74,
    borderRadius: 22,
    backgroundColor: ST.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: FONTS.serif,
    fontSize: 25,
    color: T.ink,
    letterSpacing: -0.4,
    marginTop: 18,
  },
  endedNote: {
    fontSize: 13.5,
    fontFamily: FONTS.sansSemibold,
    color: T.ink,
    marginTop: 8,
    textAlign: 'center',
  },
  body1: {
    fontSize: 13.5,
    color: T.muted,
    lineHeight: 21,
    marginTop: 8,
    maxWidth: 300,
    textAlign: 'center',
  },
  progressCard: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    marginTop: 22,
    width: '100%',
  },
  progressIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: ST.warningSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTitle: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink },
  progressBody: { fontSize: 11.5, color: T.muted, marginTop: 1, lineHeight: 16 },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  homeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 50,
    borderRadius: 9,
    backgroundColor: PRIMARY.solid,
  },
  homeBtnText: { fontFamily: FONTS.sansSemibold, fontSize: 15, color: '#fff' },
});
