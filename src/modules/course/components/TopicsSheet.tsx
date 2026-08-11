// Full topic-mastery list — the "View all N topics" expansion from the Analytics tab's
// Topic analysis card (matches web's topic-list popup). The card itself only shows a short
// preview (top 6); this is every topic in the subject.
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { FONTS, serifBold, T, type Tone } from '../theme';
import type { AnTopic } from '../types';
import { Bar, GradientBg } from './atoms';

export const TopicsSheet = ({
  subjectName,
  topics,
  studied,
  notStarted,
  tone,
  insets,
  topicColor,
  onClose,
}: {
  /** Course name (sheet title, "{name} topics" — matches web). */
  subjectName: string;
  topics: AnTopic[];
  studied: number;
  notStarted: number;
  tone: Tone;
  insets: EdgeInsets;
  topicColor: (state: string, mastery: number) => string;
  onClose: () => void;
}): JSX.Element => {
  const [w, setW] = useState(0);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.head} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
            <GradientBg width={w} height={72} tone={tone} hexSize={0} id="topics-grad" />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.headTitle} numberOfLines={1}>
                {subjectName} topics
              </Text>
              <Text style={styles.headSub}>
                {studied} studied · {notStarted} not started
              </Text>
            </View>
            <Touchable accessibilityLabel="Close" onPress={onClose} style={styles.closeBtn}>
              <Icon.x size={15} color="#fff" />
            </Touchable>
          </View>
          <ScrollView
            style={styles.flex1}
            contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 16, gap: 14 }}
            showsVerticalScrollIndicator={false}
          >
            {topics.map((t) => {
              const m = Math.round(t.mastery ?? 0);
              const col = topicColor(t.state, m);
              return (
                <View key={t.code}>
                  <View style={styles.row}>
                    <Text style={styles.name} numberOfLines={1}>
                      {t.name}
                    </Text>
                    <Text style={[styles.pct, { color: col }]}>{m}%</Text>
                  </View>
                  <Bar value={m} color={col} height={6} track={T.surfaceAlt} />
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
  backdrop: { flex: 1, backgroundColor: 'rgba(18,16,14,0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: T.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '86%',
    overflow: 'hidden',
  },
  flex1: { flexGrow: 0, flexShrink: 1 },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    padding: 16,
    overflow: 'hidden',
  },
  headTitle: { fontSize: 15.5, fontFamily: FONTS.serif, color: '#fff', ...serifBold('#fff') },
  headSub: { fontSize: 10.5, fontFamily: FONTS.mono, color: 'rgba(255,255,255,0.9)', marginTop: 2 },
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
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  name: { flex: 1, fontSize: 13, fontFamily: FONTS.sansSemibold, color: T.ink },
  pct: { fontSize: 12, fontFamily: FONTS.monoBold },
});
