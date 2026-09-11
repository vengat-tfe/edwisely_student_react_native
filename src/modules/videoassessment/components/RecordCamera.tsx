// Camera for the take flow — now backed by the reusable @core/faceproctor seam
// (react-native-vision-camera + ML Kit). ONE front camera does two jobs:
//   1) records the spoken answer and uploads it (initiateUploadV2 → PUT S3 → questionSubmissionV2)
//   2) runs live face proctoring (no-face / multiple-faces / looking-away), reporting each
//      detection to recordProctorAction.
// Both happen ONLY for a real test (testId + questionId present); otherwise it's a live
// preview + local proctoring so the demo still shows the student's camera.
//
// ⚠️ PLATFORM: cross-platform — VisionCamera recording + ML Kit detection run on iOS and
// Android alike (see @core/faceproctor). No platform branch here.
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { VideoFile } from 'react-native-vision-camera';

import { ApiError, isOfflineError } from '@core/api';
import {
  DEFAULT_FACE_PROCTOR_CONFIG,
  FaceProctorCamera,
  useProctorLog,
  type FaceMetrics,
  type FaceProctorCameraHandle,
  type ProctorEvent,
} from '@core/faceproctor';
import { showAlert, showConfirm } from '@core/utils';

import type { FileRef } from '../apiTypes';
import { F } from '../theme';
import type { RecStage } from './flowState';
import { uploadTakeVideo, videoassessmentRemote } from '../services/videoassessmentRemote';

/** How often to post a live face capture while recording — a guess pending a real cadence
 *  answer from backend on what "while recording" actually means. */
const FACIAL_CAPTURE_INTERVAL_MS = 30_000;

/** Semantic proctor code → the backend `action` string logged in recordProctorAction.
 *  The matching `proctoring_event_id` is resolved from getTest.proctoring_events by this
 *  same string. Real codes are UPPERCASE_SNAKE_CASE — `TAB_SWITCH` and `MULTI_FACE` are
 *  confirmed examples from the real 21-row catalogue.
 *  ⚠️ noFace/lookingAway/cameraUnavailable are NOT explicitly confirmed — extrapolated from
 *  the same naming convention, pending the real full 21-code list. monitoringStarted/Stopped
 *  are pure lifecycle markers (always sent with a null id, never resolved against this map),
 *  so their string doesn't need to match a real code. */
const ACTION: Record<string, string> = {
  noFace: 'NO_FACE', // ⚠ extrapolated, not explicitly confirmed
  multipleFaces: 'MULTI_FACE', // confirmed
  lookingAway: 'LOOKING_AWAY', // ⚠ extrapolated, not explicitly confirmed
  cameraUnavailable: 'CAMERA_UNAVAILABLE', // ⚠ extrapolated, not explicitly confirmed
  monitoringStarted: 'monitoringStarted',
  monitoringStopped: 'monitoringStopped',
};

