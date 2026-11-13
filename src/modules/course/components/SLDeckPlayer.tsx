// Self-learning study deck, full screen — the prototype's SLMDeckPlayer chrome (kicker,
// progress segments, optional "why" note, Back / Next card / Mark done) around the block's
// cards from GET /pl/getContent (presigned card HTML, rendered in a WebView). Simulations are NOT
// cards (web): they never join the pager or go out as `card_id` (the server rejects that with
// "Card is not part of this deck") — they're buttons under the card that open SimulationViewer.
//
// Progress (handoff §8): open → card time 0; each card change sends the previous card's seconds;
// the last card's primary button marks the step done. A deck whose cards were all read reopens
// on card 1, otherwise it resumes at last_card_id / the first unread card. Learn-deck reads are
// shared with the course Study tab server-side.
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import * as FileSystem from 'expo-file-system';
import { WebView } from 'react-native-webview';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';
import { storage } from '@core/storage';

import { Icon } from '../Icons';
import { useSLContent } from '../hooks/useSelfLearn';
import { useSLContentProgress } from '../hooks/useSLContentProgress';
import { fmtClock, fmtDur } from '../selflearn/flow';
import type { SLCard, SLSimulation } from '../selflearn/types';
import { slErrorMessage } from '../services/selfLearnApi';
import { FONTS, inkOn, ST, T, type Tone } from '../theme';
import { ScreenGradient } from './atoms';
import { SimulationViewer } from './SimulationViewer';

// One card. memo + a memoized `source` so an unrelated re-render (the min-time clock, the hint
// banner) never reloads the page (CLAUDE.md rich-content rule 2).
//
// The card HTML is DOWNLOADED NATIVELY (expo-file-system) and rendered inline, like the Study tab's
// DeckViewer renders `card.html` — the WebView never opens the presigned S3 URL itself. Some
// Android devices fail the WebView's own lookup of the S3 host (ERR_NAME_NOT_RESOLVED /
// ERR_ADDRESS_UNREACHABLE, Android error -2) while the app's native networking resolves it, and
// the WebView then showed its raw error page. `baseUrl` = the card's S3 folder, so any relative
// asset still resolves. A failed download retries once by itself, then shows our own
// "Couldn't load this card" with Try again; a 403 is an expired presigned link (1 h, §20 #18),
// so it asks the deck for fresh links (`onExpired`) instead.
// ⚠️ PLATFORM: both — the native download is NSURLSession on iOS, OkHttp on Android.
const AUTO_RETRIES = 1;

const cardFile = (cardId: number): string =>
  `${FileSystem.cacheDirectory ?? ''}sl_card_${cardId}.html`;

const CardWeb = memo(
  ({ card, tone, onExpired }: { card: SLCard; tone: Tone; onExpired: () => void }): JSX.Element => {
    const [html, setHtml] = useState<string | null>(null);
    const [failed, setFailed] = useState(false);
    const [reload, setReload] = useState(0);
    const triesRef = useRef(0);
    const onExpiredRef = useRef(onExpired);
    onExpiredRef.current = onExpired;

    useEffect(() => {
      if (!card.url) {
        setFailed(true);
        return undefined;
      }
      let live = true;
      let retry: ReturnType<typeof setTimeout> | null = null;
      setFailed(false);
      const fail = (): void => {
        if (!live) return;
        if (triesRef.current < AUTO_RETRIES) {
          triesRef.current += 1;
          retry = setTimeout(() => live && setReload((k) => k + 1), 1500);
        } else setFailed(true);
      };
      const file = cardFile(card.id);
      FileSystem.downloadAsync(card.url, file)
        .then(async (res) => {
          if (!live) return;
          if (res.status === 403) return onExpiredRef.current();
          if (res.status < 200 || res.status >= 300) return fail();
          const text = await FileSystem.readAsStringAsync(file);
          if (live) setHtml(text);
        })
        .catch(fail);
      return () => {
        live = false;
        if (retry) clearTimeout(retry);
      };
    }, [card.id, card.url, reload]);

    const source = useMemo(
      () =>
        html != null
          ? { html, baseUrl: (card.url.split('?')[0] ?? '').replace(/[^/]*$/, '') }
          : null,
      [html, card.url],
    );

    if (failed)
      return (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>Couldn’t load this card</Text>
          <Text style={styles.emptyBody}>Check your connection and try again.</Text>
          <Touchable
            accessibilityLabel="Try again"
            onPress={() => {
              triesRef.current = 0;
              setReload((k) => k + 1);
            }}
            style={[styles.retry, { backgroundColor: tone.solid }]}
          >
            <Text style={[styles.retryText, { color: inkOn(tone.solid) }]}>Try again</Text>
          </Touchable>
        </View>
      );
    if (!source)
      return (
        <View style={styles.webLoading}>
          <ActivityIndicator size="small" color={tone.solid} />
        </View>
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
        // Never the platform's error page (the inline HTML itself can't fail to load).
        renderError={() => <View />}
      />
    );
  },
);
CardWeb.displayName = 'CardWeb';

