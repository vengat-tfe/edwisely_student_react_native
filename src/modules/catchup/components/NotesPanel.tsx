// Per-track notes — a free-text scratchpad the student can jot in while working a
// catch-up track (parity with the web runner's "My notes" side panel).
//
// Persistence (QA #8/#10): notes are SERVER-backed. The note is fetched via `useNotes`
// (GET /getNotes) which the RUNNER already mounts alongside getTrack, so by the time
// this panel opens the note is in cache and seeds instantly — no empty flash. Edits
// autosave via POST /saveNotes every 5s while open (and once on close), updating the
// query cache so a reopen is instant. MMKV keeps a per-track offline cache so the panel
// still works (and nothing is lost) with no connection.
// Built as an absolute-fill overlay (not a native Modal) so it composes with the app's
// root overlays, matching the runner's other overlays.
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';

import { storage } from '@core/storage';
import { isOnline } from '@core/utils';
import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { catchupApi } from '../services/catchupApi';
import { catchupKeys, useNotes } from '../hooks/useCatchup';
import { FONTS, T, type Tone } from '../theme';

const keyFor = (trackId: number): string => `catchup.notes.${trackId}`;
/** Autosave cadence while the panel is open (QA #10). */
const AUTOSAVE_MS = 5000;

export const NotesPanel = ({
  trackId,
  trackTitle,
  visible,
  onClose,
  tone,
}: {
  trackId: number;
  trackTitle: string;
  visible: boolean;
  onClose: () => void;
  tone: Tone;
}): JSX.Element | null => {
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  // Reads the note the runner already prefetched (shared query key) — so `data` is
  // usually present the instant this panel opens.
  const notesQ = useNotes(trackId, visible);
  const serverBody = notesQ.data?.body ?? null;

  const [text, setText] = useState('');
  // Refs so the 5s interval always sees the latest text / last-saved value without
  // re-arming the timer on every keystroke.
  const textRef = useRef('');
  const savedRef = useRef('');
  // True once we've seeded from the SERVER note this open (vs. the MMKV cache).
  const seededRef = useRef(false);

  const applySeed = (v: string): void => {
    setText(v);
    textRef.current = v;
    savedRef.current = v;
  };

  // Seed on open, reconciling a late-arriving server note without clobbering typing.
  useEffect(() => {
    if (!visible) {
      seededRef.current = false;
      return;
    }
    if (!seededRef.current) {
      if (serverBody != null) {
        // Prefetched note is ready → seed from it (unless the user already typed over
        // an earlier cache seed), and mark fully seeded.
        if (textRef.current === savedRef.current) applySeed(serverBody);
        seededRef.current = true;
        storage.setString(keyFor(trackId), serverBody);
      } else {
        // Not fetched yet → show the offline cache instantly; the branch above adopts
        // the server value when it arrives (this effect re-runs on `serverBody`).
        applySeed(storage.getString(keyFor(trackId)) ?? '');
      }
    } else if (
      serverBody != null &&
      serverBody !== textRef.current &&
      textRef.current === savedRef.current
    ) {
      // A background refresh changed the note and the user hasn't diverged — adopt it.
      applySeed(serverBody);
      storage.setString(keyFor(trackId), serverBody);
    }
  }, [visible, trackId, serverBody]);

  // Persist to the server only when the text changed since the last save. Silent (no
  // loader/alert) and skipped while offline, so a background tick never pops the shared
  // offline alert — MMKV holds the text and the next tick/open retries.
  const flush = (): void => {
    const body = textRef.current;
    if (body === savedRef.current || !isOnline()) return;
    void catchupApi
      .saveNotes({ track_id: trackId, body })
      .then((n) => {
        savedRef.current = body;
        // Keep the query cache fresh so a reopen shows the latest without a refetch.
        qc.setQueryData(catchupKeys.notes(trackId), {
          track_id: trackId,
          body,
          saved_at: n?.saved_at,
        });
      })
      .catch(() => {
        // Transient — the next 5s tick (or the on-close flush) retries.
      });
  };

  // Autosave loop while open; final flush on close/unmount.
  useEffect(() => {
    if (!visible) return undefined;
    const id = setInterval(flush, AUTOSAVE_MS);
    return () => {
      clearInterval(id);
      flush();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, trackId]);

  const onChange = (v: string): void => {
    setText(v);
    textRef.current = v;
    storage.setString(keyFor(trackId), v); // offline cache; the server save is the 5s tick
  };

  if (!visible) return null;

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: 12 + insets.top }]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.eyebrow, { color: tone.ink }]}>My notes</Text>
          {/* Capped at two lines (QA #4) — long track titles otherwise pushed the
              header tall. */}
          <Text style={styles.sub} numberOfLines={2} ellipsizeMode="tail">
            {trackTitle}
          </Text>
        </View>
        <Touchable accessibilityLabel="Close notes" onPress={onClose} style={styles.iconBtn}>
          <Icon.x size={16} color={T.muted} />
        </Touchable>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <TextInput
          style={[styles.input, { paddingBottom: 16 + insets.bottom }]}
          value={text}
          onChangeText={onChange}
          multiline
          placeholder={`Jot down anything as you go through "${trackTitle}" — key points, doubts, formulas…`}
          placeholderTextColor={T.mutedSoft}
          textAlignVertical="top"
          autoFocus
        />
      </KeyboardAvoidingView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, backgroundColor: T.bg, zIndex: 30 },
  header: {
    paddingBottom: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  eyebrow: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  sub: { fontSize: 13, fontFamily: FONTS.sansBold, color: T.ink, marginTop: 2 },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flex: 1,
    fontSize: 14.5,
    lineHeight: 22,
    color: T.ink,
    fontFamily: FONTS.sans,
    paddingHorizontal: 16,
    paddingTop: 16,
  },
});
