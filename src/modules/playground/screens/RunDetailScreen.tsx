// One run, in detail — the prototype's `PgmHistory`.
//
// A four-cell metric strip, then Code | Input | Output over the snapshot this run was made from.
// Restore is the point of the screen: it puts that exact code back, after snapshotting whatever
// is in the editor now, so nothing is ever lost by going back in time.
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { Touchable } from '@core/components';
import { showConfirm, showToast } from '@core/utils';
import { useAppDispatch, useAppSelector } from '@store/hooks';

import { Icon } from '../Icons';
import { langOf } from '../constants';
import {
  Card,
  Eyebrow,
  MonoBlock,
  PageHeader,
  PrimaryButton,
  Segmented,
  VerdictChip,
} from '../components';
import {
  addHistory,
  addSnippet,
  openSnippet,
  patchSnippet,
  removeHistory,
  selectPlaygroundState,
} from '../store/slice';
import { ED, FONTS, ST, T, TONE } from '../theme';
import type { PlaygroundStackParamList, Snippet } from '../types';
import { lineDiff, nbCode, newCell, newSnippet, pgId, when } from '../utils';

type Nav = NativeStackNavigationProp<PlaygroundStackParamList>;
type Tab = 'code' | 'input' | 'output';

export const RunDetailScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const dispatch = useAppDispatch();
  const insets = useSafeAreaInsets();
  const { historyId } = useRoute<RouteProp<PlaygroundStackParamList, 'RunDetail'>>().params;
  const { history, snippets } = useAppSelector(selectPlaygroundState);

  const [tab, setTab] = useState<Tab>('code');
  const [compareOn, setCompareOn] = useState(false);

  const h = history.find((x) => x.id === historyId);
  const target = h ? snippets.find((s) => s.id === h.snippetId) : undefined;

  if (!h) {
    return (
      <View style={styles.root}>
        <PageHeader title="Run" onBack={() => navigation.goBack()} />
        <View style={styles.missing}>
          <Text style={styles.mutedText}>Run not found.</Text>
        </View>
      </View>
    );
  }

  const same = !!target && target.code === h.code;

  /** Snapshot whatever the snippet holds now, so Restore can never discard current work. */
  const snapshotCurrent = (s: Snippet): void => {
    if (history.some((x) => x.snippetId === s.id && x.code === s.code)) return;
    dispatch(
      addHistory({
        id: pgId('h'),
        at: Date.now(),
        snippetId: s.id,
        name: s.name,
        lang: s.lang,
        code: s.code,
        stdin: '',
        caseLabel: 'Snapshot',
        res: null,
        verdict: { key: 'snap', label: 'Before restore' },
        kind: 'snap',
        expected: null,
      }),
    );
  };

  const restore = (): void => {
    // The snippet is gone (deleted since) — bring the run back as a new draft instead.
    if (!target) {
      if (h.cells) {
        const cells = h.cells.map((c) => newCell(c.type, c.src));
        const snippet: Snippet = {
          ...newSnippet('python'),
          name: `${h.name} (restored)`,
          kind: 'notebook',
          behavior: 'none',
          cells,
          code: nbCode(cells),
          cases: [],
        };
        dispatch(addSnippet({ snippet }));
        navigation.navigate('Notebook', { mode: 'pg' });
        return;
      }
      const snippet: Snippet = {
        ...newSnippet(h.lang),
        name: `${h.name} (restored)`,
        code: h.code,
      };
      dispatch(addSnippet({ snippet }));
      navigation.navigate('Editor');
      return;
    }

    snapshotCurrent(target);
    if (h.cells) {
      const cells = h.cells.map((c) => newCell(c.type, c.src));
      dispatch(patchSnippet({ id: target.id, patch: { cells, code: nbCode(cells) } }));
    } else {
      dispatch(patchSnippet({ id: target.id, patch: { code: h.code, lang: h.lang } }));
    }
    dispatch(openSnippet(target.id));
    showToast('Restored');
    if (target.kind === 'notebook') navigation.navigate('Notebook', { mode: 'pg' });
    else navigation.navigate('Editor');
  };

  const confirmDelete = (): void =>
    showConfirm({
      title: 'Delete this run',
      message: 'This removes it from History. Your saved code is not affected.',
      confirmText: 'Delete',
      cancelText: 'Cancel',
      destructive: true,
      onConfirm: () => {
        dispatch(removeHistory(h.id));
        navigation.goBack();
      },
    });

  const metrics: [string, string][] = [
    ['Language', langOf(h.lang).name],
    ['Input', h.caseLabel.replace('Case ', '#')],
    ['Runtime', h.res ? `${h.res.ms}ms` : '—'],
    ['Memory', h.res ? `${h.res.mem}MB` : '—'],
  ];

  return (
    <View style={styles.root}>
      <PageHeader
        title={h.name}
        subtitle={when(h.at)}
        onBack={() => navigation.goBack()}
        right={<VerdictChip v={h.verdict} />}
      />

      <ScrollView
        style={styles.flex1}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        <Card style={styles.metricCard}>
          <View style={styles.metricRow}>
            {metrics.map(([k, v], i) => (
              <View key={k} style={[styles.metric, i < 3 ? styles.metricBorder : null]}>
                <Text style={styles.metricValue}>{v}</Text>
                <Text style={styles.metricKey}>{k.toUpperCase()}</Text>
              </View>
            ))}
          </View>
        </Card>

        <Segmented<Tab>
          items={[
            { key: 'code', label: 'Code' },
            { key: 'input', label: 'Input' },
            { key: 'output', label: 'Output' },
          ]}
          value={tab}
          onChange={setTab}
        />

        {tab === 'code' ? (
          <>
            {target && !same ? (
              <View style={styles.compareRow}>
                <Switch
                  value={compareOn}
                  onValueChange={setCompareOn}
                  trackColor={{ true: TONE.soft, false: T.line }}
                  thumbColor={compareOn ? TONE.solid : T.surface}
                  accessibilityLabel="Compare with current code"
                />
                <Text style={styles.compareLabel}>Compare with current code</Text>
              </View>
            ) : null}

            {compareOn && target ? (
              <Card style={styles.diffCard}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View>
                    {lineDiff(h.code, target.code).map((d, i) => (
                      <View
                        key={`${i}-${d.l}`}
                        style={[
                          styles.diffLine,
                          d.t === 'add' ? styles.diffAdd : d.t === 'del' ? styles.diffDel : null,
                        ]}
                      >
                        <Text style={styles.diffSign}>
                          {d.t === 'add' ? '+' : d.t === 'del' ? '−' : ''}
                        </Text>
                        <Text
                          style={[
                            styles.diffText,
                            d.t === 'add'
                              ? styles.diffTextAdd
                              : d.t === 'del'
                                ? styles.diffTextDel
                                : null,
                          ]}
                        >
                          {d.l || ' '}
                        </Text>
                      </View>
                    ))}
                  </View>
                </ScrollView>
              </Card>
            ) : (
              <View style={styles.codeBox}>
                <View style={styles.gutter}>
                  {h.code.split('\n').map((_, i) => (
                    <Text key={i} style={styles.gutterNo}>
                      {i + 1}
                    </Text>
                  ))}
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <Text style={styles.code}>{h.code}</Text>
                </ScrollView>
              </View>
            )}
          </>
        ) : tab === 'input' ? (
          <MonoBlock style={styles.minOut}>{h.stdin || '(no input)'}</MonoBlock>
        ) : h.res ? (
          <>
            <MonoBlock style={styles.minOutSmall}>{h.res.stdout || '(no output)'}</MonoBlock>
            {h.res.compile || h.res.stderr ? (
              <MonoBlock style={styles.errBlock} textStyle={styles.errText}>
                {h.res.compile || h.res.stderr}
              </MonoBlock>
            ) : null}
            {h.expected != null ? (
              <>
                <Eyebrow>Expected</Eyebrow>
                <MonoBlock>{h.expected}</MonoBlock>
              </>
            ) : null}
          </>
        ) : h.kind === 'nb' ? (
          <Text style={styles.note}>
            Notebook session · {h.caseLabel}. History keeps the cells as they were, so you can
            restore them.
          </Text>
        ) : (
          <Text style={styles.mutedText}>
            A snapshot kept before your code was replaced. It wasn&apos;t run.
          </Text>
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: 12 + insets.bottom }]}>
        <Touchable
          accessibilityLabel="Delete this run"
          onPress={confirmDelete}
          style={styles.deleteBtn}
        >
          <Icon.trash size={16} color={ST.danger} />
        </Touchable>
        <PrimaryButton
          label={
            same ? 'Same as current code' : target ? 'Restore to editor' : 'Restore as new draft'
          }
          icon={Icon.refresh}
          onPress={restore}
          disabled={same}
          style={styles.restoreBtn}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  flex1: { flex: 1, minWidth: 0 },
  scroll: { paddingTop: 14, paddingRight: 16, paddingBottom: 20, paddingLeft: 16, gap: 14 },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  mutedText: { fontFamily: FONTS.sans, fontSize: 13, color: T.mutedSoft },
  note: { fontFamily: FONTS.sans, fontSize: 13, lineHeight: 20, color: T.muted },

  // metric strip — 4 equal cells, hairline between, padding 12px 6px
  metricCard: { padding: 0, overflow: 'hidden' },
  metricRow: { flexDirection: 'row' },
  metric: { flex: 1, paddingVertical: 12, paddingHorizontal: 6, alignItems: 'center' },
  metricBorder: { borderRightWidth: 1, borderRightColor: T.lineSoft },
  metricValue: { fontFamily: FONTS.monoBold, fontSize: 13, color: T.ink },
  metricKey: {
    fontFamily: FONTS.mono,
    fontSize: 9.5,
    color: T.mutedSoft,
    letterSpacing: 0.3,
    marginTop: 3,
  },

  compareRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: -4 },
  compareLabel: { flex: 1, fontFamily: FONTS.sans, fontSize: 13, color: T.muted },

  // read-only code: dark surface + a line-number gutter (prototype's own, not an editor)
  codeBox: {
    flexDirection: 'row',
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: ED.line,
    backgroundColor: ED.bg,
  },
  gutter: { paddingVertical: 10, backgroundColor: ED.gutBg, flexShrink: 0 },
  gutterNo: {
    fontFamily: FONTS.mono,
    fontSize: 11,
    lineHeight: 19,
    color: ED.gut,
    paddingHorizontal: 8,
    textAlign: 'right',
  },
  code: {
    fontFamily: FONTS.mono,
    fontSize: 11,
    lineHeight: 19,
    color: ED.text,
    paddingVertical: 10,
    paddingHorizontal: 11,
  },

  diffCard: { padding: 0, overflow: 'hidden' },
  diffLine: { flexDirection: 'row' },
  diffAdd: { backgroundColor: ST.successSoft },
  diffDel: { backgroundColor: ST.dangerSoft },
  diffSign: {
    width: 18,
    textAlign: 'center',
    fontFamily: FONTS.mono,
    fontSize: 11,
    lineHeight: 17,
    color: T.mutedSoft,
  },
  diffText: { fontFamily: FONTS.mono, fontSize: 11, lineHeight: 17, color: T.ink },
  diffTextAdd: { color: ST.success },
  diffTextDel: { color: ST.danger },

  minOut: { minHeight: 50 },
  minOutSmall: { minHeight: 40 },
  errBlock: { backgroundColor: ST.dangerSoft },
  errText: { color: '#8E2418', fontSize: 11, lineHeight: 16 },

  footer: {
    flexShrink: 0,
    flexDirection: 'row',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  deleteBtn: {
    width: 46,
    height: 46,
    flexShrink: 0,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  restoreBtn: { flex: 1, height: 46 },
});
