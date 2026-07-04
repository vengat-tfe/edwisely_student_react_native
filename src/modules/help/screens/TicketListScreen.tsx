// My tickets — list of support tickets. 1:1 with the prototype (`view === 'tickets'`).
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { PageHeader, PrimaryButton, StatusPill } from '../components';
import { HELP_TICKETS } from '../data/help';
import { Icon } from '../Icons';
import { FONTS, T, ticketStatusMeta } from '../theme';
import type { HelpStackParamList } from '../types';

type Nav = NativeStackNavigationProp<HelpStackParamList, 'TicketList'>;

export const TicketListScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();

  return (
    <View style={styles.fill}>
      <PageHeader
        topInset={insets.top}
        title="My tickets"
        subtitle="Track and respond to your support requests"
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24 }}
        showsVerticalScrollIndicator={false}
      >
        <PrimaryButton
          label="Raise a ticket"
          leftIcon="plus"
          onPress={() => {}}
          style={{ marginBottom: 14 }}
        />
        <View style={{ gap: 9 }}>
          {HELP_TICKETS.map((t) => {
            const st = ticketStatusMeta(t.status);
            return (
              <Touchable
                key={t.id}
                accessibilityLabel={t.subject}
                onPress={() => navigation.navigate('TicketDetail', { ticketId: t.id })}
                style={styles.card}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={styles.idRow}>
                    <Text style={styles.id}>{t.id}</Text>
                    <StatusPill label={st.label} fg={st.fg} bg={st.bg} />
                  </View>
                  <Text style={styles.subject}>{t.subject}</Text>
                  <Text style={styles.meta}>
                    {t.cat} · updated {t.updated}
                  </Text>
                </View>
                <Icon.chevronRight size={16} color={T.muted} />
              </Touchable>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: T.bg },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 13,
    paddingVertical: 14,
    paddingHorizontal: 15,
  },
  idRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  id: { fontFamily: FONTS.mono, fontSize: 11.5, color: T.mutedSoft },
  subject: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: T.ink, marginTop: 3 },
  meta: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft, marginTop: 2 },
});
