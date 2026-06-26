// Live survey — lobby / "wait" screen. A separate navigation screen so the
// host-start hand-off to the live questions is a real push transition (same as
// Dashboard → Join Code). Auto-advances when the host starts.
import { useCallback, useEffect, useRef } from 'react';
import { BackHandler, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { LobbyBadge, PageHeader, Pill, PulseDot, ScreenWash } from '../components';
import { SURVEY } from '../data/liveTeaching';
import { Icon } from '../Icons';
import { FONTS, ORANGE, T, TEAL } from '../theme';
import type { LiveInteractiveTeachingStackParamList } from '../types';

type Nav = NativeStackNavigationProp<LiveInteractiveTeachingStackParamList>;

export const SurveyLobbyScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const sv = SURVEY;
  const tone = ORANGE;
  const started = useRef(false);
  const lastName = sv.faculty.split(' ').slice(-1)[0];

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

  // host starts the survey → push the live questions (single fire).
  useEffect(() => {
    const t = setTimeout(() => {
      if (started.current) return;
      started.current = true;
      navigation.navigate('SurveyLive');
    }, 1600);
    return () => clearTimeout(t);
  }, [navigation]);

  return (
    <View style={styles.flex}>
      <ScreenWash soft={tone.soft} />
      <PageHeader title="Live survey" subtitle={sv.course} onBack={goHome} tone={tone} />
      <View style={styles.centerBody}>
        <LobbyBadge tone={tone} icon="check" />
        <Text style={styles.lobbyTitle}>You&apos;re in!</Text>
        <Text style={styles.lobbyDesc}>
          {sv.title} · started by {sv.faculty}. It&apos;ll begin the moment {lastName} starts.
        </Text>
        <View style={styles.pillRow}>
          <Pill bg={tone.soft} color={tone.ink} icon={<Icon.list size={12} color={tone.solid} />}>
            {sv.questions.length} questions
          </Pill>
          {sv.anonymous ? (
            <Pill
              bg={TEAL.soft}
              color={TEAL.ink}
              icon={<Icon.shield size={12} color={TEAL.solid} />}
            >
              Anonymous
            </Pill>
          ) : null}
          <Pill
            bg={T.surfaceAlt}
            color={T.muted}
            icon={<Icon.users size={12} color={T.mutedSoft} />}
          >
            {sv.joined} joined
          </Pill>
        </View>
        <View style={styles.waitRow}>
          <PulseDot size={7} color={tone.solid} />
          <Text style={styles.waitText}>Waiting for {sv.faculty} to start…</Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  centerBody: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingBottom: 40,
  },
  lobbyTitle: {
    fontFamily: FONTS.serif,
    fontSize: 26,
    color: T.ink,
    letterSpacing: -0.3,
    marginTop: 20,
  },
  lobbyDesc: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: T.muted,
    marginTop: 6,
    lineHeight: 19.5,
    maxWidth: 280,
    textAlign: 'center',
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 16,
    justifyContent: 'center',
  },
  waitRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 26 },
  waitText: { fontFamily: FONTS.sans, fontSize: 12.5, color: T.muted },
});
