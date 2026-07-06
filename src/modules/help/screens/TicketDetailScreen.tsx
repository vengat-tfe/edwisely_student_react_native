// Ticket detail — status + message thread + reply bar (open tickets only).
// 1:1 with the prototype (`view === 'ticket'`); now Freshdesk-backed: the thread
// polls, reply/close go through the real API (with optimistic updates).
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { KeyboardAvoidingView, KeyboardEvents } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';
import { showToast } from '@core/utils';

import { Avatar, PageHeader, SendButton, StatusPill } from '../components';
import { useCloseTicket, useReplyTicket, useTicketDetail } from '../hooks/useTickets';
import { Icon } from '../Icons';
import { FONTS, inkOn, PRIMARY, T, TONE, TONE2, ticketStatusMeta } from '../theme';
import type { HelpStackParamList } from '../types';

type Nav = NativeStackNavigationProp<HelpStackParamList, 'TicketDetail'>;
type Rt = RouteProp<HelpStackParamList, 'TicketDetail'>;

export const TicketDetailScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { numericId, subject } = useRoute<Rt>().params;

  // Poll every 15s so agent replies show up without leaving the screen.
  const { data: ticket, isLoading } = useTicketDetail(numericId, { refetchInterval: 15_000 });
  const replyMutation = useReplyTicket(numericId);
  const closeMutation = useCloseTicket(numericId);
  const [reply, setReply] = useState('');

  // Keep the thread pinned to the newest message: jump to the bottom on first
  // load, animate for messages added afterwards (a refetch or the optimistic
  // reply grow the content, firing onContentSizeChange), and scroll on the
  // keyboard-show event (the list doesn't resize then, so it wouldn't fire).
  const scrollRef = useRef<ScrollView>(null);
  const didInitialScroll = useRef(false);
  useEffect(() => {
    const sub = KeyboardEvents.addListener('keyboardDidShow', () => {
      scrollRef.current?.scrollToEnd({ animated: true });
    });
    return () => sub.remove();
  }, []);

  const send = (): void => {
    const body = reply.trim();
    if (!body) return;
    setReply('');
    replyMutation.mutate(
      { body },
      { onError: () => showToast('Reply failed to send. Please try again.') },
    );
  };

  if (isLoading && !ticket) {
    return (
      <View style={styles.fill}>
        <PageHeader
          topInset={insets.top}
          title={`TK-${numericId}`}
          subtitle={subject}
          onBack={() => navigation.goBack()}
        />
        <View style={styles.center}>
          <ActivityIndicator color={PRIMARY} />
        </View>
      </View>
    );
  }

  if (!ticket) {
    return (
      <View style={styles.fill}>
        <PageHeader
          topInset={insets.top}
          title={`TK-${numericId}`}
          subtitle={subject}
          onBack={() => navigation.goBack()}
        />
        <View style={styles.center}>
          <Text style={styles.emptyText}>This ticket could not be loaded.</Text>
        </View>
      </View>
    );
  }

  const st = ticketStatusMeta(ticket.status);
  const isOpen = ticket.status !== 'resolved';

  return (
    <KeyboardAvoidingView style={styles.fill} behavior="padding">
      <PageHeader
        topInset={insets.top}
        title={ticket.id}
        subtitle={ticket.subject}
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={{ padding: 16, paddingBottom: 24, gap: 12 }}
        showsVerticalScrollIndicator={false}
        onContentSizeChange={() => {
          scrollRef.current?.scrollToEnd({ animated: didInitialScroll.current });
          didInitialScroll.current = true;
        }}
      >
        <View style={styles.metaRow}>
          <StatusPill label={st.label} fg={st.fg} bg={st.bg} rounded />
          <Text style={styles.metaText}>
            {ticket.cat} · updated {ticket.updated}
          </Text>
          {isOpen ? (
            <Touchable
              accessibilityLabel="Close ticket"
              onPress={() =>
                closeMutation.mutate(undefined, {
                  onError: () => showToast('Could not close the ticket.'),
                })
              }
              style={styles.closeChip}
            >
              <Icon.check size={13} color={T.muted} />
              <Text style={styles.closeChipText}>Close</Text>
            </Touchable>
          ) : null}
        </View>

        {ticket.messages.map((m, i) => {
          const staff = !!m.staff;
          return (
            <View
              key={`${m.who}-${i}`}
              style={[styles.msgRow, { flexDirection: staff ? 'row' : 'row-reverse' }]}
            >
              <Avatar initials={staff ? 'SP' : 'ME'} size={32} tone={staff ? TONE2 : TONE} />
              <View style={styles.msgBody}>
                <View style={[styles.msgHead, { flexDirection: staff ? 'row' : 'row-reverse' }]}>
                  <Text style={styles.msgWho}>{m.who}</Text>
                  <Text style={styles.msgWhen}>{m.when}</Text>
                </View>
                <View
                  style={[
                    styles.bubble,
                    staff
                      ? { backgroundColor: T.surface, borderWidth: 1, borderColor: T.line }
                      : { backgroundColor: TONE.solid },
                  ]}
                >
                  <Text style={[styles.bubbleText, { color: staff ? T.ink : inkOn(TONE.solid) }]}>
                    {m.body}
                  </Text>
                </View>
              </View>
            </View>
          );
        })}
      </ScrollView>

      {isOpen ? (
        <View style={[styles.replyBar, { paddingBottom: 10 + insets.bottom }]}>
          <TextInput
            value={reply}
            onChangeText={setReply}
            placeholder="Write a reply…"
            placeholderTextColor={T.mutedSoft}
            style={styles.replyInput}
            returnKeyType="send"
            onSubmitEditing={send}
          />
          <SendButton onPress={send} tone={TONE} />
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: T.bg },
  scroll: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  emptyText: { fontFamily: FONTS.sans, fontSize: 13.5, color: T.muted, textAlign: 'center' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  metaText: { flex: 1, fontFamily: FONTS.mono, fontSize: 11.5, color: T.mutedSoft },
  closeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 10,
    backgroundColor: T.surface,
  },
  closeChipText: { fontFamily: FONTS.sansSemibold, fontSize: 11.5, color: T.muted },
  msgRow: { alignItems: 'flex-start', gap: 10 },
  msgBody: { maxWidth: '80%' },
  msgHead: { alignItems: 'center', gap: 7, marginBottom: 3 },
  msgWho: { fontFamily: FONTS.sansBold, fontSize: 12.5, color: T.ink },
  msgWhen: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.mutedSoft },
  bubble: { borderRadius: 13, paddingVertical: 10, paddingHorizontal: 13 },
  bubbleText: { fontFamily: FONTS.sans, fontSize: 13.5, lineHeight: 20 },
  replyBar: {
    flexShrink: 0,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
    paddingTop: 10,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  replyInput: {
    flex: 1,
    height: 42,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 999,
    paddingHorizontal: 16,
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: T.ink,
    backgroundColor: T.bg,
    padding: 0,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
});
