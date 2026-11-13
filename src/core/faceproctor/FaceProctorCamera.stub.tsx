// No-op FaceProctorCamera — served by ./index when the ML Kit face detector is NOT linked
// into the native binary (`FACE_PROCTOR=0`, i.e. the iOS simulator path; see README).
//
// WHY a stub and not a Platform branch: the real component calls `useFaceDetector()`, which
// resolves the 'detectFaces' frame-processor plugin at RENDER time and throws when the pod
// isn't linked. A hook can't be called conditionally, so the swap has to happen at the
// module boundary — the same real-vs-stub shape `@core/firebase` uses.
//
// Behaviour is deliberately IDENTICAL to the real camera's own no-device fallback: render a
// plain fill (so the consumer's overlays still sit on top) and report `onUnavailable()` once.
// Every consumer already handles that path — SystemCheck drives the 'face' readiness check to
// 'fail', RecordCamera logs `cameraUnavailable` — so no screen needs a simulator branch of
// its own. On a simulator the REAL component would report exactly the same thing (there is no
// camera device to open), so this changes nothing about how the app behaves there.
//
// It cannot record, so `onRecordingFinished` never fires. The take flow still advances: its
// "saving" stage is driven by the flow reducer's own timer, not by the camera.
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

// Type-only import — erased at compile time, so this file never pulls in the real module
// (and therefore never pulls in the face-detector package).
import type { FaceProctorCameraHandle, FaceProctorCameraProps } from './FaceProctorCamera';

export const FaceProctorCameraStub = forwardRef<FaceProctorCameraHandle, FaceProctorCameraProps>(
  ({ active, onUnavailable, style }, ref) => {
    // Report once per active episode, so a consumer that re-arms the check doesn't get spammed.
    const reported = useRef(false);
    useEffect(() => {
      if (!active) {
        reported.current = false;
        return;
      }
      if (reported.current) return;
      reported.current = true;
      onUnavailable?.();
    }, [active, onUnavailable]);

    // No real camera to capture from — always null, same "never rejects" contract as the real
    // handle so a caller never needs a simulator-specific branch.
    useImperativeHandle(ref, () => ({ takePhoto: async () => null }), []);

    return <View style={[StyleSheet.absoluteFill, style]} />;
  },
);
FaceProctorCameraStub.displayName = 'FaceProctorCameraStub';
