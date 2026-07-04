// Support chat — greeting bubble + message input. 1:1 with the prototype
// (`view === 'chat'`); sending uses local echo + a canned reply (no API).
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { SendButton } from '../components';
import { Icon } from '../Icons';
import { FONTS, inkOn, ST, T, TONE2 } from '../theme';
import type { HelpStackParamList } from '../types';

type Nav = NativeStackNavigationProp<HelpStackParamList, 'SupportChat'>;

interface ChatMessage {
  from: 'support' | 'me';
  text: string;
}

const CANNED_REPLY = 'Thanks for reaching out! A support specialist will be with you shortly.';

export const SupportChatScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const [text, setText] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    { from: 'support', text: 'Hi Aarav! 👋 How can we help you today?' },
  ]);

  const send = (): void => {
    const body = text.trim();
    if (!body) return;
    setMessages((prev) => [
      ...prev,
      { from: 'me', text: body },
      { from: 'support', text: CANNED_REPLY },
    ]);
    setText('');
  };

  return (
    <KeyboardAvoidingView style={styles.fill} behavior="padding">
      {/* Custom header */}
      <View style={[styles.header, { paddingTop: 12 + insets.top }]}>
        <Touchable
          accessibilityLabel="Back"
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
        >
          <Icon.chevronLeft size={17} color={T.muted} />
        </Touchable>
        <View style={styles.headerIcon}>
          <Icon.chat size={16} color={TONE2.solid} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.headerTitle}>Support chat</Text>
          <Text style={styles.headerStatus}>● Online · replies in ~2 min</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 10 }}
        showsVerticalScrollIndicator={false}
      >
        {messages.map((m, i) => {
          const mine = m.from === 'me';
          return (
            <View
              key={i}
              style={[
                styles.bubble,
                mine
                  ? { alignSelf: 'flex-end', backgroundColor: TONE2.solid }
                  : {
                      alignSelf: 'flex-start',
                      backgroundColor: T.surface,
                      borderWidth: 1,
                      borderColor: T.line,
                    },
              ]}
            >
              <Text style={[styles.bubbleText, { color: mine ? inkOn(TONE2.solid) : T.ink }]}>
                {m.text}
              </Text>
            </View>
          );
        })}
      </ScrollView>

      <View style={[styles.inputBar, { paddingBottom: 10 + insets.bottom }]}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Type a message…"
          placeholderTextColor={T.mutedSoft}
          style={styles.input}
          returnKeyType="send"
          onSubmitEditing={send}
        />
        <SendButton onPress={send} tone={TONE2} />
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: T.bg },
  header: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingBottom: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: TONE2.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontFamily: FONTS.sansBold, fontSize: 14.5, color: T.ink },
  headerStatus: { fontFamily: FONTS.mono, fontSize: 10.5, color: ST.success, marginTop: 1 },
  bubble: {
    maxWidth: '85%',
    borderRadius: 13,
    paddingVertical: 11,
    paddingHorizontal: 13,
  },
  bubbleText: { fontFamily: FONTS.sans, fontSize: 13.5, lineHeight: 20 },
  inputBar: {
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
  input: {
    flex: 1,
    height: 42,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 999,
    paddingHorizontal: 15,
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: T.ink,
    backgroundColor: T.bg,
    padding: 0,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
});
