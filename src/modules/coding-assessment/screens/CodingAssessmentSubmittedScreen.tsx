// Submitted — acknowledgement shown right after the whole test is finalized.
// Purely a static display of what was submitted — no polling for results here;
// the student goes to Results via Activity Wall once grading is actually done.
// Mirrors stu-curiosity-assessment's SubmittedScreen.
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { FacultyEndedNotice, GuidedAccessExitNote, Screen, Touchable } from '@core/components';

import { Icon } from '../components/icons';
import { FONTS, T } from '../theme';
import type { CodingAssessmentStackParamList } from '../types';

type Props = NativeStackScreenProps<CodingAssessmentStackParamList, 'CodingAssessmentSubmitted'>;

export const CodingAssessmentSubmittedScreen = ({ route, navigation }: Props): JSX.Element => {
  const { submittedCount, totalCount, endedByFaculty } = route.params;

  return (
    <Screen scroll={false} padded={false} style={styles.screen}>
      <View style={styles.hero}>
        <Text style={styles.heroEyebrow}>CODING TEST</Text>
        <Text style={styles.heroTitle}>Test submitted</Text>
      </View>

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <View style={styles.checkCircle}>
          <Icon name="check" size={34} color={T.success} strokeWidth={2.6} />
        </View>
        <Text style={styles.title}>Submitted.</Text>
        <Text style={styles.body1}>
          {submittedCount > 0
            ? `Your ${submittedCount} of ${totalCount} problem${totalCount !== 1 ? 's' : ''} ${
                submittedCount !== 1 ? 'have' : 'has'
              } been submitted. `
            : ''}
          Results will appear in your assessments once grading is complete.
        </Text>

        <View style={styles.progressCard}>
          <View style={styles.progressIcon}>
            <Icon name="clock" size={17} color={T.warning} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.progressTitle}>Evaluation in progress</Text>
            <Text style={styles.progressBody}>
              We&rsquo;ll notify you when your results are ready to view.
            </Text>
          </View>
        </View>

        {/* Faculty ended / removed the student over realtime. */}
        {endedByFaculty ? (
          <View style={{ width: '100%', marginTop: 14 }}>
            <FacultyEndedNotice variant={endedByFaculty} />
          </View>
        ) : null}

        {/* iOS Guided Access exit help — shown above the button when still locked. */}
        <View style={{ width: '100%', marginTop: 14 }}>
          <GuidedAccessExitNote />
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Touchable
          accessibilityLabel="Back to assessments"
          // getParent()?.goBack() (not goBack()), which only pops within this
          // module's own stack — exits the whole module back to Activity Wall,
          // wherever it was entered from. Same fix as CodingAssessmentResultScreen.
          onPress={() => navigation.getParent()?.goBack()}
          style={styles.homeBtn}
        >
          <Text style={styles.homeBtnText}>Back to assessments</Text>
          <Icon name="arrowR" size={15} color="#fff" />
        </Touchable>
      </View>
    </Screen>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  hero: {
    backgroundColor: T.primaryInk,
    paddingTop: 8,
    paddingBottom: 22,
    paddingHorizontal: 20,
  },
  heroEyebrow: {
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    color: 'rgba(255,255,255,0.82)',
    letterSpacing: 0.5,
  },
  heroTitle: {
    fontFamily: FONTS.sansBold,
    fontSize: 22,
    color: '#fff',
    marginTop: 6,
    letterSpacing: -0.3,
  },
  body: { padding: 20, alignItems: 'center' },
  checkCircle: {
    width: 70,
    height: 70,
    borderRadius: 20,
    backgroundColor: T.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  title: {
    fontFamily: FONTS.sansBold,
    fontSize: 22,
    color: T.ink,
    marginTop: 16,
  },
  body1: {
    fontFamily: FONTS.sans,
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
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    padding: 14,
  },
  progressIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: T.warningSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTitle: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink },
  progressBody: {
    fontFamily: FONTS.sans,
    fontSize: 11.5,
    color: T.muted,
    marginTop: 1,
    lineHeight: 16,
  },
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
    borderRadius: 13,
    backgroundColor: T.primary,
  },
  homeBtnText: { fontFamily: FONTS.sansSemiBold, fontSize: 15, color: '#fff' },
});
