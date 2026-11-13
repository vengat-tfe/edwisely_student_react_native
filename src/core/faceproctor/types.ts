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
  /** Mean luma of the frame, 0 (black) to 1 (white). Undefined when the pixel format has no
   *  readable luma plane. */
  brightness?: number;
  /** How far the primary face's centre sits from the frame's centre: 0 = dead centre,
   *  1 = at the edge. Undefined when no face. Radial, so it stays meaningful even if the
   *  sensor's axes are transposed relative to the preview. */
  offCentre?: number;
  /** epoch ms of this reading. */
  at: number;
}

/** A live, UNDEBOUNCED reading for on-screen guidance ("stay centred in frame"). The engine's
 *  events are deliberately debounced for violation logging; UI feedback must be immediate, so
 *  it reads this instead. */
export interface FaceMetrics {
  faceCount: number;
  offCentre?: number;
  /** Mean frame luma, 0–1. Sampled ~1×/sec, independent of the face sample rate. */
  brightness?: number;
  yaw?: number;
  pitch?: number;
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
  gazeYawDeg?: number; // default 25
  /** |pitch| beyond this (deg) counts as looking away. */
  gazePitchDeg?: number; // default 20
  /** how often the camera samples a frame for detection (ms) — throttled for battery. */
  sampleMs?: number; // default 700
  /** offCentre beyond this counts as "not centred" (0 = dead centre, 1 = frame edge). */
  centreTolerance?: number; // default 0.28
  /** Mean luma below this reads as "too dark to be proctored" (0–1). */
  minBrightness?: number; // default 0.18
}

/** Resolved config (all fields present) — the engine's internal shape. */
export type ResolvedFaceProctorConfig = Required<FaceProctorConfig>;

export const DEFAULT_FACE_PROCTOR_CONFIG: ResolvedFaceProctorConfig = {
  sustainMs: 1500,
  cooldownMs: 4000,
  detectGaze: false,
  // Lowered from 35/30. `lookingAway` requires faceCount === 1, but ML Kit in 'fast' mode
  // tends to lose the face entirely past roughly 30-35 degrees of yaw — so at the old
  // thresholds the head was usually already undetectable by the time the angle qualified,
  // and the frame registered as `noFace` instead. These fire while the face is still tracked.
  gazeYawDeg: 25,
  gazePitchDeg: 20,
  sampleMs: 700,
  centreTolerance: 0.28,
  minBrightness: 0.18,
};
