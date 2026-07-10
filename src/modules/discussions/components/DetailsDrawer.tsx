// Channel-details overlay (prototype `details` drawer). A right-anchored, absolute-fill
// JS overlay — NOT a native <Modal> (project rule: hosts render below native modals).
// Four sub-views: home (previews) → members / files / pinned.
import { useEffect, useRef, useState } from 'react';
import { Animated, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@core/i18n';
import { Touchable } from '@core/components';
import { showToast } from '@core/utils';

import { Icon } from '../Icons';
import { KIND_META, initialsOf, roleLabelKey, roleTone } from '../constants';
import { FONTS, ORANGE, PRIMARY, T, TEAL, toneOf, type Tone } from '../theme';
import type { ChannelInfo, ChannelMember, DiscussionChannel } from '../types';
import { GradientAvatar } from './common';

type DView = 'home' | 'members' | 'files' | 'pinned';

const memberTone = (role: ChannelMember['role']): Tone => (role === 'faculty' ? TEAL : ORANGE);

const MemberRow = ({
  member,
  divider,
}: {
  member: ChannelMember;
  divider: boolean;
}): JSX.Element => {
  const { t } = useTranslation();
  const pill = roleTone(member.role);
  const name = member.role === 'self' ? t('discussions.roleYou') : member.name;
  return (
    <View style={[styles.memberRow, divider ? styles.rowDivider : null]}>
      <GradientAvatar initials={initialsOf(member.name)} size={30} tone={memberTone(member.role)} />
      <Text style={styles.memberName}>{name}</Text>
      {pill ? (
        <View style={[styles.memberPill, { backgroundColor: pill.soft }]}>
          <Text style={[styles.memberPillText, { color: pill.ink }]}>
            {t(roleLabelKey(member.role))}
          </Text>
        </View>
      ) : null}
    </View>
  );
};

export const DetailsDrawer = ({
  channel,
  info,
  visible,
  onClose,
}: {
  channel: DiscussionChannel;
  info: ChannelInfo;
  visible: boolean;
  onClose: () => void;
}): JSX.Element | null => {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(visible);
  const [view, setView] = useState<DView>('home');
  const [query, setQuery] = useState('');
  const anim = useRef(new Animated.Value(0)).current;
  const kind = KIND_META[channel.kind];
  const KindIcon = kind.icon;
  const tone = toneOf(channel.tone);

  useEffect(() => {
    if (visible) setMounted(true);
    Animated.timing(anim, {
      toValue: visible ? 1 : 0,
      duration: 240,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished && !visible) {
        setMounted(false);
        setView('home');
        setQuery('');
      }
    });
  }, [visible, anim]);

  if (!mounted) return null;

  const title =
    view === 'home'
      ? t('discussions.channelDetails')
      : view === 'members'
        ? t('discussions.membersTitle')
        : view === 'files'
          ? t('discussions.filesTitle')
          : t('discussions.pinnedTitle');

  const filteredMembers = info.members.filter(
    (m) => !query.trim() || m.name.toLowerCase().includes(query.toLowerCase()),
  );
  const translateX = anim.interpolate({ inputRange: [0, 1], outputRange: [400, 0] });

  return (
    <View style={styles.overlay}>
      <Animated.View style={[styles.backdrop, { opacity: anim }]}>
        <Touchable
          accessibilityLabel={t('common.back')}
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        >
          <View />
        </Touchable>
      </Animated.View>
      <Animated.View style={[styles.panel, { transform: [{ translateX }] }]}>
        {/* panel header — pad under the status bar / dynamic island (safe area) */}
        <View style={[styles.panelHead, { paddingTop: insets.top + 14 }]}>
          {view !== 'home' ? (
            <Touchable
              accessibilityLabel={t('common.back')}
              onPress={() => {
                setView('home');
                setQuery('');
              }}
              style={styles.panelHeadBtn}
            >
              <Icon.chevronLeft size={15} color={T.muted} />
            </Touchable>
          ) : null}
          <Text style={styles.panelTitle}>{title}</Text>
          <Touchable
            accessibilityLabel={t('discussions.cancel')}
            onPress={onClose}
            style={styles.panelHeadBtn}
          >
            <Icon.x size={15} color={T.muted} />
          </Touchable>
        </View>

        <ScrollView
          contentContainerStyle={[styles.panelBody, { paddingBottom: insets.bottom + 24 }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {view === 'home' ? (
            <>
              {/* identity */}
              <View style={styles.idRow}>
                <View style={[styles.idTile, { backgroundColor: tone.soft }]}>
                  <KindIcon size={24} color={tone.solid} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.idName}>{channel.name}</Text>
                  <View style={[styles.kindPill, { backgroundColor: kind.tone.soft }]}>
                    <KindIcon size={10} color={kind.tone.solid} />
                    <Text style={[styles.kindPillText, { color: kind.tone.ink }]}>
                      {t('discussions.kindMeta', {
                        label: t(kind.labelKey),
                        count: channel.members,
                      })}
                    </Text>
                  </View>
                </View>
              </View>

              {/* about */}
              <Text style={styles.about}>{t(kind.aboutKey, { name: channel.name })}</Text>

              {/* pinned preview */}
              <View>
                <Touchable
                  accessibilityLabel={t('discussions.pinnedTitle')}
                  onPress={() => info.pinned.length > 1 && setView('pinned')}
                  style={styles.sectionBtn}
                >
                  <Icon.flag size={11} color={TEAL.solid} />
                  <Text style={styles.sectionLabel}>
                    {t('discussions.pinnedLabel', { count: info.pinned.length })}
                  </Text>
                  {info.pinned.length > 1 ? (
                    <Text style={[styles.viewAll, { color: TEAL.ink }]}>
                      {t('discussions.viewAll')}
                    </Text>
                  ) : null}
                </Touchable>
                {info.pinned.length === 0 ? (
                  <Text style={styles.emptyLine}>{t('discussions.noPinned')}</Text>
                ) : (
                  <View style={styles.pinnedCard}>
                    <View style={styles.pinnedCardHead}>
                      <Text style={styles.pinnedWho}>{info.pinned[0]!.who}</Text>
                      <Text style={styles.pinnedWhen}>{info.pinned[0]!.when}</Text>
                    </View>
                    <Text style={styles.pinnedBody}>{info.pinned[0]!.body}</Text>
                  </View>
                )}
              </View>

              {/* members preview */}
              <View>
                <Touchable
                  accessibilityLabel={t('discussions.membersTitle')}
                  onPress={() => setView('members')}
                  style={styles.sectionBtn}
                >
                  <Icon.users size={11} color={T.muted} />
                  <Text style={styles.sectionLabel}>
                    {t('discussions.membersLabel', { count: channel.members })}
                  </Text>
                  <Text style={[styles.viewAll, { color: PRIMARY }]}>
                    {t('discussions.viewAll')}
                  </Text>
                </Touchable>
                <View style={styles.card}>
                  {info.members.slice(0, 4).map((m, i) => (
                    <MemberRow key={`${m.name}-${i}`} member={m} divider />
                  ))}
                  <Touchable
                    accessibilityLabel={t('discussions.viewAllMembers', { count: channel.members })}
                    onPress={() => setView('members')}
                    style={styles.cardCta}
                  >
                    <Text style={styles.cardCtaText}>
                      {t('discussions.viewAllMembers', { count: channel.members })}
                    </Text>
                  </Touchable>
                </View>
              </View>

              {/* files preview */}
              <View>
                <Touchable
                  accessibilityLabel={t('discussions.filesTitle')}
                  onPress={() => setView('files')}
                  style={styles.sectionBtn}
                >
                  <Icon.docs size={11} color={T.muted} />
                  <Text style={styles.sectionLabel}>
                    {t('discussions.filesLabel', { count: info.files.length })}
                  </Text>
                  <Text style={[styles.viewAll, { color: PRIMARY }]}>
                    {t('discussions.viewAll')}
                  </Text>
                </Touchable>
                <View style={{ gap: 8 }}>
                  {info.files.slice(0, 2).map((f, i) => (
                    <View key={`${f.name}-${i}`} style={styles.fileRow}>
                      <View style={[styles.fileTile, { backgroundColor: tone.soft }]}>
                        <Icon.docs size={15} color={tone.solid} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.fileName} numberOfLines={1}>
                          {f.name}
                        </Text>
                        <Text style={styles.fileMeta}>{`${f.kind} · ${f.by} · ${f.when}`}</Text>
                      </View>
                      <Icon.arrowDown size={15} color={T.muted} />
                    </View>
                  ))}
                </View>
              </View>
            </>
          ) : null}

          {view === 'members' ? (
            <>
              <View style={styles.searchWrap}>
                <Icon.search size={15} color={T.mutedSoft} style={styles.searchIcon} />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder={t('discussions.searchMembers')}
                  placeholderTextColor={T.mutedSoft}
                  style={styles.searchInput}
                />
              </View>
              <View style={styles.card}>
                {filteredMembers.map((m, i) => (
                  <MemberRow
                    key={`${m.name}-${i}`}
                    member={m}
                    divider={i < filteredMembers.length - 1}
                  />
                ))}
              </View>
              {info.more > 0 && !query.trim() ? (
                <Text style={styles.enrolledNote}>
                  {t('discussions.showingOf', {
                    shown: info.members.length,
                    total: channel.members,
                    more: info.more,
                  })}
                </Text>
              ) : null}
            </>
          ) : null}

          {view === 'files' ? (
            <View style={{ gap: 8 }}>
              {info.files.map((f, i) => (
                <View key={`${f.name}-${i}`} style={styles.fileRow}>
                  <View style={[styles.fileTileLg, { backgroundColor: tone.soft }]}>
                    <Icon.docs size={17} color={tone.solid} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.fileNameLg} numberOfLines={1}>
                      {f.name}
                    </Text>
                    <Text style={styles.fileMeta}>{`${f.kind} · ${f.by} · ${f.when}`}</Text>
                  </View>
                  <Touchable
                    accessibilityLabel={f.name}
                    onPress={() => showToast(t('discussions.fileSoon'))}
                    style={styles.fileDownload}
                  >
                    <Icon.arrowDown size={15} color={T.muted} />
                  </Touchable>
                </View>
              ))}
            </View>
          ) : null}

          {view === 'pinned' ? (
            <View style={{ gap: 10 }}>
              {info.pinned.map((p, i) => (
                <View key={i} style={styles.pinnedCard}>
                  <View style={styles.pinnedCardHead}>
                    <Text style={styles.pinnedWho}>{p.who}</Text>
                    <Text style={styles.pinnedWhen}>{p.when}</Text>
                  </View>
                  <Text style={styles.pinnedBody}>{p.body}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </ScrollView>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFillObject, zIndex: 90, flexDirection: 'row' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(18,16,14,0.45)' },
  panel: {
    marginLeft: 'auto',
    width: '92%',
    maxWidth: 380,
    height: '100%',
    backgroundColor: T.bg,
  },
  panelHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  panelHeadBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  panelTitle: { flex: 1, fontFamily: FONTS.serif, fontSize: 15, color: T.ink },
  panelBody: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 24, gap: 18 },
  idRow: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  idTile: {
    width: 52,
    height: 52,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  idName: { fontFamily: FONTS.serif, fontSize: 17, color: T.ink },
  kindPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    marginTop: 4,
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 999,
  },
  kindPillText: {
    fontFamily: FONTS.monoBold,
    fontSize: 9.5,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  about: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: T.muted,
    lineHeight: Math.round(13 * 1.55),
  },
  sectionBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 9 },
  sectionLabel: {
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    color: T.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  viewAll: { fontFamily: FONTS.sansSemibold, fontSize: 11.5, marginLeft: 'auto' },
  emptyLine: { fontFamily: FONTS.sans, fontSize: 12, color: T.mutedSoft },
  pinnedCard: {
    backgroundColor: TEAL.soft,
    borderWidth: 1,
    borderColor: `${TEAL.solid}33`,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  pinnedCardHead: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 5 },
  pinnedWho: { fontFamily: FONTS.sansBold, fontSize: 12.5, color: TEAL.ink },
  pinnedWhen: { fontFamily: FONTS.mono, fontSize: 10, color: T.mutedSoft },
  pinnedBody: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: T.ink,
    lineHeight: Math.round(13 * 1.55),
  },
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 13,
    overflow: 'hidden',
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 10,
    paddingHorizontal: 13,
  },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: T.lineSoft },
  memberName: { flex: 1, fontFamily: FONTS.sansSemibold, fontSize: 13, color: T.ink },
  memberPill: { paddingVertical: 2, paddingHorizontal: 7, borderRadius: 5 },
  memberPillText: {
    fontFamily: FONTS.monoBold,
    fontSize: 8.5,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  cardCta: { paddingVertical: 11, paddingHorizontal: 13, alignItems: 'center' },
  cardCtaText: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: PRIMARY },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 13,
  },
  fileTile: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileTileLg: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileName: { fontFamily: FONTS.sansSemibold, fontSize: 13, color: T.ink },
  fileNameLg: { fontFamily: FONTS.sansSemibold, fontSize: 13.5, color: T.ink },
  fileMeta: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.mutedSoft, marginTop: 1 },
  fileDownload: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchWrap: { justifyContent: 'center' },
  searchIcon: { position: 'absolute', left: 13, zIndex: 1 },
  searchInput: {
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 11,
    paddingVertical: 10,
    paddingLeft: 38,
    paddingRight: 12,
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: T.ink,
    backgroundColor: T.surface,
  },
  enrolledNote: { fontFamily: FONTS.mono, fontSize: 12, color: T.mutedSoft, textAlign: 'center' },
});
