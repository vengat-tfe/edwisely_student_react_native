// A channel thread: header (channel tile + members + info), the message list with
// reactions/replies, a bottom composer, and the channel-details overlay. Reaction and
// reply edits are optimistic/local (seeded from the fetched thread) — the prototype's
// interactions, ready to swap onto real mutations when the backend lands.
import { useEffect, useRef, useState } from 'react';
import { Dimensions, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardAvoidingView, KeyboardEvents } from 'react-native-keyboard-controller';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';

import { Loader, Touchable } from '@core/components';
import { useTranslation } from '@core/i18n';
import { showToast } from '@core/utils';

import { DetailsDrawer } from '../components/DetailsDrawer';
import { MessageActionSheet } from '../components/MessageActionSheet';
import { MessageBubble } from '../components/MessageBubble';
import { Icon } from '../Icons';
import { KIND_META } from '../constants';
import { useThread } from '../hooks/useDiscussions';
import { SELF_INITIALS } from '../services/discussionsApi';
import { FONTS, inkOn, PRIMARY, T, toneOf } from '../theme';
import type { DiscussionsStackParamList, ThreadPost } from '../types';

export const DiscussionThreadScreen = (): JSX.Element => {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { params } = useRoute<RouteProp<DiscussionsStackParamList, 'DiscussionThread'>>();
  const { channelId } = params;

  const threadQ = useThread(channelId);
  const [posts, setPosts] = useState<ThreadPost[]>([]);
  const [draft, setDraft] = useState('');
  const [myReacts, setMyReacts] = useState<Record<string, string | undefined>>({});
  const [detailsVisible, setDetailsVisible] = useState(false);
  // Action sheet + inline-reply composer are keyed by post id so the sheet's Reply
  // can open the right bubble's composer.
  const [sheetPostId, setSheetPostId] = useState<string | null>(null);
  const [replyOpenId, setReplyOpenId] = useState<string | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  const idRef = useRef(0);
  const seededRef = useRef<string | null>(null);
  // Mirrors replyOpenId for the keyboard listener (registered once).
  const replyOpenRef = useRef<string | null>(null);
  replyOpenRef.current = replyOpenId;
  // Robust reply-into-view: scroll using ACTUAL on-screen positions + the real
  // keyboard height (from the keyboard event), so it works regardless of how the
  // KeyboardAvoidingView resizes the layout.
  const scrollYRef = useRef(0); // current scroll offset
  const composerHRef = useRef(0); // main composer bar height
  const kbHeightRef = useRef(0); // live keyboard height (0 = closed)
  const rowRefs = useRef<Record<string, View | null>>({}); // each message block view
  // Set only when we DO want a jump to the newest message (initial load / main send),
  // so adding a reply mid-thread never yanks the view to the bottom.
  const wantEndRef = useRef(false);

  // Seed local posts from the fetched thread once per channel (no refetch clobber).
  useEffect(() => {
    if (threadQ.data && seededRef.current !== channelId) {
      setPosts(threadQ.data.posts);
      seededRef.current = channelId;
      wantEndRef.current = true; // land on the latest message on first paint
    }
  }, [threadQ.data, channelId]);

  // Scroll a message's reply area so the reply composer (bottom of the block) sits just
  // above the composer bar, keeping that message's replies visible above it. Only pulls
  // UP (delta > 0) — i.e. when the composer is hidden below the fold.
  const focusReply = (postId: string): void => {
    const row = rowRefs.current[postId];
    const kb = kbHeightRef.current;
    if (!row || kb === 0) return; // no keyboard yet → wait for keyboardDidShow
    row.measureInWindow((_x, y, _w, h) => {
      const screenH = Dimensions.get('window').height;
      // The composer bar floats just above the keyboard; keep the row's bottom 12px above it.
      const targetBottom = screenH - kb - composerHRef.current - 12;
      const delta = y + h - targetBottom;
      if (delta > 1) {
        scrollRef.current?.scrollTo({ y: scrollYRef.current + delta, animated: true });
      }
    });
  };

  // Track keyboard state. On show: focus the open reply composer, else keep the latest
  // messages visible above the keyboard (main composer).
  useEffect(() => {
    const show = KeyboardEvents.addListener('keyboardDidShow', (e) => {
      kbHeightRef.current = e.height;
      if (replyOpenRef.current != null) focusReply(replyOpenRef.current);
      else scrollRef.current?.scrollToEnd({ animated: true });
    });
    const hide = KeyboardEvents.addListener('keyboardDidHide', () => {
      kbHeightRef.current = 0;
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const nextId = (): string => {
    idRef.current += 1;
    return `local-${idRef.current}`;
  };

  const react = (postId: string, emoji: string): void => {
    setPosts((ps) =>
      ps.map((p) => {
        if (p.id !== postId) return p;
        const prev = myReacts[postId];
        const reacts = { ...p.reacts };
        if (prev) {
          reacts[prev] = Math.max(0, (reacts[prev] ?? 1) - 1);
          if (reacts[prev] === 0) delete reacts[prev];
        }
        if (prev !== emoji) reacts[emoji] = (reacts[emoji] ?? 0) + 1;
        return { ...p, reacts };
      }),
    );
    setMyReacts((m) => ({ ...m, [postId]: m[postId] === emoji ? undefined : emoji }));
  };

  const sendReply = (postId: string, body: string): void => {
    setPosts((ps) =>
      ps.map((p) =>
        p.id === postId
          ? {
              ...p,
              replyList: [
                ...p.replyList,
                {
                  id: nextId(),
                  who: t('discussions.roleYou'),
                  av: SELF_INITIALS,
                  role: 'self',
                  when: t('discussions.now'),
                  body,
                },
              ],
            }
          : p,
      ),
    );
  };

  const send = (): void => {
    const body = draft.trim();
    if (!body || threadQ.isPending) return;
    wantEndRef.current = true; // a new top-level message → land on it
    setPosts((p) => [
      ...p,
      {
        id: nextId(),
        who: t('discussions.roleYou'),
        av: SELF_INITIALS,
        role: 'self',
        when: t('discussions.now'),
        body,
        reacts: {},
        tone: 'orange',
        replyList: [],
      },
    ]);
    setDraft('');
  };

  const togglePin = (postId: string): void => {
    let nowPinned = false;
    setPosts((ps) =>
      ps.map((p) => {
        if (p.id !== postId) return p;
        nowPinned = !p.pinned;
        return { ...p, pinned: nowPinned };
      }),
    );
    showToast(nowPinned ? t('discussions.pinnedToast') : t('discussions.unpinnedToast'));
  };

  const copyText = (body: string): void => {
    void Clipboard.setStringAsync(body);
    showToast(t('discussions.copied'));
  };

  const channel = threadQ.data?.channel;
  const sheetPost = posts.find((p) => p.id === sheetPostId) ?? null;

  return (
    <View style={styles.screen}>
      <KeyboardAvoidingView style={styles.fill} behavior="padding">
        {/* header */}
        <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
          <Touchable
            accessibilityLabel={t('common.back')}
            onPress={() => navigation.goBack()}
            style={styles.hBtn}
          >
            <Icon.chevronLeft size={17} color={T.muted} />
          </Touchable>
          {channel ? (
            <>
              {/* Channel identity is NOT tappable — only the 3-dot opens the details. */}
              <View style={styles.hChannel}>
                <View style={[styles.hTile, { backgroundColor: toneOf(channel.tone).soft }]}>
                  {(() => {
                    const KindIcon = KIND_META[channel.kind].icon;
                    return <KindIcon size={18} color={toneOf(channel.tone).solid} />;
                  })()}
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.hName} numberOfLines={1}>
                    {channel.name}
                  </Text>
                  <Text style={styles.hSub}>
                    {t('discussions.membersCount', { count: channel.members })}
                  </Text>
                </View>
              </View>
              <Touchable
                accessibilityLabel={t('discussions.channelDetails')}
                onPress={() => setDetailsVisible(true)}
                style={styles.hBtn}
              >
                <Icon.info size={18} color={T.muted} />
              </Touchable>
            </>
          ) : (
            <View style={{ flex: 1 }} />
          )}
        </View>

        {threadQ.isPending ? (
          <View style={styles.center}>
            <Loader label={t('discussions.loadingThread')} color={PRIMARY} />
          </View>
        ) : (
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={styles.list}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            scrollEventThrottle={16}
            onScroll={(e) => {
              scrollYRef.current = e.nativeEvent.contentOffset.y;
            }}
            onContentSizeChange={() => {
              // Only jump to the end for an initial load / a new top-level message —
              // never when a reply was just added inline.
              if (wantEndRef.current) {
                wantEndRef.current = false;
                scrollRef.current?.scrollToEnd({ animated: true });
              }
            }}
          >
            {posts.map((p) => (
              <View
                key={p.id}
                ref={(r) => {
                  rowRefs.current[p.id] = r;
                }}
                onLayout={() => {
                  // The reply composer just grew this row → if the keyboard is already
                  // open (reply from an active main composer), pull it into view now.
                  if (replyOpenRef.current === p.id) focusReply(p.id);
                }}
              >
                <MessageBubble
                  post={p}
                  myReact={myReacts[p.id]}
                  onReact={(emoji) => react(p.id, emoji)}
                  onSendReply={(text) => sendReply(p.id, text)}
                  onOpenActions={() => setSheetPostId(p.id)}
                  replyOpen={replyOpenId === p.id}
                  onRequestReply={() => setReplyOpenId(p.id)}
                  onCloseReply={() => setReplyOpenId(null)}
                />
              </View>
            ))}
          </ScrollView>
        )}

        {/* composer — disabled until the thread has loaded so a message sent during the
            initial fetch can't be clobbered by the seed effect. */}
        <View
          style={[styles.composer, { paddingBottom: insets.bottom + 10 }]}
          onLayout={(e) => {
            composerHRef.current = e.nativeEvent.layout.height;
          }}
        >
          <TextInput
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={send}
            editable={!threadQ.isPending}
            placeholder={t('discussions.messagePlaceholder')}
            placeholderTextColor={T.mutedSoft}
            style={styles.composerInput}
          />
          <Touchable
            accessibilityLabel={t('discussions.messagePlaceholder')}
            onPress={send}
            style={[styles.composerSend, { opacity: draft.trim() && !threadQ.isPending ? 1 : 0.5 }]}
          >
            <Icon.arrowRight size={17} color={inkOn(PRIMARY)} />
          </Touchable>
        </View>
      </KeyboardAvoidingView>

      {channel ? (
        <DetailsDrawer
          channel={channel}
          info={threadQ.data!.info}
          visible={detailsVisible}
          onClose={() => setDetailsVisible(false)}
        />
      ) : null}

      <MessageActionSheet
        post={sheetPost}
        myReact={sheetPost ? myReacts[sheetPost.id] : undefined}
        onReact={(emoji) => {
          if (sheetPost) react(sheetPost.id, emoji);
          setSheetPostId(null);
        }}
        onReply={() => {
          setReplyOpenId(sheetPostId);
          setSheetPostId(null);
        }}
        onPin={() => {
          if (sheetPost) togglePin(sheetPost.id);
          setSheetPostId(null);
        }}
        onCopy={() => {
          if (sheetPost) copyText(sheetPost.body);
          setSheetPostId(null);
        }}
        onClose={() => setSheetPostId(null)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  fill: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  hBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hChannel: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 11, minWidth: 0 },
  hTile: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hName: { fontFamily: FONTS.sansBold, fontSize: 15, color: T.ink },
  hSub: { fontFamily: FONTS.mono, fontSize: 11, color: T.muted, marginTop: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 20, gap: 14 },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 14,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  composerInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 999,
    paddingVertical: 10,
    paddingHorizontal: 15,
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: T.ink,
    backgroundColor: T.bg,
  },
  composerSend: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: PRIMARY,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
