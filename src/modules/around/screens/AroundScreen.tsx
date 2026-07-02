// Around You — 1:1 with the prototype's AroundScreen + PeerProfile. Classmate
// search (with a live dropdown), a "Last 3 days" stories row, and an activity
// feed with an emoji-reaction popover. Tapping any peer opens their profile
// (rendered inline via local state, exactly like the prototype). Fake data, no API.
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Touchable } from '@core/components';

import { Avatar, PageHeader } from '../components';
import { CLUBS, PEER_PROGRAM, PEERS, REACTIONS, SHARED_COURSES } from '../data/around';
import { Icon } from '../Icons';
import type { Peer } from '../types';
import { FONTS, inkOn, ORANGE, PRIMARY, T, TEAL, toneOf } from '../theme';

// 135° gradient fill (top-left → bottom-right) painted with react-native-svg —
// RN has no CSS gradient. Measures its own box (percentage SVG sizes render
// unreliably) and paints a pixel-exact gradient rect into it.
function GradientFill({ from, to }: { from: string; to: string }): JSX.Element {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const gid = `gf-${from.replace('#', '')}-${to.replace('#', '')}`;
  return (
    <View
      style={StyleSheet.absoluteFill}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setBox((prev) => (prev.w === width && prev.h === height ? prev : { w: width, h: height }));
      }}
    >
      {box.w > 0 && box.h > 0 ? (
        <Svg width={box.w} height={box.h}>
          <Defs>
            <LinearGradient
              id={gid}
              x1="0"
              y1="0"
              x2={box.w}
              y2={box.h}
              gradientUnits="userSpaceOnUse"
            >
              <Stop offset="0" stopColor={from} />
              <Stop offset="1" stopColor={to} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width={box.w} height={box.h} fill={`url(#${gid})`} />
        </Svg>
      ) : null}
    </View>
  );
}

