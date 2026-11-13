// The live proctoring camera. Renders the front camera (react-native-vision-camera),
// runs Google ML Kit face detection in a throttled frame processor, feeds the pure
// engine, and emits debounced ProctorEvents. The SAME camera can also record the
// answer clip, so a module never needs two competing camera instances.
//
// Uses VisionCamera's own <Camera> (proper forwardRef) + a manual frame processor,
// NOT the face-detector package's wrapped <Camera> — that wrapper takes `ref` as a
// plain prop (React 19 style), which React 18 does not forward, breaking recording.
//
// ⚠️ PLATFORM: fully cross-platform. ML Kit face detection + VisionCamera recording work
// on BOTH iOS and Android; the only branch is the OS permission prompt (handled here).
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import {
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
  useWindowDimensions,
} from 'react-native';
import {
  Camera,
  runAtTargetFps,
  useCameraDevice,
  useCameraPermission,
  useFrameProcessor,
  useMicrophonePermission,
  type VideoFile,
} from 'react-native-vision-camera';
import { useFaceDetector, type Face } from 'react-native-vision-camera-face-detector';
import { Worklets } from 'react-native-worklets-core';

import { createProctorEngine } from './engine';
import { logger } from '@core/utils';

import {
  DEFAULT_FACE_PROCTOR_CONFIG,
  type FaceMetrics,
  type FaceProctorConfig,
  type ProctorEvent,
} from './types';

export interface FaceProctorCameraProps {
  /** Monitor only while true — wire to screen focus and/or the recording window. Flipping
   *  it false stops detection (and emits `monitoringStopped`); true (re)starts it. */
  active: boolean;
  /** Detection tuning (sustain/cooldown/gaze/sample rate). */
  config?: FaceProctorConfig;
  /** Debounced proctor events. Map these to your backend log (e.g. recordProctorAction). */
  onEvent?: (event: ProctorEvent) => void;
  /** Live face count on every processed sample — for an on-screen "1 face" indicator. */
  onFaceCount?: (count: number) => void;
  /** Live, undebounced per-sample reading (count + centring + head angles) for on-screen
   *  guidance such as "stay centred in frame". Fires on EVERY processed sample. */
  onFaceMetrics?: (metrics: FaceMetrics) => void;
  /** Camera/mic unavailable (permission denied or no device) — cannot monitor. */
  onUnavailable?: () => void;
  /** Record the answer on this same camera. Flip true→false to start→stop a take. */
  recording?: boolean;
  /** Recording finished (after `recording` goes false) — the local file to upload. */
  onRecordingFinished?: (video: VideoFile) => void;
  /** Recording failed. */
  onRecordingError?: (error: unknown) => void;
  /** Camera facing — 'front' for proctoring (default). */
  facing?: 'front' | 'back';
  /** View style — defaults to absolute-fill so it sits behind the module's own overlays. */
  style?: StyleProp<ViewStyle>;
  /** Enables takePhoto() on the ref. Off by default — every consumer that doesn't ask for it
   *  is completely unaffected (same Camera config as before this existed). */
  enablePhotoCapture?: boolean;
}

/** Imperative handle for capturing a still frame off the SAME camera instance already doing
 *  live detection/recording, so a consumer never needs a second competing camera. */
export interface FaceProctorCameraHandle {
  /** Null if capture isn't enabled, the camera isn't ready, or the capture throws — never
   *  rejects, so a caller can always safely `await` it without its own try/catch. */
  takePhoto: () => Promise<{ path: string } | null>;
}

