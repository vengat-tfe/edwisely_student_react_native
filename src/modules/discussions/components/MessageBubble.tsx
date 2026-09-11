// One message in the channel (flat chat): avatar, header (name / role pill / time /
// edited / pinned), an optional quoted-reply block, the bubble (self = plum fill on the
// right, others = card on the left), attachments, reaction chips and the inline
// React / Reply actions. Deleted messages render a tombstone; system messages render a
// centered line. Reactions/edits are applied by the parent screen (optimistic + realtime).
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { useTranslation } from '@core/i18n';
import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { clockTime, displayRole, roleLabelKey, roleTone } from '../constants';
import { FONTS, inkOn, ORANGE, ST, T, TEAL, toneOf, type Tone } from '../theme';
import type { Attachment, Message } from '../types';
import { AttachmentView } from './AttachmentView';
import { GradientAvatar } from './common';

const avatarTone = (faculty: boolean): Tone => (faculty ? TEAL : ORANGE);

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Swipe-to-reply travel: how far the bubble slides, and the trigger distance. */
const MAX_SWIPE = 72;
const REPLY_THRESHOLD = 52;

export const MessageBubble = ({
  message,
  replyCount = 0,
  repliesExpanded = false,
  mentionNames = [],
  selfName,
  compact = false,
  compactAlignRight = false,
  onOpenActions,
  onToggleReaction,
  onReply,
  onTogglePin,
  onToggleReplies,
  onPressReplyRef,
  onLongPress,
  onOpenAttachment,
  onOpenReceipts,
  onRetry,
  locked = false,
}: {
  message: Message;
  /** How many messages reply to this one (drives the "N replies" / "Hide" toggle). */
  replyCount?: number;
  /** Whether this message's replies are currently expanded inline. */
  repliesExpanded?: boolean;
  /** Channel roster names — used to highlight "@Name" mentions (getMessages sends none). */
  mentionNames?: string[];
  /** The signed-in user's display name — a system line naming them reads "You" instead. */
  selfName?: string;
  /** Compact rendering for an inline reply — just avatar + header + bubble, no reactions /
   *  action row / read-receipts (prototype reply style). Long-press still works. */
  compact?: boolean;
  /** A compact reply under an OWN parent mirrors to the right (parent-side alignment). */
  compactAlignRight?: boolean;
  /** Open the message action sheet (emoji + reply / copy / edit / delete). */
  onOpenActions: () => void;
  onToggleReaction: (emoji: string) => void;
  onReply: () => void;
  /** Pin / unpin this message (channel-wide). Absent → the Pin action is hidden. */
  onTogglePin?: () => void;
  /** Expand / collapse the inline reply thread. */
  onToggleReplies?: () => void;
  /** Jump to the quoted parent (if it's loaded). */
  onPressReplyRef?: () => void;
  /** Long-press the bubble → contextual Edit / Copy menu. */
  onLongPress?: () => void;
  /** Tap an attachment → open the preview popup. */
  onOpenAttachment?: (a: Attachment) => void;
  /** Tap the "N/M read" line → open the read-receipts sheet (own messages with read data). */
  onOpenReceipts?: () => void;
  /** Retry a failed optimistic send. */
  onRetry?: () => void;
  /** Read-only (channel archived, or the viewer was removed) — hide React/Reply, no swipe. */
  locked?: boolean;
}): JSX.Element | null => {
  const { t } = useTranslation();

  // Swipe-to-reply (WhatsApp-style): own bubbles slide right→left, others left→
  // right; crossing the threshold fires onReply, then it springs back. A mostly-
  // vertical drag fails the gesture (`failOffsetY`) so the list still scrolls, and
  // one-sided `activeOffsetX` means only the correct direction engages. These hooks
  // run BEFORE the isSystem early return below, so they stay unconditional.
  const own = message.isOwn;
  const swipeX = useSharedValue(0);
  const rowStyle = useAnimatedStyle(() => ({ transform: [{ translateX: swipeX.value }] }));
  const hintStyle = useAnimatedStyle(() => {
    const p = Math.min(1, Math.abs(swipeX.value) / REPLY_THRESHOLD);
    return { opacity: p, transform: [{ scale: 0.5 + p * 0.5 }] };
  });
  const swipe = Gesture.Pan()
    .enabled(!message.isDeleted && !message.isSystem && !locked)
    .activeOffsetX(own ? [-15, 10000] : [-10000, 15])
    .failOffsetY([-12, 12])
    .onUpdate((e) => {
      swipeX.value = own
        ? Math.max(-MAX_SWIPE, Math.min(0, e.translationX))
        : Math.min(MAX_SWIPE, Math.max(0, e.translationX));
    })
    .onEnd(() => {
      const passed = own ? swipeX.value <= -REPLY_THRESHOLD : swipeX.value >= REPLY_THRESHOLD;
      if (passed) runOnJS(onReply)();
      swipeX.value = withSpring(0, { damping: 22, stiffness: 220 });
    });

  // System line — centered pill built from system_kind + system_payload (the backend
  // sends `content: null` for these). Nothing to say → render nothing (no empty pill).
  if (message.isSystem) {
    // Issue A: when a system line ("X added/removed Y", "X created the channel") names the
    // signed-in student, render "You" instead of their own name — so a student who was
    // removed/added sees "… removed You" rather than "… removed EDWISELY214". Matched on the
    // display name (the system payload carries names, not ids), trimmed + case-insensitive.
    const you = t('discussions.roleYou');
    const asYou = (n: string): string =>
      selfName && n.trim().toLowerCase() === selfName.trim().toLowerCase() ? you : n;
    const actor = asYou(message.systemActor ?? '');
    const subjectList = message.systemSubjects.map(asYou);
    const subjects = subjectList.join(', ');
    // DSC_050: name the members the channel was created with ("with A, B and N others").
    // Falls back to the plain "created this channel" when the payload carries no members.
    const createdWithNames = (): string => {
      const shown = subjectList.slice(0, 2);
      const rest = subjectList.length - shown.length;
      if (rest <= 0) return subjects;
      return t(rest === 1 ? 'discussions.sysOther' : 'discussions.sysOthers', {
        names: shown.join(', '),
        count: rest,
      });
    };
    const line =
      message.content ||
      (message.systemKind === 'member_added'
        ? t('discussions.sysAdded', { actor, subjects })
        : message.systemKind === 'member_removed'
          ? t('discussions.sysRemoved', { actor, subjects })
          : message.systemKind === 'channel_created'
            ? subjectList.length > 0
              ? t('discussions.sysCreatedWith', { actor, names: createdWithNames() })
              : t('discussions.sysCreated', { actor })
            : '');
    if (!line.trim()) return null;
    return (
      <View style={styles.systemRow}>
        <Text style={styles.systemText}>{line}</Text>
      </View>
    );
  }

  const role = displayRole(message.senderRole, message.isOwn);
  const isSelf = role === 'self';
  const tone = toneOf(isSelf ? 'orange' : 'teal');

  // Highlight "@Name" / "@channel" against the roster (getMessages returns no mentions array).
  const renderContent = (): ReactNode => {
    const text = message.content;
    if (!text) return null;
    const tokens = [...new Set([...mentionNames, 'channel'].map((l) => `@${l}`))].sort(
      (a, b) => b.length - a.length,
    );
    if (tokens.length === 0) return text;
    const set = new Set(tokens);
    const re = new RegExp(`(${tokens.map(escapeRe).join('|')})`, 'g');
    return text.split(re).map((part, i) =>
      set.has(part) ? (
        <Text key={`mn-${i}`} style={isSelf ? styles.mentionSelf : styles.mention}>
          {part}
        </Text>
      ) : (
        part
      ),
    );
  };
  const pill = roleTone(role);
  // Alignment: normal messages by author (own → right); a compact reply follows its PARENT's
  // side (replies to an own message mirror to the right), so the whole thread stays together.
  const alignRight = compact ? compactAlignRight : isSelf;
  const rowDir = alignRight ? 'row-reverse' : 'row';
  const alignSelf = alignRight ? 'flex-end' : 'flex-start';

  return (
    <View style={styles.swipeWrap}>
      <Animated.View
        pointerEvents="none"
        style={[styles.replyHint, own ? styles.replyHintOwn : styles.replyHintOther, hintStyle]}
      >
        <View style={styles.replyHintCircle}>
          <Icon.reply size={15} color={ORANGE.solid} />
        </View>
      </Animated.View>
      <GestureDetector gesture={swipe}>
        <Animated.View style={[styles.root, { flexDirection: rowDir }, rowStyle]}>
          <GradientAvatar
            // DISC_023: own-message avatar reads as a truncated "Yo" when the profile
            // name falls back to the "You" label — show the full "YOU" for clarity.
            initials={
              isSelf
                ? t('discussions.roleYou').toUpperCase()
                : message.authorName.slice(0, 2).toUpperCase()
            }
            // 32 for a top-level message; a nested reply steps down so the hierarchy reads.
            size={compact ? 28 : 32}
            tone={avatarTone(role === 'faculty')}
          />
          <View style={[styles.content, { alignItems: alignSelf }]}>
            {/* header */}
            <View style={[styles.head, { flexDirection: rowDir }]}>
              <Text style={styles.who}>
                {isSelf ? t('discussions.roleYou') : message.authorName}
              </Text>
              {/* DSC_033: drop the small "YOU" pill on own messages — the "You" name
                  already labels it, so the extra violet pill was redundant. The role pill
                  still shows for others (e.g. FACULTY). */}
              {pill && !isSelf ? (
                <View style={[styles.headPill, { backgroundColor: pill.soft }]}>
                  <Text style={[styles.headPillText, { color: pill.ink }]}>
                    {t(roleLabelKey(role))}
                  </Text>
                </View>
              ) : null}
              {/* Own messages show the time in the bottom status line instead (see below). */}
              {!isSelf ? <Text style={styles.when}>{clockTime(message.createdAt)}</Text> : null}
              {message.isEdited ? (
                <Text style={styles.edited}>{t('discussions.edited')}</Text>
              ) : null}
              {message.isPinned ? (
                <View style={[styles.pinnedPill, { backgroundColor: TEAL.soft }]}>
                  <Icon.flag size={8} color={TEAL.solid} />
                  <Text style={[styles.pinnedText, { color: TEAL.ink }]}>
                    {t('discussions.pinned')}
                  </Text>
                </View>
              ) : null}
            </View>

            <View style={styles.bubbleWrap}>
              {message.isDeleted ? (
                <View style={[styles.bubble, styles.deletedBubble]}>
                  <Text style={styles.deletedText}>{t('discussions.deletedMessage')}</Text>
                </View>
              ) : (
                <>
                  {/* attachments — ALWAYS above the text, even when there are several. The
                  bottom gap applies only when text follows, so an attachment-only bubble
                  lets the reaction chips overlap its edge (below). */}
                  {message.attachments.length > 0 ? (
                    <View
                      style={[
                        styles.attachments,
                        { alignItems: alignSelf },
                        message.content ? styles.attachmentsGap : null,
                      ]}
                    >
                      {message.attachments.map((a) => (
                        <AttachmentView
                          key={a.id}
                          attachment={a}
                          tone={tone}
                          onPress={onOpenAttachment}
                        />
                      ))}
                    </View>
                  ) : null}

                  {/* text bubble (quoted reply inside + content) — below any attachments.
                  Long-press opens the contextual Edit / Copy menu. */}
                  {message.content || (message.replyTo && !compact) ? (
                    <Touchable
                      accessibilityLabel={message.content || t('discussions.messagePlaceholder')}
                      onPress={() => undefined}
                      onLongPress={onLongPress ?? (() => undefined)}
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
                      {message.replyTo && !compact ? (
                        <Touchable
                          accessibilityLabel={message.replyTo.authorName}
                          onPress={onPressReplyRef ?? (() => undefined)}
                          style={[styles.quote, isSelf ? styles.quoteSelf : styles.quoteOther]}
                        >
                          <Text
                            style={[
                              styles.quoteWho,
                              isSelf ? styles.quoteWhoSelf : styles.quoteWhoOther,
                            ]}
                            numberOfLines={1}
                          >
                            {message.replyTo.authorName}
                          </Text>
                          <Text
                            style={[
                              styles.quoteBody,
                              isSelf ? styles.quoteBodySelf : styles.quoteBodyOther,
                            ]}
                            numberOfLines={2}
                          >
                            {message.replyTo.preview}
                          </Text>
                        </Touchable>
                      ) : null}
                      {message.content ? (
                        <Text
                          style={[
                            styles.bubbleText,
                            { color: isSelf ? inkOn(ORANGE.solid) : T.ink },
                          ]}
                        >
                          {renderContent()}
                        </Text>
                      ) : null}
                    </Touchable>
                  ) : null}
                </>
              )}

              {/* reaction chips — hidden on compact reply rows */}
              {!compact && message.reactions.length > 0 ? (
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
                  {message.reactions.map((r) => (
                    <Touchable
                      key={r.emoji}
                      accessibilityLabel={`${r.emoji} ${r.count}`}
                      onPress={() => onToggleReaction(r.emoji)}
                      style={[
                        styles.reactChip,
                        {
                          borderColor: r.mine ? ORANGE.solid : T.line,
                          backgroundColor: r.mine ? ORANGE.soft : T.surface,
                        },
                      ]}
                    >
                      <Text
                        style={[styles.reactChipText, { color: r.mine ? ORANGE.ink : T.muted }]}
                      >
                        {r.emoji} {r.count}
                      </Text>
                    </Touchable>
                  ))}
                </View>
              ) : null}
            </View>

            {/* actions — React opens the action sheet; Reply sets the reply target. ABOVE the
            time/read line. Hidden on compact reply rows (long-press still works). */}
            {!compact && !message.isDeleted && !message.pending && !locked ? (
              <View style={[styles.actions, { flexDirection: rowDir }]}>
                <Touchable
                  accessibilityLabel={t('discussions.react')}
                  onPress={onOpenActions}
                  style={styles.actionBtn}
                >
                  <Icon.smile size={13} color={T.mutedSoft} />
                  <Text style={styles.actionText}>{t('discussions.react')}</Text>
                </Touchable>
                <Touchable
                  accessibilityLabel={t('discussions.reply')}
                  onPress={onReply}
                  style={styles.actionBtn}
                >
                  <Icon.reply size={13} color={T.mutedSoft} />
                  <Text style={styles.actionText}>{t('discussions.reply')}</Text>
                </Touchable>
                {onTogglePin ? (
                  <Touchable
                    accessibilityLabel={
                      message.isPinned ? t('discussions.unpin') : t('discussions.pin')
                    }
                    onPress={onTogglePin}
                    style={styles.actionBtn}
                  >
                    {message.isPinned ? (
                      <Icon.pinFilled size={13} color={TEAL.solid} />
                    ) : (
                      <Icon.pin size={13} color={T.mutedSoft} />
                    )}
                    <Text
                      style={[styles.actionText, message.isPinned ? { color: TEAL.solid } : null]}
                    >
                      {message.isPinned ? t('discussions.unpin') : t('discussions.pin')}
                    </Text>
                  </Touchable>
                ) : null}
                {replyCount > 0 ? (
                  <Touchable
                    accessibilityLabel={t('discussions.reply')}
                    onPress={onToggleReplies ?? (() => undefined)}
                    style={styles.actionBtn}
                  >
                    <Icon.chat size={12} color={repliesExpanded ? ORANGE.solid : T.mutedSoft} />
                    <Text
                      style={[styles.actionText, repliesExpanded ? { color: ORANGE.solid } : null]}
                    >
                      {repliesExpanded
                        ? t('discussions.hide')
                        : replyCount === 1
                          ? t('discussions.replyOne', { count: replyCount })
                          : t('discussions.replyMany', { count: replyCount })}
                    </Text>
                  </Touchable>
                ) : null}
              </View>
            ) : null}

            {/* status line: time · read (own) / pending / failed — BELOW the actions.
            Hidden on compact reply rows. */}
            {compact ? null : message.failed ? (
              <Touchable
                accessibilityLabel={t('discussions.retry')}
                onPress={onRetry ?? (() => undefined)}
                style={styles.statusRow}
              >
                <Icon.x size={11} color={ST.danger} />
                <Text style={[styles.statusText, { color: ST.danger }]}>
                  {t('discussions.sendFailed')}
                </Text>
              </Touchable>
            ) : message.pending ? (
              <View style={styles.statusRow}>
                <Icon.clock size={11} color={T.mutedSoft} />
                <Text style={styles.statusText}>{t('discussions.sending')}</Text>
              </View>
            ) : isSelf && message.readBy != null && message.totalRecipients != null ? (
              // "time · N/M read" IS the read-receipts control (tap to open the sheet).
              <Touchable
                accessibilityLabel={t('discussions.readReceipts')}
                onPress={onOpenReceipts ?? (() => undefined)}
                style={styles.statusRow}
              >
                <Icon.checkCheck size={13} color={message.readBy > 0 ? TEAL.solid : T.mutedSoft} />
                <Text style={styles.statusText}>
                  {`${clockTime(message.createdAt)} · ${t('discussions.readCount', {
                    read: message.readBy,
                    total: message.totalRecipients,
                  })}`}
                </Text>
              </Touchable>
            ) : isSelf ? (
              <View style={styles.statusRow}>
                <Text style={styles.statusText}>{clockTime(message.createdAt)}</Text>
              </View>
            ) : null}
          </View>
        </Animated.View>
      </GestureDetector>
    </View>
  );
};

