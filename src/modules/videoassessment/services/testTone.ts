// A short, self-contained speaker-test tone — synthesized locally as a WAV data URI so the
// system-check "speaker" test actually plays real audio, without bundling a new asset file.
// Hermes has no reliable btoa/Buffer (same limitation noted in modules/help/services/freshdesk.ts),
// so the base64 step is hand-rolled here too, kept module-local since only this file needs it.
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const base64FromBytes = (bytes: Uint8Array): string => {
  let out = '';
  let i = 0;
  while (i < bytes.length) {
    const c1 = bytes[i++]!;
    const c2 = i < bytes.length ? bytes[i++]! : NaN;
    const c3 = i < bytes.length ? bytes[i++]! : NaN;
    const e1 = c1 >> 2;
    const e2 = ((c1 & 3) << 4) | ((Number.isNaN(c2) ? 0 : c2) >> 4);
    const e3 = Number.isNaN(c2) ? 64 : ((c2 & 15) << 2) | ((Number.isNaN(c3) ? 0 : c3) >> 6);
    const e4 = Number.isNaN(c3) ? 64 : c3 & 63;
    out +=
      B64.charAt(e1) +
      B64.charAt(e2) +
      (e3 === 64 ? '=' : B64.charAt(e3)) +
      (e4 === 64 ? '=' : B64.charAt(e4));
  }
  return out;
};

const writeAscii = (buf: Uint8Array, offset: number, str: string): void => {
  for (let i = 0; i < str.length; i++) buf[offset + i] = str.charCodeAt(i);
};
const writeU32LE = (buf: Uint8Array, offset: number, v: number): void => {
  buf[offset] = v & 0xff;
  buf[offset + 1] = (v >> 8) & 0xff;
  buf[offset + 2] = (v >> 16) & 0xff;
  buf[offset + 3] = (v >> 24) & 0xff;
};
const writeU16LE = (buf: Uint8Array, offset: number, v: number): void => {
  buf[offset] = v & 0xff;
  buf[offset + 1] = (v >> 8) & 0xff;
};

/** Tone duration (seconds) — the speaker-test UI's "Playing…" state should match this. */
export const TEST_TONE_DURATION_SEC = 0.9;

/** A brief 880Hz tone (mono, 16-bit PCM), linearly faded out to avoid a click at the end. */
const synthesizeToneWav = (): string => {
  const sampleRate = 8000;
  const freq = 880;
  const numSamples = Math.floor(sampleRate * TEST_TONE_DURATION_SEC);
  const dataSize = numSamples * 2;
  const buf = new Uint8Array(44 + dataSize);
  writeAscii(buf, 0, 'RIFF');
  writeU32LE(buf, 4, 36 + dataSize);
  writeAscii(buf, 8, 'WAVE');
  writeAscii(buf, 12, 'fmt ');
  writeU32LE(buf, 16, 16);
  writeU16LE(buf, 20, 1); // PCM
  writeU16LE(buf, 22, 1); // mono
  writeU32LE(buf, 24, sampleRate);
  writeU32LE(buf, 28, sampleRate * 2); // byte rate = sampleRate * blockAlign
  writeU16LE(buf, 32, 2); // block align
  writeU16LE(buf, 34, 16); // bits per sample
  writeAscii(buf, 36, 'data');
  writeU32LE(buf, 40, dataSize);
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const fadeOut = 1 - i / numSamples;
    const sample = Math.sin(2 * Math.PI * freq * t) * fadeOut * 0.5;
    const intSample = Math.max(-32768, Math.min(32767, Math.round(sample * 32767)));
    writeU16LE(buf, 44 + i * 2, intSample & 0xffff);
  }
  return `data:audio/wav;base64,${base64FromBytes(buf)}`;
};

/** Computed once at module load — the source never changes, so useAudioPlayer(TEST_TONE_URI)
 *  only ever loads it a single time. */
export const TEST_TONE_URI = synthesizeToneWav();
