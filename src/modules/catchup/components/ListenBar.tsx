// Per-card audio for a read step — language picker · Listen/Stop · playback speed.
// Web parity: the same controls the web app puts on catch-up cards, driven by the same
// concept-summary audio lambda the course page's deck viewer uses
// (POST /concept_summary/generateConceptSummaryAudio, keyed on the card's tcs_id).
//
// The audio handling here is ported from the course deck viewer rather than reinvented —
// its platform quirks were each paid for once already (pitch correction per platform,
// iOS silent-mode routing, request tokens against rapid taps, session url cache). Styled
// for THIS module: the runner is a light screen, so the chips are outlined on paper
// instead of translucent-on-gradient.
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';

import { isOfflineError } from '@core/api';
import { Touchable } from '@core/components';
import { ensureOnline, showToast } from '@core/utils';

import { Icon } from '../Icons';
import { catchupApi } from '../services/catchupApi';
import { FONTS, T, inkOn, type Tone } from '../theme';
import type { StepResource } from '../apiTypes';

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

// Web's wording for a failed generation — kept identical so a tester sees one message
// across both apps.
const GEN_FAILED = "Couldn't generate audio.";
const PLAY_FAILED = "Couldn't play audio.";

// Generated urls cached per "tcsId:lang" for the whole app session (module scope, so it
// survives leaving and re-entering the runner) — a re-listen reuses the mp3 instead of
// waiting on the server to regenerate it.
const audioUrlCache = new Map<string, string>();

/**
 * The card id the audio lambda takes as `tcs_id`. getTrack carries it in the resource's
 * generic source-row pair: `ref_table: 'topic_concept_summary'` + `ref_id` (verified
 * against a live read step — ref_id 6655/6656/6657 for a 3-card recap). The table is
 * checked rather than assumed, so a resource sourced from anything else returns null and
 * the bar hides instead of narrating the wrong row.
 */
export const TCS_TABLE = 'topic_concept_summary';
export const tcsIdOf = (res: StepResource | undefined): number | null =>
  res?.ref_table === TCS_TABLE && typeof res.ref_id === 'number' && Number.isFinite(res.ref_id)
    ? res.ref_id
    : null;

// Set the playback rate while KEEPING the narrator's pitch natural at 1.25×/1.5×.
// expo-audio 0.3.x is asymmetric across platforms (see the course deck viewer, SGC-36):
// Android's setPlaybackRate takes ONE arg and preserves pitch via shouldCorrectPitch;
// iOS needs the 'high' quality arg to pick the spectral algorithm, or it varispeeds and
// the voice changes with the speed.
const applyPlaybackRate = (player: ReturnType<typeof useAudioPlayer>, rate: number): void => {
  player.shouldCorrectPitch = true;
  if (Platform.OS === 'ios') {
    player.setPlaybackRate(rate, 'high');
  } else {
    player.setPlaybackRate(rate);
  }
};

