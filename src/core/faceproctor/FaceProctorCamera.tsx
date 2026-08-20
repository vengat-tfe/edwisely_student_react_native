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
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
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
import { DEFAULT_FACE_PROCTOR_CONFIG, type FaceProctorConfig, type ProctorEvent } from './types';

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
    const device = useCameraDevice(facing);
    const { hasPermission, requestPermission } = useCameraPermission();
    const { hasPermission: hasMic, requestPermission: requestMic } = useMicrophonePermission();

    const camRef = useRef<Camera>(null);
    const engineRef = useRef(createProctorEngine(config));
    const isRecordingRef = useRef(false);

    // Keep the latest callbacks in refs so the (stable) JS handler never goes stale.
    const onEventRef = useRef(onEvent);
    const onFaceCountRef = useRef(onFaceCount);
    useEffect(() => {
      onEventRef.current = onEvent;
      onFaceCountRef.current = onFaceCount;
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
    });

    // Runs on the JS thread with each sampled detection result.
    const handleFaces = useCallback((faces: Face[]): void => {
      const now = Date.now();
      const primary = faces[0];
      const events = engineRef.current.push({
        faceCount: faces.length,
        yaw: primary?.yawAngle,
        pitch: primary?.pitchAngle,
        at: now,
      });
      onFaceCountRef.current?.(faces.length);
      for (const e of events) onEventRef.current?.(e);
    }, []);

    // Worklet → JS hop (stable across renders — handleFaces has no deps).
    const handleFacesJS = useMemo(() => Worklets.createRunOnJS(handleFaces), [handleFaces]);

    // Frame processor: detect faces at ~detectFps and hop the result to JS.
    const frameProcessor = useFrameProcessor(
      (frame) => {
        'worklet';
        runAtTargetFps(detectFps, () => {
          'worklet';
          const faces = detectFaces(frame);
          handleFacesJS(faces);
        });
      },
      [handleFacesJS, detectFaces, detectFps],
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
