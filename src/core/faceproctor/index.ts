// @core/faceproctor — cross-platform (iOS + Android) on-device face proctoring.
//
// A SEPARATE, reusable seam from react-native-exam-guard (which owns lockdown/environment
// monitoring). This one watches the front camera with Google ML Kit face detection and
// raises debounced integrity events (no face / multiple faces / looking away / camera lost).
// It is backend-agnostic: it emits events; the consuming module maps them to its own
// proctoring log. See READ_ME below for the full contract.
//
// Public API:
//   <FaceProctorCamera active … onEvent … />   the live camera + detector (records too)
//   useProctorLog(onExternal?)                  UI accumulator: counts / banner / flagged
//   createProctorEngine(config)                 the pure decision engine (also unit-tested)
//   types: ProctorEvent, ProctorEventCode, FaceProctorConfig, FaceFrame
//
// Native deps (added to the app, not authored here):
//   react-native-vision-camera, react-native-vision-camera-face-detector,
//   react-native-worklets-core. Requires a config-plugin + `expo prebuild` (native change).
export { FaceProctorCamera, type FaceProctorCameraProps } from './FaceProctorCamera';
export { createProctorEngine, type ProctorEngine } from './engine';
export { useProctorLog, type ProctorLog, type ProctorFlagCode } from './useProctorLog';
export {
  DEFAULT_FACE_PROCTOR_CONFIG,
  type FaceFrame,
  type FaceProctorConfig,
  type ProctorEvent,
  type ProctorEventCode,
} from './types';
