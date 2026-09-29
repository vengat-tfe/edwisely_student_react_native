// Channel-details overlay (prototype `details` drawer). A right-anchored, absolute-fill
// JS overlay — NOT a native <Modal> (project rule: hosts render below native modals).
// Three sub-views: home (identity + about + member/file previews) → members → files.
import { useEffect, useRef, useState } from 'react';
import { Animated, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@core/i18n';
import { Touchable, Loader } from '@core/components';

import { Icon } from '../Icons';
import { KIND_META, initialsOf, roleLabelKey } from '../constants';
import { FONTS, ORANGE, PRIMARY, T, TEAL, toneOf, type Tone } from '../theme';
import type { Attachment, ChannelDetail, Member } from '../types';
import { AttachmentView } from './AttachmentView';
import { GradientAvatar } from './common';

type DView = 'home' | 'members' | 'files';

const roleOf = (m: Member, selfId: number): 'faculty' | 'student' | 'self' =>
  m.userId === selfId ? 'self' : m.userRole;
const memberTone = (role: 'faculty' | 'student' | 'self'): Tone =>
  role === 'faculty' ? TEAL : ORANGE;

const MemberRow = ({
  member,
  selfId,
  divider,
}: {
  member: Member;
  selfId: number;
  divider: boolean;
}): JSX.Element => {
  const { t } = useTranslation();
  const role = roleOf(member, selfId);
  const pill = role === 'faculty' ? TEAL : role === 'self' ? ORANGE : null;
  const name = role === 'self' ? t('discussions.roleYou') : member.name;
  const sub = member.isAdmin
    ? t('discussions.admin')
    : member.isCoOwner
      ? t('discussions.coOwner')
      : (member.roll ?? member.title ?? '');
  return (
    <View style={[styles.memberRow, divider ? styles.rowDivider : null]}>
      <GradientAvatar initials={initialsOf(member.name)} size={30} tone={memberTone(role)} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.memberName} numberOfLines={1}>
          {name}
        </Text>
        {sub ? <Text style={styles.memberSub}>{sub}</Text> : null}
      </View>
      {pill ? (
        <View style={[styles.memberPill, { backgroundColor: pill.soft }]}>
          <Text style={[styles.memberPillText, { color: pill.ink }]}>{t(roleLabelKey(role))}</Text>
        </View>
      ) : null}
    </View>
  );
};

