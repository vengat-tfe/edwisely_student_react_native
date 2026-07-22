// Cold join — enter the code (or scan QR), validate it over REST, seed the Firestore
// participation record, then route to the survey OR assessment lobby by `test_type`. Entry
// screen, reached from the dashboard "Join Code" tile.
import { useState } from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { ensureOnline, hideLoader, showAlert, showLoader } from '@core/utils';

import { JoinPanel, PageHeader, ScreenWash } from '../components';
import { QrScanner } from '../QrScanner';
import { docId, liveApi } from '../services/liveAssessmentApi';
import type { ValidateCodeResponse } from '../services/liveTypes';
import { ORANGE } from '../theme';
import type { LiveInteractiveTeachingStackParamList, LiveJoinParams } from '../types';

type Nav = NativeStackNavigationProp<LiveInteractiveTeachingStackParamList>;

/** Build the nav params + Firestore participation record from the validateCode response. */
const toJoinParams = (res: ValidateCodeResponse, code: string): LiveJoinParams => {
  const studentId = res.student_id ?? 0;
  return {
    testId: res.test_id ?? 0,
    code: res.code ?? code,
    studentId,
    title: res.name ?? 'Live session',
    testType: res.test_type ?? 1,
    revealCorrect: res.reveal_correct ?? '',
    pacingMode: res.pacing_mode ?? '',
    student: {
      department: res.department_name ?? '',
      id: studentId,
      joined_at: new Date().toISOString(),
      last_activity: '',
      name: res.student_name ?? '',
      roll_number: res.student_rollnumber ?? '',
      section_id: res.college_department_section_id ?? 0,
      section_name: res.section_name ?? '',
      total_score: 0,
      total_time_spent: 0,
      reason: '',
    },
  };
};

export const JoinSessionScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const tone = ORANGE;
  const [scanning, setScanning] = useState(false);

  const join = async (raw: string): Promise<void> => {
    const code = raw.trim();
    if (!code || !ensureOnline()) return;
    showLoader('Joining…');
    try {
      const res = await liveApi.validateCode(code);
      if (!res.valid) {
        showAlert(res.message ?? 'Please enter a valid code.');
        return;
      }
      const params = toJoinParams(res, code);
      // Seed the participation record ("joined") so the faculty sees the student in the lobby.
      await liveApi
        .writeJoin(docId(params.testId, params.code), params.studentId, params.student)
        .catch(() => undefined);
      navigation.navigate(params.testType === 2 ? 'SurveyLobby' : 'LessonLobby', params);
    } catch {
      showAlert("Couldn't join the session. Please try again.");
    } finally {
      hideLoader();
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <ScreenWash soft={tone.soft} />
      <PageHeader
        title="Join a live session"
        subtitle="Enter the code or scan the QR"
        onBack={() => navigation.goBack()}
        tone={tone}
      />
      <KeyboardAwareScrollView
        bottomOffset={24}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ flexGrow: 1 }}
      >
        <JoinPanel
          tone={tone}
          icon="chat"
          title="Join a live session"
          desc="When your faculty starts a live poll or class quiz, scan the QR on screen or enter the code. You'll see what it is once you're in."
          submitLabel="Join"
          onScan={() => setScanning(true)}
          onJoin={(code) => void join(code)}
        />
      </KeyboardAwareScrollView>

      {scanning ? (
        <QrScanner
          onScanned={(code) => {
            setScanning(false);
            void join(code); // same validateCode + join + route as manual entry
          }}
          onClose={() => setScanning(false)}
        />
      ) : null}
    </View>
  );
};
