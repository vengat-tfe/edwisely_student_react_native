// Student side navigation drawer (1:1 with the prototype's NavDrawer, using the
// student's grouped nav structure). Absolute-fill JS overlay (the project's
// mandated pattern — NOT a root RN <Modal>), slides in from the left.
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { flavorConfig } from '@brand';
import { Touchable } from '@core/components';
import { useFeature } from '@core/hooks';

import { GradientFill } from './primitives';
import { Icon, type IconProps } from '../Icons';
import { C, FONTS, PRIMARY, ST, T } from '../theme';

// Brand name from the active brand config; ".ai" is a static suffix (Edwisely → Edwisely.ai).
const BRAND_NAME = flavorConfig.login.displayName;
const APP_NAME = `${BRAND_NAME}.ai`;
const BRAND_LETTER = BRAND_NAME.charAt(0).toUpperCase();

type IconCmp = (p: IconProps) => JSX.Element;
interface NavItem {
  label: string;
  icon: IconCmp;
  k: string; // a ROUTE key (navigates) or any other key (toast)
  m?: string; // toast message for non-routed items
}
interface NavGroup {
  cat: string;
  label: string;
  icon: IconCmp;
  items: NavItem[];
}

const soon = (label: string): string => `${label} — coming soon`;

// The student's grouped nav. Items whose `k` is a real module route navigate;
// the rest toast `m`.
const GROUPS: NavGroup[] = [
  {
    cat: 'learn',
    label: 'Learn',
    icon: Icon.book,
    items: [{ label: 'My courses', icon: Icon.book, k: 'course' }],
  },
  {
    cat: 'practice',
    label: 'Practice',
    icon: Icon.target,
    items: [
      { label: 'GoCode', icon: Icon.code, k: 'gocode' },
      { label: 'Challenges', icon: Icon.flame, k: 'challenges' },
      { label: 'Quizzes & tests', icon: Icon.docs, k: 'quizzes' },
    ],
  },
  {
    cat: 'engage',
    label: 'Engage',
    icon: Icon.play,
    items: [
      { label: 'Video assessment', icon: Icon.video, k: 'videoassessment' },
      { label: 'Discussions', icon: Icon.chat, k: 'discussions', m: soon('Discussions') },
      // All three open Live Interactive Teaching at JoinSession (code/QR entry) — see the ROUTE
      // note in HomeScreen; the entered code decides survey vs. class, not the menu item.
      { label: 'Discussions', icon: Icon.chat, k: 'discussions' },
      // Live interactive learning opens Live Interactive Teaching at JoinSession (code/QR entry) —
      // see the ROUTE note in HomeScreen. Live survey / Live class are not wired yet → coming soon.
      { label: 'Live interactive learning', icon: Icon.layers, k: 'live-interactive' },
      { label: 'Live survey', icon: Icon.barChart, k: 'live-survey', m: soon('Live survey') },
      { label: 'Live class', icon: Icon.video, k: 'live-class', m: soon('Live class') },
      { label: 'Projects', icon: Icon.grid, k: 'projects' },
      { label: 'Play & Learn', icon: Icon.play, k: 'play', m: soon('Play & Learn') },
      { label: 'Mentorship', icon: Icon.users, k: 'mentorship', m: soon('Mentorship') },
      { label: 'Feedbacks', icon: Icon.smile, k: 'feedbacks', m: soon('Feedbacks') },
    ],
  },
  {
    cat: 'progress',
    label: 'Progress',
    icon: Icon.trend,
    items: [
      { label: 'Attendance', icon: Icon.flag, k: 'attendance' },
      { label: 'Analytics', icon: Icon.trend, k: 'analytics', m: soon('Analytics') },
      { label: 'Personality', icon: Icon.smile, k: 'personality' },
      { label: 'My planner', icon: Icon.list, k: 'planner' },
    ],
  },
  {
    cat: 'insights',
    label: 'Insights',
    icon: Icon.bulb,
    items: [
      { label: 'Catch up tracks', icon: Icon.bulb, k: 'catchup' },
      { label: 'Remedial Outcomes & Logs', icon: Icon.target, k: 'outcomes' },
    ],
  },
];

const PANEL = 280;

