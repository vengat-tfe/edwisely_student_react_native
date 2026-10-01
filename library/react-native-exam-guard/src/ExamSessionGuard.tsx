// ─────────────────────────────────────────────────────────────────────────────
// ExamSessionGuard.tsx — The main lockdown wrapper component
//
// Usage:
//   <ExamSessionGuard examId="exam_001" candidateId="student_123">
//     <YourExamScreen />
//   </ExamSessionGuard>
// ─────────────────────────────────────────────────────────────────────────────

import React, { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { ExamGuardProvider } from './context/ExamContext';
import { AppMonitorGuard } from './guards/AppMonitorGuard';
import { ScreenLockGuard } from './guards/ScreenLockGuard';
import { ClipboardGuard } from './guards/ClipboardGuard';
import { NetworkMonitorGuard } from './guards/NetworkMonitorGuard';
import { DevToolsGuard } from './guards/DevToolsGuard';
import { AccessibilityGuard } from './guards/AccessibilityGuard';
import { VoiceAssistantGuard } from './guards/VoiceAssistantGuard';
import { CallDetectionGuard } from './guards/CallDetectionGuard';
import { SystemStateGuard } from './guards/SystemStateGuard';
import { KioskGuard } from './guards/KioskGuard';
import { ProcessMonitorGuard } from './guards/ProcessMonitorGuard';
import { IntegrityGuard } from './guards/IntegrityGuard';
import { violationBus } from './utils/ViolationEventBus';
import { ExamGuardConfig } from './types';

interface ExamSessionGuardProps {
  children: React.ReactNode;
  examId: string;
  candidateId: string;
  config?: ExamGuardConfig;
}

export function ExamSessionGuard({
  children,
  examId,
  candidateId,
  config = {},
}: ExamSessionGuardProps): React.JSX.Element {
  const guardsRef = useRef<{
    app: AppMonitorGuard;
    screen: ScreenLockGuard;
    clipboard: ClipboardGuard;
    network: NetworkMonitorGuard;
    devtools: DevToolsGuard;
    accessibility: AccessibilityGuard;
  } | null>(null);

  useEffect(() => {
    // Clear any stale violations from a previous session
    violationBus.clearLog();

    // Instantiate all guards
    const guards = {
      app: new AppMonitorGuard(config),
      screen: new ScreenLockGuard(),
      clipboard: new ClipboardGuard(),
      network: new NetworkMonitorGuard(config),
      devtools: new DevToolsGuard(),
      accessibility: new AccessibilityGuard(),
      voiceAssistant: new VoiceAssistantGuard(),
      call: new CallDetectionGuard(config),
      system: new SystemStateGuard(),
      // Needs the config: it re-asserts the lockdown, reports losses via onLockdownLost,
      // and honours disableKiosk / isExamEnding.
      kiosk: new KioskGuard(config),
      process: new ProcessMonitorGuard(),
      integrity: new IntegrityGuard(config),
    };

    guardsRef.current = guards;

    // Screenshot-block always applies (silent content protection, no prompt/violation). The kiosk
    // guard always starts but self-gates on config.disableKiosk, so it's a no-op when disabled.
    guards.screen.start();
    guards.kiosk.start();

    // DETECTION MONITORS — the proctoring guards that watch for violations AND engage native
    // sensors/permissions (iOS Bluetooth, DND, phone-state, foreground-app, network, etc.).
    // Skipped entirely for a relaxed / open-book test (config.disableMonitoring): a non-proctored
    // test must neither request those permissions nor raise violations.
    if (!config.disableMonitoring) {
      guards.app.start();
      guards.clipboard.start();
      guards.network.start();
      guards.devtools.start();
      guards.accessibility.start();
      guards.voiceAssistant.start();
      guards.call.start();
      guards.system.start();
      guards.process.start();
      guards.integrity.start();
    }

    // Cleanup when the component unmounts (after exam submission)
    return () => {
      guards.app.stop();
      guards.screen.stop();
      guards.clipboard.stop();
      guards.network.stop();
      guards.devtools.stop();
      guards.accessibility.stop();
      guards.voiceAssistant.stop();
      guards.call.stop();
      guards.system.stop();
      guards.kiosk.stop();
      guards.process.stop();
      guards.integrity.stop();
    };
  }, [examId]); // Restart guards if a new exam session begins

  return (
    <ExamGuardProvider examId={examId} candidateId={candidateId} config={config}>
      <View style={styles.container}>{children}</View>
    </ExamGuardProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