export const ListenBar = ({ tcsId, tone }: { tcsId: number | null; tone: Tone }): JSX.Element => {
  const [lang, setLang] = useState('en');
  const [langOpen, setLangOpen] = useState(false);
  const [rateIdx, setRateIdx] = useState(0);
  const [loading, setLoading] = useState(false);
  // Monotonic token: switching language or card, or starting a new Listen, bumps it so a
  // superseded in-flight request neither plays the wrong audio nor stacks its own alert.
  const reqRef = useRef(0);
  // The player is (re)created BY SOURCE — expo-audio 0.3's replace() no-ops on a player
  // built without one, so the url has to go through useAudioPlayer.
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const pendingPlayRef = useRef(false);
  const player = useAudioPlayer(audioUrl ? { uri: audioUrl } : null);
  const playing = useAudioPlayerStatus(player).playing;

  // iOS silences remote audio under expo-audio's default (ambient) category — the hardware
  // mute switch would mute narration while Android played fine. Harmless on Android.
  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
  }, []);

  const stop = (): void => {
    try {
      player.pause();
    } catch {
      // already released (unmount) — best-effort stop
    }
  };

  // Paging to another resource cancels whatever was preparing for the old one and stops
  // playback, so narration never bleeds across cards.
  useEffect(() => {
    reqRef.current += 1;
    setLangOpen(false);
    stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run on card change only
  }, [tcsId]);

  // A new url means a new player instance — start it if a play is pending.
  useEffect(() => {
    if (!audioUrl || !pendingPlayRef.current) return;
    pendingPlayRef.current = false;
    try {
      applyPlaybackRate(player, RATES[rateIdx] ?? 1);
      player.play();
    } catch {
      showToast(PLAY_FAILED);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fire once per new player/url
  }, [audioUrl, player]);

  const listen = (): void => {
    if (tcsId == null) return;
    if (playing) {
      stop();
      return;
    }
    if (loading) return; // a request is already preparing — ignore re-taps
    if (!ensureOnline()) return;
    const key = `${tcsId}:${lang}`;
    const play = (url: string): void => {
      if (url === audioUrl) {
        // Same source already loaded — replay the existing player.
        try {
          void player.seekTo(0);
          applyPlaybackRate(player, RATES[rateIdx] ?? 1);
          player.play();
        } catch {
          showToast(PLAY_FAILED);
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
    reqRef.current += 1;
    const reqId = reqRef.current;
    setLoading(true);
    catchupApi
      .generateConceptSummaryAudio(tcsId, lang)
      .then((url) => {
        if (url) audioUrlCache.set(key, url); // valid url — cache regardless of staleness
        if (reqId !== reqRef.current) return; // superseded by a lang/card switch → drop
        if (!url) {
          showToast(GEN_FAILED);
          return;
        }
        play(url);
      })
      .catch((e: unknown) => {
        if (reqId !== reqRef.current) return; // superseded → don't stack a message
        // A language with no stored mp3 goes to the TTS provider, which can fail (quota,
        // unsupported voice) — the server answers 500 "Audio generation failed". Web shows a
        // transient "Couldn't generate audio." for this, so match it: a toast the student can
        // read past, not a modal they must dismiss before trying another language.
        if (!isOfflineError(e)) showToast(GEN_FAILED);
      })
      .finally(() => setLoading(false));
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

  const langLabel = LANGS.find((l) => l.code === lang)?.label ?? 'English';

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <Touchable
          accessibilityLabel="Audio language"
          onPress={() => setLangOpen((v) => !v)}
          // Locked while generating so a mid-flight switch can't fire a second request.
          disabled={loading}
          style={[styles.chip, loading ? { opacity: 0.45 } : null]}
        >
          <Text style={styles.chipText}>{langLabel}</Text>
          <Icon.chevronDown size={12} color={T.muted} />
        </Touchable>
        <Touchable
          accessibilityLabel={playing ? 'Stop audio' : 'Listen'}
          onPress={listen}
          style={[
            styles.chip,
            playing ? { backgroundColor: tone.solid, borderColor: tone.solid } : null,
          ]}
        >
          {loading ? (
            <ActivityIndicator size="small" color={tone.solid} />
          ) : playing ? (
            <View style={[styles.stopSquare, { backgroundColor: inkOn(tone.solid) }]} />
          ) : (
            <Icon.volume size={13} color={tone.ink} />
          )}
          <Text style={[styles.chipText, playing ? { color: inkOn(tone.solid) } : null]}>
            {loading ? 'Preparing…' : playing ? 'Stop' : 'Listen'}
          </Text>
        </Touchable>
        <Touchable accessibilityLabel="Playback speed" onPress={cycleRate} style={styles.chip}>
          <Text style={styles.chipText}>{RATES[rateIdx]}×</Text>
        </Touchable>
      </View>
      {langOpen ? (
        <View style={styles.menu}>
          {LANGS.map((l) => {
            const on = l.code === lang;
            return (
              <Touchable
                key={l.code}
                accessibilityLabel={l.label}
                disabled={loading}
                onPress={() => {
                  reqRef.current += 1; // cancel any in-flight audio for the old language
                  setLang(l.code);
                  setLangOpen(false);
                  stop();
                }}
                style={[
                  styles.menuItem,
                  on ? { backgroundColor: tone.soft } : null,
                  loading ? { opacity: 0.45 } : null,
                ]}
              >
                <Text style={[styles.menuText, on ? { color: tone.ink } : null]}>{l.label}</Text>
                {on ? <Icon.check size={12} color={tone.solid} /> : null}
              </Touchable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  // The menu is absolutely positioned against this wrapper, so it must sit above the
  // card area that follows it in the layout.
  wrap: { zIndex: 20 },
  // paddingTop clears the pager dots above (their own paddingBottom is only 4); the card
  // below adds its own 12 of margin, so 4 here keeps the gaps either side about even.
  row: { flexDirection: 'row', gap: 7, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 4 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    paddingVertical: 8,
    paddingHorizontal: 13,
    borderRadius: 999,
  },
  chipText: { fontSize: 11.5, fontFamily: FONTS.sansSemibold, color: T.ink },
  stopSquare: { width: 9, height: 9, borderRadius: 1.5 },
  menu: {
    // Clears the chip row above it: 10 padding + ~34 chip height + a few px of air.
    position: 'absolute',
    top: 48,
    left: 16,
    zIndex: 30,
    elevation: 6, // Android draws by elevation, not zIndex, for overlapping siblings
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    paddingVertical: 5,
    width: 176,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    paddingHorizontal: 13,
  },
  menuText: { fontSize: 12.5, fontFamily: FONTS.sansSemibold, color: T.ink },
});
