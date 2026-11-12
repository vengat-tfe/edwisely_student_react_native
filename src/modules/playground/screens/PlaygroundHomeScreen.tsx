// Playground home — the prototype's `PgmHome`.
//
// Two create actions, the popular-language shortcuts, then Saved | History over one search box.
//
// There is NO loading state and no skeleton on purpose: snippets and history are hydrated
// synchronously from MMKV before the first render (store/persist.ts), so this screen's first
// paint already holds the real lists. A skeleton here would flash for one frame and say nothing.
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Touchable } from '@core/components';
import { useAppDispatch, useAppSelector } from '@store/hooks';

import { Hero, HeroHeadline } from '../Hero';
import { Icon } from '../Icons';
import { PG_LANGS, langOf } from '../constants';
import { Card, Eyebrow, SearchBox, Segmented, FilterPill, VerdictChip } from '../components';
import { ED, FONTS, ST, T, TONE, card } from '../theme';
import { addSnippet, openSnippet, selectPlaygroundState } from '../store/slice';
import type { HistoryEntry, LangId, PlaygroundStackParamList, Snippet } from '../types';
import { ago, dayGroup, isDirty, newCell, newSnippet, nbCode, timeOf } from '../utils';
import { NOTEBOOK_SEED_CELLS } from '../services/notebookSeeds';

type Nav = NativeStackNavigationProp<PlaygroundStackParamList>;
type Tab = 'saved' | 'history';
type HistFilter = 'all' | 'pass' | 'err';

const PASSED_KEYS = ['match', 'ran'];
const ERROR_KEYS = ['ce', 're', 'tle', 'mismatch'];

