// Self-learning content step that isn't a deck (handoff §8 rendering table):
//   content.file → the course page's MaterialViewer in its `sl` mode (PDF / image / video inline,
//                  links open outside), with the step's "Mark done" wired to markContentProgress
//   content.body → the rich-text reading in a WebView
//   neither      → "There's nothing to preview for this material."
// Study time and completion go through useSLContentProgress, same as the deck player.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';
import { storage } from '@core/storage';
import { showAlert } from '@core/utils';

import { Icon } from '../Icons';
import { useSLContent } from '../hooks/useSelfLearn';
import { useSLContentProgress } from '../hooks/useSLContentProgress';
import { fmtClock } from '../selflearn/flow';
import { slErrorMessage } from '../services/selfLearnApi';
import { FONTS, ST, T, type Tone } from '../theme';
import type { CoMaterial } from '../types';
import { HINT } from './SLDeckPlayer';
import { MaterialViewer } from './MaterialViewer';
import { SLButton, SLTimeSpent } from './SLAtoms';

/** Reopen a reading where the student left it: restore the scroll, then report it (throttled). */
const scrollScript = (y: number): string => `
  (function () {
    var restore = ${y};
    function apply() { if (restore > 0) window.scrollTo(0, restore); }
    apply();
    window.addEventListener('load', apply);
    setTimeout(apply, 300);
    var t = null;
    window.addEventListener('scroll', function () {
      if (t) return;
      t = setTimeout(function () {
        t = null;
        window.ReactNativeWebView.postMessage(String(Math.round(window.scrollY)));
      }, 500);
    });
  })();
  true;`;

const READING_CSS =
  '<meta name="viewport" content="width=device-width, initial-scale=1"><style>body{font-family:-apple-system,Roboto,sans-serif;font-size:16px;line-height:1.6;color:#1F1B16;padding:16px;margin:0;word-wrap:break-word}img{max-width:100%;height:auto}pre{white-space:pre-wrap}</style>';

