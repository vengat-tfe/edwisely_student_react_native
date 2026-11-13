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
import type { ForwardRefExoticComponent, PropsWithoutRef, RefAttributes } from 'react';

import { env } from '@core/config/env';

import { FaceProctorCamera as FaceProctorCameraReal } from './FaceProctorCamera';
import { FaceProctorCameraStub } from './FaceProctorCamera.stub';
import type { FaceProctorCameraHandle, FaceProctorCameraProps } from './FaceProctorCamera';

/**
 * The live proctoring camera — REAL when ML Kit is linked, a no-op when it isn't.
 *
 * `env.faceProctorEnabled` is false only in `FACE_PROCTOR=0` builds (the iOS simulator path:
 * the ML Kit pods have no arm64-simulator slice, so react-native.config.js drops them). The
 * swap happens HERE, at module scope, because the real component calls `useFaceDetector()`
 * during render and that throws when the plugin isn't linked — a hook can't be guarded
 * inline. Consumers import the same name and need no branch of their own; the stub degrades
 * through the `onUnavailable()` path they already handle.
 *
 * Statically importing the real module is safe even when the pod is absent: the face-detector
 * package touches nothing native at import time (`initFrameProcessorPlugin` runs inside the
 * hook), so only RENDERING it would fail — and that is exactly what this switch prevents.
 */
export const FaceProctorCamera: ForwardRefExoticComponent<
  PropsWithoutRef<FaceProctorCameraProps> & RefAttributes<FaceProctorCameraHandle>
> = env.faceProctorEnabled ? FaceProctorCameraReal : FaceProctorCameraStub;

export type { FaceProctorCameraProps, FaceProctorCameraHandle };
export { createProctorEngine, type ProctorEngine } from './engine';
export { useProctorLog, type ProctorLog, type ProctorFlagCode } from './useProctorLog';
export {
  DEFAULT_FACE_PROCTOR_CONFIG,
  type FaceFrame,
  type FaceMetrics,
  type FaceProctorConfig,
  type ProctorEvent,
  type ProctorEventCode,
} from './types';
