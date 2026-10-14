// "My grievances" — the student's grievances with a status filter. The grievance-only cut of
// the prototype's `renderTickets` (the App-support tickets are NOT part of this module).
import { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { ErrorState, Loader, Touchable } from '@core/components';
import { isOfflineError } from '@core/api';

import { AppHeader, Empty, Pill } from '../components/atoms';
import { FILTERS, LEVEL_SHORT, STATUS_META, categoryOf } from '../data';
import { useGrievanceGate } from '../hooks/useGrievanceGate';
import { useGrievances } from '../hooks/useGrievances';
import { Icon } from '../Icons';
import { C, FONTS, T } from '../theme';
import type { Grievance, GrievanceFilter, GrievancesStackParamList } from '../types';
import { grievanceSla, matchesFilter } from '../utils';

type Nav = NativeStackNavigationProp<GrievancesStackParamList, 'GrievanceList'>;

export const GrievanceListScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const { ready } = useGrievanceGate();
  const list = useGrievances(ready);
  const [filter, setFilter] = useState<GrievanceFilter>('all');

  const all = useMemo(() => list.data ?? [], [list.data]);
  const rows = useMemo(
    () =>
      all
        .filter((g) => matchesFilter(g, filter))
        // Open first, newest (lowest age) first — same ordering as the prototype.
        .sort(
          (a, b) =>
            Number(b.status !== 'closed') - Number(a.status !== 'closed') || a.ageDays - b.ageDays,
        ),
    [all, filter],
  );

  const header = (
    <AppHeader
      crumbs={['Help center']}
      title="My grievances"
      sub="Concerns you’ve raised with your college"
      onBack={() => navigation.getParent()?.goBack()}
      right={
        <Touchable
          accessibilityLabel="New grievance"
          onPress={() => navigation.navigate('GrievanceForm')}
          style={styles.newBtn}
        >
          <Icon.plus size={13} color="#FFFFFF" />
          <Text style={styles.newBtnText}>New</Text>
        </Touchable>
      }
    />
  );

  if (!ready || list.isPending) {
    return (
      <View style={styles.fill}>
        {header}
        <Loader fullscreen label="Loading your grievances…" labelStyle={styles.loaderLabel} />
      </View>
    );
  }

  if (list.isError) {
    return (
      <View style={styles.fill}>
        {header}
        {isOfflineError(list.error) ? null : (
          <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        )}
      </View>
    );
  }

  const count = (f: GrievanceFilter): number => all.filter((g) => matchesFilter(g, f)).length;

  return (
    <View style={styles.fill}>
      {header}
      {/* .sticky-tabs — stays pinned above the scrolling list */}
      <View style={styles.stickyTabs}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.fchips}
        >
          {FILTERS.map((f) => {
            const active = filter === f.key;
            return (
              <Touchable
                key={f.key}
                accessibilityLabel={f.label}
                onPress={() => setFilter(f.key)}
                style={[styles.fchip, active && styles.fchipActive]}
              >
                <Text style={[styles.fchipText, active && { color: '#FFFFFF' }]}>{f.label}</Text>
                <Text style={[styles.fchipN, active && { color: '#FFFFFF' }]}>{count(f.key)}</Text>
              </Touchable>
            );
          })}
        </ScrollView>
      </View>
      <ScrollView
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={list.isRefetching}
            onRefresh={() => void list.refetch()}
            tintColor={C.accent}
            colors={[C.accent]}
          />
        }
      >
        <View style={styles.list}>
          {rows.length ? (
            rows.map((g) => (
              <GrievanceCard
                key={g.id}
                g={g}
                onPress={() => navigation.navigate('GrievanceDetail', { id: g.id })}
              />
            ))
          ) : (
            <Empty text="Nothing here yet." />
          )}
        </View>
      </ScrollView>
    </View>
  );
};

// ── .asmt-card.tk ───────────────────────────────────────────────────
const GrievanceCard = ({ g, onPress }: { g: Grievance; onPress: () => void }): JSX.Element => {
  const s = grievanceSla(g);
  const c = categoryOf(g.category);
  const st = STATUS_META[g.status];
  const attn = g.status === 'info' || g.status === 'resolved';
  const done = g.actions.filter((a) => a.status === 'done').length;
  return (
    <Touchable
      accessibilityLabel={g.subject}
      onPress={onPress}
      style={[styles.card, attn && { borderColor: C.accent45 }]}
    >
      <View style={styles.acMeta}>
        <View style={styles.tkIco}>
          <Icon.scale size={15} color={C.accent} />
        </View>
        <Text style={styles.gvId}>{g.id}</Text>
        <Pill tone={st.tone} label={st.label} />
        {g.routedTo !== 'counsellor' ? <Icon.lock size={12} color={T.mutedSoft} /> : null}
      </View>
      <Text style={styles.acName}>{g.subject}</Text>
      <View style={styles.acFoot}>
        <Text style={styles.tkKind}>College grievance</Text>
        <Text style={styles.acFootText}>{c.label}</Text>
      </View>
      <View style={[styles.acFoot, { marginTop: 0 }]}>
        <Text style={styles.acFootText}>With {LEVEL_SHORT[g.level]}</Text>
        {g.actions.length ? (
          <Text style={styles.acFootText}>
            · {done}/{g.actions.length} actions done
          </Text>
        ) : null}
        {s?.over ? (
          <Text style={styles.overdue}>{s.kind === 'ack' ? 'No response yet' : 'Past target'}</Text>
        ) : null}
      </View>
    </Touchable>
  );
};

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: T.bg },
  loaderLabel: { fontFamily: FONTS.serif },

  // .header-new-btn
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 34,
    paddingHorizontal: 13,
    borderRadius: 9,
    backgroundColor: C.primary,
  },
  newBtnText: { fontFamily: FONTS.sansSemibold, fontSize: 13, color: '#FFFFFF' },

  // .sticky-tabs + .fchips + .fchip
  stickyTabs: {
    backgroundColor: 'rgba(250,248,244,0.94)',
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
  },
  fchips: {
    flexDirection: 'row',
    gap: 7,
    paddingTop: 10,
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  fchip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 13,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  fchipActive: { backgroundColor: T.ink, borderColor: T.ink },
  fchipText: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: T.muted },
  fchipN: { fontFamily: FONTS.monoBold, fontSize: 11, color: T.muted },

  // .a-body + .gv-list
  body: { paddingTop: 14, paddingHorizontal: 16, paddingBottom: 32 },
  list: { gap: 10 },

  // .asmt-card
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 15,
    gap: 7,
  },
  acMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
    paddingRight: 34,
  },
  tkIco: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: C.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gvId: { fontFamily: FONTS.monoBold, fontSize: 11, color: T.mutedSoft, letterSpacing: 0.3 },
  acName: {
    fontFamily: FONTS.serif,
    fontSize: 18,
    color: T.ink,
    letterSpacing: -0.3,
    lineHeight: 22,
  },
  acFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 3,
    flexWrap: 'wrap',
  },
  acFootText: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft, letterSpacing: 0.2 },
  tkKind: {
    fontFamily: FONTS.monoBold,
    fontSize: 12,
    color: C.accentInk,
    letterSpacing: 0.2,
  },
  overdue: {
    marginLeft: 'auto',
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    color: C.danger,
    letterSpacing: 0.2,
  },
});