// Header avatar with a broken-image fallback: shows the photo only when it's a real, loadable URL
// — a blank/whitespace URL, or one the backend returns broken, falls back to the name's initials
// (matches the profile screen's Avatar, so both are consistent).
const HeaderAvatar = ({
  photo,
  initials,
}: {
  photo?: string | null;
  initials: string;
}): JSX.Element => {
  const [errored, setErrored] = useState(false);
  const showPhoto = !!photo && photo.trim() !== '' && !errored;
  return showPhoto ? (
    <Image
      source={{ uri: photo! }}
      onError={() => setErrored(true)}
      style={styles.headerAvatarImg}
    />
  ) : (
    <Text style={styles.headerAvatarText}>{initials}</Text>
  );
};

export const NavDrawer = ({
  open,
  onClose,
  go,
  student,
  onLogout,
}: {
  open: boolean;
  onClose: () => void;
  go: (target: string, msg?: string) => void;
  student?: { name: string; avatar: string; program: string; meta: string; photo?: string | null };
  onLogout?: () => void;
}): JSX.Element | null => {
  const insets = useSafeAreaInsets();
  const attendanceOn = useFeature('attendance');
  const [mounted, setMounted] = useState(open);
  const [expanded, setExpanded] = useState<string | null>('learn');
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (open) setMounted(true);
    Animated.timing(anim, {
      toValue: open ? 1 : 0,
      duration: 240,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished && !open) setMounted(false);
    });
  }, [open, anim]);

  // ⚠️ PLATFORM: Android hardware back closes the drawer; no-op on iOS.
  useEffect(() => {
    if (!open || Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [open, onClose]);

  if (!mounted) return null;

  const pick = (k: string, m?: string): void => {
    onClose();
    go(k, m);
  };
  const translateX = anim.interpolate({ inputRange: [0, 1], outputRange: [-PANEL - 4, 0] });

  return (
    <View style={styles.overlay}>
      <Animated.View style={[styles.backdrop, { opacity: anim }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>
      <Animated.View style={[styles.panel, { transform: [{ translateX }] }]}>
        {/* header */}
        <View style={[styles.header, { paddingTop: insets.top + 18 }]}>
          <GradientFill colors={[C.orange.ink, C.orange.solid, C.teal.solid]} dir={135} />
          <View style={styles.headerTop}>
            <View style={styles.headerAvatar}>
              <HeaderAvatar photo={student?.photo} initials={student?.avatar ?? 'ST'} />
            </View>
            <Touchable accessibilityLabel="Close menu" onPress={onClose} style={styles.headerClose}>
              <Icon.x size={16} color="#fff" />
            </Touchable>
          </View>
          <Text style={styles.headerName}>{student?.name ?? 'Student'}</Text>
          <Text style={styles.headerProgram}>{student?.program ?? ''}</Text>
          <Text style={styles.headerMeta}>{student?.meta ?? ''}</Text>
        </View>

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingVertical: 7 }}
          showsVerticalScrollIndicator={false}
        >
          <Flat label="Home" icon={Icon.home} active onPress={onClose} />
          {GROUPS.map((g) => {
            const GI = g.icon;
            const isOpen = expanded === g.cat;
            return (
              <View key={g.cat}>
                <Touchable
                  accessibilityLabel={g.label}
                  onPress={() => setExpanded((e) => (e === g.cat ? null : g.cat))}
                  style={styles.groupRow}
                >
                  <GI size={19} color={T.muted} />
                  <Text style={styles.groupLabel}>{g.label}</Text>
                  <Icon.chevronDown
                    size={16}
                    color={T.mutedSoft}
                    style={{ transform: [{ rotate: isOpen ? '180deg' : '0deg' }] }}
                  />
                </Touchable>
                {isOpen ? (
                  <View style={styles.groupItems}>
                    {g.items
                      .filter((it) => attendanceOn || it.k !== 'attendance')
                      .map((it) => {
                        const II = it.icon;
                        return (
                          <Touchable
                            key={it.k + it.label}
                            accessibilityLabel={it.label}
                            onPress={() => pick(it.k, it.m)}
                            style={styles.subItem}
                          >
                            <II size={15} color={T.mutedSoft} />
                            <Text style={styles.subItemText}>{it.label}</Text>
                          </Touchable>
                        );
                      })}
                  </View>
                ) : null}
              </View>
            );
          })}

          <Text style={styles.secLbl}>Quick access</Text>
          <Flat label="My planner" icon={Icon.list} onPress={() => pick('planner')} />
          <Flat
            label="Notifications"
            icon={Icon.bell}
            onPress={() => pick('notifications', soon('Notifications'))}
          />

          <Text style={styles.secLbl}>Account</Text>
          <Flat label="Profile & documents" icon={Icon.user} onPress={() => pick('profile')} />
          {/* HIDDEN for now — re-enable when the "What's new" feature ships.
          <Flat
            label="What's new"
            icon={Icon.sparkles}
            onPress={() => pick('whatsnew', soon("What's new"))}
          /> */}
          <Flat label="Help center" icon={Icon.info} onPress={() => pick('help')} />
          <Flat
            label="Log out"
            icon={Icon.shield}
            danger
            onPress={() => {
              onClose();
              onLogout?.();
            }}
          />
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: insets.bottom + 11 }]}>
          <View style={styles.footerLogo}>
            <Text style={styles.footerLogoText}>{BRAND_LETTER}</Text>
          </View>
          <Text style={styles.footerText}>{APP_NAME} · v2.0</Text>
        </View>
      </Animated.View>
    </View>
  );
};

