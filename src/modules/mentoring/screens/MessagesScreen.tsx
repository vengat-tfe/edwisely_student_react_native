// Mentor chat thread — 1:1 with the prototype's MessagesScreen().
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '@core/api';
import { EmptyState, ErrorState, Loader, Touchable } from '@core/components';
import { showToast } from '@core/utils';

import { Header, Icon } from '../components';
import {
  useMarkMessagesRead,
  useMentor,
  useMentorChangedRealtime,
  useMentoringThread,
  useSendMessage,
} from '../hooks/useMentoring';
import { chatDayLabel, sameChatDay } from '../services/mentoringApi';
import { C, FONTS, T } from '../theme';
import type { ChatMessage } from '../types';

export const MessagesScreen = (): JSX.Element => {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();

  // Refreshes mentor + everything scoped to it (tasks/meetings/thread/feed) the
  // instant the backend reassigns/unassigns this student's mentor — no manual
  // refresh needed.
  useMentorChangedRealtime();

  const mentorQ = useMentor();
  const threadQ = useMentoringThread();
  const sendMessage = useSendMessage();
  const markRead = useMarkMessagesRead();

  const [text, setText] = useState('');
  const scrollRef = useRef<ScrollView>(null);
  const didInitialScroll = useRef(false);

  // Clears the header's Messages badge on the screen underneath — fires once
  // per visit, mirroring web's "open the thread → mark read" behavior.
  useEffect(() => {
    markRead.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fire-once-on-mount by design
  }, []);

  // A mentor message that arrives WHILE the thread is open (live feed refetches the
  // thread) is already seen — re-mark read so the badge underneath doesn't go stale.
  const mentorMsgCount = threadQ.data?.filter((m) => m.who === 'mentor').length;
  const prevMentorMsgCount = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (mentorMsgCount == null) return;
    const prev = prevMentorMsgCount.current;
    prevMentorMsgCount.current = mentorMsgCount;
    if (prev != null && mentorMsgCount > prev) markRead.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- markRead identity is unstable
  }, [mentorMsgCount]);

  // A 404 on either query means no active mentor (never assigned, or just
  // unassigned) — a real state, not a load that will ever finish.
  const isNotFound = (e: unknown): boolean => e instanceof ApiError && e.kind === 'notFound';
  if (isNotFound(mentorQ.error) || isNotFound(threadQ.error)) {
    return (
      <View style={[styles.fill, { paddingTop: insets.top }]}>
        <EmptyState
          title="No active mentor assigned yet"
          body="Once a mentor is assigned to you, you can message them here."
          actionLabel="Go back"
          onAction={() => navigation.goBack()}
        />
      </View>
    );
  }
  const failed = mentorQ.isError ? mentorQ : threadQ.isError ? threadQ : null;
  if (failed && !(mentorQ.data && threadQ.data)) {
    return (
      <View style={[styles.fill, { paddingTop: insets.top }]}>
        <ErrorState
          error={failed.error}
          onRetry={() => {
            void mentorQ.refetch();
            void threadQ.refetch();
          }}
        />
      </View>
    );
  }
  if (!mentorQ.data || !threadQ.data) {
    return (
      <View style={styles.fill}>
        <Loader />
      </View>
    );
  }

  const mentor = mentorQ.data;
  const thread = threadQ.data;

  const send = (): void => {
    const value = text.trim();
    if (!value) return;
    setText('');
    sendMessage.mutate(value, {
      onError: (error) => {
        // Don't lose what they typed just because the send failed.
        setText(value);
        // A 404 here specifically means the mentor backing this screen's stale
        // cache was unassigned/reassigned server-side since the mentor query
        // last ran — refetch so the screen falls into its "No mentor assigned
        // yet" / new-mentor state instead of leaving the old mentor showing.
        if (error instanceof ApiError && error.kind === 'notFound') {
          void mentorQ.refetch();
          showToast('Your mentor has changed — refreshing your mentor info');
        }
      },
    });
  };

  return (
    <KeyboardAvoidingView style={styles.fill} behavior="padding">
      <Header
        title={mentor.name}
        subtitle={mentor.role}
        onBack={() => navigation.goBack()}
        topInset={insets.top}
        right={
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{mentor.avatar}</Text>
          </View>
        }
      />
      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        onContentSizeChange={() => {
          scrollRef.current?.scrollToEnd({ animated: didInitialScroll.current });
          didInitialScroll.current = true;
        }}
      >
        {thread.map((m: ChatMessage, i: number) => {
          const mine = m.who === 'you';
          const prev = thread[i - 1];
          // A divider before the first message of each IST day.
          const showDay = !!m.at && (!prev?.at || !sameChatDay(prev.at, m.at));
          return (
            <View key={m.id} style={{ gap: 10 }}>
              {showDay ? (
                <View style={styles.dayDivider}>
                  <View style={styles.dayLine} />
                  <Text style={styles.dayLabel}>{chatDayLabel(m.at!)}</Text>
                  <View style={styles.dayLine} />
                </View>
              ) : null}
              <View style={[styles.msgRow, { justifyContent: mine ? 'flex-end' : 'flex-start' }]}>
                <View
                  style={[
                    styles.bubble,
                    mine
                      ? { backgroundColor: C.plum.solid, borderBottomRightRadius: 4 }
                      : {
                          backgroundColor: T.surface,
                          borderWidth: 1,
                          borderColor: T.line,
                          borderBottomLeftRadius: 4,
                        },
                  ]}
                >
                  <Text style={[styles.msgText, { color: mine ? '#fff' : T.ink }]}>{m.text}</Text>
                  <Text
                    style={[
                      styles.msgWhen,
                      {
                        color: mine ? 'rgba(255,255,255,0.75)' : T.mutedSoft,
                        textAlign: mine ? 'right' : 'left',
                      },
                    ]}
                  >
                    {m.when}
                  </Text>
                </View>
              </View>
            </View>
          );
        })}
      </ScrollView>

      <View style={[styles.composer, { paddingBottom: 12 + insets.bottom }]}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={`Message Dr. ${mentor.name.split(' ').slice(-1)[0]}…`}
          placeholderTextColor={T.mutedSoft}
          style={styles.input}
          multiline
          returnKeyType="send"
          onSubmitEditing={send}
        />
        <Touchable
          accessibilityLabel="Send"
          onPress={send}
          disabled={!text.trim()}
          style={[styles.sendBtn, { opacity: text.trim() ? 1 : 0.5 }]}
        >
          <Icon.send size={16} color="#fff" />
        </Touchable>
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: T.bg },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 38,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 14, fontFamily: FONTS.sansBold, color: C.plum.ink },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, gap: 10 },
  msgRow: { flexDirection: 'row' },
  dayDivider: { flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 4 },
  dayLine: { flex: 1, height: 1, backgroundColor: T.lineSoft },
  dayLabel: { fontSize: 10.5, fontFamily: FONTS.monoBold, color: T.mutedSoft },
  bubble: { maxWidth: '78%', paddingVertical: 9, paddingHorizontal: 13, borderRadius: 14 },
  msgText: { fontSize: 13.5, lineHeight: 19 },
  msgWhen: { fontSize: 9.5, fontFamily: FONTS.mono, marginTop: 3 },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 9,
    paddingTop: 12,
    paddingHorizontal: 14,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    fontSize: 13.5,
    color: T.ink,
    backgroundColor: T.bg,
    maxHeight: 100,
  },
  sendBtn: {
    width: 44,
    height: 42,
    borderRadius: 10,
    backgroundColor: C.plum.solid,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
