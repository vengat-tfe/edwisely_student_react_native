// One thread post: avatar, header (name / role pill / time / pinned), the message
// bubble (self = plum fill on the right, others = card on the left), reaction chips,
// the inline React / Reply / Replies actions (Replies only when there are replies),
// nested replies and the inline reply composer. React opens the parent's action sheet
// (emoji + reply / pin / copy). Reaction counts + replies live in the parent's `posts`;
// the reply composer's OPEN state is parent-controlled (so the sheet's Reply can open
// it too); only the replies-expanded toggle and the reply draft are local.
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { useTranslation } from '@core/i18n';
import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { roleLabelKey, roleTone } from '../constants';
import { FONTS, inkOn, ORANGE, T, TEAL, toneOf, type Tone } from '../theme';
import type { ThreadPost, ThreadReply } from '../types';
import { GradientAvatar } from './common';

const replyTone = (role: ThreadReply['role']): Tone => (role === 'faculty' ? TEAL : ORANGE);

export const MessageBubble = ({
  post,
  myReact,
  onReact,
  onSendReply,
  onOpenActions,
  replyOpen,
  onRequestReply,
  onCloseReply,
}: {
  post: ThreadPost;
  myReact: string | undefined;
  onReact: (emoji: string) => void;
  onSendReply: (text: string) => void;
  /** Open the message action sheet (emoji + reply / pin / copy) — the React button. */
  onOpenActions: () => void;
  /** Whether this post's inline reply composer is open (parent-controlled). */
  replyOpen: boolean;
  /** Open this post's inline reply composer — the Reply button. */
  onRequestReply: () => void;
  onCloseReply: () => void;
}): JSX.Element => {
  const { t } = useTranslation();
  const [repliesOpen, setRepliesOpen] = useState(false);
  const [replyDraft, setReplyDraft] = useState('');

  const isSelf = post.role === 'self';
  const tone = toneOf(post.tone);
  const pill = roleTone(post.role);
  const reactEntries = Object.entries(post.reacts).filter(([, n]) => n > 0);
  const replies = post.replyList;
  const rowDir = isSelf ? 'row-reverse' : 'row';
  const alignSelf = isSelf ? 'flex-end' : 'flex-start';

  const sendReply = (): void => {
    if (!replyDraft.trim()) return;
    onSendReply(replyDraft.trim());
    setReplyDraft('');
    onCloseReply();
    setRepliesOpen(true);
  };

  return (
    <View style={[styles.root, { flexDirection: rowDir }]}>
      <GradientAvatar initials={post.av} size={36} tone={tone} />
      <View style={[styles.content, { alignItems: alignSelf }]}>
        {/* header */}
        <View style={[styles.head, { flexDirection: rowDir }]}>
          <Text style={styles.who}>{post.who}</Text>
          {pill ? (
            <View style={[styles.headPill, { backgroundColor: pill.soft }]}>
              <Text style={[styles.headPillText, { color: pill.ink }]}>
                {t(roleLabelKey(post.role))}
              </Text>
            </View>
          ) : null}
          <Text style={styles.when}>{post.when}</Text>
          {post.pinned ? (
            <View style={[styles.pinnedPill, { backgroundColor: TEAL.soft }]}>
              <Icon.flag size={8} color={TEAL.solid} />
              <Text style={[styles.pinnedText, { color: TEAL.ink }]}>
                {t('discussions.pinned')}
              </Text>
            </View>
          ) : null}
        </View>

        {/* bubble + reaction chips */}
        <View style={styles.bubbleWrap}>
          <View
            style={[
              styles.bubble,
              isSelf
                ? { backgroundColor: ORANGE.solid, borderTopRightRadius: 4 }
                : {
                    backgroundColor: T.surface,
                    borderWidth: 1,
                    borderColor: T.line,
                    borderTopLeftRadius: 4,
                  },
            ]}
          >
            <Text style={[styles.bubbleText, { color: isSelf ? inkOn(ORANGE.solid) : T.ink }]}>
              {post.body}
            </Text>
          </View>
          {reactEntries.length > 0 ? (
            <View
              style={[
                styles.reactRow,
                {
                  justifyContent: isSelf ? 'flex-end' : 'flex-start',
                  marginLeft: isSelf ? 0 : 8,
                  marginRight: isSelf ? 8 : 0,
                },
              ]}
            >
              {reactEntries.map(([em, n]) => {
                const mine = myReact === em;
                return (
                  <Touchable
                    key={em}
                    accessibilityLabel={`${em} ${n}`}
                    onPress={() => onReact(em)}
                    style={[
                      styles.reactChip,
                      {
                        borderColor: mine ? ORANGE.solid : T.line,
                        backgroundColor: mine ? ORANGE.soft : T.surface,
                      },
                    ]}
                  >
                    <Text style={[styles.reactChipText, { color: mine ? ORANGE.ink : T.muted }]}>
                      {em} {n}
                    </Text>
                  </Touchable>
                );
              })}
            </View>
          ) : null}
        </View>

        {/* actions — React opens the action sheet; Reply toggles the inline composer;
            Replies expands the thread (only when there are replies) */}
        <View style={[styles.actions, { flexDirection: rowDir }]}>
          <Touchable
            accessibilityLabel={t('discussions.react')}
            onPress={onOpenActions}
            style={styles.actionBtn}
          >
            <Icon.smile size={13} color={myReact ? ORANGE.solid : T.mutedSoft} />
            <Text style={[styles.actionText, { color: myReact ? ORANGE.solid : T.mutedSoft }]}>
              {t('discussions.react')}
            </Text>
          </Touchable>
          <Touchable
            accessibilityLabel={t('discussions.reply')}
            onPress={() => (replyOpen ? onCloseReply() : onRequestReply())}
            style={styles.actionBtn}
          >
            <Icon.reply size={13} color={replyOpen ? ORANGE.solid : T.mutedSoft} />
            <Text style={[styles.actionText, { color: replyOpen ? ORANGE.solid : T.mutedSoft }]}>
              {t('discussions.reply')}
            </Text>
          </Touchable>
          {replies.length > 0 ? (
            <Touchable
              accessibilityLabel={t('discussions.hide')}
              onPress={() => setRepliesOpen((v) => !v)}
              style={styles.actionBtn}
            >
              <Icon.chat size={12} color={T.mutedSoft} />
              <Text style={[styles.actionText, { color: T.mutedSoft }]}>
                {repliesOpen
                  ? t('discussions.hide')
                  : replies.length === 1
                    ? t('discussions.replyOne', { count: replies.length })
                    : t('discussions.replyMany', { count: replies.length })}
              </Text>
            </Touchable>
          ) : null}
        </View>

        {/* replies */}
        {repliesOpen && replies.length > 0 ? (
          <View
            style={[
              styles.replies,
              isSelf
                ? { borderRightWidth: 2, borderRightColor: T.lineSoft, paddingRight: 6 }
                : { borderLeftWidth: 2, borderLeftColor: T.lineSoft, paddingLeft: 6 },
            ]}
          >
            {replies.map((r) => {
              const rPill = roleTone(r.role);
              const rSelf = r.role === 'self';
              return (
                <View
                  key={r.id}
                  style={[
                    styles.reply,
                    {
                      flexDirection: isSelf ? 'row-reverse' : 'row',
                      paddingLeft: isSelf ? 0 : 10,
                      paddingRight: isSelf ? 10 : 0,
                    },
                  ]}
                >
                  <GradientAvatar initials={r.av} size={26} tone={replyTone(r.role)} />
                  <View style={{ minWidth: 0, flexShrink: 1 }}>
                    <View
                      style={[styles.replyHead, { flexDirection: isSelf ? 'row-reverse' : 'row' }]}
                    >
                      <Text style={styles.replyWho}>{r.who}</Text>
                      {rPill ? (
                        <View style={[styles.replyPill, { backgroundColor: rPill.soft }]}>
                          <Text style={[styles.replyPillText, { color: rPill.ink }]}>
                            {t(roleLabelKey(r.role))}
                          </Text>
                        </View>
                      ) : null}
                      <Text style={styles.replyWhen}>{r.when}</Text>
                    </View>
                    <View
                      style={[
                        styles.replyBubble,
                        rSelf
                          ? { backgroundColor: ORANGE.solid }
                          : { backgroundColor: T.surface, borderWidth: 1, borderColor: T.line },
                      ]}
                    >
                      <Text
                        style={[styles.replyText, { color: rSelf ? inkOn(ORANGE.solid) : T.ink }]}
                      >
                        {r.body}
                      </Text>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        ) : null}

        {/* inline reply composer (opened from the action sheet's Reply) */}
        {replyOpen ? (
          <View style={styles.composer}>
            <Touchable
              accessibilityLabel={t('discussions.cancel')}
              onPress={() => {
                setReplyDraft('');
                onCloseReply();
              }}
              style={styles.composerCancel}
            >
              <Icon.x size={14} color={T.muted} />
            </Touchable>
            <TextInput
              autoFocus
              value={replyDraft}
              onChangeText={setReplyDraft}
              onSubmitEditing={sendReply}
              placeholder={t('discussions.replyToName', { name: post.who.split(' ')[0] })}
              placeholderTextColor={T.mutedSoft}
              style={styles.composerInput}
            />
            <Touchable
              accessibilityLabel={t('discussions.reply')}
              onPress={sendReply}
              style={[styles.composerSend, { opacity: replyDraft.trim() ? 1 : 0.5 }]}
            >
              <Icon.arrowRight size={14} color={inkOn(ORANGE.solid)} />
            </Touchable>
          </View>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flexDirection: 'row', gap: 10 },
  content: { flex: 1, minWidth: 0 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 4, flexWrap: 'wrap' },
  who: { fontFamily: FONTS.sansBold, fontSize: 12.5, color: T.ink },
  headPill: { borderRadius: 4, paddingHorizontal: 6, paddingVertical: 1 },
  headPillText: {
    fontFamily: FONTS.monoBold,
    fontSize: 8.5,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  when: { fontFamily: FONTS.mono, fontSize: 10, color: T.mutedSoft },
  pinnedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  pinnedText: {
    fontFamily: FONTS.monoBold,
    fontSize: 8.5,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  bubbleWrap: { maxWidth: '90%' },
  bubble: { borderRadius: 14, paddingVertical: 11, paddingHorizontal: 13 },
  bubbleText: { fontFamily: FONTS.sans, fontSize: 13.5, lineHeight: Math.round(13.5 * 1.5) },
  reactRow: { flexDirection: 'row', gap: 5, marginTop: -7 },
  reactChip: { borderWidth: 1, borderRadius: 999, paddingVertical: 2, paddingHorizontal: 8 },
  reactChipText: { fontFamily: FONTS.monoBold, fontSize: 11.5 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 7 },
  actionBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  actionText: { fontFamily: FONTS.monoMedium, fontSize: 11.5 },
  replies: { width: '90%', marginTop: 9, gap: 8 },
  reply: { flexDirection: 'row', gap: 8 },
  replyHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
    flexWrap: 'wrap',
  },
  replyWho: { fontFamily: FONTS.sansBold, fontSize: 11.5, color: T.ink },
  replyPill: { borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1 },
  replyPillText: {
    fontFamily: FONTS.monoBold,
    fontSize: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  replyWhen: { fontFamily: FONTS.mono, fontSize: 9.5, color: T.mutedSoft },
  replyBubble: { borderRadius: 12, paddingVertical: 8, paddingHorizontal: 11 },
  replyText: { fontFamily: FONTS.sans, fontSize: 12.5, lineHeight: Math.round(12.5 * 1.45) },
  composer: { width: '90%', marginTop: 9, flexDirection: 'row', gap: 8, alignItems: 'center' },
  composerCancel: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  composerInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 13,
    fontFamily: FONTS.sans,
    fontSize: 12.5,
    color: T.ink,
    backgroundColor: T.surface,
  },
  composerSend: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: ORANGE.solid,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