export const FaceProctorCamera = forwardRef<FaceProctorCameraHandle, FaceProctorCameraProps>(
  (
    {
      active,
      config,
      onEvent,
      onFaceCount,
      onFaceMetrics,
      onUnavailable,
      recording = false,
      onRecordingFinished,
      onRecordingError,
      facing = 'front',
      style,
      enablePhotoCapture = false,
    },
    ref,
  ) => {
    // ML Kit reports face bounds in the detector's own coordinate space. Left to itself that is
    // the ROTATED sensor frame, which does not line up with `frame.width/height` (those stay in
    // landscape sensor orientation) — normalising against them put a centred face at
    // offCentre 0.5-1.0. `autoMode` + the window size makes the lib emit bounds in window
    // coordinates, so centring is computed against the same axes it was measured in.
    const { width: winW, height: winH } = useWindowDimensions();
    const windowRef = useRef({ w: winW, h: winH });
    windowRef.current = { w: winW, h: winH };

    const device = useCameraDevice(facing);
    const { hasPermission, requestPermission } = useCameraPermission();
    const { hasPermission: hasMic, requestPermission: requestMic } = useMicrophonePermission();

    const camRef = useRef<Camera>(null);
    const engineRef = useRef(createProctorEngine(config));
    const isRecordingRef = useRef(false);

    // Keep the latest callbacks in refs so the (stable) JS handler never goes stale.
    const onEventRef = useRef(onEvent);
    const onFaceCountRef = useRef(onFaceCount);
    const onFaceMetricsRef = useRef(onFaceMetrics);
    useEffect(() => {
      onEventRef.current = onEvent;
      onFaceCountRef.current = onFaceCount;
      onFaceMetricsRef.current = onFaceMetrics;
    });

    const sampleMs = config?.sampleMs ?? DEFAULT_FACE_PROCTOR_CONFIG.sampleMs;
    // Detection frequency for the frame processor (fps). ~sampleMs between reads, clamped.
    const detectFps = Math.max(1, Math.min(10, Math.round(1000 / sampleMs)));

    // Ask for camera + mic once.
    useEffect(() => {
      if (!hasPermission) void requestPermission();
      if (!hasMic) void requestMic();
    }, [hasPermission, hasMic, requestPermission, requestMic]);

    // Surface an unavailable camera so the consumer can log/notify.
    const grantedButNoDevice = hasPermission && device == null;
    useEffect(() => {
      if (!hasPermission || grantedButNoDevice) onUnavailable?.();
    }, [hasPermission, grantedButNoDevice, onUnavailable]);

    // Lifecycle markers + fresh engine per monitoring episode.
    useEffect(() => {
      if (!active) return undefined;
      engineRef.current.reset();
      onEventRef.current?.({ code: 'monitoringStarted', at: Date.now(), lifecycle: true });
      return () => {
        onEventRef.current?.({ code: 'monitoringStopped', at: Date.now(), lifecycle: true });
      };
    }, [active]);

    const { detectFaces } = useFaceDetector({
      performanceMode: 'fast',
      landmarkMode: 'none',
      contourMode: 'none',
      classificationMode: 'none',
      cameraFacing: facing,
      autoMode: true,
      windowWidth: winW,
      windowHeight: winH,
    });

    // Mean frame luma, refreshed ~1×/sec by the worklet below and read by every face sample.
    // Kept in a ref (not state) so a brightness change never re-renders the camera.
    const brightnessRef = useRef<number | undefined>(undefined);
    const handleBrightness = useCallback((luma: number): void => {
      brightnessRef.current = luma;
    }, []);
    const handleBrightnessJS = useMemo(
      () => Worklets.createRunOnJS(handleBrightness),
      [handleBrightness],
    );

    // Runs on the JS thread with each sampled detection result.
    const handleFaces = useCallback((faces: Face[]): void => {
      const now = Date.now();
      const primary = faces[0];
      const { w: frameW, h: frameH } = windowRef.current;
      // Radial distance of the face's centre from the frame's centre, normalised so 0 is dead
      // centre and 1 is the edge. Radial (not per-axis) on purpose: the sensor's orientation
      // can transpose x/y relative to the preview, and a centred face reads ~0.5 on both axes
      // either way, so the measure survives that without needing orientation handling.
      let offCentre: number | undefined;
      if (primary && frameW > 0 && frameH > 0) {
        const b = primary.bounds;
        const dx = (b.x + b.width / 2) / frameW - 0.5;
        const dy = (b.y + b.height / 2) / frameH - 0.5;
        offCentre = Math.min(1, Math.hypot(dx, dy) * 2);
      }
      // Dev-only: ML Kit does not always populate head Euler angles depending on detector
      // options, and a missing angle silently disables `lookingAway` rather than erroring.
      // Logging the raw values makes that visible on a real device instead of guessable.
      if (__DEV__ && primary)
        logger.info(
          '[faceproctor] yaw=%s pitch=%s offCentre=%s brightness=%s',
          String(primary.yawAngle),
          String(primary.pitchAngle),
          String(offCentre),
          String(brightnessRef.current),
        );
      const events = engineRef.current.push({
        faceCount: faces.length,
        yaw: primary?.yawAngle,
        pitch: primary?.pitchAngle,
        offCentre,
        brightness: brightnessRef.current,
        at: now,
      });
      onFaceCountRef.current?.(faces.length);
      onFaceMetricsRef.current?.({
        faceCount: faces.length,
        offCentre,
        brightness: brightnessRef.current,
        yaw: primary?.yawAngle,
        pitch: primary?.pitchAngle,
      });
      for (const e of events) onEventRef.current?.(e);
    }, []);

    // Worklet → JS hop (stable across renders — handleFaces has no deps).
    const handleFacesJS = useMemo(() => Worklets.createRunOnJS(handleFaces), [handleFaces]);

    // Frame processor: detect faces at ~detectFps and hop the result to JS.
    const frameProcessor = useFrameProcessor(
      (frame) => {
        'worklet';
        // Brightness, measured for real rather than inferred from "did ML Kit find a face".
        // Only 1×/sec: reading the pixel buffer is far more expensive than face detection, and
        // room lighting does not change faster than that.
        runAtTargetFps(1, () => {
          'worklet';
          const data = new Uint8Array(frame.toArrayBuffer());
          // YUV (VisionCamera's default): the first width*height bytes are the luma plane.
          // A shorter buffer means some other pixel format — skip rather than read garbage.
          const lumaLen = frame.width * frame.height;
          if (data.length < lumaLen) return;
          // ~1500 samples is plenty for a mean and keeps the scan off the hot path.
          const step = Math.max(1, Math.floor(lumaLen / 1500));
          let sum = 0;
          let n = 0;
          for (let i = 0; i < lumaLen; i += step) {
            sum += data[i] as number;
            n += 1;
          }
          if (n > 0) handleBrightnessJS(sum / n / 255);
        });
        runAtTargetFps(detectFps, () => {
          'worklet';
          const faces = detectFaces(frame);
          handleFacesJS(faces);
        });
      },
      [handleFacesJS, detectFaces, detectFps, handleBrightnessJS],
    );

    useImperativeHandle(
      ref,
      () => ({
        takePhoto: async () => {
          const cam = camRef.current;
          if (!cam || !enablePhotoCapture) return null;
          try {
            const photo = await cam.takePhoto();
            return { path: photo.path };
          } catch {
            return null;
          }
        },
      }),
      [enablePhotoCapture],
    );

    // Start/stop the answer recording on the same camera.
    useEffect(() => {
      const cam = camRef.current;
      if (!cam) return;
      if (recording && !isRecordingRef.current && active && hasMic) {
        isRecordingRef.current = true;
        cam.startRecording({
          onRecordingFinished: (video) => {
            isRecordingRef.current = false;
            onRecordingFinished?.(video);
          },
          onRecordingError: (error) => {
            isRecordingRef.current = false;
            onRecordingError?.(error);
          },
        });
      } else if (!recording && isRecordingRef.current) {
        isRecordingRef.current = false;
        void cam.stopRecording();
      }
    }, [recording, active, hasMic, onRecordingFinished, onRecordingError]);

    const isActive = active && hasPermission && device != null;

    // No permission / no device → a plain fill so the module's overlays still render on top.
    if (!device || !hasPermission) return <View style={[StyleSheet.absoluteFill, style]} />;

    return (
      <Camera
        ref={camRef}
        style={[StyleSheet.absoluteFill, style]}
        device={device}
        isActive={isActive}
        video
        photo={enablePhotoCapture}
        audio={hasMic}
        frameProcessor={isActive ? frameProcessor : undefined}
      />
    );
  },
);
FaceProctorCamera.displayName = 'FaceProctorCamera';
