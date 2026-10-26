// Self-learning study deck, full screen — the prototype's SLMDeckPlayer chrome (kicker,
// progress segments, optional "why" note, assist chips, Back / Next card / Mark done)
// around the REAL deck: every card of the syllabus entry, from getUnitStudyContent,
// rendered as its HTML document in a WebView (same as DeckViewer).
//
// Card reads are reported through trackCardProgress exactly like the course page's
// DeckViewer (once per card, only after a real dwell), so the course page's reading %,
// "continue where you left off" and analytics stay in step with self-learning.
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { useQueryClient } from '@tanstack/react-query';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { courseKeys, useTrackCardProgress, useUnitStudyContent } from '../hooks/useCourseOverview';
import { FONTS, inkOn, ST, T, type Tone } from '../theme';
import type { SubjectRef, UnitCard } from '../types';
import { ScreenGradient } from './atoms';
import { CARD_RESET } from './DeckViewer';

/** Seconds on a card before it counts as read (same rule as DeckViewer, SGC-23). */
const READ_DWELL_SECS = 1.5;

export type SLAssistKind = 'ai' | 'doubt' | 'note';

// One card's WebView. memo + a memoized `source` so an unrelated re-render (dwell clock,
// note banner) never reloads the page (CLAUDE.md rich-content rule 2).
const CardWeb = memo(({ card, tone }: { card: UnitCard; tone: Tone }): JSX.Element => {
  const source = useMemo(
    () =>
      card.html && card.is_simulation !== 1
        ? { html: card.html + CARD_RESET }
        : { uri: card.card_url },
    [card.html, card.is_simulation, card.card_url],
  );
  return (
    <WebView
      source={source}
      originWhitelist={['*']}
      style={styles.web}
      containerStyle={styles.webContainer}
      setSupportMultipleWindows={false}
      allowsInlineMediaPlayback
      startInLoadingState
      renderLoading={() => (
        <View style={styles.webLoading}>
          <ActivityIndicator size="small" color={tone.solid} />
        </View>
      )}
    />
  );
});
CardWeb.displayName = 'CardWeb';

