// Dashboard = the prototype Launcher hero (greeting + streak/level) with a Logout
// action. The feature list is intentionally dropped until student modules exist.
// Greeting name comes from the session; program/streak/level are placeholders
// (no API yet). Logout clears the session → RootNavigator returns to Login.
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';

import { env } from '@core/config/env';
import { Loader, Screen, Touchable } from '@core/components';
import { useDoubleBackExit } from '@core/hooks';
import { showConfirm } from '@core/utils';
import { selectAuthProfile, useLogout } from '@modules/auth';
import { useProjectsNeedCount } from '@modules/projects';
import { useAppSelector } from '@store/hooks';

import { Icon } from '../Icons';
import { FONTS, HERO_GRADIENT, T, TONE, TONE2 } from '../theme';

// Placeholder student meta until a real profile API is wired.
const PLACEHOLDER = {
  program: 'B.Tech · Computer Science',
  meta: 'Semester 5 · Section A',
  streak: 12,
  level: 14,
};

const hexPoints = (bx: number, by: number, w: number, h: number): string =>
  [
    [bx + 0.25 * w, by + 0.04 * h],
    [bx + 0.75 * w, by + 0.04 * h],
    [bx + 1.0 * w, by + 0.5 * h],
    [bx + 0.75 * w, by + 0.96 * h],
    [bx + 0.25 * w, by + 0.96 * h],
    [bx, by + 0.5 * h],
  ]
    .map(([x, y]) => `${x},${y}`)
    .join(' ');

// Measured-pixel gradient (percentage sizes don't resolve on Android) + the two
// decorative hexagons from the prototype Launcher.
const HeroBg = ({ width, height }: { width: number; height: number }): JSX.Element | null => {
  if (width <= 0 || height <= 0) return null;
  return (
    <Svg style={StyleSheet.absoluteFill} width={width} height={height}>
      <Defs>
        <LinearGradient
          id="dash-hero"
          x1="0"
          y1="0"
          x2={width}
          y2={height}
          gradientUnits="userSpaceOnUse"
        >
          <Stop offset="0" stopColor={HERO_GRADIENT[0]} />
          <Stop offset="0.5" stopColor={HERO_GRADIENT[1]} />
          <Stop offset="1" stopColor={HERO_GRADIENT[2]} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width={width} height={height} fill="url(#dash-hero)" />
      <Polygon points={hexPoints(width - 126, -30, 150, 150)} fill="rgba(255,255,255,0.09)" />
      <Polygon points={hexPoints(-30, height - 90, 110, 110)} fill="rgba(255,255,255,0.07)" />
    </Svg>
  );
};

// Diagonal from→to gradient fill (measured pixels — % gradients don't resolve on
// Android). Fills its parent; the parent must set overflow:'hidden' + borderRadius.
const TileFill = ({
  width,
  height,
  from,
  to,
  id,
}: {
  width: number;
  height: number;
  from: string;
  to: string;
  id: string;
}): JSX.Element | null => {
  if (width <= 0 || height <= 0) return null;
  return (
    <Svg style={StyleSheet.absoluteFill} width={width} height={height}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2={width} y2={height} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={from} />
          <Stop offset="1" stopColor={to} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width={width} height={height} fill={`url(#${id})`} />
    </Svg>
  );
};

