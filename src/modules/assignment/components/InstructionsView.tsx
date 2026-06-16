// Instructions screen — transcribed from the prototype's Instructions().
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import type { Action, AsgState } from '../state';
import { FONTS, P, ST, T } from '../theme';
import type { Assignment } from '../types';
import { GradHead, Icon, RichText } from './atoms';

export const InstructionsView = ({
  A,
  s,
  dispatch,
  insets,
  onHome,
}: {
  A: Assignment;
  s: AsgState;
  dispatch: (a: Action) => void;
  insets: EdgeInsets;
  onHome: () => void;
}): JSX.Element => {
  const saved = s.status === 'saved';
  const stats = [
    { ic: Icon.docs, l: 'Questions', v: String(A.qCount) },
    { ic: Icon.target, l: 'Total marks', v: String(A.totalMarks) },
    { ic: Icon.upload, l: 'Files / Q', v: `Up to ${A.upload.maxFiles}` },
    { ic: Icon.clock, l: 'Due', v: A.dueDay },
  ];

  return (
    <View style={styles.flex}>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={{ paddingBottom: 8 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Gradient hero */}
        <View style={[styles.head, { paddingTop: insets.top + 6 }]}>
          <GradHead />
          <View style={styles.headRow}>
            <Touchable accessibilityLabel="Back" onPress={onHome} style={styles.backBtn}>
              <Icon.back size={18} color="#fff" />
            </Touchable>
            <View>
              <Text style={styles.eyebrow}>Assignment</Text>
              <Text style={styles.eyebrowSub}>
                {A.course} · {A.from}
              </Text>
            </View>
          </View>
          <Text style={styles.gradEyebrow}>TAKE-HOME ASSIGNMENT</Text>
          <Text style={styles.gradTitle}>{A.title}</Text>
        </View>

        <View style={styles.pad}>
          {/* Stat grid */}
          <View style={styles.statGrid}>
            {stats.map((st, i) => {
              const Ic = st.ic;
              return (
                <View key={i} style={styles.stat}>
                  <View style={styles.statL}>
                    <Ic size={14} color={P.primary} />
                    <Text style={styles.statLText}>{st.l}</Text>
                  </View>
                  <Text style={styles.statV}>{st.v}</Text>
                </View>
              );
            })}
          </View>

          {/* Submission window */}
          <View style={[styles.card, { marginTop: 12 }]}>
            <Text style={styles.cardEyebrow}>SUBMISSION WINDOW</Text>
            <View style={styles.window}>
              <View style={[styles.winCell, { backgroundColor: T.surfaceAlt }]}>
                <Text style={[styles.winL, { color: T.mutedSoft }]}>OPENS</Text>
                <Text style={styles.winV}>
                  {A.opensDay} · {A.opensTime}
                </Text>
              </View>
              <View style={styles.winArrow}>
                <Icon.arrowR size={16} color={T.mutedSoft} />
              </View>
              <View style={[styles.winCell, { backgroundColor: ST.warningSoft }]}>
                <Text style={[styles.winL, { color: ST.warning }]}>DUE</Text>
                <Text style={styles.winV}>
                  {A.dueDay} · {A.dueTime}
                </Text>
                <Text style={styles.winD}>{A.dueDate}</Text>
              </View>
            </View>
            <View style={styles.saveHint}>
              <Icon.refresh size={13} color={P.primary} />
              <Text style={styles.saveHintText}>
                Save & close as many times as you like until it closes.
              </Text>
            </View>
          </View>

          {/* Upload requirements */}
          <View style={[styles.card, { marginTop: 12 }]}>
            <Text style={styles.cardEyebrow}>UPLOAD REQUIREMENTS</Text>
            <View style={styles.formatRow}>
              {A.upload.formats.map((f) => (
                <View key={f} style={styles.pillTeal}>
                  <Text style={styles.pillTealText}>{f}</Text>
                </View>
              ))}
            </View>
            <Text style={styles.uploadNote}>
              Up to {A.upload.maxFiles} files per question · max {A.upload.maxSizeMB} MB each
            </Text>
          </View>

          {/* How this works */}
          <View style={styles.insHead}>
            <Text style={styles.insH2}>How this works</Text>
            <Text style={styles.insEb}>· read before you start</Text>
          </View>
          {A.instructions.map((t, i) => (
            <View key={i} style={styles.insCard}>
              <View style={styles.numSm}>
                <Text style={styles.numSmText}>{i + 1}</Text>
              </View>
              <RichText text={t} style={styles.insTx} />
            </View>
          ))}

          {/* Agree */}
          <Touchable
            accessibilityLabel="I confirm this is my own work"
            onPress={() => dispatch({ type: 'toggleAgree' })}
            style={[styles.agree, s.agreed ? styles.agreeOn : null, { marginTop: 6 }]}
          >
            <View style={[styles.checkbox, s.agreed ? styles.checkboxOn : null]}>
              {s.agreed ? <Icon.check size={13} color="#fff" strokeWidth={2.4} /> : null}
            </View>
            <RichText
              text="I confirm this is <b>my own work</b> and I consent to an <b>originality (plagiarism) check</b> on my submission."
              style={styles.agreeTx}
            />
          </Touchable>
        </View>
      </ScrollView>

      {/* Sticky CTA */}
      <View style={[styles.cta, { paddingBottom: 13 + insets.bottom }]}>
        <Touchable
          accessibilityLabel={saved ? 'Continue editing' : 'Start the assignment'}
          onPress={() => s.agreed && dispatch({ type: 'start' })}
          style={[styles.startBtn, { opacity: s.agreed ? 1 : 0.55 }]}
        >
          {saved ? <Icon.edit size={15} color="#fff" /> : <Icon.arrowR size={15} color="#fff" />}
          <Text style={styles.startBtnText}>
            {saved ? 'Continue editing' : 'Start the assignment'}
          </Text>
        </Touchable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { paddingHorizontal: 18, paddingBottom: 22, overflow: 'hidden' },
  headRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: { fontSize: 15, fontFamily: FONTS.sansBold, color: '#fff', lineHeight: 17 },
  eyebrowSub: {
    fontSize: 11.5,
    fontFamily: FONTS.mono,
    color: 'rgba(255,255,255,0.82)',
    marginTop: 2,
  },
  gradEyebrow: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    letterSpacing: 1,
    color: 'rgba(255,255,255,0.82)',
    marginTop: 15,
  },
  gradTitle: {
    fontSize: 25,
    fontFamily: FONTS.serif,
    color: '#fff',
    letterSpacing: -0.4,
    lineHeight: 28,
    marginTop: 4,
  },
  pad: { padding: 16 },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 11 },
  stat: {
    width: '47.5%',
    flexGrow: 1,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  statL: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  statLText: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    color: T.muted,
  },
  statV: {
    fontSize: 19,
    fontFamily: FONTS.monoBold,
    color: T.ink,
    marginTop: 7,
    letterSpacing: -0.3,
  },
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 15,
  },
  cardEyebrow: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    color: T.mutedSoft,
    marginBottom: 11,
  },
  window: { flexDirection: 'row', alignItems: 'stretch', gap: 12 },
  winCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 8,
    borderRadius: 11,
  },
  winArrow: { justifyContent: 'center' },
  winL: { fontSize: 9, fontFamily: FONTS.monoBold, textTransform: 'uppercase', letterSpacing: 0.4 },
  winV: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink, marginTop: 3 },
  winD: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.muted, marginTop: 2 },
  saveHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    marginTop: 11,
    backgroundColor: P.primarySoft,
    paddingVertical: 6,
    paddingHorizontal: 11,
    borderRadius: 8,
  },
  saveHintText: { fontSize: 11.5, color: P.primaryInk, flexShrink: 1 },
  formatRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  pillTeal: {
    backgroundColor: P.primarySoft,
    paddingVertical: 4,
    paddingHorizontal: 11,
    borderRadius: 999,
  },
  pillTealText: { fontSize: 11.5, fontFamily: FONTS.sansSemibold, color: P.primaryInk },
  uploadNote: { fontSize: 12, color: T.muted, marginTop: 9 },
  insHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
    marginTop: 20,
    marginBottom: 11,
    marginHorizontal: 2,
  },
  insH2: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  insEb: {
    fontSize: 10.5,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  insCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 13,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 9,
  },
  numSm: {
    width: 22,
    height: 22,
    borderRadius: 7,
    backgroundColor: P.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numSmText: { fontSize: 11, fontFamily: FONTS.monoBold, color: P.primaryInk },
  insTx: { flex: 1, fontSize: 12.5, color: T.muted, lineHeight: 19 },
  agree: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 13,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  agreeOn: { borderColor: P.primary, backgroundColor: P.primarySoft },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    marginTop: 1,
    borderWidth: 1.5,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxOn: { backgroundColor: P.primary, borderWidth: 0 },
  agreeTx: { flex: 1, fontSize: 12.5, color: T.ink, lineHeight: 19 },
  cta: {
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  startBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: 13,
    backgroundColor: P.primary,
  },
  startBtnText: { fontSize: 15, fontFamily: FONTS.sansSemibold, color: '#fff' },
});