export const PlaygroundHomeScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const dispatch = useAppDispatch();
  const insets = useSafeAreaInsets();
  const { snippets, history, activeId } = useAppSelector(selectPlaygroundState);

  const [tab, setTab] = useState<Tab>('saved');
  const [q, setQ] = useState('');
  const [hf, setHf] = useState<HistFilter>('all');

  const nq = q.trim().toLowerCase();

  const { drafts, saved } = useMemo(() => {
    const matches = (s: Snippet): boolean =>
      !nq ||
      s.name.toLowerCase().includes(nq) ||
      langOf(s.lang).name.toLowerCase().includes(nq) ||
      s.tags.some((t) => t.toLowerCase().includes(nq));
    return {
      drafts: snippets.filter((s) => !s.saved && matches(s)),
      saved: snippets.filter((s) => s.saved && matches(s)).sort((a, b) => b.updated - a.updated),
    };
  }, [snippets, nq]);

  const groups = useMemo(() => {
    const hits = history.filter(
      (h) =>
        (!nq || h.name.toLowerCase().includes(nq)) &&
        (hf === 'all' ||
          (hf === 'pass' && PASSED_KEYS.includes(h.verdict.key)) ||
          (hf === 'err' && ERROR_KEYS.includes(h.verdict.key))),
    );
    return (['Today', 'Yesterday', 'Earlier'] as const)
      .map((g) => [g, hits.filter((h) => dayGroup(h.at) === g)] as const)
      .filter(([, l]) => l.length > 0);
  }, [history, nq, hf]);

  const openExisting = (s: Snippet): void => {
    dispatch(openSnippet(s.id));
    if (s.kind === 'notebook') navigation.navigate('Notebook', { mode: 'pg' });
    else navigation.navigate('Editor');
  };

  const createScript = (lang: LangId): void => {
    dispatch(addSnippet({ snippet: newSnippet(lang) }));
    navigation.navigate('Editor');
  };

  const createNotebook = (): void => {
    const cells = NOTEBOOK_SEED_CELLS.map((c) => newCell(c.type, c.src));
    const snippet: Snippet = {
      ...newSnippet('python'),
      name: 'Untitled notebook',
      kind: 'notebook',
      behavior: 'none',
      cells,
      code: nbCode(cells),
      cases: [],
    };
    dispatch(addSnippet({ snippet }));
    navigation.navigate('Notebook', { mode: 'pg' });
  };

  /** "New script" starts in the language the student was last in, as the prototype does. */
  const activeLang = snippets.find((s) => s.id === activeId)?.lang ?? 'python';
  const savedCount = snippets.filter((s) => s.saved).length;

  return (
    <View style={styles.root}>
      <Hero
        onBack={() => navigation.getParent()?.goBack()}
        brandLine="Practice · not graded"
        pills={[
          { icon: Icon.save, label: `${savedCount} saved` },
          { icon: Icon.history, label: `${history.length} runs` },
        ]}
      >
        <HeroHeadline
          lead="Write it. Run it. "
          accent="Check it."
          sub={`A blank compiler in ${PG_LANGS.length} languages. Nothing here is graded.`}
        />
      </Hero>

      <ScrollView
        style={styles.flex1}
        contentContainerStyle={[styles.scroll, { paddingBottom: 28 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* two create cards, 1fr 1fr with gap 10 */}
        <View style={styles.createRow}>
          <CreateCard
            icon={Icon.plus}
            title="New script"
            desc={`${PG_LANGS.length} languages, test cases`}
            onPress={() => createScript(activeLang)}
          />
          <CreateCard
            icon={Icon.notebook}
            title="New notebook"
            desc="Python cells for data & ML"
            onPress={createNotebook}
          />
        </View>

        {/* popular-language shortcuts */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.langStrip}
          contentContainerStyle={styles.langStripContent}
        >
          {PG_LANGS.filter((l) => l.popular).map((l) => (
            <Touchable
              key={l.id}
              accessibilityLabel={`New ${l.name} script`}
              onPress={() => createScript(l.id)}
              style={styles.langChip}
            >
              <Text style={styles.langChipEmoji}>{l.e}</Text>
              <Text style={styles.langChipText}>{l.name}</Text>
            </Touchable>
          ))}
        </ScrollView>

        {/* The ML problems live inside this module; the design reaches them from the GoCode home,
            which this app does not mount, so the entry sits here with the other create actions. */}
        <Touchable
          accessibilityLabel="Machine learning problems"
          onPress={() => navigation.navigate('MlList')}
        >
          <Card style={styles.mlRow}>
            <View style={styles.mlIcon}>
              <Icon.notebook size={18} color={TONE.solid} />
            </View>
            <View style={styles.flex1}>
              <Text style={styles.mlTitle}>Machine learning</Text>
              <Text style={styles.mlDesc}>Notebook problems, scored on hidden data</Text>
            </View>
            <Icon.chevronRight size={16} color={T.mutedSoft} />
          </Card>
        </Touchable>

        <Segmented<Tab>
          items={[
            { key: 'saved', label: 'Saved', icon: Icon.save },
            { key: 'history', label: 'History', icon: Icon.history },
          ]}
          value={tab}
          onChange={setTab}
        />

        <SearchBox
          value={q}
          onChange={setQ}
          placeholder={tab === 'saved' ? 'Search name, tag, language' : 'Search runs'}
        />

        {tab === 'saved' ? (
          <>
            {drafts.length > 0 ? (
              <View>
                <Eyebrow style={styles.sectionEyebrow}>Drafts · autosaved</Eyebrow>
                <View style={styles.rows}>
                  {drafts.map((s) => (
                    <SnippetRow key={s.id} snippet={s} onPress={() => openExisting(s)} />
                  ))}
                </View>
              </View>
            ) : null}
            <View>
              <Eyebrow style={styles.sectionEyebrow}>Saved · {saved.length}</Eyebrow>
              <View style={styles.rows}>
                {saved.map((s) => (
                  <SnippetRow key={s.id} snippet={s} onPress={() => openExisting(s)} />
                ))}
              </View>
            </View>
            {drafts.length === 0 && saved.length === 0 ? (
              <Text style={styles.empty}>
                {nq ? `Nothing matches “${q}”.` : 'Nothing saved yet. Start a new script above.'}
              </Text>
            ) : null}
          </>
        ) : (
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.langStrip}
              contentContainerStyle={styles.langStripContent}
            >
              {(
                [
                  ['all', 'All'],
                  ['pass', 'Passed'],
                  ['err', 'Needs a fix'],
                ] as const
              ).map(([k, l]) => (
                <FilterPill key={k} label={l} on={hf === k} onPress={() => setHf(k)} />
              ))}
            </ScrollView>

            {groups.map(([g, list]) => (
              <View key={g}>
                <Eyebrow style={styles.sectionEyebrow}>{g}</Eyebrow>
                <Card style={styles.histCard}>
                  {list.map((h, i) => (
                    <HistoryRow
                      key={h.id}
                      entry={h}
                      last={i === list.length - 1}
                      onPress={() => navigation.navigate('RunDetail', { historyId: h.id })}
                    />
                  ))}
                </Card>
              </View>
            ))}
            {groups.length === 0 ? <Text style={styles.empty}>No runs match.</Text> : null}
          </>
        )}
      </ScrollView>
    </View>
  );
};

// ─────────────────────────────── rows ───────────────────────────────

const CreateCard = ({
  icon: Ic,
  title,
  desc,
  onPress,
}: {
  icon: typeof Icon.plus;
  title: string;
  desc: string;
  onPress: () => void;
}): JSX.Element => (
  <Touchable accessibilityLabel={title} onPress={onPress} style={styles.createCard}>
    <View style={styles.createIcon}>
      <Ic size={17} color={ED.text} />
    </View>
    <View>
      <Text style={styles.createTitle}>{title}</Text>
      <Text style={styles.createDesc}>{desc}</Text>
    </View>
  </Touchable>
);