export const DetailsDrawer = ({
  detail,
  files,
  filesLoading,
  selfId,
  visible,
  onClose,
  onTogglePin,
}: {
  detail: ChannelDetail;
  files: Attachment[];
  filesLoading: boolean;
  selfId: number;
  visible: boolean;
  onClose: () => void;
  /** Pin / unpin this channel for the current user. Absent → the control is hidden. */
  onTogglePin?: () => void;
}): JSX.Element | null => {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(visible);
  const [view, setView] = useState<DView>('home');
  const [query, setQuery] = useState('');
  const anim = useRef(new Animated.Value(0)).current;
  const kind = KIND_META[detail.kind];
  const KindIcon = kind.icon;
  const tone = toneOf(detail.tone);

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
        : t('discussions.filesTitle');

  const subjectLine =
    detail.kind === 'course'
      ? [detail.subjectName ?? detail.subjectCode, detail.sectionName].filter(Boolean).join(' · ')
      : '';
  const about = detail.description ?? (subjectLine || t(kind.aboutKey, { name: detail.name }));

  const filteredMembers = detail.members.filter(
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
          {/* Pin / unpin this channel — only on the details home view, before the close
              icon. Filled + tinted when pinned. */}
          {view === 'home' && onTogglePin ? (
            <Touchable
              accessibilityLabel={
                detail.isPinned ? t('discussions.unpinChannel') : t('discussions.pinChannel')
              }
              onPress={onTogglePin}
              style={styles.panelHeadBtn}
            >
              {detail.isPinned ? (
                <Icon.pinFilled size={16} color={PRIMARY} />
              ) : (
                <Icon.pin size={16} color={T.muted} />
              )}
            </Touchable>
          ) : null}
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
              <View style={styles.idRow}>
                <View style={[styles.idTile, { backgroundColor: tone.soft }]}>
                  <KindIcon size={24} color={tone.solid} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.idName}>{detail.name}</Text>
                  <View style={[styles.kindPill, { backgroundColor: kind.tone.soft }]}>
                    <KindIcon size={10} color={kind.tone.solid} />
                    <Text style={[styles.kindPillText, { color: kind.tone.ink }]}>
                      {t('discussions.kindMeta', {
                        label: t(kind.labelKey),
                        count: detail.memberCount,
                      })}
                    </Text>
                  </View>
                </View>
              </View>

              <Text style={styles.about}>{about}</Text>

              {/* members preview */}
              <View>
                <Touchable
                  accessibilityLabel={t('discussions.membersTitle')}
                  onPress={() => setView('members')}
                  style={styles.sectionBtn}
                >
                  <Icon.users size={11} color={T.muted} />
                  <Text style={styles.sectionLabel}>
                    {t('discussions.membersLabel', { count: detail.memberCount })}
                  </Text>
                  <Text style={[styles.viewAll, { color: PRIMARY }]}>
                    {t('discussions.viewAll')}
                  </Text>
                </Touchable>
                <View style={styles.card}>
                  {detail.members.slice(0, 4).map((m) => (
                    <MemberRow key={m.userId} member={m} selfId={selfId} divider />
                  ))}
                  <Touchable
                    accessibilityLabel={t('discussions.viewAllMembers', {
                      count: detail.memberCount,
                    })}
                    onPress={() => setView('members')}
                    style={styles.cardCta}
                  >
                    <Text style={styles.cardCtaText}>
                      {t('discussions.viewAllMembers', { count: detail.memberCount })}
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
                    {t('discussions.filesLabel', { count: files.length })}
                  </Text>
                  {files.length > 0 ? (
                    <Text style={[styles.viewAll, { color: PRIMARY }]}>
                      {t('discussions.viewAll')}
                    </Text>
                  ) : null}
                </Touchable>
                {filesLoading ? (
                  <Loader color={PRIMARY} />
                ) : files.length === 0 ? (
                  <Text style={styles.emptyLine}>{t('discussions.noFiles')}</Text>
                ) : (
                  <View style={{ gap: 8 }}>
                    {files.slice(0, 3).map((f) => (
                      <AttachmentView key={f.id} attachment={f} tone={tone} fullWidth />
                    ))}
                  </View>
                )}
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
                {filteredMembers.length === 0 ? (
                  <Text style={styles.noResults}>{t('discussions.noMembersFound')}</Text>
                ) : (
                  filteredMembers.map((m, i) => (
                    <MemberRow
                      key={m.userId}
                      member={m}
                      selfId={selfId}
                      divider={i < filteredMembers.length - 1}
                    />
                  ))
                )}
              </View>
            </>
          ) : null}

          {view === 'files' ? (
            filesLoading ? (
              <Loader color={PRIMARY} />
            ) : files.length === 0 ? (
              <Text style={styles.emptyLine}>{t('discussions.noFiles')}</Text>
            ) : (
              <View style={{ gap: 8 }}>
                {files.map((f) => (
                  <AttachmentView key={f.id} attachment={f} tone={tone} fullWidth />
                ))}
              </View>
            )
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
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 13,
    overflow: 'hidden',
  },
  noResults: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: T.mutedSoft,
    textAlign: 'center',
    paddingVertical: 22,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 10,
    paddingHorizontal: 13,
  },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: T.lineSoft },
  memberName: { fontFamily: FONTS.sansSemibold, fontSize: 13, color: T.ink },
  memberSub: { fontFamily: FONTS.mono, fontSize: 10, color: T.mutedSoft, marginTop: 1 },
  memberPill: { paddingVertical: 2, paddingHorizontal: 7, borderRadius: 5 },
  memberPillText: {
    fontFamily: FONTS.monoBold,
    fontSize: 8.5,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  cardCta: { paddingVertical: 11, paddingHorizontal: 13, alignItems: 'center' },
  cardCtaText: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: PRIMARY },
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
});
