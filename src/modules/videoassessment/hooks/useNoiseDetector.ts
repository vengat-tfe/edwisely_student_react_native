// Background-noise proxy for proctoring — NOT built anywhere in this app before. Monitors mic
// level via a SEPARATE expo-audio recorder while the camera's own recording is running, and
// fires onNoise() when the level stays loud for a sustained window (same sustain+cooldown
// hysteresis shape as @core/faceproctor's engine, so a brief spike — a door, a cough — doesn't
// spam violations).
//
// ⚠️ RISK — read before trusting this in production: expo-audio's recorder and the video
// recording's own embedded audio track are TWO SEPARATE audio consumers claiming the same mic.
// This has NOT been verified on a physical device. Every native call here is wrapped so a
// failure (e.g. the OS refusing a second concurrent recording session) makes noise detection
// silently do nothing — it must never be able to affect the actual exam recording.
//
// ⚠️ CALIBRATION — the dB threshold below is a reasonable guess, not measured against a real
// room/device. Needs tuning once tested live.
import { useEffect, useRef } from 'react';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  useAudioRecorder,
  useAudioRecorderState,
  type RecordingOptions,
} from 'expo-audio';

/** metering is dBFS (~ -160 = silence … 0 = max). Above this, sustained, counts as noise. */
const NOISE_DB_THRESHOLD = -20;
const SUSTAIN_MS = 2500;
const COOLDOWN_MS = 10000;
const METERING_INTERVAL_MS = 500;

const OPTIONS = { ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true } as RecordingOptions;

/** Feed `active` = the same recording-in-progress flag the camera itself uses. */
export const useNoiseDetector = (active: boolean, onNoise: () => void): void => {
  const recorder = useAudioRecorder(OPTIONS);
  const state = useAudioRecorderState(recorder, METERING_INTERVAL_MS);
  const startedRef = useRef(false);
  const sinceRef = useRef<number | null>(null);
  const lastFiredRef = useRef<number | null>(null);
  const onNoiseRef = useRef(onNoise);
  useEffect(() => {
    onNoiseRef.current = onNoise;
  });

  // Start/stop the metering-only recorder alongside `active`. Every step is best-effort: a
  // thrown error here (permission denied, mic already exclusively held, …) just means noise
  // detection doesn't run this session — never surfaced to the caller, never blocks recording.
  useEffect(() => {
    if (!active) return undefined;
    let cancelled = false;
    sinceRef.current = null;
    lastFiredRef.current = null;
    void (async () => {
      try {
        const perm = await requestRecordingPermissionsAsync();
        if (!perm.granted || cancelled) return;
        await recorder.prepareToRecordAsync();
        if (cancelled) return;
        recorder.record();
        startedRef.current = true;
      } catch {
        startedRef.current = false;
      }
    })();
    return () => {
      cancelled = true;
      if (startedRef.current) {
        startedRef.current = false;
        recorder.stop().catch(() => {});
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  // Sustain + cooldown hysteresis over the polled metering level.
  useEffect(() => {
    if (!active || state.metering == null) return;
    const now = Date.now();
    if (state.metering >= NOISE_DB_THRESHOLD) {
      if (sinceRef.current == null) sinceRef.current = now;
      const sustained = now - sinceRef.current >= SUSTAIN_MS;
      const cooled = lastFiredRef.current == null || now - lastFiredRef.current >= COOLDOWN_MS;
      if (sustained && cooled) {
        lastFiredRef.current = now;
        onNoiseRef.current();
      }
    } else {
      sinceRef.current = null;
    }
  }, [active, state.metering]);
};
