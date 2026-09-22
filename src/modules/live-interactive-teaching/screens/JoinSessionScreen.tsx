// Cold join — enter the code (or scan QR), validate it over REST, seed the Firestore
// participation record, then route to the live class lobby. (Every session is treated as a Live
// class for now — the test_type survey/class split is disabled; see the note at the nav call.)
// Entry screen, reached from the dashboard "Join Code" tile.
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { Loader } from '@core/components';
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
    audienceMode: res.audience_mode ?? '',
    description: res.description ?? '',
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

// #25 (web parity): the biggest gap the device clock may differ from the SERVER clock before we
// refuse entry. Generous enough that normal round-trip jitter never trips it, tight enough to catch
// a genuinely wrong system clock. (Web blocks a wrong-clock device from entering; we match that.)
// Tune here if web uses a different bound.
const MAX_CLOCK_SKEW_MS = 60_000;

/** Human-readable "your clock is off by …" line for the block alert. `offset = server − device`, so
 *  a NEGATIVE offset means the device is running AHEAD of real time, positive means BEHIND. */
const clockSkewMessage = (offsetMs: number): string => {
  const sec = Math.round(Math.abs(offsetMs) / 1000);
  const mins = Math.round(sec / 60);
  const amount = sec >= 60 ? `${mins} minute${mins === 1 ? '' : 's'}` : `${sec} seconds`;
  const dir = offsetMs < 0 ? 'ahead of' : 'behind';
  return (
    `Your device clock is about ${amount} ${dir} the correct time, so the live session can't stay ` +
    `in sync. Please set the correct date & time on your device — turn on automatic date & time — ` +
    `then join again.`
  );
};

export const JoinSessionScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProp<LiveInteractiveTeachingStackParamList, 'JoinSession'>>();
  const tone = ORANGE;
  const [scanning, setScanning] = useState(false);
  const autoJoinedRef = useRef(false);
  // S_LI_001: when deep-linked with a code, we auto-join immediately — so DON'T flash the empty
  // "enter code / scan QR" panel first. Start in a "Joining…" state (web shows the joining state
  // directly) and only fall back to the manual panel if the auto-join fails.
  const [autoJoining, setAutoJoining] = useState(!!route.params?.code);

  const join = async (raw: string): Promise<void> => {
    const code = raw.trim();
    if (!code || !ensureOnline()) {
      setAutoJoining(false);
      return;
    }
    showLoader('Joining…');
    try {
      const res = await liveApi.validateCode(code);
      if (!res.valid) {
        showAlert(res.message ?? 'Please enter a valid code.');
        setAutoJoining(false);
        return;
      }
      const params = toJoinParams(res, code);
      // #25 (web parity): BLOCK entry if the device clock is too far off the server clock. A wrong
      // system time desyncs the live timer, so — like web — the student must fix their clock before
      // they can enter and answer. measureServerOffset does an NTP-style round-trip (Firestore
      // serverTimestamp) and returns 0 on any failure (offset unknown) → we do NOT block then, so a
      // network blip can never lock a legitimate student out. (ensureOnline above already guarantees
      // connectivity here, so a 0 really means "measured ~no skew", not "offline".)
      const offsetMs = await liveApi.measureServerOffset(
        docId(params.testId, params.code),
        params.studentId,
      );
      if (Math.abs(offsetMs) > MAX_CLOCK_SKEW_MS) {
        showAlert(clockSkewMessage(offsetMs), undefined, 'Device time is incorrect');
        setAutoJoining(false);
        return; // stays on the join screen; `finally` hides the loader. Fix the clock → tap Join again.
      }
      // NOTE (LIT-M-S-01): test_type-based routing (survey vs class) is intentionally disabled for
      // now — every joined session is treated as a Live class (→ LessonLobby). The survey flow
      // (SurveyLobby/SurveyLive) stays registered but unreached; restore the branch below to re-enable.
      // Seed the participation record ("joined") so the faculty sees the student in the lobby —
      // fire-and-forget. Do NOT block navigation on this write: on an auto-join (deep-linked from a
      // Live task) it can run before Firestore is ready and hang, freezing the "Joining…" loader.
      // The lobby also writes/listens, so the record still lands.
      void liveApi
        .writeJoin(docId(params.testId, params.code), params.studentId, params.student)
        .catch(() => undefined);
      navigation.navigate('LessonLobby', params);
    } catch {
      showAlert("Couldn't join the session. Please try again.");
      setAutoJoining(false);
    } finally {
      hideLoader();
    }
  };

  // Deep-linked from a Live task (Activity Wall / Course) with the session's code → auto-join it
  // once, so the student lands straight in that session's lobby instead of re-typing the code.
  const autoCode = route.params?.code;
  useEffect(() => {
    if (!autoCode || autoJoinedRef.current) return;
    autoJoinedRef.current = true;
    void join(autoCode);
    // join is re-created each render but guarded by the ref; deps intentionally just the code.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoCode]);

  return (
    <View style={{ flex: 1 }}>
      <ScreenWash soft={tone.soft} />
      <PageHeader
        title="Join a live session"
        subtitle="Enter the code or scan the QR"
        onBack={() => navigation.goBack()}
        tone={tone}
      />
      {autoJoining ? (
        // Deep-linked auto-join in progress — show the joining state directly (no empty-panel flash).
        <Loader label="Joining…" />
      ) : (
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
            desc="When your faculty starts a live session, type the code they show on the class screen. You'll see the questions the moment you're in."
            submitLabel="Join"
            onScan={() => setScanning(true)}
            onJoin={(code) => void join(code)}
          />
        </KeyboardAwareScrollView>
      )}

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
