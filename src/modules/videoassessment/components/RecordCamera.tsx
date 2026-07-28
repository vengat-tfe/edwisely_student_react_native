// Real camera preview + recording for the take flow (expo-camera). It renders a live front
// camera behind the existing overlays, records while the flow is in the 'recording' stage,
// and on stop (→ 'saving') uploads the clip end-to-end: initiateUploadV2 → PUT to S3 →
// questionSubmissionV2. Uploads happen ONLY for a real test (testId + questionId present);
// otherwise it's just a live preview so the demo still shows the student's camera.
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { CameraView, useCameraPermissions, useMicrophonePermissions } from 'expo-camera';

import type { RecStage } from './flowState';
import { uploadTakeVideo, videoassessmentRemote } from '../services/videoassessmentRemote';

export const RecordCamera = ({
  stage,
  testId,
  questionId,
  attemptNumber,
}: {
  stage: RecStage;
  testId?: number;
  questionId?: number;
  attemptNumber: number;
}): JSX.Element => {
  const [cam, requestCam] = useCameraPermissions();
  const [mic, requestMic] = useMicrophonePermissions();
  const camRef = useRef<CameraView>(null);
  // The in-flight recordAsync() promise; resolves once stopRecording() is called.
  const takeRef = useRef<Promise<{ uri: string } | undefined> | null>(null);

  useEffect(() => {
    if (!cam?.granted) void requestCam();
    if (!mic?.granted) void requestMic();
  }, [cam?.granted, mic?.granted, requestCam, requestMic]);

  useEffect(() => {
    if (stage === 'recording') {
      // Start a real recording; keep the promise to await on stop.
      takeRef.current = camRef.current?.recordAsync() ?? null;
      return;
    }
    // Leaving 'recording' (→ 'saving'): stop, then upload the clip for real tests.
    const pending = takeRef.current;
    if (stage !== 'saving' || !pending) return;
    takeRef.current = null;
    camRef.current?.stopRecording();
    void (async () => {
      const take = await pending;
      if (!take?.uri || testId == null || questionId == null) return;
      const keys = await uploadTakeVideo({
        questionnaireId: testId,
        questionId,
        attemptNumber,
        videoUri: take.uri,
      });
      await videoassessmentRemote.submitQuestion({
        questionnaire_id: testId,
        question_id: questionId,
        attempt_number: attemptNumber,
        duration: 0,
        is_selected: 1,
        total_time: 0,
        timetaken: '[]',
        ...keys,
      });
    })().catch(() => {});
  }, [stage, testId, questionId, attemptNumber]);

  // Before permission is granted the box stays dark (the overlays still show).
  if (!cam?.granted) return <View style={StyleSheet.absoluteFill} />;
  return <CameraView ref={camRef} style={StyleSheet.absoluteFill} facing="front" mode="video" />;
};