export function AroundScreen(): JSX.Element {
  const navigation = useNavigation();
  const [reactions, setReactions] = useState<Record<string, string | undefined>>({});
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const [profile, setProfile] = useState<Peer | null>(null);
  const [query, setQuery] = useState('');
  const insets = useSafeAreaInsets();

  const pick = (id: string, e: string): void =>
    setReactions((r) => ({ ...r, [id]: r[id] === e ? undefined : e }));

  const stories = PEERS.filter((p) => p.hrs <= 72);
  const ql = query.trim().toLowerCase();
  const matches = ql ? PEERS.filter((p) => p.who.toLowerCase().includes(ql)) : [];

  if (profile) return <PeerProfileView p={profile} onBack={() => setProfile(null)} />;

  return (
    <View style={styles.root}>
      <PageHeader
        title="Around you"
        subtitle="What your classmates are up to — tap to visit, tap to cheer"
        onBack={() => navigation.goBack()}
        topInset={insets.top}
      />
      <KeyboardAwareScrollView
        bottomOffset={24}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollBody}
      >
        {/* Search */}
        <View style={styles.searchWrap}>
          <View style={[styles.searchBar, query ? styles.searchBarActive : null]}>
            <Icon.search size={16} color={T.muted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search for a classmate…"
              placeholderTextColor={T.mutedSoft}
              style={styles.searchInput}
            />
            {query ? (
              <Touchable onPress={() => setQuery('')}>
                <Icon.x size={15} color={T.mutedSoft} />
              </Touchable>
            ) : null}
          </View>
          {ql ? (
            <View style={styles.dropdown}>
              {matches.length === 0 ? (
                <Text style={styles.noMatch}>No classmate matches &quot;{query}&quot;.</Text>
              ) : null}
              {matches.map((p) => {
                const tone = toneOf(p.tone);
                return (
                  <Touchable
                    key={p.id}
                    onPress={() => {
                      setProfile(p);
                      setQuery('');
                    }}
                    style={styles.matchRow}
                  >
                    <Avatar initials={p.av} size={34} from={tone.solid} to={tone.ink} />
                    <View style={styles.flex1}>
                      <Text style={styles.matchName}>{p.who}</Text>
                      <Text style={styles.matchMeta}>
                        L{p.level} · {p.streak}d streak
                      </Text>
                    </View>
                    <Icon.chevronRight size={15} color={T.muted} />
                  </Touchable>
                );
              })}
            </View>
          ) : null}
        </View>

        {/* Last 3 days — stories */}
        <View style={styles.stories}>
          <Text style={styles.storiesLabel}>Last 3 days</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.storiesRow}
          >
            {stories.map((p) => {
              const Ic = Icon[p.icon];
              const tone = toneOf(p.tone);
              return (
                <Touchable key={p.id} onPress={() => setProfile(p)} style={styles.story}>
                  <View style={styles.storyRing}>
                    <View style={styles.storyGradClip}>
                      <GradientFill from={tone.solid} to={tone.ink} />
                    </View>
                    <View style={styles.storyInner}>
                      <Text style={[styles.storyInitials, { color: tone.ink }]}>{p.av}</Text>
                    </View>
                    <View style={[styles.storyBadge, { backgroundColor: tone.solid }]}>
                      <Ic size={10} color={inkOn(tone.solid)} />
                    </View>
                  </View>
                  <Text style={styles.storyName} numberOfLines={1}>
                    {p.who.split(' ')[0]}
                  </Text>
                </Touchable>
              );
            })}
          </ScrollView>
        </View>

        {/* Activity feed */}
        <View style={styles.feed}>
          {/* tap-anywhere-outside backdrop that dismisses the reaction popover */}
          {pickerFor ? (
            <Pressable style={styles.backdrop} onPress={() => setPickerFor(null)} />
          ) : null}
          {PEERS.map((p, idx) => {
            const Ic = Icon[p.icon];
            const tone = toneOf(p.tone);
            const chosen = reactions[p.id];
            const count = p.claps + (chosen ? 1 : 0);
            const open = pickerFor === p.id;
            return (
              <Pressable
                key={p.id}
                // tapping anywhere on the row that isn't an interactive child
                // (avatar / name / React button / emoji) dismisses the popover —
                // the row sits above the screen backdrop so it must catch its own
                // taps. Nested Touchables win the responder, so they still work.
                onPress={() => setPickerFor(null)}
                style={[
                  styles.feedRow,
                  idx < PEERS.length - 1 ? styles.feedRowBorder : null,
                  open ? styles.feedRowRaised : null,
                ]}
              >
                <Touchable
                  onPress={() => (pickerFor ? setPickerFor(null) : setProfile(p))}
                  style={styles.feedAvatar}
                >
                  <Avatar initials={p.av} size={44} from={tone.solid} to={tone.ink} />
                  <View style={styles.feedBadge}>
                    <Ic size={11} color={tone.solid} />
                  </View>
                </Touchable>
                <View style={styles.flex1}>
                  <Text style={styles.feedText}>
                    <Text
                      style={styles.feedWho}
                      onPress={() => (pickerFor ? setPickerFor(null) : setProfile(p))}
                    >
                      {p.who}
                    </Text>{' '}
                    {p.what} <Text style={[styles.feedHi, { color: tone.ink }]}>{p.highlight}</Text>
                    {p.tail ? ' ' + p.tail : ''}
                  </Text>
                  <Text style={styles.feedDetail}>{p.detail}</Text>
                  <Text style={styles.feedMeta}>
                    {p.when} · {count} reactions
                  </Text>
                </View>
                <View style={styles.reactWrap}>
                  {open ? (
                    // swallow taps on the popover's own padding so they don't
                    // bubble to the row's dismiss handler (keeps it open)
                    <Pressable style={styles.picker} onPress={() => setPickerFor(p.id)}>
                      {REACTIONS.map((e) => (
                        <Touchable
                          key={e}
                          onPress={() => {
                            pick(p.id, e);
                            setPickerFor(null);
                          }}
                          style={styles.pickerBtn}
                        >
                          <Text style={styles.emoji22}>{e}</Text>
                        </Touchable>
                      ))}
                    </Pressable>
                  ) : null}
                  <Touchable
                    onPress={() => (chosen ? pick(p.id, chosen) : setPickerFor(open ? null : p.id))}
                    style={[styles.reactBtn, chosen ? styles.reactBtnOn : null]}
                  >
                    <Text style={styles.emoji16}>{chosen || '😊'}</Text>
                    {chosen ? null : <Text style={styles.reactLabel}>React</Text>}
                  </Touchable>
                </View>
              </Pressable>
            );
          })}
        </View>
      </KeyboardAwareScrollView>
    </View>
  );
}