const extOfUrl = (url: string, category: string | null): string => {
  const clean = url.split(/[?#]/)[0] ?? '';
  const dot = clean.lastIndexOf('.');
  const slash = clean.lastIndexOf('/');
  if (dot > slash) return clean.slice(dot + 1).toLowerCase();
  return (category ?? '').toLowerCase();
};

export const SLMaterialPlayer = ({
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
  note?: string | null;
  doneLabel?: string | null;
  onDone: (wasDone: boolean) => void;
  onClose: () => void;
}): JSX.Element => {
  const q = useSLContent(blockId);
  // The cached copy from an earlier visit has that visit's time — wait for this visit's fetch.
  const fresh = q.isFetchedAfterMount || q.isError || (!q.isFetching && !!q.data);
  const data = fresh ? q.data : undefined;
  const progress = useSLContentProgress(blockId);
  const readKey = `pl:read:${blockId}`;
  const timeKey = `pl:time:${blockId}`;
  // Read once, so saving the position as the student scrolls never reloads the page.
  const [readScript] = useState(() => scrollScript(storage.getNumber(readKey) ?? 0));
  // The server's total can lag a visit behind (the last report is sent on close): never show less
  // than this device last showed, so reopening neither resets to 0:00 nor jumps (ISS_055).
  const [baseSecs] = useState(() => storage.getNumber(timeKey) ?? 0);
  const timeSpent = (): number =>
    Math.max(data?.progress.time_spent_sec ?? 0, baseSecs) + progress.sessionSecs();
  const [busy, setBusy] = useState(false);
  const [, tick] = useState(0);
  // Frozen at first load: the hourly link refresh must not turn this visit into a revisit.
  const doneAtOpen = useRef<boolean | null>(null);
  if (data && doneAtOpen.current == null) doneAtOpen.current = data.progress.completed;
  const wasDone = !!doneAtOpen.current;

  useEffect(() => {
    if (data) progress.open();
  }, [data, progress]);

  const completeOn = data?.complete_on ?? 'manual';
  const minSec = data?.content.meta?.min_view_sec ?? 60;
  const studied = (data?.progress.time_spent_sec ?? 0) + progress.sessionSecs();
  const waitSec = completeOn === 'min_time' && !wasDone ? Math.max(0, minSec - studied) : 0;
  useEffect(() => {
    if (waitSec <= 0) return undefined;
    const id = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, [waitSec]);

  const close = (): void => {
    if (data) storage.setNumber(timeKey, Math.round(timeSpent()));
    progress.flush();
    onClose();
  };
  const finish = async (): Promise<void> => {
    if (data) storage.setNumber(timeKey, Math.round(timeSpent()));
    if (doneLabel || wasDone) {
      progress.flush();
      onDone(wasDone);
      return;
    }
    setBusy(true);
    try {
      const ok = await progress.markDone();
      if (ok) onDone(false);
      else
        showAlert(
          HINT[completeOn]?.(Math.ceil(minSec / 60)) ?? 'Not complete yet.',
          undefined,
          'Not complete yet.',
        );
    } catch (e) {
      showAlert(slErrorMessage(e));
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

  const file = data?.content.file;
  const material = useMemo<CoMaterial | null>(
    () =>
      file
        ? {
            // Negative: MaterialViewer keeps a local "done" flag per material id — never let a
            // block id collide with a real course material's.
            id: -blockId,
            name: file.name || title,
            file_url: file.url,
            file_type: extOfUrl(file.url, file.category),
            unit_id: null,
            type: 'unit_level',
            ...(file.read_minutes ? { readtime: file.read_minutes } : {}),
          }
        : null,
    [file, blockId, title],
  );
  const bodySource = useMemo(
    () => (data?.content.body ? { html: READING_CSS + data.content.body } : null),
    [data?.content.body],
  );

  if (material)
    return (
      <MaterialViewer
        material={material}
        tone={tone}
        insets={insets}
        onClose={close}
        sl={{
          kicker,
          ...(note ? { note } : {}),
          done: wasDone,
          doneLabel: primary,
          onDone: () => {
            if (!busy && waitSec <= 0) void finish();
          },
          ...(data ? { timeSpent } : {}),
          resumeKey: `pl:page:${blockId}`,
        }}
      />
    );

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <View style={[styles.hIcon, { backgroundColor: tone.soft }]}>
          <Icon.docs size={17} color={tone.solid} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.kicker} numberOfLines={1}>
            {kicker}
          </Text>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
        </View>
        {data ? <SLTimeSpent secs={timeSpent} /> : null}
        <Touchable accessibilityLabel="Close" onPress={close} style={styles.close}>
          <Icon.x size={15} color={T.muted} />
        </Touchable>
      </View>

      <View style={styles.body}>
        {note ? (
          <View style={styles.note}>
            <Icon.target size={14} color={ST.warning} style={{ marginTop: 1 }} />
            <Text style={styles.noteText}>{note}</Text>
          </View>
        ) : null}
        <View style={styles.page}>
          {q.isPending || !data ? (
            <View style={styles.center}>
              <ActivityIndicator color={tone.solid} />
            </View>
          ) : q.isError ? (
            <View style={styles.center}>
              <Text style={styles.empty}>{slErrorMessage(q.error)}</Text>
            </View>
          ) : bodySource ? (
            <WebView
              source={bodySource}
              originWhitelist={['*']}
              style={styles.web}
              injectedJavaScript={readScript}
              onMessage={(e) => {
                const y = Number(e.nativeEvent.data);
                if (Number.isFinite(y)) storage.setNumber(readKey, y);
              }}
            />
          ) : (
            <View style={styles.center}>
              <Text style={styles.empty}>There’s nothing to preview for this material.</Text>
            </View>
          )}
        </View>
      </View>

      <View style={[styles.footer, { paddingBottom: 16 + insets.bottom }]}>
        <Text style={styles.footNote}>
          {wasDone ? 'Already marked done' : 'Mark it done once you’ve gone through it'}
        </Text>
        <SLButton
          label={primary}
          color={tone.solid}
          h={42}
          fs={13.5}
          arrow
          arrowSize={14}
          disabled={busy || q.isPending || waitSec > 0}
          onPress={() => void finish()}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, zIndex: 70, backgroundColor: T.bg },
  // header (padding 14, surface, bottom hairline)
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 14,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  hIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kicker: {
    fontSize: 9.5,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  title: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  close: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // body (padding 16, gap 12)
  body: { flex: 1, padding: 16, gap: 12 },
  note: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
    paddingVertical: 9,
    paddingHorizontal: 11,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: `${ST.warning}33`,
    backgroundColor: ST.warningSoft,
  },
  noteText: { flex: 1, fontSize: 12, lineHeight: 17, fontFamily: FONTS.sans, color: T.ink },
  page: {
    flex: 1,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 10,
    overflow: 'hidden',
  },
  web: { flex: 1, backgroundColor: 'transparent' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  empty: {
    fontSize: 13.5,
    lineHeight: 20,
    fontFamily: FONTS.sans,
    color: T.muted,
    textAlign: 'center',
  },
  // footer (padding 12/14/16)
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 12,
    paddingHorizontal: 14,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  footNote: { flex: 1, fontSize: 11.5, lineHeight: 16, fontFamily: FONTS.sans, color: T.muted },
});