const Flat = ({
  label,
  icon,
  active,
  danger,
  onPress,
}: {
  label: string;
  icon: IconCmp;
  active?: boolean;
  danger?: boolean;
  onPress: () => void;
}): JSX.Element => {
  const II = icon;
  const color = danger ? ST.danger : active ? PRIMARY : T.ink;
  return (
    <Touchable
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.flat, active ? { backgroundColor: C.orange.soft } : null]}
    >
      {active ? <View style={styles.flatActiveBar} /> : null}
      <II size={19} color={danger ? ST.danger : active ? PRIMARY : T.muted} />
      <Text
        style={[
          styles.flatLabel,
          { color, fontFamily: active ? FONTS.sansBold : FONTS.sansMedium },
        ]}
      >
        {label}
      </Text>
    </Touchable>
  );
};

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFillObject, zIndex: 100 },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(20,18,26,0.5)' },
  panel: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: PANEL,
    maxWidth: '86%',
    backgroundColor: T.surface,
  },
  header: { paddingHorizontal: 18, paddingBottom: 16, overflow: 'hidden' },
  headerTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  headerAvatar: {
    width: 44,
    height: 44,
    borderRadius: 44,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerAvatarText: { fontSize: 16, fontFamily: FONTS.sansBold, color: C.orange.ink },
  headerAvatarImg: { width: 44, height: 44, borderRadius: 44 },
  headerClose: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerName: {
    fontSize: 16,
    fontFamily: FONTS.sansBold,
    color: '#fff',
    marginTop: 12,
    letterSpacing: -0.2,
  },
  headerProgram: { fontSize: 11.5, color: 'rgba(255,255,255,0.88)', marginTop: 2 },
  headerMeta: {
    fontSize: 10.5,
    fontFamily: FONTS.mono,
    color: 'rgba(255,255,255,0.72)',
    marginTop: 1,
  },
  flat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingVertical: 11,
    paddingHorizontal: 18,
    minHeight: 44,
  },
  flatActiveBar: {
    position: 'absolute',
    left: 0,
    top: 8,
    bottom: 8,
    width: 3,
    borderTopRightRadius: 3,
    borderBottomRightRadius: 3,
    backgroundColor: PRIMARY,
  },
  flatLabel: { fontSize: 14 },
  groupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingVertical: 11,
    paddingHorizontal: 18,
    minHeight: 44,
  },
  groupLabel: { flex: 1, fontSize: 14, fontFamily: FONTS.sansSemibold, color: T.ink },
  groupItems: {
    marginTop: 4,
    marginBottom: 8,
    marginLeft: 27,
    borderLeftWidth: 1.5,
    borderLeftColor: T.line,
  },
  subItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingLeft: 18,
    paddingRight: 16,
    minHeight: 44,
  },
  subItemText: { fontSize: 13, fontFamily: FONTS.sansMedium, color: T.muted },
  secLbl: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    paddingHorizontal: 18,
    marginTop: 15,
    marginBottom: 5,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 18,
    paddingTop: 11,
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
  },
  footerLogo: {
    width: 18,
    height: 18,
    borderRadius: 6,
    backgroundColor: C.orange.solid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerLogoText: { fontFamily: FONTS.serif, fontSize: 11, color: '#fff' },
  footerText: { fontSize: 9.5, fontFamily: FONTS.mono, color: T.mutedSoft },
});