/** The web's deck time line: "This card 29s · Total 33s · 1 of 4 read" — its own 1 s tick, so
 *  the card's WebView never re-renders for it (ISS_056). */
const DeckTime = ({
  cardSecs,
  totalSecs,
  read,
  total,
}: {
  cardSecs: () => number;
  totalSecs: () => number;
  read: number;
  total: number;
}): JSX.Element => {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <View style={styles.timeRow}>
      <Icon.clock size={12} color="rgba(255,255,255,0.85)" />
      <Text style={styles.timeText} numberOfLines={1}>
        This card {fmtDur(cardSecs())} · Total {fmtDur(totalSecs())} · {Math.min(read, total)} of{' '}
        {total} read
      </Text>
    </View>
  );
};

export const HINT: Record<string, (min: number) => string> = {
  min_time: (m) => `Spend at least ${m} min here to complete this.`,
  all_cards: () => 'Read every card (Next) to complete this.',
  manual: () => 'Mark this as done when you’re finished.',
};

export const SLDeckPlayer = ({
  blockId,
  title,
  tone,
  insets,
  kicker,
  note,
  doneLabel,
  onDone,
  onClose,
}: {
  blockId: number;
  title: string;
  tone: Tone;
  insets: EdgeInsets;
  kicker: string;
  /** Catch-up "focus on what you missed" banner. */
  note?: string | null;
  /** Review mode ("Done reviewing") — replaces the mark-done flow. */
  doneLabel?: string | null;
  /** Step finished (or review done). `wasDone` = it was already complete before this visit. */
  onDone: (wasDone: boolean) => void;
  onClose: () => void;
}): JSX.Element => {
  const q = useSLContent(blockId);
  // A deck opened before is still in the cache with that visit's resume point and time — wait for
  // this visit's fetch before deciding where to open (ISS_041) or what time to show (ISS_055).
  const fresh = q.isFetchedAfterMount || q.isError || (!q.isFetching && !!q.data);
  const data = fresh ? q.data : undefined;
  const progress = useSLContentProgress(blockId);
  const resumeKey = `pl:deck:${blockId}`;
  const cards = useMemo<SLCard[]>(
    () => [...(data?.content.cards ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [data],
  );
  const sims = useMemo<SLSimulation[]>(
    () => [...(data?.content.simulations ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [data],
  );
  const [sim, setSim] = useState<SLSimulation | null>(null);
  // Frozen at first load: the hourly link refresh must not turn this visit into a revisit.
  const doneAtOpen = useRef<boolean | null>(null);
  if (data && doneAtOpen.current == null) doneAtOpen.current = data.progress.completed;
  const wasDone = !!doneAtOpen.current;
  // A card's link expired → fetch fresh ones (at most once a minute, so a real 403 can't loop).
  const linksAtRef = useRef(0);
  const refreshLinks = useCallback(() => {
    if (Date.now() - linksAtRef.current < 60_000) return;
    linksAtRef.current = Date.now();
    void q.refetch();
  }, [q]);
  const [i, setI] = useState<number | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [, tick] = useState(0);
  // Cards read on this visit (Next), on top of the server's viewed list — the "k of n read" count.
  const [readNow, setReadNow] = useState<number[]>([]);

  // Resume point, once this visit's content is in: the card the student left on this device,
  // else the server's (last card / first unread). Only a deck left on its LAST card after reading
  // everything starts again from card 1 (ISS_041).
  useEffect(() => {
    if (!data || i != null) return;
    const viewed = new Set(data.viewed_card_ids);
    const allRead = cards.length > 0 && cards.every((c) => viewed.has(c.id));
    const local = cards.findIndex((c) => c.id === storage.getNumber(resumeKey));
    let start = 0;
    if (local >= 0 && !(allRead && local === cards.length - 1)) start = local;
    else if (cards.length && !allRead) {
      const last = cards.findIndex((c) => c.id === data.last_card_id);
      const unread = cards.findIndex((c) => !viewed.has(c.id));
      start = last >= 0 ? last : Math.max(0, unread);
    }
    setI(start);
    progress.open(cards[start]?.id);
  }, [data, cards, i, progress, resumeKey]);
  useEffect(() => {
    const id = i != null ? cards[i]?.id : undefined;
    if (id != null) storage.setNumber(resumeKey, id);
  }, [i, cards, resumeKey]);

  const n = cards.length;
  const idx = i ?? 0;
  const c = cards[idx];
  const last = n === 0 || idx === n - 1;
  const completeOn = data?.complete_on ?? 'all_cards';
  const minSec = data?.content.meta?.min_view_sec ?? 60;
  const studied = (data?.progress.time_spent_sec ?? 0) + progress.sessionSecs();
  const waitSec = completeOn === 'min_time' && !wasDone ? Math.max(0, minSec - studied) : 0;

  // 1 s tick only while a min_time countdown is showing.
  useEffect(() => {
    if (waitSec <= 0) return undefined;
    const id = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, [waitSec]);

  /** `read` only for Next — Back and the progress-bar jumps don't count a card as read (web). */
  const go = (k: number, read = false): void => {
    if (k === idx || k < 0 || k >= n) return;
    const card = cards[k];
    if (card) progress.showCard(card.id, read);
    const from = cards[idx]?.id;
    if (read && from != null) setReadNow((r) => (r.includes(from) ? r : [...r, from]));
    setHint(null);
    setI(k);
  };
  const close = (): void => {
    progress.flush();
    onClose();
  };
  const finish = async (): Promise<void> => {
    if (doneLabel || wasDone) {
      progress.flush();
      onDone(wasDone);
      return;
    }
    setBusy(true);
    try {
      const ok = await progress.markDone();
      if (ok) onDone(false);
      else setHint(HINT[completeOn]?.(Math.ceil(minSec / 60)) ?? 'Not complete yet.');
    } catch (e) {
      setHint(slErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const primary =
    doneLabel ||
    (wasDone
      ? 'Next step'
      : waitSec > 0
        ? `Mark done in ${fmtClock(waitSec)}`
        : 'Mark done & continue');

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
            {title}
          </Text>
        </View>
        {n > 0 ? (
          <Text style={styles.count}>
            {idx + 1} / {n}
          </Text>
        ) : null}
      </View>

      {n > 0 && data && c ? (
        <DeckTime
          cardSecs={() =>
            (data.card_time_sec?.[String(c.id)] ?? 0) + progress.cardSessionSecs(c.id)
          }
          totalSecs={() =>
            Math.max(
              data.progress.time_spent_sec ?? 0,
              Object.values(data.card_time_sec ?? {}).reduce((x, y) => x + y, 0),
            ) + progress.sessionSecs()
          }
          read={new Set([...data.viewed_card_ids, ...readNow]).size}
          total={n}
        />
      ) : null}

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
                  { backgroundColor: k <= idx ? tone.solid : 'rgba(255,255,255,0.22)' },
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
        {hint ? (
          <View style={styles.note}>
            <Icon.info size={14} color="#fff" style={styles.noteIcon} />
            <Text style={styles.noteText}>
              <Text style={{ fontFamily: FONTS.sansBold }}>Not complete yet. </Text>
              {hint}
            </Text>
          </View>
        ) : null}
        <View style={styles.card}>
          {q.isPending || (!q.isError && i == null && n > 0) ? (
            <View style={styles.webLoading}>
              <ActivityIndicator color={tone.solid} />
            </View>
          ) : q.isError ? (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>Couldn’t load this deck</Text>
              <Text style={styles.emptyBody}>{slErrorMessage(q.error)}</Text>
            </View>
          ) : c ? (
            <CardWeb key={c.id} card={c} tone={tone} onExpired={refreshLinks} />
          ) : (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>
                {sims.length
                  ? 'Open a simulation below to get started.'
                  : 'There’s nothing to preview for this material.'}
              </Text>
            </View>
          )}
        </View>
        {sims.length ? (
          <View style={styles.sims}>
            {sims.map((s) => (
              <Touchable
                key={s.id}
                accessibilityLabel={`Open simulation ${s.title}`}
                onPress={() => setSim(s)}
                style={styles.simBtn}
              >
                <Icon.playSquare size={15} color="#fff" />
                <Text style={styles.simText} numberOfLines={1}>
                  {s.title}
                </Text>
              </Touchable>
            ))}
          </View>
        ) : null}
      </View>

      <View style={[styles.footer, { paddingBottom: 16 + insets.bottom }]}>
        <Touchable
          accessibilityLabel="Back"
          disabled={idx === 0}
          onPress={() => go(idx - 1)}
          style={[styles.back, { opacity: idx === 0 ? 0.4 : 1 }]}
        >
          <Icon.chevronLeft size={16} color="#fff" />
          <Text style={styles.backText}>Back</Text>
        </Touchable>
        {last ? (
          <Touchable
            accessibilityLabel={primary}
            disabled={q.isPending || busy || waitSec > 0}
            onPress={() => void finish()}
            style={[
              styles.next,
              { backgroundColor: ST.success, opacity: busy || waitSec > 0 ? 0.6 : 1 },
            ]}
          >
            {busy ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Icon.check size={15} color="#fff" />
            )}
            <Text style={[styles.nextText, { color: '#fff' }]}>{primary}</Text>
          </Touchable>
        ) : (
          <Touchable
            accessibilityLabel="Next card"
            onPress={() => go(idx + 1, true)}
            style={[styles.next, { backgroundColor: tone.solid }]}
          >
            <Text style={[styles.nextText, { color: inkOn(tone.solid) }]}>Next card</Text>
            <Icon.arrowRight size={15} color={inkOn(tone.solid)} />
          </Touchable>
        )}
      </View>
      {sim ? (
        <SimulationViewer
          simulation={{
            id: sim.id,
            simulation_id: sim.id,
            name: sim.title,
            url: sim.url,
            unit_id: null,
            unit_name: null,
            type: 'simulation',
          }}
          tone={tone}
          insets={insets}
          onClose={() => setSim(null)}
        />
      ) : null}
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
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingBottom: 8,
  },
  timeText: { flex: 1, fontFamily: FONTS.mono, fontSize: 11, color: 'rgba(255,255,255,0.85)' },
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
  // The prototype's white card (T.surface, r18) so card HTML without its own background
  // never puts dark text straight on the plum backdrop.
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
  retry: {
    marginTop: 14,
    height: 40,
    paddingHorizontal: 18,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryText: { fontSize: 13.5, fontFamily: FONTS.sansBold },
  sims: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  simBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    maxWidth: '100%',
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  simText: { flexShrink: 1, fontSize: 12.5, fontFamily: FONTS.sansSemibold, color: '#fff' },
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
