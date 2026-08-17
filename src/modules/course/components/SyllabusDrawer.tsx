// Syllabus side-drawer — transcribed from prototype. Accordion of units → topics
// (the overview syllabus tree), with "study this unit" jumping into the Study tab.
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { useUnitStudyContent } from '../hooks/useCourseOverview';
import { Icon } from '../Icons';
import { FONTS, serifBold, ST, T, type Tone } from '../theme';
import type { SubjectRef, SylUnitVM } from '../types';
import { GradientBg, SolidButton } from './atoms';

export const SyllabusDrawer = ({
  units,
  subjectRef,
  tone,
  insets,
  onJump,
  onClose,
}: {
  units: SylUnitVM[];
  subjectRef: SubjectRef;
  tone: Tone;
  // Real device insets, passed from the parent (a Modal is a separate native root
  // where reading insets returns 0).
  insets: EdgeInsets;
  onJump: (unitId: number) => void;
  onClose: () => void;
}): JSX.Element => {
  // All units start collapsed — no unit is expanded by default (the student taps to open one).
  const [openU, setOpenU] = useState(-1);
  // SC-022 (reopened): gate "Study this unit" on the unit's ACTUAL study-deck count, not the
  // syllabus topic-name count — a unit can list syllabus topics yet have 0 study decks
  // ("No decks yet"), which made the button a dead-end. Fetch ONLY the expanded unit's content
  // (the button only shows inside the open unit), read its deck count, and gate on it.
  const openUnitId = openU >= 0 ? (units[openU]?.unitId ?? null) : null;
  const openUnitContent = useUnitStudyContent(subjectRef, openUnitId);
  const openDeckCount = openUnitContent.data
    ? (openUnitContent.data.syllabuses ?? []).flatMap((s) => s.topics ?? []).length
    : null;
  const [hw, setHw] = useState(0);
  const nTopics = units.reduce((a, u) => a + u.topics.length, 0);
  const sylPct = units.length ? Math.round(units.reduce((a, u) => a + u.pct, 0) / units.length) : 0;
  const unitsDone = units.filter((u) => u.pct === 100).length;
  const topicsDone = units.flatMap((u) => u.topics).filter((t) => t.done).length;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.drawer}>
          <View
            style={[styles.head, { paddingTop: insets.top + 14 }]}
            onLayout={(e) => setHw(e.nativeEvent.layout.width)}
          >
            <GradientBg
              width={hw}
              height={insets.top + 140}
              tone={tone}
              hexSize={0}
              id="syl-grad"
            />
            <View style={styles.headRow}>
              <View style={styles.headIcon}>
                <Icon.book size={17} color="#fff" />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.headTitle}>Syllabus</Text>
                <Text style={styles.headSub}>
                  {units.length} units · {nTopics} topics
                </Text>
              </View>
              <Touchable accessibilityLabel="Close" onPress={onClose} style={styles.closeBtn}>
                <Icon.x size={15} color="#fff" />
              </Touchable>
            </View>
            <View style={{ marginTop: 12 }}>
              <View style={styles.progRow}>
                <Text style={styles.progLabel}>
                  {unitsDone}/{units.length} units · {topicsDone}/{nTopics} topics done
                </Text>
                <Text style={styles.progPct}>{sylPct}%</Text>
              </View>
              <View style={styles.progTrack}>
                <View style={[styles.progFill, { width: `${sylPct}%` }]} />
              </View>
            </View>
          </View>

          <ScrollView
            style={styles.flex1}
            contentContainerStyle={[styles.outline, { paddingBottom: insets.bottom + 12 }]}
            showsVerticalScrollIndicator={false}
          >
            {units.map((u, i) => {
              const cc = u.pct >= 100 ? ST.success : u.pct > 0 ? tone.solid : T.mutedSoft;
              const on = openU === i;
              return (
                <View
                  key={i}
                  style={[styles.unit, { borderColor: u.current ? `${tone.solid}55` : T.line }]}
                >
                  <Touchable
                    accessibilityLabel={u.name}
                    onPress={() => setOpenU(on ? -1 : i)}
                    style={[
                      styles.unitHead,
                      { backgroundColor: u.current ? tone.soft : T.surface },
                    ]}
                  >
                    <View
                      style={[
                        styles.unitNum,
                        { backgroundColor: u.pct === 100 ? ST.successSoft : T.surfaceAlt },
                      ]}
                    >
                      {u.pct === 100 ? (
                        <Icon.check size={13} color={ST.success} />
                      ) : (
                        <Text style={styles.unitNumText}>{i + 1}</Text>
                      )}
                    </View>
                    <Text style={styles.unitName} numberOfLines={1}>
                      {u.name}
                    </Text>
                    {u.current ? (
                      <Text
                        style={[styles.nowPill, { color: tone.ink, backgroundColor: tone.soft }]}
                      >
                        NOW
                      </Text>
                    ) : null}
                    <Text style={[styles.unitPct, { color: cc }]}>{u.pct}%</Text>
                    <Icon.chevronDown
                      size={15}
                      color={T.mutedSoft}
                      style={{ transform: [{ rotate: on ? '180deg' : '0deg' }] }}
                    />
                  </Touchable>
                  {on ? (
                    <View style={styles.unitBody}>
                      <View style={styles.topicList}>
                        {u.topics.map((t, ti) => (
                          <View key={ti} style={styles.topicRow}>
                            <View
                              style={[
                                styles.topicDot,
                                {
                                  backgroundColor: t.done
                                    ? ST.success
                                    : t.current
                                      ? tone.solid
                                      : T.mutedSoft,
                                },
                              ]}
                            />
                            <Text
                              style={[styles.topicName, { color: t.done ? T.muted : T.ink }]}
                              numberOfLines={1}
                            >
                              {t.name}
                            </Text>
                            {t.current ? (
                              <Text style={[styles.currentTag, { color: tone.ink }]}>CURRENT</Text>
                            ) : null}
                            {t.done ? <Icon.check size={12} color={ST.success} /> : null}
                          </View>
                        ))}
                      </View>
                      {/* SC-022: show the button only when the unit has real study decks. */}
                      {openDeckCount == null ? (
                        <Text style={styles.deckNote}>Checking study decks…</Text>
                      ) : openDeckCount > 0 ? (
                        <SolidButton
                          label="Study this unit"
                          tone={tone.solid}
                          leadingIcon={Icon.play}
                          height={34}
                          fontSize={12.5}
                          onPress={() => onJump(u.unitId)}
                        />
                      ) : (
                        <Text style={styles.deckNote}>No study decks in this unit yet</Text>
                      )}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(18,16,14,0.5)',
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  drawer: { width: '90%', maxWidth: 360, height: '100%', backgroundColor: T.bg },
  flex1: { flex: 1 },
  head: { paddingVertical: 14, paddingHorizontal: 15, overflow: 'hidden' },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headTitle: { fontSize: 16, fontFamily: FONTS.serif, color: '#fff', ...serifBold('#fff') },
  headSub: { fontSize: 10.5, fontFamily: FONTS.mono, color: 'rgba(255,255,255,0.9)' },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  progRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 },
  progLabel: { fontSize: 10.5, color: 'rgba(255,255,255,0.9)' },
  progPct: { fontSize: 11, fontFamily: FONTS.monoBold, color: '#fff' },
  progTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.25)',
    overflow: 'hidden',
  },
  progFill: { height: '100%', borderRadius: 999, backgroundColor: '#fff' },
  outline: { paddingVertical: 12, paddingHorizontal: 13, gap: 9 },
  unit: { backgroundColor: T.surface, borderWidth: 1, borderRadius: 12, overflow: 'hidden' },
  unitHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 12,
  },
  unitNum: {
    width: 24,
    height: 24,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unitNumText: { fontSize: 10.5, fontFamily: FONTS.monoBold, color: T.mutedSoft },
  // SC-022: note shown in place of "Study this unit" when the unit has no study decks.
  deckNote: {
    fontSize: 11.5,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    paddingVertical: 8,
    textAlign: 'center',
  },
  unitName: { flex: 1, fontSize: 13, fontFamily: FONTS.sansBold, color: T.ink },
  nowPill: {
    fontSize: 8,
    fontFamily: FONTS.monoBold,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 999,
    overflow: 'hidden',
  },
  unitPct: { fontSize: 11, fontFamily: FONTS.monoBold },
  unitBody: { paddingHorizontal: 12, paddingBottom: 12, paddingTop: 4, gap: 8 },
  topicList: {
    gap: 6,
    marginLeft: 11,
    marginTop: 4,
    marginBottom: 6,
    paddingLeft: 13,
    borderLeftWidth: 1,
    borderLeftColor: T.lineSoft,
  },
  topicRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  topicDot: { width: 6, height: 6, borderRadius: 3 },
  topicName: { flex: 1, fontSize: 12.5 },
  currentTag: { fontSize: 8, fontFamily: FONTS.monoBold },
  topicCards: { fontSize: 9.5, fontFamily: FONTS.mono, color: T.mutedSoft },
});
