// Saved / Submitted screen — transcribed from the prototype's Exit().
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { answeredCount, type Action, type AsgState } from '../state';
import { FONTS, P, ST, T } from '../theme';
import type { Assignment } from '../types';
import { Icon, RichText } from './atoms';

export const ExitView = ({
  A,
  s,
  dispatch,
  insets,
}: {
  A: Assignment;
  s: AsgState;
  dispatch: (a: Action) => void;
  insets: EdgeInsets;
}): JSX.Element => {
  const submitted = s.status === 'submitted';
  const ans = answeredCount(s);
  // "Back to dashboard" / back returns to the assignment's home (Instructions),
  // matching the prototype's exit-home → instructions (not out of the module).
  const goHome = (): void => dispatch({ type: 'view', view: 'instructions' });

  return (
    <View style={styles.flex}>
      <View style={[styles.head, { paddingTop: insets.top + 13 }]}>
        <Touchable accessibilityLabel="Back" onPress={goHome} style={styles.bb}>
          <Icon.back size={16} color={T.muted} />
        </Touchable>
        <View>
          <Text style={styles.h1}>{submitted ? 'Submitted' : 'Saved'}</Text>
          <Text style={styles.sub}>
            {A.title} · {A.course}
          </Text>
        </View>
      </View>

      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.pad, { paddingBottom: insets.bottom + 24 }]}
        showsVerticalScrollIndicator={false}
      >
        {submitted ? (
          <Touchable
            accessibilityLabel="Preview graded results"
            onPress={() => dispatch({ type: 'view', view: 'results' })}
            style={styles.previewBtn}
          >
            <View style={styles.previewIcon}>
              <Icon.award size={20} color={ST.success} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.previewTitle}>Preview graded results (demo)</Text>
              <Text style={styles.previewSub}>
                Graded by {A.graded.by} · {A.scored}/{A.totalMarks}
              </Text>
            </View>
            <View style={styles.viewRow}>
              <Text style={styles.viewText}>View</Text>
              <Icon.arrowR size={13} color={ST.success} />
            </View>
          </Touchable>
        ) : null}

        {/* Status card */}
        <View
          style={[
            styles.statusCard,
            { borderColor: submitted ? 'rgba(26,148,98,0.45)' : 'rgba(154,106,168,0.4)' },
          ]}
        >
          <View
            style={[
              styles.statusIcon,
              { backgroundColor: submitted ? ST.successSoft : P.primarySoft },
            ]}
          >
            {submitted ? (
              <Icon.lock size={24} color={ST.success} strokeWidth={1.9} />
            ) : (
              <Icon.save size={24} color={P.primary} />
            )}
          </View>
          <View>
            <Text style={styles.statusTitle}>
              {submitted ? 'Submitted as final' : 'Progress saved'}
            </Text>
            <Text style={styles.statusSub}>
              {ans} of {A.qCount} answered
            </Text>
          </View>
        </View>

        {submitted ? (
          <>
            <View style={styles.lockedBanner}>
              <Icon.lock size={16} color={T.muted} />
              <RichText
                text={`<b>Your answers are locked.</b> Editing is closed even though the window stays open until ${A.dueDay} · ${A.dueTime}. Results will be released by your faculty.`}
                style={styles.bannerText}
              />
            </View>
            <Touchable
              accessibilityLabel="Back to dashboard"
              onPress={goHome}
              style={styles.btnPrimary}
            >
              <Text style={styles.btnPrimaryText}>Back to dashboard</Text>
            </Touchable>
          </>
        ) : (
          <>
            <View style={styles.savedBanner}>
              <Icon.refresh size={16} color={P.primary} />
              <RichText
                text={`<b>Nothing is final yet.</b> You can keep editing and re-saving until <b>${A.dueDay} · ${A.dueTime}</b> (${A.dueDate}). Submit only when you're completely done.`}
                style={styles.bannerText}
              />
            </View>
            <Touchable
              accessibilityLabel="Continue editing"
              onPress={() => dispatch({ type: 'view', view: 'work' })}
              style={styles.btnGhost}
            >
              <Icon.edit size={15} color={P.primary} />
              <Text style={styles.btnGhostText}>Continue editing</Text>
            </Touchable>
            <Touchable
              accessibilityLabel="Submit as final"
              onPress={() => dispatch({ type: 'confirm', open: true })}
              style={[styles.btnPrimary, { backgroundColor: ST.warning }]}
            >
              <Icon.lock size={15} color="#fff" />
              <Text style={styles.btnPrimaryText}>Submit as final</Text>
            </Touchable>
            <Touchable
              accessibilityLabel="Back to dashboard"
              onPress={goHome}
              style={styles.btnPlain}
            >
              <Text style={styles.btnPlainText}>Back to dashboard</Text>
            </Touchable>
          </>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 16,
    paddingBottom: 11,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  bb: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  h1: { fontFamily: FONTS.serif, fontSize: 22, color: T.ink, lineHeight: 24 },
  sub: { fontSize: 11, color: T.muted, marginTop: 2 },
  pad: { padding: 16, gap: 15 },
  previewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: ST.successSoft,
    borderWidth: 1.5,
    borderColor: 'rgba(26,148,98,0.4)',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 15,
  },
  previewIcon: {
    width: 40,
    height: 40,
    borderRadius: 11,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewTitle: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  previewSub: { fontSize: 12, color: T.muted, marginTop: 1 },
  viewRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  viewText: { fontSize: 12, fontFamily: FONTS.sansBold, color: ST.success },
  statusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderRadius: 14,
    padding: 17,
  },
  statusIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusTitle: { fontSize: 15, fontFamily: FONTS.sansBold, color: T.ink },
  statusSub: { fontSize: 12.5, color: T.muted, marginTop: 3 },
  lockedBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 15,
  },
  savedBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    backgroundColor: P.primarySoft,
    borderWidth: 1,
    borderColor: 'rgba(154,106,168,0.4)',
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 15,
  },
  bannerText: { flex: 1, fontSize: 12.5, color: T.ink, lineHeight: 19 },
  btnPrimary: {
    height: 48,
    borderRadius: 12,
    backgroundColor: P.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  btnPrimaryText: { fontSize: 15, fontFamily: FONTS.sansSemibold, color: '#fff' },
  btnGhost: {
    height: 48,
    borderRadius: 12,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  btnGhostText: { fontSize: 15, fontFamily: FONTS.sansSemibold, color: P.primary },
  btnPlain: { height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  btnPlainText: { fontSize: 15, fontFamily: FONTS.sansSemibold, color: T.muted },
});