const SnippetRow = ({
  snippet: s,
  onPress,
}: {
  snippet: Snippet;
  onPress: () => void;
}): JSX.Element => {
  const L = langOf(s.lang);
  const meta =
    s.kind === 'notebook'
      ? `NOTEBOOK · ${s.cells.length} CELLS`
      : `${L.name.toUpperCase()} · ${s.cases.length} CASE${s.cases.length === 1 ? '' : 'S'}`;
  const fileMeta = s.files.length
    ? ` · ${s.files.length} FILE${s.files.length > 1 ? 'S' : ''}`
    : '';

  return (
    <Touchable accessibilityLabel={s.name} onPress={onPress} style={styles.snipRow}>
      <View style={styles.snipIcon}>
        <Text style={styles.snipEmoji}>{s.kind === 'notebook' ? '📓' : L.e}</Text>
      </View>
      <View style={styles.flex1}>
        <View style={styles.snipTitleRow}>
          <Text style={styles.snipName} numberOfLines={1}>
            {s.name}
          </Text>
          {s.saved && isDirty(s) ? <View style={styles.dirtyDot} /> : null}
        </View>
        <Text style={styles.snipMeta} numberOfLines={1}>
          {`${meta}${fileMeta} · ${ago(s.updated).toUpperCase()}`}
        </Text>
        {s.tags.length > 0 ? (
          <View style={styles.tagRow}>
            {s.tags.map((t) => (
              <Text key={t} style={styles.tag}>
                {t}
              </Text>
            ))}
          </View>
        ) : null}
      </View>
      <Icon.chevronRight size={16} color={T.mutedSoft} />
    </Touchable>
  );
};

const HistoryRow = ({
  entry: h,
  last,
  onPress,
}: {
  entry: HistoryEntry;
  last: boolean;
  onPress: () => void;
}): JSX.Element => (
  <Touchable
    accessibilityLabel={`${h.name} · ${h.verdict.label}`}
    onPress={onPress}
    style={[styles.histRow, last ? null : styles.histRowBorder]}
  >
    <Text style={styles.histEmoji}>{langOf(h.lang).e}</Text>
    <View style={styles.flex1}>
      <Text style={styles.histName} numberOfLines={1}>
        {h.name}
      </Text>
      <View style={styles.histMetaRow}>
        <VerdictChip v={h.verdict} />
        <Text style={styles.histCase}>{h.caseLabel.toUpperCase()}</Text>
      </View>
    </View>
    <Text style={styles.histTime}>{timeOf(h.at)}</Text>
  </Touchable>
);

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  flex1: { flex: 1, minWidth: 0 },
  // scroll: padding 14px 16px 28px, gap 14
  scroll: { paddingTop: 14, paddingRight: 16, paddingBottom: 28, paddingLeft: 16, gap: 14 },

  createRow: { flexDirection: 'row', gap: 10 },
  // border 1px TONE.solid at 20% (0x33), radius 16, padding 13
  createCard: {
    flex: 1,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: `${TONE.solid}33`,
    borderRadius: 16,
    padding: 13,
    gap: 9,
  },
  createIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: ED.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createTitle: { fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink },
  createDesc: {
    fontFamily: FONTS.sans,
    fontSize: 11,
    lineHeight: 15,
    color: T.muted,
    marginTop: 2,
  },

  // horizontal strips sit 4px tighter against the block above (prototype marginTop:-4)
  langStrip: { marginTop: -4, flexGrow: 0 },
  langStripContent: { gap: 7, paddingRight: 4 },
  langChip: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  langChipEmoji: { fontSize: 14 },
  langChipText: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: T.ink },

  // ML entry row — same shape as the design's card on the GoCode home.
  mlRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  mlIcon: {
    width: 40,
    height: 40,
    borderRadius: 11,
    backgroundColor: TONE.soft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  mlTitle: { fontFamily: FONTS.sansBold, fontSize: 14.5, color: T.ink },
  mlDesc: { fontFamily: FONTS.sans, fontSize: 12, lineHeight: 17, color: T.muted, marginTop: 2 },

  sectionEyebrow: { marginBottom: 9 },
  rows: { gap: 9 },

  // snippet row — card() with padding 12px 14px
  snipRow: {
    ...card,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  snipIcon: {
    width: 40,
    height: 40,
    borderRadius: 11,
    backgroundColor: T.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  snipEmoji: { fontSize: 19 },
  snipTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  snipName: { fontFamily: FONTS.sansBold, fontSize: 14.5, color: T.ink, flexShrink: 1 },
  dirtyDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: ST.warning, flexShrink: 0 },
  snipMeta: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft, marginTop: 3 },
  tagRow: { flexDirection: 'row', gap: 5, marginTop: 6 },
  tag: {
    fontFamily: FONTS.sans,
    fontSize: 11,
    color: T.muted,
    backgroundColor: T.surfaceAlt,
    paddingVertical: 1,
    paddingHorizontal: 7,
    borderRadius: 5,
    overflow: 'hidden',
  },

  // history list: one card, hairline between rows
  histCard: { padding: 0, overflow: 'hidden' },
  histRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  histRowBorder: { borderBottomWidth: 1, borderBottomColor: T.lineSoft },
  histEmoji: { fontSize: 17, width: 24, textAlign: 'center' },
  histName: { fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink },
  histMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 4 },
  histCase: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft },
  histTime: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft },

  empty: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: T.mutedSoft,
    textAlign: 'center',
    paddingVertical: 30,
    paddingHorizontal: 10,
  },
});
