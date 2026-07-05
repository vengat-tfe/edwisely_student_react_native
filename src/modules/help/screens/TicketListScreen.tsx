// My tickets — list of support tickets. 1:1 with the prototype (`view === 'tickets'`).
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';
import { showToast } from '@core/utils';

import { PageHeader, PrimaryButton, StatusPill } from '../components';
import { useCreateTicket, useTicketsList } from '../hooks/useTickets';
import { Icon } from '../Icons';
import { RaiseTicketModal } from '../RaiseTicketModal';
import { FONTS, PRIMARY, ST, T, ticketStatusMeta } from '../theme';
import type { HelpStackParamList, RaiseTicketDraft } from '../types';

type Nav = NativeStackNavigationProp<HelpStackParamList, 'TicketList'>;
type Rt = RouteProp<HelpStackParamList, 'TicketList'>;

export const TicketListScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { tickets, isLoading, isError, configured, hasEmail } = useTicketsList();
  const createTicket = useCreateTicket();
  const routeRaisedId = useRoute<Rt>().params?.raisedId ?? null;
  const [raisedId, setRaisedId] = useState<string | null>(routeRaisedId);
  const [formOpen, setFormOpen] = useState(false);

  // Reflect a ticket raised from the Home screen (arrives as a route param).
  useEffect(() => {
    if (routeRaisedId) setRaisedId(routeRaisedId);
  }, [routeRaisedId]);

  const handleRaise = (draft: RaiseTicketDraft): void => {
    setFormOpen(false);
    createTicket.mutate(draft, {
      onSuccess: (t) => setRaisedId(t.id),
      onError: () => showToast('Could not raise the ticket. Please try again.'),
    });
  };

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
          onPress={() => setFormOpen(true)}
          style={{ marginBottom: 14 }}
        />
        {raisedId ? (
          <View style={styles.banner}>
            <Icon.check size={15} color={ST.success} />
            <Text style={styles.bannerText}>
              Ticket <Text style={styles.bannerId}>{raisedId}</Text> raised — we&#39;ll email you
              when support responds.
            </Text>
          </View>
        ) : null}
        {isLoading ? (
          <View style={styles.stateWrap}>
            <ActivityIndicator color={PRIMARY} />
          </View>
        ) : !configured || !hasEmail ? (
          <View style={styles.stateWrap}>
            <Icon.info size={20} color={T.mutedSoft} />
            <Text style={styles.stateText}>
              {configured
                ? 'Sign in to view your support tickets.'
                : 'Support is not available right now.'}
            </Text>
          </View>
        ) : isError ? (
          <View style={styles.stateWrap}>
            <Icon.info size={20} color={T.mutedSoft} />
            <Text style={styles.stateText}>Could not load your tickets. Pull to retry.</Text>
          </View>
        ) : tickets.length === 0 ? (
          <View style={styles.stateWrap}>
            <Icon.docs size={20} color={T.mutedSoft} />
            <Text style={styles.stateText}>No tickets yet — raise one above to get started.</Text>
          </View>
        ) : (
          <View style={{ gap: 9 }}>
            {tickets.map((t) => {
              const st = ticketStatusMeta(t.status);
              return (
                <Touchable
                  key={t.numericId}
                  accessibilityLabel={t.subject}
                  onPress={() =>
                    navigation.navigate('TicketDetail', {
                      numericId: t.numericId,
                      subject: t.subject,
                    })
                  }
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
        )}
      </ScrollView>
      <RaiseTicketModal
        visible={formOpen}
        onClose={() => setFormOpen(false)}
        onSubmit={handleRaise}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: T.bg },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: ST.successSoft,
    borderWidth: 1,
    borderColor: `${ST.success}44`,
    borderRadius: 11,
    paddingVertical: 10,
    paddingHorizontal: 13,
    marginBottom: 12,
  },
  bannerText: { flex: 1, fontFamily: FONTS.sans, fontSize: 12.5, lineHeight: 18, color: T.ink },
  bannerId: { fontFamily: FONTS.sansBold },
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
  stateWrap: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: T.line,
    borderRadius: 14,
    padding: 26,
    alignItems: 'center',
    gap: 9,
  },
  stateText: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    lineHeight: 19,
    color: T.muted,
    textAlign: 'center',
  },
});
