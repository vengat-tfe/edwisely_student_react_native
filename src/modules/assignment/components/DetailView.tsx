// Per-question result detail — transcribed from the prototype's Detail() (Detailed variant).
import { StyleSheet, Text, View } from 'react-native';
import { ScrollView } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import type { Action, AsgState } from '../state';
import { FONTS, P, ST, T, scoreColor } from '../theme';
import type { Assignment } from '../types';
import { Icon } from './atoms';

export const DetailView = ({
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
  const q = A.questions[s.detailQ]!;
  const p = Math.round((q.score / q.marks) * 100);
  const col = scoreColor(p);
  const band = p >= 80 ? 'Excellent performance' : p >= 60 ? 'Room to improve' : 'Needs work';
  const bandBg = p >= 80 ? ST.successSoft : p >= 60 ? ST.warningSoft : ST.dangerSoft;
  const last = s.detailQ === A.qCount - 1;
  const first = s.detailQ === 0;

  return (
    <View style={styles.flex}>
      <View style={[styles.head, { paddingTop: insets.top + 13 }]}>
        <Touchable
          accessibilityLabel="Back"
          onPress={() => dispatch({ type: 'view', view: 'results' })}
          style={styles.bb}
        >
          <Icon.back size={16} color={T.muted} />
        </Touchable>
        <View>
          <Text style={styles.h1}>Question {s.detailQ + 1}</Text>
          <Text style={styles.sub}>
            {q.topic} · {q.score} / {q.marks} marks
          </Text>
        </View>
      </View>

      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.pad, { paddingBottom: insets.bottom + 24 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Score band */}
        <View style={[styles.band, { backgroundColor: bandBg }]}>
          <View style={[styles.bandBox, { backgroundColor: col }]}>
            <Text style={styles.bandScore}>{q.score}</Text>
          </View>
          <View>
            <Text style={styles.bandTitle}>
              Score: {q.score} of {q.marks}
            </Text>
            <Text style={styles.bandSub}>{band}</Text>
          </View>
        </View>

        {/* Your answer (collapsible) */}
        <View style={styles.answerCard}>
          <Touchable
            accessibilityLabel="Toggle your answer"
            onPress={() => dispatch({ type: 'toggleAns' })}
            style={styles.answerToggle}
          >
            <Icon.edit size={14} color={T.muted} />
            <Text style={styles.answerLabel}>YOUR ANSWER</Text>
            {q.file ? (
              <View style={styles.fileTag}>
                <Icon.file size={11} color={T.mutedSoft} />
                <Text style={styles.fileTagText}>1 file</Text>
              </View>
            ) : null}
            <View style={{ marginLeft: 'auto' }}>
              <Icon.chevD
                size={15}
                color={T.mutedSoft}
                style={s.ansOpen ? styles.flip : undefined}
              />
            </View>
          </Touchable>
          {s.ansOpen ? (
            <View style={styles.answerOpen}>
              <Text style={styles.answerText}>{q.answer}</Text>
              {q.file ? (
                <View style={styles.fileChip}>
                  <Icon.file size={16} color={P.primaryInk} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.fileName} numberOfLines={1}>
                      {q.file}
                    </Text>
                    <Text style={styles.fileSize}>{q.fsize} MB</Text>
                  </View>
                  <Icon.ext size={14} color={P.primaryInk} />
                </View>
              ) : null}
            </View>
          ) : (
            <Text style={styles.answerCollapsed} numberOfLines={2}>
              {q.answer}
            </Text>
          )}
        </View>

        {/* Strengths */}
        <View style={[styles.panel, { backgroundColor: ST.successSoft }]}>
          <View style={styles.panelLabel}>
            <Icon.check size={13} color={ST.successInk} strokeWidth={2.2} />
            <Text style={[styles.panelLabelText, { color: ST.successInk }]}>Strengths</Text>
          </View>
          {q.strengths.map((t, i) => (
            <View key={i} style={styles.li}>
              <View style={[styles.dot, { backgroundColor: ST.success }]} />
              <Text style={[styles.liText, { color: '#085041' }]}>{t}</Text>
            </View>
          ))}
        </View>

        {/* Areas for improvement */}
        <View style={[styles.panel, { backgroundColor: P.primarySoft }]}>
          <View style={styles.panelLabel}>
            <Icon.upRight size={13} color={P.primary} />
            <Text style={[styles.panelLabelText, { color: P.primaryInk }]}>
              Areas for improvement
            </Text>
          </View>
          {q.improve.map((t, i) => (
            <View key={i} style={styles.li}>
              <View style={[styles.dot, { backgroundColor: P.primary }]} />
              <Text style={[styles.liText, { color: P.primaryInk }]}>{t}</Text>
            </View>
          ))}
        </View>

        {/* Faculty comment */}
        <View style={[styles.panel, { backgroundColor: T.surfaceAlt }]}>
          <View style={styles.panelLabel}>
            <Icon.chat size={13} color={T.muted} />
            <Text style={[styles.panelLabelText, { color: T.muted }]}>Faculty comment</Text>
          </View>
          <Text style={styles.facultyText}>{q.feedback}</Text>
        </View>

        {/* Nav */}
        <View style={styles.navRow}>
          <Touchable
            accessibilityLabel="Previous question"
            onPress={() => dispatch({ type: 'setDetailQ', q: s.detailQ - 1 })}
            style={[styles.navBtn, styles.navGhost, { opacity: first ? 0.4 : 1 }]}
          >
            <Icon.chevL size={15} color={T.ink} />
            <Text style={styles.navGhostText}>Previous</Text>
          </Touchable>
          {last ? (
            <Touchable
              accessibilityLabel="All scores"
              onPress={() => dispatch({ type: 'view', view: 'results' })}
              style={[styles.navBtn, styles.navPrimary]}
            >
              <Icon.grid size={14} color="#fff" />
              <Text style={styles.navPrimaryText}>All scores</Text>
            </Touchable>
          ) : (
            <Touchable
              accessibilityLabel="Next question"
              onPress={() => dispatch({ type: 'setDetailQ', q: s.detailQ + 1 })}
              style={[styles.navBtn, styles.navPrimary]}
            >
              <Text style={styles.navPrimaryText}>Next</Text>
              <Icon.chevR size={15} color="#fff" />
            </Touchable>
          )}
        </View>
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
  pad: { padding: 16, gap: 13 },
  band: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 15,
    borderRadius: 12,
  },
  bandBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bandScore: { fontSize: 16, fontFamily: FONTS.monoBold, color: '#fff' },
  bandTitle: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  bandSub: { fontSize: 12, color: T.muted, marginTop: 1 },
  answerCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    overflow: 'hidden',
  },
  answerToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 13,
    paddingHorizontal: 15,
  },
  answerLabel: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    color: T.muted,
  },
  fileTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginLeft: 6,
    backgroundColor: T.surfaceAlt,
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: 7,
  },
  fileTagText: { fontSize: 11, fontFamily: FONTS.mono, color: T.muted },
  flip: { transform: [{ rotate: '180deg' }] },
  answerOpen: { paddingHorizontal: 15, paddingBottom: 13 },
  answerText: {
    fontSize: 13,
    color: T.muted,
    lineHeight: 21,
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
    paddingTop: 11,
  },
  answerCollapsed: {
    paddingHorizontal: 15,
    paddingBottom: 13,
    fontSize: 13,
    color: T.muted,
    lineHeight: 21,
  },
  fileChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginTop: 11,
    backgroundColor: P.primarySoft,
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 11,
  },
  fileName: { fontSize: 12.5, fontFamily: FONTS.sansSemibold, color: P.primaryInk },
  fileSize: { fontSize: 11, color: P.primaryInk },
  panel: { borderRadius: 11, paddingVertical: 12, paddingHorizontal: 14 },
  panelLabel: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  panelLabelText: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  li: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 5 },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 7 },
  liText: { flex: 1, fontSize: 13, lineHeight: 20 },
  facultyText: { fontSize: 13, color: T.ink, lineHeight: 20 },
  navRow: { flexDirection: 'row', gap: 9, marginTop: 4 },
  navBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  navGhost: { backgroundColor: T.surface, borderWidth: 1, borderColor: T.line },
  navGhostText: { fontSize: 14, fontFamily: FONTS.sansSemibold, color: T.ink },
  navPrimary: { backgroundColor: P.primary },
  navPrimaryText: { fontSize: 14, fontFamily: FONTS.sansSemibold, color: '#fff' },
});