export const DashboardScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const profile = useAppSelector(selectAuthProfile);
  const logout = useLogout();
  const [heroSize, setHeroSize] = useState({ w: 0, h: 0 });
  const [cardSize, setCardSize] = useState({ w: 0, h: 0 });
  // Projects needing action (open step or group project) — drives the tile badge.
  const need = useProjectsNeedCount();

  // Android: "press back again to exit" on the home screen (no-op on iOS).
  useDoubleBackExit();

  const openModule = (name: string): void => {
    // Sibling root route — reach it through the parent navigator.
    (navigation.getParent() as { navigate: (n: string) => void } | undefined)?.navigate(name);
  };

  const appName = env.flavor.login.displayName.toUpperCase();
  const logoLetter = env.flavor.login.displayName.charAt(0).toUpperCase();

  if (!profile) {
    return (
      <Screen scroll={false}>
        <Loader />
      </Screen>
    );
  }

  const first = profile.name?.trim().split(' ')[0] || 'there';

  return (
    <View style={styles.root}>
      <View
        style={[styles.hero, { paddingTop: insets.top + 18 }]}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          setHeroSize((p) => (p.w === width && p.h === height ? p : { w: width, h: height }));
        }}
      >
        <HeroBg width={heroSize.w} height={heroSize.h} />
        <View style={styles.topRow}>
          <View style={styles.logoBox}>
            <Text style={styles.logoLetter}>{logoLetter}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.appName}>{appName}</Text>
            <Text style={styles.poweredBy}>Powered by Edwisely</Text>
          </View>
          <Touchable
            accessibilityLabel="Log out"
            onPress={() =>
              showConfirm({
                title: 'Log out',
                message: 'Do you want to logout?',
                confirmText: 'Logout',
                cancelText: 'Close',
                destructive: true,
                onConfirm: () => void logout(),
              })
            }
            style={styles.logoutBtn}
          >
            <Icon.logOut size={16} color="#fff" />
            <Text style={styles.logoutText}>Log out</Text>
          </Touchable>
        </View>

        <Text style={styles.greeting}>Hello, {first}.</Text>
        <Text style={styles.meta}>
          {PLACEHOLDER.program} · {PLACEHOLDER.meta}
        </Text>
        <View style={styles.pills}>
          <View style={styles.pill}>
            <Icon.flame size={13} color="#fff" />
            <Text style={styles.pillText}>{PLACEHOLDER.streak}-day streak</Text>
          </View>
          <View style={styles.pill}>
            <Icon.zap size={13} color="#fff" />
            <Text style={styles.pillText}>Level {PLACEHOLDER.level}</Text>
          </View>
        </View>
      </View>

      <ScrollView
        style={styles.body}
        contentContainerStyle={[styles.bodyContent, { paddingBottom: insets.bottom + 24 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Join Code — small quick-action pill (1:1 with the prototype's "Join code" chip). */}
        <Touchable
          accessibilityLabel="Join Code"
          onPress={() => openModule('live-interactive-teaching')}
          style={styles.joinPill}
          pressedStyle={{ backgroundColor: T.surfaceAlt }}
        >
          <View style={styles.joinPillIcon}>
            <Icon.chat size={14} color={TONE.solid} />
          </View>
          <Text style={styles.joinPillLabel}>Join Code</Text>
        </Touchable>

        {/* Assessments — primary entry card (same layout as Projects, kept at top). */}
        <Touchable
          accessibilityLabel="Assessments"
          onPress={() => openModule('assessments')}
          style={styles.projectsCard}
          pressedStyle={{ opacity: 0.92 }}
        >
          <View style={styles.projectsIcon}>
            <Icon.target size={22} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.projectsTitle}>Assessments</Text>
            <Text style={styles.projectsDesc}>Objective &amp; adaptive tests to take</Text>
          </View>
          <Icon.arrowRight size={18} color="#9A6AA8" />
        </Touchable>

        {/* Projects — primary entry card (1:1 with the prototype's Projects card). */}
        <Touchable
          accessibilityLabel="Projects"
          onPress={() => openModule('projects')}
          style={styles.projectsCard}
          pressedStyle={{ opacity: 0.92 }}
        >
          <View
            style={StyleSheet.absoluteFill}
            onLayout={(e) => {
              const { width, height } = e.nativeEvent.layout;
              setCardSize((s) => (s.w === width && s.h === height ? s : { w: width, h: height }));
            }}
          >
            <TileFill
              width={cardSize.w}
              height={cardSize.h}
              from="#F1E8F4"
              to="#FFFFFF"
              id="proj-tile-card"
            />
          </View>
          <View style={styles.projectsRow}>
            <View style={styles.projectsIcon}>
              <TileFill width={46} height={46} from="#9A6AA8" to="#6B3E78" id="proj-tile-icon" />
              <Icon.layers size={22} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.projectsTitle}>Projects</Text>
              <Text style={styles.projectsDesc}>Multi-step projects from your faculty</Text>
            </View>
            <Icon.arrowRight size={18} color="#9A6AA8" />
          </View>
          {need > 0 ? (
            <View style={styles.needBadge}>
              <View style={styles.needDot} />
              <Text style={styles.needText}>
                {need} project{need !== 1 ? 's' : ''} need you
              </Text>
            </View>
          ) : null}
        </Touchable>

        <Text style={styles.toolsLabel}>TOOLS</Text>
        <View style={{ gap: 11 }}>
          <Touchable
            accessibilityLabel="Assignment & Results"
            onPress={() => openModule('assignment')}
            style={styles.tile}
            pressedStyle={{ backgroundColor: T.surfaceAlt }}
          >
            <View style={[styles.tileIcon, { backgroundColor: TONE2.solid }]}>
              <Icon.docs size={20} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.tileTitle}>Assignment &amp; Results</Text>
              <Text style={styles.tileDesc}>Take-home answers &amp; graded feedback</Text>
            </View>
            <Icon.chevronRight size={18} color={T.mutedSoft} />
          </Touchable>
          <Touchable
            accessibilityLabel="Courses"
            onPress={() => openModule('course')}
            style={styles.tile}
            pressedStyle={{ backgroundColor: T.surfaceAlt }}
          >
            <View style={[styles.tileIcon, { backgroundColor: TONE.solid }]}>
              <Icon.book size={20} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.tileTitle}>Courses</Text>
              <Text style={styles.tileDesc}>Your subjects, study decks &amp; analytics</Text>
            </View>
            <Icon.chevronRight size={18} color={T.mutedSoft} />
          </Touchable>
          <Touchable
            accessibilityLabel="Case studies"
            onPress={() => openModule('casestudy')}
            style={styles.tile}
            pressedStyle={{ backgroundColor: T.surfaceAlt }}
          >
            <View style={[styles.tileIcon, { backgroundColor: TONE2.solid }]}>
              <Icon.users size={20} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.tileTitle}>Case studies</Text>
              <Text style={styles.tileDesc}>Role-based case labs with AI</Text>
            </View>
            <Icon.chevronRight size={18} color={T.mutedSoft} />
          </Touchable>
          <Touchable
            accessibilityLabel="Subjective tests"
            onPress={() => openModule('subjective')}
            style={styles.tile}
            pressedStyle={{ backgroundColor: T.surfaceAlt }}
          >
            <View style={[styles.tileIcon, { backgroundColor: TONE.solid }]}>
              <Icon.docs size={20} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.tileTitle}>Subjective tests</Text>
              <Text style={styles.tileDesc}>Descriptive answers, monitored</Text>
            </View>
            <Icon.chevronRight size={18} color={T.mutedSoft} />
          </Touchable>
          <Touchable
            accessibilityLabel="Challenges"
            onPress={() => openModule('challenges')}
            style={styles.tile}
            pressedStyle={{ backgroundColor: T.surfaceAlt }}
          >
            <View style={[styles.tileIcon, { backgroundColor: TONE.solid }]}>
              <Icon.flame size={20} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.tileTitle}>Challenges</Text>
              <Text style={styles.tileDesc}>Daily &amp; weekly · streaks</Text>
            </View>
            <Icon.chevronRight size={18} color={T.mutedSoft} />
          </Touchable>
          <Touchable
            accessibilityLabel="Profile"
            onPress={() => openModule('profile')}
            style={styles.tile}
            pressedStyle={{ backgroundColor: T.surfaceAlt }}
          >
            <View style={[styles.tileIcon, { backgroundColor: TONE2.solid }]}>
              <Icon.user size={20} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.tileTitle}>Profile</Text>
              <Text style={styles.tileDesc}>Your details, documents &amp; résumé</Text>
            </View>
            <Icon.chevronRight size={18} color={T.mutedSoft} />
          </Touchable>
          <Touchable
            accessibilityLabel="Personality"
            onPress={() => openModule('personality')}
            style={styles.tile}
            pressedStyle={{ backgroundColor: T.surfaceAlt }}
          >
            <View style={[styles.tileIcon, { backgroundColor: TONE2.solid }]}>
              <Icon.sparkles size={20} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.tileTitle}>Personality</Text>
              <Text style={styles.tileDesc}>Big Five assessment &amp; report</Text>
            </View>
            <Icon.chevronRight size={18} color={T.mutedSoft} />
          </Touchable>
          <Touchable
            accessibilityLabel="Attendance"
            onPress={() => openModule('attendance')}
            style={styles.tile}
            pressedStyle={{ backgroundColor: T.surfaceAlt }}
          >
            <View style={[styles.tileIcon, { backgroundColor: TONE.solid }]}>
              <Icon.trend size={20} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.tileTitle}>Attendance</Text>
              <Text style={styles.tileDesc}>By course, mode &amp; class log</Text>
            </View>
            <Icon.chevronRight size={18} color={T.mutedSoft} />
          </Touchable>
          <Touchable
            accessibilityLabel="GoCode"
            onPress={() => openModule('gocode')}
            style={styles.tile}
            pressedStyle={{ backgroundColor: T.surfaceAlt }}
          >
            <View style={[styles.tileIcon, { backgroundColor: TONE2.solid }]}>
              <Icon.code size={20} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.tileTitle}>GoCode</Text>
              <Text style={styles.tileDesc}>Practice coding · run &amp; submit</Text>
            </View>
            <Icon.chevronRight size={18} color={T.mutedSoft} />
          </Touchable>
          <Touchable
            accessibilityLabel="My planner"
            onPress={() => openModule('planner')}
            style={styles.tile}
            pressedStyle={{ backgroundColor: T.surfaceAlt }}
          >
            <View style={[styles.tileIcon, { backgroundColor: TONE.solid }]}>
              <Icon.list size={20} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.tileTitle}>My planner</Text>
              <Text style={styles.tileDesc}>Weekly goals, deadlines &amp; tasks</Text>
            </View>
            <Icon.chevronRight size={18} color={T.mutedSoft} />
          </Touchable>
          <Touchable
            accessibilityLabel="Weekly timetable"
            onPress={() => openModule('timetable')}
            style={styles.tile}
            pressedStyle={{ backgroundColor: T.surfaceAlt }}
          >
            <View style={[styles.tileIcon, { backgroundColor: TONE2.solid }]}>
              <Icon.calendar size={20} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.tileTitle}>Weekly timetable</Text>
              <Text style={styles.tileDesc}>Your classes across the week</Text>
            </View>
            <Icon.chevronRight size={18} color={T.mutedSoft} />
          </Touchable>
          <Touchable
            accessibilityLabel="Around you"
            onPress={() => openModule('around')}
            style={styles.tile}
            pressedStyle={{ backgroundColor: T.surfaceAlt }}
          >
            <View style={[styles.tileIcon, { backgroundColor: TONE2.solid }]}>
              <Icon.users size={20} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.tileTitle}>Around you</Text>
              <Text style={styles.tileDesc}>What your classmates are up to</Text>
            </View>
            <Icon.chevronRight size={18} color={T.mutedSoft} />
          </Touchable>
          <Touchable
            accessibilityLabel="Activity wall"
            onPress={() => openModule('activitywall')}
            style={styles.tile}
            pressedStyle={{ backgroundColor: T.surfaceAlt }}
          >
            <View style={[styles.tileIcon, { backgroundColor: TONE2.solid }]}>
              <Icon.bell size={20} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.tileTitle}>Activity wall</Text>
              <Text style={styles.tileDesc}>From your faculty</Text>
            </View>
            <Icon.chevronRight size={18} color={T.mutedSoft} />
          </Touchable>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  hero: { paddingHorizontal: 20, paddingBottom: 30, overflow: 'hidden' },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 18 },
  logoBox: {
    width: 40,
    height: 40,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoLetter: { fontFamily: FONTS.serif, fontSize: 20, color: '#fff' },
  appName: { fontFamily: FONTS.sansSemibold, fontSize: 17, color: '#fff', letterSpacing: -0.3 },
  poweredBy: { fontFamily: FONTS.mono, fontSize: 10, color: 'rgba(255,255,255,0.72)' },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 11,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  logoutText: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: '#fff' },
  greeting: { fontFamily: FONTS.serif, fontSize: 27, color: '#fff', lineHeight: 30 },
  meta: { fontFamily: FONTS.sans, fontSize: 12.5, color: 'rgba(255,255,255,0.85)', marginTop: 5 },
  pills: { flexDirection: 'row', gap: 8, marginTop: 16 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  pillText: { fontFamily: FONTS.monoBold, fontSize: 11.5, color: '#fff' },
  body: { flex: 1 },
  bodyContent: { paddingHorizontal: 16, paddingTop: 18 },
  projectsCard: {
    backgroundColor: '#F1E8F4', // first-frame fallback; TileFill paints the gradient
    borderWidth: 1,
    borderColor: 'rgba(154,106,168,0.27)',
    borderRadius: 18,
    padding: 18,
    marginBottom: 20,
    overflow: 'hidden',
  },
  projectsRow: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  needBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 7,
    marginTop: 13,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(154,106,168,0.2)',
  },
  needDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#C2810C' },
  needText: { fontFamily: FONTS.sansBold, fontSize: 12, color: '#6B3E78' },
  projectsIcon: {
    width: 46,
    height: 46,
    borderRadius: 13,
    backgroundColor: '#9A6AA8', // first-frame fallback; TileFill paints the gradient
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  projectsTitle: { fontFamily: FONTS.sansBold, fontSize: 17, color: T.ink, letterSpacing: -0.2 },
  projectsDesc: { fontFamily: FONTS.sans, fontSize: 12.5, color: T.muted, marginTop: 2 },
  toolsLabel: {
    fontFamily: FONTS.monoBold,
    fontSize: 10.5,
    color: T.mutedSoft,
    letterSpacing: 0.5,
    marginBottom: 12,
  },
  tile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 16,
    padding: 14,
  },
  tileIcon: {
    width: 46,
    height: 46,
    borderRadius: 13,
    backgroundColor: TONE2.solid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileTitle: { fontFamily: FONTS.serif, fontSize: 16, color: T.ink },
  tileDesc: { fontFamily: FONTS.sans, fontSize: 12, color: T.muted, marginTop: 2 },
  // Join Code — small pill matching the prototype's "Join code" quick-action chip.
  joinPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    alignSelf: 'flex-start',
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 999,
    paddingTop: 8,
    paddingBottom: 8,
    paddingLeft: 9,
    paddingRight: 13,
    marginBottom: 18,
  },
  joinPillIcon: {
    width: 24,
    height: 24,
    borderRadius: 7,
    backgroundColor: '#EFE6F2', // prototype C.orange.soft
    alignItems: 'center',
    justifyContent: 'center',
  },
  joinPillLabel: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: T.ink },
});
