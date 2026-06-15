// Graded-results screen — transcribed from the prototype's Results() + Integrity().
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import type { Action, AsgState } from '../state';
import { FONTS, P, ST, T, scoreColor, sevColor } from '../theme';
import type { Assignment } from '../types';
import { HeroGrad, Icon, Ring } from './atoms';

export const ResultsView = ({
  A,
  dispatch,
  insets,
}: {
  A: Assignment;
  s: AsgState;
  dispatch: (a: Action) => void;
  insets: EdgeInsets;
}): JSX.Element => {
  const G = A.graded;
  const pct = Math.round((A.scored / A.totalMarks) * 100);
  const warnings = G.integrity.warnings;
  const flagged = G.integrity.events.some((e) => e.sev === 'danger');
  const headCol = flagged ? ST.danger : warnings > 0 ? ST.warning : ST.success;
  const headBg = flagged ? ST.dangerSoft : warnings > 0 ? ST.warningSoft : ST.successSoft;
  const headLabel = flagged
    ? 'Integrity flags reviewed'
    : warnings > 0
      ? `${warnings} note${warnings > 1 ? 's' : ''} logged`
      : 'No integrity issues';

  return (
    <View style={styles.flex}>
      <View style={[styles.head, { paddingTop: insets.top + 13 }]}>
        <Touchable
          accessibilityLabel="Back"
          onPress={() => dispatch({ type: 'view', view: 'exit' })}
          style={styles.bb}
        >
          <Icon.back size={16} color={T.muted} />
        </Touchable>
        <View>
          <Text style={styles.h1}>{A.title}</Text>
          <Text style={styles.sub}>
            Graded by {G.by} · {G.on}
          </Text>
        </View>
      </View>

      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.pad, { paddingBottom: insets.bottom + 24 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Score hero */}
        <View style={styles.hero}>
          <HeroGrad />
          <Ring pct={pct} size={64} stroke={5}>
            <Text style={styles.ringV}>{pct}%</Text>
          </Ring>
          <View>
            <Text style={styles.heroScore}>
              {A.scored}
              <Text style={styles.heroScoreTotal}>/{A.totalMarks}</Text>
            </Text>
            <Text style={styles.heroCourse}>{A.course}</Text>
            <View style={styles.gradePill}>
              <Text style={styles.gradePillText}>Grade {G.grade}</Text>
            </View>
          </View>
        </View>

        {/* Overall feedback */}
        <View style={styles.card}>
          <View style={styles.cardRow}>
            <Icon.chat size={16} color={P.primary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.cardEyebrow}>OVERALL FEEDBACK</Text>
              <Text style={styles.overall}>{G.overall}</Text>
            </View>
          </View>
        </View>

        {/* By question */}
        <View>
          <View style={styles.byqHead}>
            <Text style={styles.byqTitle}>By question</Text>
            <Text style={styles.byqHint}>tap a cell</Text>
          </View>
          <View style={styles.qgrid}>
            {A.questions.map((q, i) => {
              const p = Math.round((q.score / q.marks) * 100);
              const col = scoreColor(p);
              return (
                <Touchable
                  key={i}
                  accessibilityLabel={`Question ${i + 1} score`}
                  onPress={() => dispatch({ type: 'detail', q: i })}
                  style={[styles.qcell, { borderColor: `${col}55` }]}
                >
                  <Text style={styles.qcellN}>{i + 1}</Text>
                  <Text style={[styles.qcellS, { color: col }]}>
                    {q.score}/{q.marks}
                  </Text>
                </Touchable>
              );
            })}
          </View>
          <View style={styles.legend}>
            <View style={styles.legendItem}>
              <View style={[styles.swatch, { backgroundColor: ST.success }]} />
              <Text style={styles.legendText}>≥80%</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.swatch, { backgroundColor: ST.warning }]} />
              <Text style={styles.legendText}>60–79%</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.swatch, { backgroundColor: ST.danger }]} />
              <Text style={styles.legendText}>&lt;60%</Text>
            </View>
          </View>
        </View>

        {/* Integrity */}
        <View>
          <Text style={styles.integHead}>
            Submission integrity <Text style={styles.integHeadSub}>· originality & timing</Text>
          </Text>
          <View
            style={[styles.integCard, { borderColor: flagged ? 'rgba(216,58,42,0.4)' : T.line }]}
          >
            <View style={[styles.integTop, { backgroundColor: headBg }]}>
              <View style={styles.integAward}>
                <Icon.award size={19} color={headCol} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.integTitle, { color: headCol }]}>{headLabel}</Text>
                <Text style={styles.integSub}>Reviewed by faculty before marks were released</Text>
              </View>
            </View>
            <View style={{ paddingVertical: 8 }}>
              <Text style={styles.logLabel}>ORIGINALITY & ACTIVITY LOG</Text>
              {G.integrity.events.map((e, i) => (
                <View key={i} style={styles.integRow}>
                  <View style={[styles.sevdot, { backgroundColor: sevColor(e.sev) }]} />
                  <Text style={styles.integMsg}>{e.msg}</Text>
                  <Text style={styles.integAt}>{e.at}</Text>
                </View>
              ))}
            </View>
            <View style={styles.integFoot}>
              <Icon.info size={13} color={T.mutedSoft} />
              <Text style={styles.integFootText}>
                These notes were reviewed before your marks were released. A similarity score is not
                a penalty on its own — it flags overlap for faculty to check.
              </Text>
            </View>
          </View>
        </View>

        <Touchable
          accessibilityLabel="Back to dashboard"
          onPress={() => dispatch({ type: 'view', view: 'instructions' })}
          style={styles.btnPrimary}
        >
          <Text style={styles.btnPrimaryText}>Back to dashboard</Text>
        </Touchable>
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
  pad: { padding: 16, gap: 14 },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    borderRadius: 16,
    paddingVertical: 18,
    paddingHorizontal: 16,
    overflow: 'hidden',
  },
  ringV: { fontFamily: FONTS.monoBold, fontSize: 16, color: '#fff' },
  heroScore: { fontSize: 26, fontFamily: FONTS.monoBold, color: '#fff', lineHeight: 28 },
  heroScoreTotal: { fontSize: 14, fontFamily: FONTS.sansMedium, color: 'rgba(255,255,255,0.8)' },
  heroCourse: { fontSize: 12, color: 'rgba(255,255,255,0.85)', marginTop: 3 },
  gradePill: {
    alignSelf: 'flex-start',
    marginTop: 7,
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingVertical: 4,
    paddingHorizontal: 11,
    borderRadius: 999,
  },
  gradePillText: { fontSize: 11.5, fontFamily: FONTS.sansSemibold, color: '#fff' },
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 15,
  },
  cardRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  cardEyebrow: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    color: T.mutedSoft,
    marginBottom: 6,
  },
  overall: { fontSize: 13, color: T.muted, lineHeight: 20 },
  byqHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: 11,
  },
  byqTitle: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  byqHint: { fontSize: 11, fontFamily: FONTS.mono, color: T.mutedSoft },
  qgrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  qcell: {
    flexBasis: '18%',
    flexGrow: 1,
    height: 50,
    borderRadius: 11,
    borderWidth: 1,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  qcellN: { fontFamily: FONTS.monoBold, fontSize: 14, color: T.ink },
  qcellS: { fontFamily: FONTS.monoBold, fontSize: 9 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 13, marginTop: 11 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 11, height: 11, borderRadius: 4 },
  legendText: { fontSize: 10.5, color: T.muted, fontFamily: FONTS.mono },
  integHead: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink, marginBottom: 11 },
  integHeadSub: { fontSize: 11, fontFamily: FONTS.mono, color: T.mutedSoft },
  integCard: { backgroundColor: T.surface, borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  integTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 13,
    paddingHorizontal: 15,
  },
  integAward: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  integTitle: { fontSize: 13, fontFamily: FONTS.sansBold },
  integSub: { fontSize: 11, color: T.muted, marginTop: 1 },
  logLabel: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    color: T.muted,
    paddingVertical: 6,
    paddingHorizontal: 15,
  },
  integRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 15,
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
  },
  sevdot: { width: 7, height: 7, borderRadius: 4 },
  integMsg: { flex: 1, fontSize: 12, color: T.ink },
  integAt: {
    fontSize: 10,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    minWidth: 46,
    textAlign: 'right',
  },
  integFoot: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingVertical: 11,
    paddingHorizontal: 15,
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
  },
  integFootText: { flex: 1, fontSize: 11, color: T.muted, lineHeight: 16 },
  btnPrimary: {
    height: 48,
    borderRadius: 12,
    backgroundColor: P.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnPrimaryText: { fontSize: 15, fontFamily: FONTS.sansSemibold, color: '#fff' },
});
