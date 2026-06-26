// Live graded lesson — lobby / "wait" screen. A separate navigation screen so
// the host-start hand-off to the live questions is a real push transition (same
// as Dashboard → Join Code). The faculty reveal mode chosen here is passed to
// the live runner. Auto-advances when the host starts; "Begin" starts early.
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { Touchable } from '@core/components';

import { LobbyBadge, PageHeader, Pill, PrimaryButton, PulseDot, ScreenWash } from '../components';
import { LESSON } from '../data/liveTeaching';
import { Icon } from '../Icons';
import { FONTS, ORANGE, T, TEAL } from '../theme';
import type { LessonRevealMode, LiveInteractiveTeachingStackParamList } from '../types';

type Nav = NativeStackNavigationProp<LiveInteractiveTeachingStackParamList>;

export const LessonLobbyScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const L = LESSON;
  const tone = TEAL;
  const [reveal, setReveal] = useState<LessonRevealMode>(L.revealMode);
  const revealRef = useRef(reveal);
  revealRef.current = reveal;
  const started = useRef(false);

  // Back (header or Android hardware) exits the whole session to the Dashboard —
  // pops the module off the root stack (same pop as Join Code → Dashboard).
  const goHome = useCallback((): void => {
    (navigation.getParent() as { goBack: () => void } | undefined)?.goBack();
  }, [navigation]);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      goHome();
      return true;
    });
    return () => sub.remove();
  }, [goHome]);

  const begin = (): void => {
    if (started.current) return;
    started.current = true;
    navigation.navigate('LessonLive', { reveal: revealRef.current });
  };

  // host starts the class after a beat (single fire; "Begin" can start earlier).
  useEffect(() => {
    const t = setTimeout(begin, 1600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View style={styles.flex}>
      <ScreenWash soft={tone.soft} />
      <PageHeader title="Live class" subtitle={L.course} onBack={goHome} tone={tone} />
      <ScrollView contentContainerStyle={styles.lobbyScroll} showsVerticalScrollIndicator={false}>
        <LobbyBadge tone={tone} icon="bulb" />
        <Text style={styles.lobbyTitle}>{L.title}</Text>
        <Text style={styles.lobbyDesc}>
          A graded concept check from {L.faculty}. Answer fast — each question is timed and scored.
        </Text>
        <View style={styles.pillRow}>
          <Pill bg={tone.soft} color={tone.ink} icon={<Icon.list size={12} color={tone.solid} />}>
            {L.questions.length} questions
          </Pill>
          <Pill
            bg={ORANGE.soft}
            color={ORANGE.ink}
            icon={<Icon.target size={12} color={ORANGE.solid} />}
          >
            Graded
          </Pill>
          <Pill
            bg={T.surfaceAlt}
            color={T.muted}
            icon={<Icon.users size={12} color={T.mutedSoft} />}
          >
            {L.participants} joined
          </Pill>
        </View>

        {/* faculty reveal setting (demo-togglable) */}
        <View style={styles.revealCard}>
          <Text style={styles.revealHead}>Answers revealed</Text>
          <View style={{ flexDirection: 'row', gap: 7 }}>
            {[
              { k: 'immediate' as const, l: 'After each question' },
              { k: 'end' as const, l: 'At the end' },
            ].map((o) => {
              const on = reveal === o.k;
              return (
                <Touchable
                  key={o.k}
                  accessibilityLabel={o.l}
                  onPress={() => setReveal(o.k)}
                  style={[
                    styles.revealOpt,
                    {
                      borderColor: on ? tone.solid : T.line,
                      backgroundColor: on ? tone.soft : T.surface,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontFamily: FONTS.sansSemibold,
                      fontSize: 11.5,
                      color: on ? tone.ink : T.muted,
                    }}
                  >
                    {o.l}
                  </Text>
                </Touchable>
              );
            })}
          </View>
          <Text style={styles.revealHint}>Your faculty chooses this — try both for the demo.</Text>
        </View>

        <View style={styles.waitRow}>
          <PulseDot size={7} color={tone.solid} />
          <Text style={styles.waitText}>Waiting for {L.faculty} to start…</Text>
        </View>
        <PrimaryButton
          label="Begin"
          tone={tone}
          trailingIcon
          fullWidth={false}
          onPress={begin}
          height={42}
          style={{ marginTop: 14 }}
        />
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  lobbyScroll: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 24,
  },
  lobbyTitle: {
    fontFamily: FONTS.serif,
    fontSize: 26,
    color: T.ink,
    letterSpacing: -0.3,
    marginTop: 18,
    textAlign: 'center',
  },
  lobbyDesc: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: T.muted,
    marginTop: 6,
    lineHeight: 19.5,
    maxWidth: 290,
    textAlign: 'center',
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 16,
    justifyContent: 'center',
  },
  revealCard: {
    marginTop: 20,
    width: '100%',
    maxWidth: 300,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 13,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  revealHead: {
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    color: T.muted,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  revealOpt: {
    flex: 1,
    borderWidth: 1.5,
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  revealHint: { fontFamily: FONTS.sans, fontSize: 10, color: T.mutedSoft, marginTop: 7 },
  waitRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 22 },
  waitText: { fontFamily: FONTS.sans, fontSize: 12.5, color: T.muted },
});