const styles = StyleSheet.create({
  swipeWrap: { justifyContent: 'center' },
  replyHint: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: MAX_SWIPE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  replyHintOwn: { right: 0 },
  replyHintOther: { left: 0 },
  replyHintCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: ORANGE.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  root: { flexDirection: 'row', gap: 10 },
  content: { flex: 1, minWidth: 0 },
  systemRow: { alignItems: 'center', paddingVertical: 2 },
  systemText: {
    fontFamily: FONTS.mono,
    fontSize: 10.5,
    // DISC_026: was `mutedSoft` (#8C8C84) — too faint to read on the pill; use the
    // darker `muted` so system notes ("X added Y") are legible.
    color: T.muted,
    textAlign: 'center',
    backgroundColor: T.surfaceAlt,
    paddingVertical: 4,
    paddingHorizontal: 12,
    borderRadius: 999,
    overflow: 'hidden',
  },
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
  edited: { fontFamily: FONTS.mono, fontSize: 9.5, color: T.mutedSoft, fontStyle: 'italic' },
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
  mention: {
    fontFamily: FONTS.sansBold,
    color: ORANGE.solid,
    backgroundColor: `${ORANGE.solid}1F`,
  },
  mentionSelf: {
    fontFamily: FONTS.sansBold,
    color: '#FFFFFF',
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  deletedBubble: { backgroundColor: T.surfaceAlt, borderWidth: 1, borderColor: T.line },
  deletedText: { fontFamily: FONTS.sans, fontSize: 13, color: T.mutedSoft, fontStyle: 'italic' },
  // Sits INSIDE the bubble and bleeds into its padding (negative margins), matching
  // the Faculty app — so an own-message quote reads white-on-plum, not white-on-page.
  quote: {
    marginTop: -4,
    marginBottom: 7,
    marginHorizontal: -7,
    borderLeftWidth: 3,
    borderTopRightRadius: 7,
    borderBottomRightRadius: 7,
    paddingVertical: 5,
    paddingHorizontal: 9,
  },
  quoteSelf: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderLeftColor: 'rgba(255,255,255,0.7)',
  },
  quoteOther: { backgroundColor: `${ORANGE.solid}12`, borderLeftColor: ORANGE.solid },
  quoteWho: { fontFamily: FONTS.sansBold, fontSize: 11 },
  quoteWhoSelf: { color: 'rgba(255,255,255,0.95)' },
  quoteWhoOther: { color: ORANGE.ink },
  quoteBody: { fontFamily: FONTS.sans, fontSize: 11.5, marginTop: 1, lineHeight: 15 },
  quoteBodySelf: { color: 'rgba(255,255,255,0.8)' },
  quoteBodyOther: { color: T.muted },
  attachments: { gap: 6 },
  attachmentsGap: { marginBottom: 6 },
  // Negative top margin lifts the chips so they straddle the bubble's bottom edge — about
  // half the chip sits on the message, half below (prototype parity).
  reactRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: -12, zIndex: 1 },
  reactChip: { borderWidth: 1, borderRadius: 999, paddingVertical: 2, paddingHorizontal: 8 },
  reactChipText: { fontFamily: FONTS.monoBold, fontSize: 11.5 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 5 },
  statusText: { fontFamily: FONTS.mono, fontSize: 10, color: T.mutedSoft },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 7 },
  actionBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  actionText: { fontFamily: FONTS.monoMedium, fontSize: 11.5, color: T.mutedSoft },
});
