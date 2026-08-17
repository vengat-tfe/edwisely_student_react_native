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
import { useCallback, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { VideoFile } from 'react-native-vision-camera';

import { FaceProctorCamera, useProctorLog, type ProctorEvent } from '@core/faceproctor';

import { F } from '../theme';
import type { RecStage } from './flowState';
import { uploadTakeVideo, videoassessmentRemote } from '../services/videoassessmentRemote';

/** Semantic proctor code → the backend `action` string logged in recordProctorAction.
 *  The matching `proctoring_event_id` is resolved from getTest.proctoring_events by this
 *  same string. ⚠️ TODO: reconcile these with the real proctoring_events vocabulary once a
 *  live getTest is captured — unknown codes log with a null id (not flag-counted). */
const ACTION: Record<string, string> = {
  noFace: 'noFace',
  multipleFaces: 'multipleFaces',
  lookingAway: 'lookingAway',
  cameraUnavailable: 'cameraUnavailable',
  monitoringStarted: 'monitoringStarted',
  monitoringStopped: 'monitoringStopped',
};

export const RecordCamera = ({
  stage,
  testId,
  questionId,
  attemptNumber,
  proctoringEvents,
}: {
  stage: RecStage;
  testId?: number;
  questionId?: number;
  attemptNumber: number;
  /** event_code → proctoring_event_id, from getTest.proctoring_events (real tests only). */
  proctoringEvents?: Record<string, number>;
}): JSX.Element => {
  // Snapshot the take's identity when recording starts, so the async upload after stop
  // isn't affected by the flow advancing (attempts increment / next question).
  const takeRef = useRef<{ questionId: number; attemptNumber: number } | null>(null);

  // Report every detection to the backend proctoring log (real tests only). Lifecycle
  // markers (monitoringStarted/Stopped) send a null id so they don't inflate the flag count;
  // faceReturned is a positive UI signal and isn't logged.
  const report = useCallback(
    (e: ProctorEvent): void => {
      if (testId == null || questionId == null || e.code === 'faceReturned') return;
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
    [testId, questionId, proctoringEvents],
  );

  const log = useProctorLog(report);

  const onRecordingFinished = useCallback(
    (video: VideoFile): void => {
      const meta = takeRef.current;
      takeRef.current = null;
      if (!meta || testId == null) return;
      void (async () => {
        const keys = await uploadTakeVideo({
          questionnaireId: testId,
          questionId: meta.questionId,
          attemptNumber: meta.attemptNumber,
          videoUri: `file://${video.path}`,
        });
        await videoassessmentRemote.submitQuestion({
          questionnaire_id: testId,
          question_id: meta.questionId,
          attempt_number: meta.attemptNumber,
          duration: Math.round(video.duration),
          is_selected: 1,
          total_time: Math.round(video.duration),
          timetaken: '[]',
          ...keys,
        });
      })().catch(() => {});
    },
    [testId],
  );

  // Capture take identity right as recording begins.
  if (stage === 'recording' && takeRef.current == null && questionId != null) {
    takeRef.current = { questionId, attemptNumber };
  }

  return (
    <>
      <FaceProctorCamera
        active
        recording={stage === 'recording'}
        onEvent={log.onEvent}
        onUnavailable={() => log.onEvent({ code: 'cameraUnavailable', at: Date.now() })}
        onRecordingFinished={onRecordingFinished}
        style={StyleSheet.absoluteFill}
      />
      {log.banner ? (
        <View style={styles.warn} pointerEvents="none">
          <Text style={styles.warnTx}>{log.banner}</Text>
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
