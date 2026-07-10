// Discussions home — a Channels tab (search + course/club/event sections) and a
// "My requests" tab (request-a-channel form + your requests). Tapping a channel opens
// its thread. Server data via TanStack Query; failures surface via the global popup.
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Loader, Touchable } from '@core/components';
import { useTranslation } from '@core/i18n';
import { showToast } from '@core/utils';

import { ChannelRow } from '../components/ChannelRow';
import { PageHeader } from '../components/common';
import { RequestCard } from '../components/RequestCard';
import { RequestForm } from '../components/RequestForm';
import { Icon } from '../Icons';
import { GROUP_ORDER, KIND_META } from '../constants';
import { useChannels, usePeople, useRequests, useSubmitRequest } from '../hooks/useDiscussions';
import { FONTS, inkOn, PRIMARY, T } from '../theme';
import type { ChannelRequestInput, DiscussionsStackParamList } from '../types';

type Tab = 'channels' | 'requests';
type Nav = NativeStackNavigationProp<DiscussionsStackParamList>;

export const DiscussionsScreen = (): JSX.Element => {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();

  const [tab, setTab] = useState<Tab>('channels');
  const [query, setQuery] = useState('');
  const [reqOpen, setReqOpen] = useState(false);

  const channelsQ = useChannels();
  const requestsQ = useRequests();
  const peopleQ = usePeople(reqOpen);
  const submit = useSubmitRequest();

  const channels = channelsQ.data ?? [];
  const requests = requestsQ.data ?? [];

  const filtered = channels.filter(
    (c) => !query.trim() || c.name.toLowerCase().includes(query.toLowerCase()),
  );
  const noMatches = filtered.length === 0;

  const onSubmit = (input: ChannelRequestInput): void => {
    submit.mutate(input, {
      onSuccess: () => {
        setReqOpen(false);
        showToast(t('discussions.requestSubmitted'));
      },
    });
  };

  const tabs: { k: Tab; label: string; count?: number }[] = [
    { k: 'channels', label: t('discussions.tabChannels') },
    { k: 'requests', label: t('discussions.tabRequests'), count: requests.length },
  ];

  return (
    <View style={styles.screen}>
      <PageHeader
        title={t('discussions.title')}
        subtitle={t('discussions.subtitle')}
        onBack={() => navigation.goBack()}
        topInset={insets.top}
      />

      {/* segmented tabs */}
      <View style={styles.tabsWrap}>
        <View style={styles.tabs}>
          {tabs.map((tb) => {
            const on = tab === tb.k;
            return (
              <Touchable
                key={tb.k}
                accessibilityLabel={tb.label}
                onPress={() => setTab(tb.k)}
                style={[styles.tab, on ? styles.tabOn : null]}
              >
                <Text
                  style={[
                    styles.tabText,
                    {
                      color: on ? T.ink : T.muted,
                      fontFamily: on ? FONTS.sansSemibold : FONTS.sansMedium,
                    },
                  ]}
                >
                  {tb.label}
                </Text>
                {tb.count != null ? (
                  <Text style={[styles.tabCount, { color: on ? PRIMARY : T.mutedSoft }]}>
                    {tb.count}
                  </Text>
                ) : null}
              </Touchable>
            );
          })}
        </View>
      </View>

      {channelsQ.isPending ? (
        <View style={styles.center}>
          <Loader label={t('discussions.loading')} color={PRIMARY} />
        </View>
      ) : (
        <KeyboardAwareScrollView
          bottomOffset={24}
          contentContainerStyle={styles.body}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {tab === 'channels' ? (
            <>
              <View style={styles.searchWrap}>
                <Icon.search size={15} color={T.mutedSoft} style={styles.searchIcon} />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder={t('discussions.searchChannels')}
                  placeholderTextColor={T.mutedSoft}
                  style={styles.searchInput}
                />
              </View>

              {noMatches ? (
                <View style={styles.emptyBlock}>
                  <Text style={styles.emptyTitle}>{t('discussions.noChannelsTitle')}</Text>
                  <Text style={styles.emptyBody}>{t('discussions.noChannelsBody')}</Text>
                </View>
              ) : (
                GROUP_ORDER.map((kind) => {
                  const list = filtered.filter((c) => c.kind === kind);
                  if (list.length === 0) return null;
                  const GroupIcon = KIND_META[kind].icon;
                  return (
                    <View key={kind} style={styles.group}>
                      <View style={styles.groupHead}>
                        <GroupIcon size={14} color={KIND_META[kind].tone.solid} />
                        <Text style={styles.groupTitle}>{t(KIND_META[kind].groupKey)}</Text>
                        <Text style={styles.groupCount}>{list.length}</Text>
                      </View>
                      <View style={{ gap: 9 }}>
                        {list.map((c) => (
                          <ChannelRow
                            key={c.id}
                            channel={c}
                            onPress={() =>
                              navigation.navigate('DiscussionThread', { channelId: c.id })
                            }
                          />
                        ))}
                      </View>
                    </View>
                  );
                })
              )}
            </>
          ) : (
            <>
              <Touchable
                accessibilityLabel={t('discussions.requestNew')}
                onPress={() => setReqOpen((v) => !v)}
                style={styles.requestBtn}
              >
                <Icon.plus size={15} color={inkOn(PRIMARY)} />
                <Text style={styles.requestBtnText}>{t('discussions.requestNew')}</Text>
              </Touchable>

              {reqOpen ? (
                <RequestForm
                  people={peopleQ.data ?? []}
                  submitting={submit.isPending}
                  onSubmit={onSubmit}
                  onCancel={() => setReqOpen(false)}
                />
              ) : null}

              <Text style={styles.yourRequests}>{t('discussions.yourRequests')}</Text>

              {requestsQ.isPending ? (
                <View style={styles.center}>
                  <Loader color={PRIMARY} />
                </View>
              ) : requests.length === 0 ? (
                <View style={styles.emptyBlock}>
                  <Text style={styles.emptyTitle}>{t('discussions.noRequestsTitle')}</Text>
                  <Text style={styles.emptyBody}>{t('discussions.noRequestsBody')}</Text>
                </View>
              ) : (
                <View style={{ gap: 9 }}>
                  {requests.map((r) => (
                    <RequestCard key={r.id} request={r} />
                  ))}
                </View>
              )}
            </>
          )}
        </KeyboardAwareScrollView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  tabsWrap: { paddingHorizontal: 16, paddingTop: 11, paddingBottom: 6 },
  tabs: {
    flexDirection: 'row',
    gap: 4,
    backgroundColor: T.surfaceAlt,
    padding: 4,
    borderRadius: 10,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 8,
  },
  tabOn: {
    backgroundColor: T.surface,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  tabText: { fontSize: 13 },
  tabCount: { fontFamily: FONTS.mono, fontSize: 11.5 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 60 },
  body: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 30, gap: 18 },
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
  group: { gap: 10 },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  groupTitle: { fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink },
  groupCount: { marginLeft: 'auto', fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft },
  requestBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: PRIMARY,
    height: 44,
    borderRadius: 9,
  },
  requestBtnText: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: inkOn(PRIMARY) },
  yourRequests: {
    fontFamily: FONTS.monoBold,
    fontSize: 10.5,
    color: T.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  emptyBlock: { alignItems: 'center', justifyContent: 'center', paddingVertical: 40, gap: 6 },
  emptyTitle: { fontFamily: FONTS.serif, fontSize: 18, color: T.ink, textAlign: 'center' },
  emptyBody: { fontFamily: FONTS.sans, fontSize: 13, color: T.muted, textAlign: 'center' },
});