// ── Peer profile (inline sub-view) ──────────────────────────────────────────
function PeerProfileView({ p, onBack }: { p: Peer; onBack: () => void }): JSX.Element {
  const insets = useSafeAreaInsets();
  const tone = toneOf(p.tone);
  const theirs = PEERS.filter((x) => x.who === p.who);
  const [cheered, setCheered] = useState(false);
  const totalCheers = theirs.reduce((s, x) => s + x.claps, 0) + (cheered ? 1 : 0);
  const peerBadges = [
    { label: `Level ${p.level}`, icon: Icon.zap, tone: ORANGE },
    { label: `${p.streak}-day streak`, icon: Icon.flame, tone: ORANGE },
    { label: 'Top 10 in section', icon: Icon.trophy, tone: TEAL },
    { label: 'Quiz Duel regular', icon: Icon.users, tone: TEAL },
  ];
  const stats = [
    { v: `L${p.level}`, l: 'level' },
    { v: String(p.streak), l: 'day streak' },
    { v: String(totalCheers), l: 'cheers' },
  ];

  return (
    <View style={styles.root}>
      <View style={[pp.header, { paddingTop: insets.top + 12 }]}>
        <Touchable onPress={onBack} style={pp.backBtn}>
          <Icon.chevronLeft size={16} color={T.muted} />
        </Touchable>
        <Text style={pp.headerLabel}>Around you</Text>
      </View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={pp.scrollBody}>
        {/* Gradient hero */}
        <View style={pp.hero}>
          <GradientFill from={tone.solid} to={tone.ink} />
          <View style={pp.heroTop}>
            <View style={pp.heroAv}>
              <Text style={pp.heroAvText}>{p.av}</Text>
            </View>
            <View style={styles.flex1}>
              <Text style={pp.heroName}>{p.who}</Text>
              <Text style={pp.heroProg}>{PEER_PROGRAM} · Section A</Text>
            </View>
          </View>
          <View style={pp.heroStats}>
            {stats.map((s) => (
              <View key={s.l}>
                <Text style={pp.statV}>{s.v}</Text>
                <Text style={pp.statL}>{s.l}</Text>
              </View>
            ))}
            <Touchable
              onPress={() => setCheered((v) => !v)}
              style={[pp.cheerBtn, cheered ? pp.cheerBtnOn : null]}
            >
              <Text style={pp.cheerEmoji}>👏</Text>
              <Text style={[pp.cheerText, cheered ? { color: tone.ink } : null]}>
                {cheered ? 'Cheered' : 'Cheer'}
              </Text>
            </Touchable>
          </View>
        </View>

        <View style={pp.body}>
          {/* Badges */}
          <View>
            <Text style={pp.eyebrow}>Badges</Text>
            <View style={pp.badgeRow}>
              {peerBadges.map((b) => {
                const BI = b.icon;
                return (
                  <View
                    key={b.label}
                    style={[
                      pp.badge,
                      { backgroundColor: b.tone.soft, borderColor: `${b.tone.solid}33` },
                    ]}
                  >
                    <BI size={13} color={b.tone.solid} />
                    <Text style={pp.badgeText}>{b.label}</Text>
                  </View>
                );
              })}
            </View>
          </View>

          {/* Courses in common */}
          <View style={pp.card}>
            <Text style={pp.eyebrowTight}>Courses in common</Text>
            <View style={pp.listGap8}>
              {SHARED_COURSES.map((c) => (
                <View key={c} style={pp.listItem}>
                  <Icon.book size={13} color={tone.solid} />
                  <Text style={pp.listText}>{c}</Text>
                </View>
              ))}
            </View>
          </View>

          {/* Clubs & activities */}
          <View style={pp.card}>
            <Text style={pp.eyebrowTight}>Clubs &amp; activities</Text>
            <View style={pp.listGap8}>
              {CLUBS.map((c) => (
                <View key={c} style={pp.listItem}>
                  <Icon.users size={13} color={TEAL.solid} />
                  <Text style={pp.listText}>{c}</Text>
                </View>
              ))}
            </View>
          </View>

          {/* Recent achievements */}
          <View>
            <Text style={pp.eyebrow}>Recent achievements</Text>
            <View style={pp.achList}>
              {theirs.map((a) => {
                const AIc = Icon[a.icon];
                const at = toneOf(a.tone);
                return (
                  <View key={a.id} style={pp.achItem}>
                    <View style={[pp.achIcon, { backgroundColor: at.soft }]}>
                      <AIc size={18} color={at.solid} />
                    </View>
                    <View style={styles.flex1}>
                      <Text style={pp.achText}>
                        {a.what} <Text style={[pp.achHi, { color: at.ink }]}>{a.highlight}</Text>
                        {a.tail ? ' ' + a.tail : ''}
                      </Text>
                      <Text style={pp.achDetail}>{a.detail}</Text>
                    </View>
                    <Text style={pp.achWhen}>{a.when}</Text>
                  </View>
                );
              })}
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  flex1: { flex: 1, minWidth: 0 },
  scrollBody: { paddingBottom: 30 },

  // Search
  searchWrap: { paddingTop: 14, paddingHorizontal: 16, position: 'relative', zIndex: 20 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 42,
    paddingHorizontal: 13,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  searchBarActive: { borderColor: `${PRIMARY}55` },
  searchInput: {
    flex: 1,
    padding: 0,
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: T.ink,
  },
  dropdown: {
    position: 'absolute',
    top: 60,
    left: 16,
    right: 16,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    overflow: 'hidden',
    zIndex: 20,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 14 },
    elevation: 8,
  },
  noMatch: { padding: 14, fontSize: 13, color: T.mutedSoft, textAlign: 'center' },
  matchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 10,
    paddingHorizontal: 13,
  },
  matchName: { fontSize: 13.5, fontFamily: FONTS.sansSemibold, color: T.ink },
  matchMeta: { fontSize: 11, color: T.mutedSoft, fontFamily: FONTS.mono },

  // Stories
  stories: {
    paddingTop: 14,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
  },
  storiesLabel: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  storiesRow: { gap: 14, paddingHorizontal: 16 },
  story: { alignItems: 'center', gap: 6, width: 60 },
  storyRing: {
    width: 58,
    height: 58,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // clips the square gradient into the circular ring (the badge overflows the
  // ring, so it can't live under an overflow:hidden on storyRing itself).
  storyGradClip: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 29,
    overflow: 'hidden',
  },
  storyInner: {
    position: 'absolute',
    top: 2.5,
    left: 2.5,
    right: 2.5,
    bottom: 2.5,
    borderRadius: 26.5,
    borderWidth: 2.5,
    borderColor: T.bg,
    backgroundColor: T.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storyInitials: { fontFamily: FONTS.monoBold, fontSize: 15 },
  storyBadge: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: T.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storyName: { fontSize: 11, color: T.muted, fontFamily: FONTS.sansSemibold, maxWidth: 60 },

  // Feed
  feed: { paddingTop: 4, paddingHorizontal: 16 },
  // covers the whole scroll area (and beyond) so a tap outside the popover closes
  // it; sits above the other rows (zIndex 4) but below the open row (zIndex 10).
  backdrop: {
    position: 'absolute',
    top: -1000,
    left: -1000,
    right: -1000,
    bottom: -1000,
    zIndex: 4,
  },
  feedRow: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 15 },
  feedRowBorder: { borderBottomWidth: 1, borderBottomColor: T.lineSoft },
  feedRowRaised: { zIndex: 10 },
  feedAvatar: { flexShrink: 0 },
  feedBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedText: { fontSize: 13.5, color: T.ink, lineHeight: 19 },
  feedWho: { fontFamily: FONTS.sansBold, color: T.ink },
  feedHi: { fontFamily: FONTS.sansSemibold },
  feedDetail: { fontSize: 12, color: T.muted, marginTop: 2 },
  feedMeta: { fontSize: 10.5, color: T.mutedSoft, fontFamily: FONTS.mono, marginTop: 4 },
  reactWrap: { flexShrink: 0 },
  picker: {
    position: 'absolute',
    bottom: 44,
    right: 0,
    flexDirection: 'row',
    gap: 2,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 999,
    paddingVertical: 5,
    paddingHorizontal: 7,
    zIndex: 5,
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  pickerBtn: { paddingVertical: 3, paddingHorizontal: 4 },
  emoji22: { fontSize: 22, lineHeight: 26 },
  reactBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  reactBtnOn: { borderColor: PRIMARY, backgroundColor: `${PRIMARY}14` },
  emoji16: { fontSize: 16, lineHeight: 18 },
  reactLabel: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: T.ink },
});