export const RecordCamera = ({
  stage,
  testId,
  questionId,
  attemptNumber,
  proctoringEvents,
  cameraRequired = true,
  onMultiFace,
  onViolation,
  onTakeRecorded,
  onTakeUploaded,
}: {
  stage: RecStage;
  testId?: number;
  questionId?: number;
  attemptNumber: number;
  /** event_code → proctoring_event_id, from getTest.proctoring_events (real tests only). */
  proctoringEvents?: Record<string, number>;
  /** getTest.proctoring.camera_required — gates the periodic identity-photo capture (Open
   *  book has no face monitoring at all). Defaults true so every other caller/preset is
   *  unaffected. */
  cameraRequired?: boolean;
  /** Fired on each multipleFaces detection, for restrictive_config.multi_face_limit counting. */
  onMultiFace?: () => void;
  /** QA-only: every real (non-lifecycle) camera/noise event, by type — for the test-mode
   *  gate's violations report. Fires for BOTH real tests and demo, unlike the backend log
   *  below (which needs a real testId + questionId). */
  onViolation?: (type: string) => void;
  /** Fired the moment the camera hands back the file, BEFORE the upload starts — so review
   *  can play the take straight off disk instead of waiting on (or depending on) the network. */
  onTakeRecorded?: (info: { questionId: number; attemptNumber: number; localUri: string }) => void;
  /** Fired once the S3 upload AND submitQuestion have both succeeded, so the UI can stop
   *  claiming the take is still uploading. */
  onTakeUploaded?: (info: { questionId: number; attemptNumber: number }) => void;
}): JSX.Element => {
  // Snapshot the take's identity when recording starts, so the async upload after stop
  // isn't affected by the flow advancing (attempts increment / next question).
  const takeRef = useRef<{ questionId: number; attemptNumber: number } | null>(null);
  // In-flight uploads keyed by attempt number — an upload can still be running (slow
  // connection) when the student starts a NEW take before it finishes. Tracked so that
  // superseded attempt's multipart upload gets cancelled instead of left dangling on S3.
  const inFlightRef = useRef(new Map<number, { upload_id: string; video_s3_key: string }>());

  // Report every detection to the backend proctoring log (real tests only). Lifecycle
  // markers (monitoringStarted/Stopped) send a null id so they don't inflate the flag count;
  // faceReturned is a positive UI signal and isn't logged.
  const report = useCallback(
    (e: ProctorEvent): void => {
      if (e.code === 'faceReturned') return;
      if (!e.lifecycle) onViolation?.(e.code);
      if (e.code === 'multipleFaces') onMultiFace?.();
      if (testId == null || questionId == null) return;
      const id = e.lifecycle ? null : (proctoringEvents?.[ACTION[e.code] ?? e.code] ?? null);
      void videoassessmentRemote
        .recordProctorAction({
          questionnaire_id: testId,
          question_id: questionId,
          action: ACTION[e.code] ?? e.code,
          proctoring_event_id: id,
        })
        .catch(() => {});
    },
    [testId, questionId, proctoringEvents, onMultiFace, onViolation],
  );

  const log = useProctorLog(report);

  // IMMEDIATE on-screen warning. `log.banner` is driven by the ENGINE, which deliberately
  // debounces (sustain + cooldown) so violations are not logged on a flicker — that is correct
  // for the record, but it meant the student saw "face not visible" 2-3s after covering the
  // camera. This reads the raw per-sample metrics instead: the warning appears at once, while
  // the logged violation still waits for the debounce.
  const [liveWarn, setLiveWarn] = useState<string | null>(null);
  // Camera loss has no per-sample reading to recover from (no frames means no metrics), so it
  // is tracked separately and cleared as soon as samples resume.
  const [cameraLost, setCameraLost] = useState(false);
  const onMetrics = useCallback((m: FaceMetrics): void => {
    setCameraLost(false);
    const next =
      m.faceCount === 0
        ? 'Your face is not visible'
        : m.faceCount > 1
          ? 'More than one face in frame'
          : Math.abs(m.yaw ?? 0) > DEFAULT_FACE_PROCTOR_CONFIG.gazeYawDeg ||
              Math.abs(m.pitch ?? 0) > DEFAULT_FACE_PROCTOR_CONFIG.gazePitchDeg
            ? 'Look at the camera'
            : null;
    setLiveWarn((prev) => (prev === next ? prev : next));
  }, []);

  // §1 postFacialFeatures — live in-exam face capture, powers the POST-EXAM AWS Rekognition
  // impersonation check. Best-effort: a failed capture/upload never blocks or interrupts the
  // actual answer recording — this is a SEPARATE, non-critical side channel.
  const camHandleRef = useRef<FaceProctorCameraHandle>(null);
  useEffect(() => {
    if (stage !== 'recording' || testId == null || !cameraRequired) return undefined;
    const capture = (): void => {
      void (async () => {
        const photo = await camHandleRef.current?.takePhoto();
        if (!photo) return;
        const screenshot: FileRef = {
          uri: `file://${photo.path}`,
          type: 'image/jpeg',
          name: 'screenshot.jpg',
        };
        await videoassessmentRemote.postFacialFeatures(testId, screenshot);
      })().catch(() => {});
    };
    capture();
    const id = setInterval(capture, FACIAL_CAPTURE_INTERVAL_MS);
    return () => clearInterval(id);
  }, [stage, testId, cameraRequired]);

  // Upload + finalize one take, retrying in place on failure — the video file stays on
  // disk at `video.path` regardless of outcome, so a retry re-sends the SAME recording
  // rather than forcing the student to redo the take. Distinguishes a dropped connection
  // (retry once back online) from any other failure (server error, etc.) so the message
  // is accurate either way — previously this whole chain failed completely silently.
  // Refs so a changing parent callback never re-creates runUpload mid-upload.
  const recordedRef = useRef(onTakeRecorded);
  recordedRef.current = onTakeRecorded;
  const uploadedRef = useRef(onTakeUploaded);
  uploadedRef.current = onTakeUploaded;

  const runUpload = useCallback(
    (meta: { questionId: number; attemptNumber: number; video: VideoFile }): void => {
      if (testId == null) return;
      void (async () => {
        const keys = await uploadTakeVideo({
          questionnaireId: testId,
          questionId: meta.questionId,
          attemptNumber: meta.attemptNumber,
          videoUri: `file://${meta.video.path}`,
          onInitiated: (k) => inFlightRef.current.set(meta.attemptNumber, k),
        });
        inFlightRef.current.delete(meta.attemptNumber);
        await videoassessmentRemote.submitQuestion({
          questionnaire_id: testId,
          question_id: meta.questionId,
          attempt_number: meta.attemptNumber,
          duration: Math.round(meta.video.duration),
          is_selected: 1,
          total_time: Math.round(meta.video.duration),
          timetaken: '[]',
          ...keys,
        });
        uploadedRef.current?.({
          questionId: meta.questionId,
          attemptNumber: meta.attemptNumber,
        });
      })().catch((err: unknown) => {
        inFlightRef.current.delete(meta.attemptNumber);
        // The video itself uploads to S3 before this call, so a 409 here does NOT mean the
        // upload failed — it means the backend has already closed the test, and no number of
        // retries can change that. Offering "Retry" on it just loops the student through a
        // dead end under a label that misdescribes what happened.
        if (err instanceof ApiError && err.status === 409) {
          const serverMessage = (err.details as { message?: string } | undefined)?.message;
          showAlert(
            serverMessage ?? 'This test has already been submitted, so this take was not saved.',
            undefined,
            'Test already submitted',
          );
          return;
        }
        showConfirm({
          title: 'Upload failed',
          message: isOfflineError(err)
            ? "Your connection dropped before this take could be saved. The recording is kept — retry once you're back online."
            : 'This take could not be uploaded. Retry now, or check your connection and try again.',
          confirmText: 'Retry',
          cancelText: 'Later',
          onConfirm: () => runUpload(meta),
        });
      });
    },
    [testId],
  );

  const onRecordingFinished = useCallback(
    (video: VideoFile): void => {
      const meta = takeRef.current;
      takeRef.current = null;
      if (!meta) return;
      // Report the file first and unconditionally: playback is local, so it must work even in
      // the demo (no testId) and even if the upload later fails.
      recordedRef.current?.({
        questionId: meta.questionId,
        attemptNumber: meta.attemptNumber,
        localUri: `file://${video.path}`,
      });
      if (testId == null) return;
      runUpload({ ...meta, video });
    },
    [testId, runUpload],
  );

  // Capture take identity right as recording begins.
  if (stage === 'recording' && takeRef.current == null && questionId != null) {
    takeRef.current = { questionId, attemptNumber };
    // A prior attempt's upload may still be in flight (slow connection) — this new take
    // supersedes it, so cancel the dangling multipart upload instead of leaving it on S3.
    inFlightRef.current.forEach((keys, attempt) => {
      if (attempt === attemptNumber) return;
      void videoassessmentRemote.abortUpload(keys).catch(() => {});
      inFlightRef.current.delete(attempt);
    });
  }

  return (
    <>
      <FaceProctorCamera
        ref={camHandleRef}
        active
        recording={stage === 'recording'}
        enablePhotoCapture
        onEvent={log.onEvent}
        onUnavailable={() => {
          setCameraLost(true);
          log.onEvent({ code: 'cameraUnavailable', at: Date.now() });
        }}
        onRecordingFinished={onRecordingFinished}
        // detectGaze defaults to false in @core/faceproctor (opt-in) — without this, lookingAway
        // never fires during the actual exam recording, regardless of real gaze angle.
        // sustainMs shortened from the 1500ms default — real-device testing found multipleFaces
        // never triggering at all: with a 700ms sample rate, 1500ms sustain needs ~3 CONSECUTIVE
        // samples all reading 2+ faces with zero misses, which a live, naturally-moving second
        // person (or dim lighting reducing detection confidence) can easily fail to hold. 900ms
        // needs only ~2 consecutive good samples — still enough to reject a single-frame glitch,
        // but far more likely to actually catch a real second person.
        config={{ detectGaze: true, sustainMs: 900, sampleMs: 300 }}
        onFaceMetrics={onMetrics}
        style={StyleSheet.absoluteFill}
      />
      {/* Driven by the LIVE reading, never by log.banner: that banner is set from debounced
          events and is cleared only by `faceReturned`, which the engine emits solely after a
          noFace episode — so a multipleFaces or lookingAway message stayed on screen forever
          once the condition had passed. `log` still owns the counts and backend logging. */}
      {cameraLost || liveWarn ? (
        <View style={styles.warn} pointerEvents="none">
          <Text style={styles.warnTx}>
            {cameraLost ? 'Camera unavailable — enable it to continue.' : liveWarn}
          </Text>
        </View>
      ) : null}
    </>
  );
};

const styles = StyleSheet.create({
  warn: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
    alignItems: 'center',
    zIndex: 6,
  },
  warnTx: {
    fontFamily: F.sans600,
    fontSize: 11.5,
    color: '#fff',
    backgroundColor: 'rgba(216,58,42,0.9)',
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: 999,
    overflow: 'hidden',
    textAlign: 'center',
  },
});
