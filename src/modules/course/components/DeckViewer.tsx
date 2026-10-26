// Full-screen study-deck viewer — prototype chrome (top bar, deck switcher,
// progress segments, prev/next) around REAL cards: each card is a complete HTML
// document from getUnitStudyContent, rendered in a WebView inside the white card.
// Extras (web-app parity, approved): per-card audio — language picker + Listen /
// stop / playback speed via the concept-summary audio lambda + expo-audio.
// Telemetry: every card change/close reports time-spent via onCardSeen (parent
// fires trackCardProgress and invalidates the unit query on close).
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { isOfflineError } from '@core/api';
import { Touchable } from '@core/components';
import { ensureOnline, showAlert } from '@core/utils';

import { Icon } from '../Icons';
import { courseApi } from '../services/courseApi';
import { FONTS, inkOn, ST, type Tone } from '../theme';
import type { UnitCard, UnitTopic } from '../types';
import { ScreenGradient } from './atoms';

const LANGS = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'Hindi' },
  { code: 'te', label: 'Telugu' },
  { code: 'ta', label: 'Tamil' },
  { code: 'mr', label: 'Marathi' },
  { code: 'kn', label: 'Kannada' },
  { code: 'ml', label: 'Malayalam' },
];
const RATES = [1, 1.25, 1.5, 0.75];

// Card HTML documents carry their own page-level styling (a purple/violet gradient
// background, 100vh min-height, flex-centering) meant for a standalone full page — inside
// our WebView that leaks through around the card content instead of the app's surface
// color. Appended AFTER the card's own <style>, so this wins on rule order (plus
// !important) and strips just that page-level styling, leaving the card itself untouched.
export const CARD_RESET =
  '<meta name="viewport" content="width=device-width, initial-scale=1">' +
  '<style>html,body{background:transparent !important;margin:0 !important;padding:0 !important;' +
  'min-height:0 !important;height:auto !important;display:block !important;}</style>';

// Set the playback rate while KEEPING the narrator's pitch (voice) natural at 1.25×/1.5×.
// expo-audio 0.3.x is asymmetric across platforms, which is why iOS sounded wrong (SGC-36):
//   • Android — `setPlaybackRate(rate)` takes ONE arg; with `shouldCorrectPitch` it plays
//     `PlaybackParameters(rate, 1.0)`, so the pitch is preserved. A 2nd arg throws (arity
//     mismatch) — that's the "0.3 rejects the 2-arg overload" the old code hit.
//   • iOS — `setPlaybackRate(rate, quality?)`. WITHOUT the quality the native impl falls back
//     to `AVAudioTimePitchAlgorithm.varispeed`, which shifts pitch WITH speed → the "different
//     voice" at 1.5×+. Passing `'high'` selects `.spectral`, which time-stretches WITHOUT
//     changing pitch — matching Android. ('medium' maps to varispeed, so it must be 'high'/'low'.)
const applyPlaybackRate = (player: ReturnType<typeof useAudioPlayer>, rate: number): void => {
  player.shouldCorrectPitch = true;
  if (Platform.OS === 'ios') {
    player.setPlaybackRate(rate, 'high');
  } else {
    player.setPlaybackRate(rate);
  }
};

// Generated audio urls cached per "cardId:lang" for the whole app session (module
// scope, survives closing/reopening the deck) so a re-listen reuses the already
// generated mp3 instead of waiting on the server to regenerate it every time
// (SGC-35: audio "takes time to work" on each reopen). Cleared on JS reload.
const audioUrlCache = new Map<string, string>();
// Cards must count toward reading progress at most ONCE, and only when the student
// actually dwelled on them. See leaveCard (SGC-23).
const READ_DWELL_SECS = 1.5;

type DeckViewerProps = {
  // syllabusName: the deck grid card's title (matches web) — carried on each topic by
  // unitTopics() in CourseDetailScreen.tsx, kept here as an extension so the viewer's own
  // header stays consistent with the card the student just tapped.
  topics: (UnitTopic & { syllabusName: string })[];
  deckIndex: number;
  /** Resume pointer — opens this card of the initial deck when present. */
  startCardId?: number | null;
  tone: Tone;
  // Passed from the parent screen — a RN Modal is a separate native root, so reading
  // insets inside it returns 0. The parent reads the real device insets and hands
  // them down.
  insets: EdgeInsets;
  /** Time-spent telemetry — fired for the card being LEFT (switch or close). */
  onCardSeen: (card: UnitCard, secs: number) => void;
  onClose: () => void;
};

