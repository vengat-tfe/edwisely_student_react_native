// @core/faceproctor — cross-platform on-device face proctoring.
//
// A SEPARATE, reusable seam (NOT part of react-native-exam-guard, which owns
// lockdown/environment monitoring). It watches the front camera with Google ML Kit
// face detection (via react-native-vision-camera + a frame processor) and emits
// semantic "proctor events" (no face / multiple faces / looking away / camera lost).
//
// ⚠️ PLATFORM: symmetric by design — ML Kit face detection runs identically on
// iOS and Android, so every event here fires on BOTH platforms. The only asymmetry
// is the OS camera-permission prompt, handled inside the camera component.
//
// The library is INTENTIONALLY backend-agnostic: it emits events and never calls an
// API. The consuming module maps `ProctorEventCode` → its own proctoring log (e.g.
// videoassessment maps to `recordProctorAction`). This keeps `@core` free of any
// `@modules` dependency (ESLint boundary) and lets any future module reuse it.

/** Semantic event codes this library can raise from on-device face detection. */
export type ProctorEventCode =
  | 'monitoringStarted' // lifecycle — camera is live and detection has begun
  | 'monitoringStopped' // lifecycle — detection stopped (unmount / blur)
  | 'cameraUnavailable' // no camera permission / no device — cannot monitor
  | 'noFace' // 0 faces sustained — student left / camera covered
  | 'faceReturned' // a face came back after a `noFace` episode
  | 'multipleFaces' // ≥2 faces sustained — another person in frame
  | 'lookingAway'; // primary face turned away (yaw/pitch) sustained — optional

/** A raised proctor event (after debounce/hysteresis in the engine). */
export interface ProctorEvent {
  code: ProctorEventCode;
  /** epoch ms when the sustained condition tripped. */
  at: number;
  /** face count observed at trip time (where relevant). */
  faceCount?: number;
  /** primary-face head Euler angles (deg) at trip time (lookingAway). */
  yaw?: number;
  pitch?: number;
  /** Lifecycle markers (`monitoringStarted/Stopped`) that should NOT inflate the
   *  faculty "flagged" count — the consumer logs these with a null event id. */
  lifecycle?: boolean;
}

/** One detector reading, normalized so the engine is platform-agnostic. The camera
 *  component fills this from the ML Kit frame-processor result. */
export interface FaceFrame {
  faceCount: number;
  /** primary face head yaw (deg, +right/−left); undefined when no face. */
  yaw?: number;
  /** primary face head pitch (deg, +up/−down); undefined when no face. */
  pitch?: number;
  /** epoch ms of this reading. */
  at: number;
}

/** Tunables. Sensible defaults are applied in the engine; a consumer can override
 *  from the backend `restrictive_config` (e.g. multi_face_limit) at the report layer. */
export interface FaceProctorConfig {
  /** ms a condition must persist before it becomes a violation (kills flicker). */
  sustainMs?: number; // default 1500
  /** ms cooldown before the SAME event can fire again (kills spam). */
  cooldownMs?: number; // default 4000
  /** enable the `lookingAway` signal (off by default — gaze is noisier than presence). */
  detectGaze?: boolean; // default false
  /** |yaw| beyond this (deg) counts as looking away. */
  gazeYawDeg?: number; // default 35
  /** |pitch| beyond this (deg) counts as looking away. */
  gazePitchDeg?: number; // default 30
  /** how often the camera samples a frame for detection (ms) — throttled for battery. */
  sampleMs?: number; // default 700
}

/** Resolved config (all fields present) — the engine's internal shape. */
export type ResolvedFaceProctorConfig = Required<FaceProctorConfig>;

export const DEFAULT_FACE_PROCTOR_CONFIG: ResolvedFaceProctorConfig = {
  sustainMs: 1500,
  cooldownMs: 4000,
  detectGaze: false,
  gazeYawDeg: 35,
  gazePitchDeg: 30,
  sampleMs: 700,
};