const pp = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerLabel: { fontSize: 13, color: T.muted },
  scrollBody: { paddingBottom: 30 },

  // Hero
  hero: { paddingTop: 24, paddingHorizontal: 20, paddingBottom: 22, overflow: 'hidden' },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  heroAv: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroAvText: { fontFamily: FONTS.monoBold, fontSize: 23, color: '#fff' },
  heroName: { fontSize: 20, fontFamily: FONTS.sansBold, letterSpacing: -0.3, color: '#fff' },
  heroProg: { fontSize: 12, color: 'rgba(255,255,255,0.92)', marginTop: 2 },
  heroStats: { flexDirection: 'row', alignItems: 'center', gap: 22, marginTop: 14 },
  statV: { fontSize: 17, fontFamily: FONTS.monoBold, color: '#fff' },
  statL: { fontSize: 10, fontFamily: FONTS.mono, color: 'rgba(255,255,255,0.85)' },
  cheerBtn: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 38,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.5)',
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  cheerBtnOn: { backgroundColor: '#fff' },
  cheerEmoji: { fontSize: 15 },
  cheerText: { fontSize: 13, fontFamily: FONTS.sansBold, color: '#fff' },

  // Body
  body: { paddingTop: 18, paddingHorizontal: 16, gap: 18 },
  eyebrow: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    color: T.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  eyebrowTight: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    color: T.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 10,
  },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  badgeText: { fontSize: 12, fontFamily: FONTS.sansSemibold, color: T.ink },
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 13,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  listGap8: { gap: 8 },
  listItem: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  listText: { fontSize: 13, color: T.ink },
  achList: { gap: 10 },
  achItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
  },
  achIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  achText: { fontSize: 13, color: T.ink, lineHeight: 18 },
  achHi: { fontFamily: FONTS.sansBold },
  achDetail: { fontSize: 11.5, color: T.muted, marginTop: 1 },
  achWhen: { fontSize: 11, color: T.mutedSoft, fontFamily: FONTS.mono },
});