const orderedCards = (t: UnitTopic | undefined): UnitCard[] =>
  [...(t?.cards ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

export const DeckViewer = ({
  topics,
  deckIndex,
  startCardId,
  tone,
  insets,
  onCardSeen,
  onClose,
}: DeckViewerProps): JSX.Element | null => {
  const list = topics;
  const [di, setDi] = useState(deckIndex || 0);
  const [i, setI] = useState(() => {
    if (startCardId == null) return 0;
    const idx = orderedCards(list[deckIndex || 0]).findIndex((c) => c.id === startCardId);
    return idx < 0 ? 0 : idx;
  });
  const shownAtRef = useRef(Date.now());
  // Card ids already reported as read in THIS viewer session — a card is counted
  // once regardless of how often it's revisited (SGC-23).
  const reportedRef = useRef<Set<number>>(new Set());

  // ── Audio (Listen) ──
  const [lang, setLang] = useState('en');
  const [langOpen, setLangOpen] = useState(false);
  const [rateIdx, setRateIdx] = useState(0);
  const [audioLoading, setAudioLoading] = useState(false);
  // Monotonic token: a language switch, a card change, or a new Listen bumps it, so a
  // superseded in-flight generateConceptSummaryAudio resolve neither plays the wrong
  // audio nor fires its own alert (MOB_006 rapid-tap spam, MOB_008 wrong-language race).
  const audioReqRef = useRef(0);
  // The player is (re)created BY SOURCE — expo-audio 0.3's native replace() uses
  // replaceMediaItem(0, …), which silently no-ops on a player created without a
  // source, so feeding the url through useAudioPlayer is the only reliable path.
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const pendingPlayRef = useRef(false);
  const player = useAudioPlayer(audioUrl ? { uri: audioUrl } : null);
  const playerStatus = useAudioPlayerStatus(player);
  const playing = playerStatus.playing;

  // iOS silences remote audio under expo-audio's default (ambient) category — the
  // hardware mute switch mutes it, so narration is silent while Android is fine
  // (MOB_007). Route playback so it plays even in silent mode. Harmless on Android.
  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
  }, []);

  // A new url just produced a new player instance — start it if a play is pending.
  useEffect(() => {
    if (!audioUrl || !pendingPlayRef.current) return;
    pendingPlayRef.current = false;
    try {
      applyPlaybackRate(player, RATES[rateIdx] ?? 1);
      player.play();
    } catch {
      showAlert('Could not play the audio. Please try again.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fire once per new player/url
  }, [audioUrl, player]);

  // The deck header matches the grid card's title (syllabus_name, web parity) — NOT
  // topic_name, which the numbered chapter list below still uses to distinguish sub-topics
  // bundled under one deck.
  const topicName = list[di]?.syllabusName ?? '';
  const cards = orderedCards(list[di]);
  const c = cards[i];
  const atFirst = i === 0;
  const atLast = i === cards.length - 1;
  const hasPrevDeck = di > 0;
  const hasNextDeck = di < list.length - 1;

  const stopAudio = (): void => {
    try {
      player.pause();
    } catch {
      // player may already be released on unmount — best-effort stop
    }
  };

  // Report the card being LEFT, reset the clock, stop any narration.
  // SGC-23: only count a card as read ONCE per session and only when the student
  // actually dwelled on it. Backend derives reading % from the distinct cards it
  // receives progress for; pressing Back to skim to the first card / exit passes
  // through cards in a fraction of a second each, and without this guard those
  // pass-throughs get POSTed and inflate the % (the reported 50→75 jump on resume).
  const leaveCard = (): void => {
    const secs = c ? (Date.now() - shownAtRef.current) / 1000 : 0;
    if (c && secs >= READ_DWELL_SECS && !reportedRef.current.has(c.id)) {
      reportedRef.current.add(c.id);
      onCardSeen(c, secs);
    }
    shownAtRef.current = Date.now();
    audioReqRef.current += 1; // leaving this card cancels any audio still preparing for it
    stopAudio();
  };

  const goToCard = (k: number): void => {
    if (k === i) return;
    leaveCard();
    setI(k);
  };
  const goNext = (): void => {
    if (!atLast) goToCard(i + 1);
    else if (hasNextDeck) {
      leaveCard();
      setDi(di + 1);
      setI(0);
    }
  };
  const goPrev = (): void => {
    if (!atFirst) goToCard(i - 1);
    else if (hasPrevDeck) {
      leaveCard();
      const prevCards = orderedCards(list[di - 1]);
      setDi(di - 1);
      setI(Math.max(0, prevCards.length - 1));
    }
  };
  const openDeck = (k: number): void => {
    if (k === di) return;
    leaveCard();
    setDi(k);
    setI(0);
  };
  const close = (): void => {
    leaveCard();
    onClose();
  };
  // Rendered as an absolute-fill overlay (NOT a native Modal) so it covers the WHOLE
  // screen incl. the Android nav-bar area (SGC-34). The overlay doesn't intercept the
  // hardware back button the way a Modal's onRequestClose does, so wire it here (via a
  // ref so it always runs the latest close, reporting the CURRENT card). No-op on iOS.
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeRef.current();
      return true;
    });
    return () => sub.remove();
  }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps -- reset the clock when the visible card changes
  useEffect(() => {
    shownAtRef.current = Date.now();
  }, [di, i]);

  const listen = (): void => {
    if (!c) return;
    if (playing) {
      stopAudio();
      return;
    }
    if (audioLoading) return; // a request is already preparing — ignore re-taps (MOB_006)
    if (!ensureOnline()) return;
    const key = `${c.id}:${lang}`;
    const play = (url: string): void => {
      if (url === audioUrl) {
        // Same source already loaded — the player instance is reusable.
        try {
          void player.seekTo(0);
          applyPlaybackRate(player, RATES[rateIdx] ?? 1);
          player.play();
        } catch {
          showAlert('Could not play the audio. Please try again.');
        }
        return;
      }
      pendingPlayRef.current = true;
      setAudioUrl(url); // → new player for this source; the effect above starts it
    };
    const cached = audioUrlCache.get(key);
    if (cached) {
      play(cached);
      return;
    }
    audioReqRef.current += 1;
    const reqId = audioReqRef.current; // this request's token (MOB_006/008)
    setAudioLoading(true);
    courseApi
      .generateConceptSummaryAudio(c.id, lang)
      .then((url) => {
        if (url) audioUrlCache.set(key, url); // valid url — cache regardless of staleness
        if (reqId !== audioReqRef.current) return; // superseded by a lang/card switch → drop
        if (!url) {
          showAlert('Audio is not available for this card yet.');
          return;
        }
        play(url);
      })
      .catch((e: unknown) => {
        if (reqId !== audioReqRef.current) return; // superseded → don't stack an alert
        if (!isOfflineError(e)) showAlert('Could not load the audio. Please try again.');
      })
      .finally(() => setAudioLoading(false));
  };

  const cycleRate = (): void => {
    const next = (rateIdx + 1) % RATES.length;
    setRateIdx(next);
    try {
      applyPlaybackRate(player, RATES[next] ?? 1);
    } catch {
      // no source loaded yet — the rate applies on the next play()
    }
  };

  if (!c) return null;

  const langLabel = LANGS.find((l) => l.code === lang)?.label ?? 'English';
  // Simulations / cards without inline html render from their hosted url instead.
  const webSource =
    c.html && c.is_simulation !== 1 ? { html: c.html + CARD_RESET } : { uri: c.card_url };

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: tone.ink,
          paddingTop: insets.top,
          paddingBottom: Math.max(insets.bottom, 8),
        },
      ]}
    >
      <ScreenGradient tone={tone} id={`deck-grad-${tone.solid.replace('#', '')}`} />
      {/* top bar */}
      <View style={styles.topBar}>
        <Touchable accessibilityLabel="Close" onPress={close} style={styles.topBtn}>
          <Icon.x size={17} color="#fff" />
        </Touchable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.deckCount}>
            Deck {di + 1} of {list.length}
          </Text>
          <Text style={styles.topicName} numberOfLines={1}>
            {topicName}
          </Text>
        </View>
        <Text style={styles.cardCount}>
          {i + 1} / {cards.length}
        </Text>
      </View>

      {/* audio controls — language · listen/stop · speed */}
      <View style={styles.audioRow}>
        <Touchable
          accessibilityLabel="Audio language"
          onPress={() => setLangOpen((v) => !v)}
          // Lock language selection while audio is being generated so a mid-flight switch
          // can't fire a second request / alert (MOB_006). Re-enabled once it settles.
          disabled={audioLoading}
          style={[styles.audioChip, audioLoading ? { opacity: 0.45 } : null]}
        >
          <Text style={styles.audioChipText}>{langLabel}</Text>
          <Icon.chevronDown size={12} color="#fff" />
        </Touchable>
        <Touchable
          accessibilityLabel={playing ? 'Stop audio' : 'Listen'}
          onPress={listen}
          style={[styles.audioChip, playing ? { backgroundColor: tone.solid } : null]}
        >
          {audioLoading ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : playing ? (
            <View style={styles.stopSquare} />
          ) : (
            <Icon.play size={12} color="#fff" />
          )}
          <Text style={styles.audioChipText}>
            {audioLoading ? 'Preparing…' : playing ? 'Stop' : 'Listen'}
          </Text>
        </Touchable>
        <Touchable accessibilityLabel="Playback speed" onPress={cycleRate} style={styles.audioChip}>
          <Text style={styles.audioChipText}>{RATES[rateIdx]}×</Text>
        </Touchable>
      </View>
      {langOpen ? (
        <View style={styles.langMenu}>
          {LANGS.map((l) => {
            const on = l.code === lang;
            return (
              <Touchable
                key={l.code}
                accessibilityLabel={l.label}
                // Also locked while generating (MOB_006) — covers the case where the menu was
                // already open when the request started.
                disabled={audioLoading}
                onPress={() => {
                  audioReqRef.current += 1; // cancel any in-flight audio for the old language (MOB_008)
                  setLang(l.code);
                  setLangOpen(false);
                  stopAudio();
                }}
                style={[
                  styles.langItem,
                  on ? { backgroundColor: tone.solid } : null,
                  audioLoading ? { opacity: 0.45 } : null,
                ]}
              >
                <Text style={[styles.langItemText, on ? { color: inkOn(tone.solid) } : null]}>
                  {l.label}
                </Text>
                {on ? <Icon.check size={12} color={inkOn(tone.solid)} /> : null}
              </Touchable>
            );
          })}
        </View>
      ) : null}

      {/* deck switcher */}
      {list.length > 1 ? (
        <View style={styles.switcherWrap}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.switcher}
          >
            {list.map((t, k) => {
              const on = k === di;
              return (
                <Touchable
                  key={t.topic_id}
                  accessibilityLabel={t.syllabusName}
                  onPress={() => openDeck(k)}
                  style={[
                    styles.switchChip,
                    on
                      ? { backgroundColor: tone.solid, borderColor: 'transparent' }
                      : {
                          backgroundColor: 'rgba(255,255,255,0.1)',
                          borderColor: 'rgba(255,255,255,0.25)',
                        },
                  ]}
                >
                  <Text
                    style={[styles.switchText, { color: on ? inkOn(tone.solid) : '#fff' }]}
                    numberOfLines={1}
                  >
                    {k + 1}. {t.syllabusName}
                  </Text>
                </Touchable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {/* progress */}
      <View style={styles.progress}>
        {cards.map((_, k) => (
          <Touchable
            key={k}
            accessibilityLabel={`Card ${k + 1}`}
            onPress={() => goToCard(k)}
            style={styles.progSegWrap}
          >
            <View
              style={[
                styles.progSeg,
                { backgroundColor: k <= i ? tone.solid : 'rgba(255,255,255,0.22)' },
              ]}
            />
          </Touchable>
        ))}
      </View>

      {/* card — the HTML document scrolls INSIDE the WebView (no nested scroll) */}
      <View style={styles.cardWrap}>
        <View style={styles.card}>
          <WebView
            key={`${di}-${i}`}
            source={webSource}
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
        </View>
      </View>

      {/* footer nav */}
      <View style={styles.footer}>
        <Touchable
          accessibilityLabel="Previous"
          disabled={atFirst && !hasPrevDeck}
          onPress={goPrev}
          style={[styles.navBack, { opacity: atFirst && !hasPrevDeck ? 0.4 : 1 }]}
        >
          <Icon.chevronLeft size={16} color="#fff" />
          <Text style={styles.navBackText}>{atFirst && hasPrevDeck ? 'Prev' : 'Back'}</Text>
        </Touchable>
        {atLast && !hasNextDeck ? (
          <Touchable
            accessibilityLabel="Finish unit"
            onPress={close}
            style={[styles.navNext, { backgroundColor: ST.success }]}
          >
            <Icon.check size={15} color="#fff" />
            <Text style={[styles.navNextText, { color: '#fff' }]}>Finish unit</Text>
          </Touchable>
        ) : (
          <Touchable
            accessibilityLabel="Next"
            onPress={goNext}
            style={[styles.navNext, { backgroundColor: tone.solid }]}
          >
            <Text style={[styles.navNextText, { color: inkOn(tone.solid) }]}>
              {atLast && hasNextDeck ? 'Next deck' : 'Next card'}
            </Text>
            <Icon.arrowRight size={15} color={inkOn(tone.solid)} />
          </Touchable>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  // Absolute-fill overlay covering the whole screen (incl. under the nav bar) — see
  // the render comment (SGC-34). zIndex keeps it above the tab ScrollView.
  root: { ...StyleSheet.absoluteFillObject, zIndex: 50 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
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
  deckCount: {
    fontSize: 9.5,
    fontFamily: FONTS.mono,
    color: 'rgba(255,255,255,0.8)',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  topicName: { fontSize: 14.5, fontFamily: FONTS.sansBold, color: '#fff' },
  cardCount: { fontFamily: FONTS.mono, fontSize: 12.5, color: 'rgba(255,255,255,0.9)' },
  // audio controls
  audioRow: { flexDirection: 'row', gap: 6, paddingHorizontal: 14, paddingBottom: 9 },
  audioChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingVertical: 5,
    paddingHorizontal: 11,
    borderRadius: 999,
  },
  audioChipText: { fontSize: 11, fontFamily: FONTS.sansSemibold, color: '#fff' },
  stopSquare: { width: 9, height: 9, borderRadius: 1.5, backgroundColor: '#fff' },
  langMenu: {
    position: 'absolute',
    top: 108,
    left: 14,
    zIndex: 20,
    backgroundColor: '#241b26',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    borderRadius: 12,
    paddingVertical: 5,
    width: 170,
  },
  langItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    paddingHorizontal: 13,
  },
  langItemText: { fontSize: 12.5, fontFamily: FONTS.sansSemibold, color: '#fff' },
  switcherWrap: { flexShrink: 0 },
  switcher: { gap: 6, paddingHorizontal: 14, paddingBottom: 9, alignItems: 'center' },
  switchChip: { borderWidth: 1, paddingVertical: 5, paddingHorizontal: 11, borderRadius: 999 },
  switchText: { fontSize: 11, fontFamily: FONTS.sansSemibold, maxWidth: 160 },
  progress: { flexDirection: 'row', gap: 4, paddingHorizontal: 14, paddingBottom: 12 },
  progSegWrap: { flex: 1 },
  progSeg: { height: 4, borderRadius: 2 },
  cardWrap: { flex: 1, minHeight: 0, paddingHorizontal: 14, paddingBottom: 8 },
  // No card chrome — the HTML card carries its own background; the wrapper is just a
  // rounded clip so the WebView corners match the frame.
  card: { flex: 1, backgroundColor: 'transparent', borderRadius: 18, overflow: 'hidden' },
  web: { flex: 1, backgroundColor: 'transparent' },
  webContainer: { borderRadius: 18 },
  webLoading: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  // Nav sits lower, with more breathing room below the card.
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingTop: 20,
    paddingBottom: 24,
  },
  navBack: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 46,
    paddingHorizontal: 18,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  navBackText: { color: '#fff', fontFamily: FONTS.sansSemibold, fontSize: 14 },
  navNext: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 46,
    borderRadius: 12,
  },
  navNextText: { fontFamily: FONTS.sansSemibold, fontSize: 14.5 },
});
