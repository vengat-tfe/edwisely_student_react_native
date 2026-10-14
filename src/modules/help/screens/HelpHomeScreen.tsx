// Help Center home — quick actions, search, feature guides (by category) and an
// FAQ accordion. 1:1 with the prototype (section 15, `view === 'home'`).
import { useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';
import { useFeature } from '@core/hooks';
import { showToast } from '@core/utils';
import { GrievanceHelpEntry } from '@modules/grievances';

import { ChatDialog } from '../components/ChatDialog';
import { PageHeader, SecHead } from '../components';
import { HELP_DOCS, HELP_FAQS } from '../data/help';
import { useCreateTicket, useTicketsList } from '../hooks/useTickets';
import { useGuideMedia } from '../hooks/useGuideMedia';
import { mediaFor } from '../services/guideMedia';
import { Icon } from '../Icons';
import { RaiseTicketModal } from '../RaiseTicketModal';
import { FONTS, PRIMARY, T, TONE, TONE2, type Tone } from '../theme';
import type { HelpStackParamList, RaiseTicketDraft } from '../types';

type Nav = NativeStackNavigationProp<HelpStackParamList, 'HelpHome'>;

interface QuickAction {
  label: string;
  sub: string;
  icon: keyof typeof Icon;
  tone: Tone;
  onPress: () => void;
}

export const HelpHomeScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const attendanceOn = useFeature('attendance');
  const { tickets } = useTicketsList();
  const createTicket = useCreateTicket();
  const [q, setQ] = useState('');
  // Walkthrough videos for this college — empty until (and unless) the S3 listing lands.
  const media = useGuideMedia();
  const [openFaq, setOpenFaq] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  // Freshchat widget as a floating overlay popup (Faculty parity) — kept mounted so
  // the WebView PRELOADS in the background and opening is instant.
  const [chatOpen, setChatOpen] = useState(false);

  const handleRaise = (draft: RaiseTicketDraft): void => {
    setFormOpen(false);
    createTicket.mutate(draft, {
      onSuccess: (t) => navigation.navigate('TicketList', { raisedId: t.id }),
      onError: () => showToast('Could not raise the ticket. Please try again.'),
    });
  };

  const ql = q.trim().toLowerCase();
  // Hide the Attendance guide + its FAQ when the attendance feature is off (runtime + brand gate).
  const guides = attendanceOn
    ? HELP_DOCS
    : HELP_DOCS.filter((d) => d.guide !== 'student-attendance');
  const allFaqs = attendanceOn ? HELP_FAQS : HELP_FAQS.filter((f) => !/attendance/i.test(f.q));
  const docs = ql
    ? guides.filter((d) => `${d.title} ${d.desc} ${d.cat}`.toLowerCase().includes(ql))
    : guides;
  const faqs = ql ? allFaqs.filter((f) => `${f.q} ${f.a}`.toLowerCase().includes(ql)) : allFaqs;
  const cats = [...new Set(docs.map((d) => d.cat))];

  const actions: QuickAction[] = [
    {
      label: 'Chat with us',
      sub: 'Online now',
      icon: 'chat',
      tone: TONE2,
      onPress: () => setChatOpen(true),
    },
    {
      label: 'Raise a ticket',
      sub: 'Track to resolution',
      icon: 'docs',
      tone: TONE,
      onPress: () => setFormOpen(true),
    },
    {
      label: 'My tickets',
      sub: `${tickets.length} active`,
      icon: 'bell',
      tone: TONE2,
      onPress: () => navigation.navigate('TicketList'),
    },
    { label: 'Call support', sub: 'Mon–Fri, 9–6', icon: 'phone', tone: TONE, onPress: () => {} },
  ];

  const renderAction = (a: QuickAction): JSX.Element => {
    const AI = Icon[a.icon];
    return (
      <Touchable
        key={a.label}
        accessibilityLabel={a.label}
        onPress={a.onPress}
        style={styles.actionCard}
      >
        <View style={[styles.actionIcon, { backgroundColor: a.tone.soft }]}>
          <AI size={17} color={a.tone.solid} />
        </View>
        <Text style={styles.actionLabel}>{a.label}</Text>
        <Text style={styles.actionSub}>{a.sub}</Text>
      </Touchable>
    );
  };

  const noResults = ql.length > 0 && docs.length === 0 && faqs.length === 0;

  return (
    <View style={styles.fill}>
      <PageHeader
        topInset={insets.top}
        title="Help center"
        subtitle="Guides, answers and support — all in one place"
        onBack={() => navigation.getParent()?.goBack()}
      />
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 30, gap: 18 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Quick actions — 2×2 grid */}
        <View style={{ gap: 10 }}>
          {[0, 2].map((start) => (
            <View key={start} style={styles.actionRow}>
              {actions.slice(start, start + 2).map(renderAction)}
            </View>
          ))}
        </View>

        {/* College grievances — own module; renders only where the college has it on */}
        <GrievanceHelpEntry />

        {/* Search */}
        <View style={[styles.search, { borderColor: q ? PRIMARY : T.line }]}>
          <Icon.search size={16} color={T.mutedSoft} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Search guides and FAQs"
            placeholderTextColor={T.mutedSoft}
            style={styles.searchInput}
          />
        </View>

        {/* Feature guides */}
        <View>
          <SecHead
            label="Feature guides"
            eyebrow={
              ql
                ? `${docs.length} match${docs.length !== 1 ? 'es' : ''}`
                : `${HELP_DOCS.length} guides`
            }
          />
          {noResults ? (
            <View style={styles.noResults}>
              <Icon.search size={20} color={T.mutedSoft} />
              <Text style={styles.noResultsText}>No results for &quot;{q}&quot;</Text>
            </View>
          ) : null}
          {cats.map((cat) => (
            <View key={cat} style={{ marginBottom: 14 }}>
              <Text style={styles.catLabel}>{cat}</Text>
              <View style={{ gap: 8 }}>
                {docs
                  .filter((d) => d.cat === cat)
                  .map((d) => {
                    const DI = Icon[d.icon];
                    // Openable with a written guide OR a walkthrough video.
                    const soon = !d.guide && !mediaFor(media, d.title);
                    return (
                      <Touchable
                        key={d.title}
                        accessibilityLabel={d.title}
                        onPress={() =>
                          soon
                            ? showToast(`${d.title} — coming soon`)
                            : navigation.navigate('HelpGuide', {
                                guide: d.guide,
                                title: d.title,
                                desc: d.desc,
                              })
                        }
                        style={styles.docRow}
                      >
                        <View style={styles.docIcon}>
                          <DI size={16} color={T.muted} />
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.docTitle}>{d.title}</Text>
                          <Text style={styles.docDesc} numberOfLines={1}>
                            {d.desc}
                          </Text>
                        </View>
                        {soon ? (
                          <View style={styles.soonBadge}>
                            <Text style={styles.soonText}>SOON</Text>
                          </View>
                        ) : (
                          <Icon.chevronRight size={15} color={T.muted} />
                        )}
                      </Touchable>
                    );
                  })}
              </View>
            </View>
          ))}
        </View>

        {/* Frequently asked */}
        {faqs.length > 0 ? (
          <View>
            <SecHead
              label="Frequently asked"
              eyebrow={
                ql ? `${faqs.length} match${faqs.length !== 1 ? 'es' : ''}` : 'quick answers'
              }
            />
            <View style={{ gap: 8 }}>
              {faqs.map((f) => {
                const open = openFaq === f.q;
                return (
                  <View
                    key={f.q}
                    style={[styles.faqCard, { borderColor: open ? `${PRIMARY}44` : T.line }]}
                  >
                    <Touchable
                      accessibilityLabel={f.q}
                      onPress={() => setOpenFaq(open ? null : f.q)}
                      style={styles.faqHead}
                    >
                      <Icon.info size={15} color={open ? PRIMARY : T.mutedSoft} />
                      <Text style={styles.faqQ}>{f.q}</Text>
                      <Icon.chevronDown
                        size={16}
                        color={T.muted}
                        style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}
                      />
                    </Touchable>
                    {open ? <Text style={styles.faqA}>{f.a}</Text> : null}
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}
      </ScrollView>
      <RaiseTicketModal
        visible={formOpen}
        onClose={() => setFormOpen(false)}
        onSubmit={handleRaise}
      />
      {/* Persistent floating chat launcher — fixed bottom-right, doesn't scroll (Faculty parity). */}
      <Touchable
        accessibilityLabel="Chat with us"
        onPress={() => setChatOpen(true)}
        style={[styles.fab, { bottom: insets.bottom + 20 }]}
      >
        <Icon.chat size={24} color="#FFFFFF" />
      </Touchable>

      {/* Freshchat widget — floating popup overlay (last child = on top), Faculty parity. */}
      <ChatDialog visible={chatOpen} onClose={() => setChatOpen(false)} />
    </View>
  );
};

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: T.bg },
  fab: {
    position: 'absolute',
    right: 18,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: PRIMARY,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      android: { elevation: 6 },
      ios: {
        shadowColor: '#000',
        shadowOpacity: 0.2,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 3 },
      },
    }),
  },
  actionRow: { flexDirection: 'row', gap: 10 },
  actionCard: {
    flex: 1,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 15,
  },
  actionIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 9,
  },
  actionLabel: { fontFamily: FONTS.sansBold, fontSize: 13.5, color: T.ink },
  actionSub: { fontFamily: FONTS.sans, fontSize: 11.5, color: T.mutedSoft, marginTop: 1 },
  search: {
    height: 46,
    borderWidth: 1.5,
    borderRadius: 12,
    backgroundColor: T.surface,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    gap: 12,
  },
  searchInput: {
    flex: 1,
    fontFamily: FONTS.sans,
    fontSize: 14,
    color: T.ink,
    padding: 0,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  noResults: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: T.line,
    borderRadius: 14,
    padding: 26,
    alignItems: 'center',
  },
  noResultsText: { fontFamily: FONTS.sansSemibold, fontSize: 13.5, color: T.ink, marginTop: 9 },
  catLabel: {
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    color: T.mutedSoft,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  docRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  docIcon: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: T.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docTitle: { fontFamily: FONTS.sansSemibold, fontSize: 13.5, color: T.ink },
  docDesc: { fontFamily: FONTS.sans, fontSize: 11.5, color: T.mutedSoft, marginTop: 1 },
  soonBadge: {
    backgroundColor: T.surfaceAlt,
    borderRadius: 6,
    paddingVertical: 3,
    paddingHorizontal: 8,
  },
  soonText: {
    fontFamily: FONTS.monoBold,
    fontSize: 9,
    letterSpacing: 0.4,
    color: T.mutedSoft,
  },
  faqCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  faqHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  faqQ: { flex: 1, fontFamily: FONTS.sansSemibold, fontSize: 13.5, color: T.ink },
  faqA: {
    paddingLeft: 40,
    paddingRight: 14,
    paddingBottom: 14,
    fontFamily: FONTS.sans,
    fontSize: 13,
    lineHeight: 21,
    color: T.muted,
  },
});
