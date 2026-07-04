// Ticket detail — status + message thread + reply bar (open tickets only).
// 1:1 with the prototype (`view === 'ticket'`); reply uses local echo (no API).
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar, PageHeader, SendButton, StatusPill } from '../components';
import { HELP_TICKETS } from '../data/help';
import { FONTS, inkOn, T, TONE, TONE2, ticketStatusMeta } from '../theme';
import type { HelpStackParamList, TicketMessage } from '../types';

type Nav = NativeStackNavigationProp<HelpStackParamList, 'TicketDetail'>;
type Rt = RouteProp<HelpStackParamList, 'TicketDetail'>;

export const TicketDetailScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { ticketId } = useRoute<Rt>().params;
  const ticket = HELP_TICKETS.find((t) => t.id === ticketId);

  const [messages, setMessages] = useState<TicketMessage[]>(() => ticket?.messages ?? []);
  const [reply, setReply] = useState('');

  if (!ticket) return <View style={styles.fill} />;

  const st = ticketStatusMeta(ticket.status);

  const send = (): void => {
    const body = reply.trim();
    if (!body) return;
    setMessages((prev) => [...prev, { who: 'You', when: 'now', body }]);
    setReply('');
  };

  return (
    <KeyboardAvoidingView style={styles.fill} behavior="padding">
      <PageHeader
        topInset={insets.top}
        title={ticket.id}
        subtitle={ticket.subject}
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 24, gap: 12 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.metaRow}>
          <StatusPill label={st.label} fg={st.fg} bg={st.bg} rounded />
          <Text style={styles.metaText}>
            {ticket.cat} · updated {ticket.updated}
          </Text>
        </View>

        {messages.map((m, i) => {
          const staff = !!m.staff;
          return (
            <View
              key={`${m.who}-${i}`}
              style={[styles.msgRow, { flexDirection: staff ? 'row' : 'row-reverse' }]}
            >
              <Avatar initials={staff ? 'SP' : 'AM'} size={32} tone={staff ? TONE2 : TONE} />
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

      {ticket.status === 'open' ? (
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
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  metaText: { fontFamily: FONTS.mono, fontSize: 11.5, color: T.mutedSoft },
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