export const SLDeckPlayer = ({
  subjectRef,
  unitId,
  topic,
  tone,
  insets,
  kicker,
  note,
  done,
  doneLabel,
  fac,
  onDone,
  onClose,
  onAssist,
}: {
  subjectRef: SubjectRef;
  unitId: number;
  /** The syllabus entry (deck) name. */
  topic: string;
  tone: Tone;
  insets: EdgeInsets;
  kicker: string;
  /** Catch-up "why this step" banner. */
  note?: string;
  done: boolean;
  doneLabel?: string | null;
  fac: string;
  onDone: () => void;
  onClose: () => void;
  onAssist: (k: SLAssistKind) => void;
}): JSX.Element => {
  const qc = useQueryClient();
  const unit = useUnitStudyContent(subjectRef, unitId);
  const cards = useMemo<UnitCard[]>(() => {
    const syl = unit.data?.syllabuses?.find((s) => s.syllabus_name === topic);
    return (syl?.topics ?? []).flatMap((t) =>
      [...(t.cards ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    );
  }, [unit.data, topic]);

  const [i, setI] = useState(0);
  const c = cards[i];
  const n = cards.length;
  // An empty deck still finishes — the step is done once the student has seen it.
  const last = n === 0 || i === n - 1;

  // ── read tracking (mirrors DeckViewer.leaveCard) ──
  const track = useTrackCardProgress();
  const shownAtRef = useRef(Date.now());
  const reportedRef = useRef<Set<number>>(new Set());
  const lastPostRef = useRef<Promise<unknown> | null>(null);
  useEffect(() => {
    shownAtRef.current = Date.now();
  }, [i]);
  const leaveCard = (): void => {
    const secs = (Date.now() - shownAtRef.current) / 1000;
    if (c && secs >= READ_DWELL_SECS && !reportedRef.current.has(c.id)) {
      reportedRef.current.add(c.id);
      lastPostRef.current = track
        .mutateAsync({
          college_subject_mapping_id: subjectRef.csmId,
          deck_id: c.deck_id,
          topic_concept_summary_id: c.id,
          time_spent_in_sec: Math.min(Math.round(secs), 1800),
        })
        .catch(() => undefined);
    }
    shownAtRef.current = Date.now();
  };
  // Leaving the deck → refresh what the course page derives from reads, once the last POST lands.
  const refreshAfterReads = (): void => {
    if (reportedRef.current.size === 0) return;
    const invalidate = (): void => {
      void qc.invalidateQueries({ queryKey: courseKeys.unit(subjectRef.csmId, unitId) });
      void qc.invalidateQueries({
        queryKey: courseKeys.overview(subjectRef.csmId, subjectRef.sectionId),
      });
    };
    const pending = lastPostRef.current;
    if (pending) void pending.finally(invalidate);
    else invalidate();
  };
  const go = (k: number): void => {
    if (k === i || k < 0 || k >= n) return;
    leaveCard();
    setI(k);
  };
  const close = (): void => {
    leaveCard();
    refreshAfterReads();
    onClose();
  };
  const finish = (): void => {
    leaveCard();
    refreshAfterReads();
    onDone();
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <ScreenGradient tone={tone} id={`sl-deck-${tone.solid.replace('#', '')}`} />
      <View style={styles.topBar}>
        <Touchable accessibilityLabel="Close" onPress={close} style={styles.topBtn}>
          <Icon.x size={17} color="#fff" />
        </Touchable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.kicker} numberOfLines={1}>
            {kicker}
          </Text>
          <Text style={styles.topic} numberOfLines={1}>
            {topic}
          </Text>
        </View>
        {n > 0 ? (
          <Text style={styles.count}>
            {i + 1} / {n}
          </Text>
        ) : null}
      </View>

      {n > 0 ? (
        <View style={styles.progress}>
          {cards.map((card, k) => (
            <Touchable
              key={card.id}
              accessibilityLabel={`Card ${k + 1}`}
              onPress={() => go(k)}
              style={styles.segWrap}
            >
              <View
                style={[
                  styles.seg,
                  { backgroundColor: k <= i ? tone.solid : 'rgba(255,255,255,0.22)' },
                ]}
              />
            </Touchable>
          ))}
        </View>
      ) : null}

      <View style={styles.body}>
        {note ? (
          <View style={styles.note}>
            <Icon.target size={14} color="#fff" style={styles.noteIcon} />
            <Text style={styles.noteText}>{note}</Text>
          </View>
        ) : null}
        <View style={styles.card}>
          {unit.isPending ? (
            <View style={styles.webLoading}>
              <ActivityIndicator color="#fff" />
            </View>
          ) : c ? (
            <CardWeb key={c.id} card={c} tone={tone} />
          ) : (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>No cards in this deck yet</Text>
              <Text style={styles.emptyBody}>
                Your faculty hasn’t published cards for {topic}. You can mark it done and keep
                going.
              </Text>
            </View>
          )}
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.chipsWrap}
          contentContainerStyle={styles.chips}
        >
          <Touchable
            accessibilityLabel="Explain differently"
            onPress={() => onAssist('ai')}
            style={styles.chip}
          >
            <Icon.sparkles size={13} color="#fff" />
            <Text style={styles.chipText}>Explain differently</Text>
          </Touchable>
          <Touchable
            accessibilityLabel={`Ask ${fac}`}
            onPress={() => onAssist('doubt')}
            style={styles.chip}
          >
            <Icon.help size={13} color="#fff" />
            <Text style={styles.chipText}>Ask {fac}</Text>
          </Touchable>
          <Touchable accessibilityLabel="Note" onPress={() => onAssist('note')} style={styles.chip}>
            <Icon.edit size={13} color="#fff" />
            <Text style={styles.chipText}>Note</Text>
          </Touchable>
        </ScrollView>
      </View>

      <View style={[styles.footer, { paddingBottom: 16 + insets.bottom }]}>
        <Touchable
          accessibilityLabel="Back"
          disabled={i === 0}
          onPress={() => go(i - 1)}
          style={[styles.back, { opacity: i === 0 ? 0.4 : 1 }]}
        >
          <Icon.chevronLeft size={16} color="#fff" />
          <Text style={styles.backText}>Back</Text>
        </Touchable>
        {last ? (
          <Touchable
            accessibilityLabel={doneLabel || (done ? 'Next step' : 'Mark done')}
            disabled={unit.isPending}
            onPress={finish}
            style={[styles.next, { backgroundColor: ST.success }]}
          >
            <Icon.check size={15} color="#fff" />
            <Text style={[styles.nextText, { color: '#fff' }]}>
              {doneLabel || (done ? 'Next step' : 'Mark done')}
            </Text>
          </Touchable>
        ) : (
          <Touchable
            accessibilityLabel="Next card"
            onPress={() => go(i + 1)}
            style={[styles.next, { backgroundColor: tone.solid }]}
          >
            <Text style={[styles.nextText, { color: inkOn(tone.solid) }]}>Next card</Text>
            <Icon.arrowRight size={15} color={inkOn(tone.solid)} />
          </Touchable>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  // Absolute-fill overlay (zIndex 70 — above the step pages, below the sheets).
  root: { ...StyleSheet.absoluteFillObject, zIndex: 70 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 14 },
  topBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  kicker: {
    fontSize: 9.5,
    fontFamily: FONTS.mono,
    color: 'rgba(255,255,255,0.8)',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  topic: { fontSize: 14.5, fontFamily: FONTS.sansBold, color: '#fff' },
  count: { fontFamily: FONTS.mono, fontSize: 12.5, color: 'rgba(255,255,255,0.9)', flexShrink: 0 },
  // progress (gap 4, padding 0/14/12, 4px segments)
  progress: { flexDirection: 'row', gap: 4, paddingHorizontal: 14, paddingBottom: 12 },
  segWrap: { flex: 1 },
  seg: { height: 4, borderRadius: 2 },
  // body (padding 0/14/12)
  body: { flex: 1, minHeight: 0, paddingHorizontal: 14, paddingBottom: 12 },
  note: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    borderRadius: 11,
    paddingVertical: 9,
    paddingHorizontal: 11,
    marginBottom: 10,
  },
  noteIcon: { marginTop: 1 },
  noteText: { flex: 1, fontSize: 12, lineHeight: 17, fontFamily: FONTS.sans, color: '#fff' },
  // The prototype's white card (T.surface, r18). Cards whose HTML has no background of
  // its own would otherwise put dark text straight on the plum backdrop (unreadable);
  // cards that do style themselves still paint over it.
  card: { flex: 1, borderRadius: 18, overflow: 'hidden', backgroundColor: T.surface },
  web: { flex: 1, backgroundColor: 'transparent' },
  webContainer: { borderRadius: 18 },
  webLoading: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  empty: {
    flex: 1,
    backgroundColor: T.surface,
    borderRadius: 18,
    paddingVertical: 20,
    paddingHorizontal: 18,
    justifyContent: 'center',
  },
  emptyTitle: { fontSize: 16, fontFamily: FONTS.sansBold, color: T.ink, marginBottom: 6 },
  emptyBody: { fontSize: 13.5, lineHeight: 21, fontFamily: FONTS.sans, color: T.muted },
  // assist chips (marginTop 11, gap 7, h32 pills)
  chipsWrap: { flexGrow: 0, marginTop: 11 },
  chips: { gap: 7 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 32,
    paddingHorizontal: 11,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  chipText: { fontSize: 12, fontFamily: FONTS.sansSemibold, color: '#fff' },
  // footer (padding 12/14/16)
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 12,
    paddingHorizontal: 14,
  },
  back: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 46,
    paddingHorizontal: 18,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  backText: { color: '#fff', fontFamily: FONTS.sansSemibold, fontSize: 14 },
  next: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 46,
    borderRadius: 12,
  },
  nextText: { fontFamily: FONTS.sansSemibold, fontSize: 14.5 },
});
