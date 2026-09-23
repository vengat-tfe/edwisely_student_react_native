import { NativeModules, Platform } from 'react-native';
import { isDevBuild } from './isDevBuild';

const { ExamGuardNative } = NativeModules;

export interface PreFlightFailure {
  code: string;
  message: string;
  instruction: string;
}

export interface PreFlightResult {
  passed: boolean;
  failures: PreFlightFailure[];
}

export interface PreFlightOptions {
  /** SHA-256 signing-cert hashes (lowercase hex), Android only — see ExamGuardConfig.expectedSignatureHashes */
  expectedSignatureHashes?: string[];
}

export async function runPreFlightCheck(options: PreFlightOptions = {}): Promise<PreFlightResult> {
  const failures: PreFlightFailure[] = [];

  if (!ExamGuardNative) return { passed: true, failures };

  // Active call check (cellular + VoIP) — block starting the exam mid-call
  // rather than only flagging it after the fact.
  try {
    const [callActive, voipActive] = await Promise.all([
      ExamGuardNative.isCallActive?.(),
      ExamGuardNative.isVoipCallActive?.(),
    ]);
    if (callActive || voipActive) {
      failures.push({
        code: 'CALL_IN_PROGRESS',
        message: 'A phone or VoIP call is currently active',
        instruction: 'End your current call before starting the exam',
      });
    }
  } catch {}

  // Emulator / virtual device check
  try {
    const isEmulator = await ExamGuardNative.isRunningOnEmulator?.();
    if (isEmulator) failures.push({
      code: 'EMULATOR_DETECTED',
      message: 'This exam cannot be taken on an emulator or virtual device',
      instruction: 'Please use a physical device to take this exam',
    });
  } catch {}

  // App signature / tamper check (Android only, and only if configured)
  if (Platform.OS === 'android' && options.expectedSignatureHashes && options.expectedSignatureHashes.length > 0) {
    try {
      const actualHashes: string[] = await ExamGuardNative.getAppSignatureHashes?.() ?? [];
      const normalizedExpected = options.expectedSignatureHashes.map(h => h.toLowerCase());
      const matches = actualHashes.some(h => normalizedExpected.includes(h.toLowerCase()));
      if (actualHashes.length > 0 && !matches) {
        failures.push({
          code: 'APP_INTEGRITY_COMPROMISED',
          message: 'This app does not match the official signed build',
          instruction: 'Reinstall the exam app from the official store link',
        });
      }
    } catch {}
  }

  // Skip USB debugging / developer options / ADB checks in dev builds — the
  // dev team always has these on while building/testing via Metro. Release
  // builds (isDevBuild === false) always enforce them, no toggling needed.
  if (!isDevBuild) {
    try {
      const usbDebug = await ExamGuardNative.isUsbDebuggingEnabled?.();
      if (usbDebug) failures.push({ code: 'USB_DEBUG_ON', message: 'USB Debugging is enabled', instruction: 'Settings > Developer Options > turn off USB Debugging' });
    } catch {}

    try {
      const devOpts = await ExamGuardNative.isDeveloperOptionsEnabled?.();
      if (devOpts) failures.push({ code: 'DEV_OPTIONS_ON', message: 'Developer Options is enabled', instruction: 'Settings > Developer Options > turn it off' });
    } catch {}

    try {
      const adb = await ExamGuardNative.isAdbConnected?.();
      if (adb) failures.push({ code: 'ADB_CONNECTED', message: 'ADB connection is active', instruction: 'Disconnect USB cable or disable ADB' });
    } catch {}
  }

  try {
    const secure = await ExamGuardNative.isDeviceSecure?.();
    if (!secure) failures.push({ code: 'NO_LOCK_SCREEN', message: 'Device has no secure lock screen', instruction: 'Settings > Security > Screen Lock > set PIN or password' });
  } catch {}

  // OEM assistant button check (Samsung, Motorola, Pixel, OnePlus, Xiaomi)
  try {
    const oemSettings = await ExamGuardNative.getOemAssistantSettings?.();
    if (oemSettings) {
      const voiceService = oemSettings.voice_interaction_service || '';
      const assistant = oemSettings.assistant || '';
      const assistGesture = oemSettings.assist_gesture === '1';
      const pixelSqueeze = oemSettings.pixel_squeeze === '1';
      const samsungHome = oemSettings.samsung_home_long_press === '1';
      const samsungSideKey = oemSettings.samsung_side_key === 'android.app.role.ASSISTANT';

      const isGoogleAssistant = voiceService.includes('googlequicksearchbox') ||
        assistant.includes('googlequicksearchbox');

      if (samsungSideKey) failures.push({
        code: 'SAMSUNG_SIDE_KEY',
        message: 'Samsung side key is set to open Google Assistant',
        instruction: 'Settings > Advanced Features > Side key > Press and hold > change to Power off menu',
      });

      if (samsungHome) failures.push({
        code: 'SAMSUNG_HOME_KEY',
        message: 'Samsung home button long press opens Google Assistant',
        instruction: 'Settings > Advanced Features > turn off Hold Home button for assistant',
      });

      if (assistGesture && isGoogleAssistant) failures.push({
        code: 'OEM_ASSIST_GESTURE',
        message: 'Device gesture is set to open Google Assistant (Motorola/Pixel/OnePlus)',
        instruction: 'Settings > System > Gestures > System navigation > disable Assistant gesture',
      });

      if (pixelSqueeze && isGoogleAssistant) failures.push({
        code: 'PIXEL_SQUEEZE',
        message: 'Squeeze gesture (Active Edge) is set to open Google Assistant',
        instruction: 'Settings > System > Gestures > Active Edge > disable or reassign',
      });
    }
  } catch {}

  try {
    const sideKey = await ExamGuardNative.isSideKeyGemini?.();
    if (sideKey) failures.push({ code: 'GEMINI_SIDE_KEY', message: 'Side key is set to open Gemini or Google Assistant', instruction: 'Settings > Advanced Features > Side key > Press and hold > change to Power off menu' });
  } catch {}

  // Note: Samsung devices do not have a None option for digital assistant
  // So we only warn if it is explicitly set AND side key is also enabled
  try {
    const defaultAssist = await ExamGuardNative.isGeminiDefaultAssistant?.();
    const sideKey = await ExamGuardNative.isSideKeyGemini?.();
    // Only fail if BOTH are enabled - if Samsung has no None option, side key is the real risk
    if (defaultAssist && sideKey) failures.push({
      code: 'GEMINI_DEFAULT_ASSISTANT',
      message: 'Google Assistant is active via both default assistant and side key',
      instruction: 'Settings > Advanced Features > Side key > Press and hold > change to Power off menu',
    });
  } catch {}

  try {
    // NOTE: native getQuickSettingsTiles() is intentionally forced to return null (see
    // ExamGuardModule.java), so this check is a deliberate no-op on every device. The
    // sysui_qs_tiles read was unreliable both ways — unreadable on newer One UI (false
    // negative) and a stale/persisted list on older One UI (false positive) — and is
    // redundant under kiosk lockdown. Kept wired for a future OEM-agnostic implementation.
    const qsTiles: string = await ExamGuardNative.getQuickSettingsTiles?.() ?? '';
    const aiTiles = ['com.openai.chatgpt', 'com.anthropic.claude', 'com.perplexity.app'];
    const foundTile = aiTiles.find(tile => qsTiles.includes(tile));
    if (foundTile) failures.push({ code: 'AI_QUICK_SETTINGS_TILE', message: 'AI app tile found in Quick Settings panel', instruction: 'Pull down notification panel > hold the AI tile > drag it out to remove it' });
  } catch {}

  try {
    const vpn = await ExamGuardNative.isVpnActive?.();
    if (vpn) failures.push({ code: 'VPN_ACTIVE', message: 'VPN is active on this device', instruction: 'Disconnect your VPN before starting the exam' });
  } catch {}

  try {
    const mock = await ExamGuardNative.isMockLocationEnabled?.();
    if (mock) failures.push({ code: 'MOCK_LOCATION', message: 'Mock location is enabled', instruction: 'Settings > Developer Options > disable Mock location app' });
  } catch {}

  try {
    const installedPackages: string[] = await ExamGuardNative.getInstalledPackages?.() ?? [];
    const clonerPackages = ['com.lbe.parallel.intl', 'com.excelliance.dualaid', 'com.ludashi.dualspace', 'com.polestar.cloner', 'com.applisto.appcloner'];
    const found = installedPackages.find(p => clonerPackages.some(c => p.includes(c)));
    if (found) failures.push({ code: 'APP_CLONER_INSTALLED', message: 'App cloner is installed on this device', instruction: 'Uninstall app cloner apps before taking the exam' });
  } catch {}

  // Running processes check
  try {
    const processes: any[] = await ExamGuardNative.getRunningProcesses?.() ?? [];
    const aiBlacklist = ['com.openai.chatgpt', 'com.anthropic.claude', 'com.google.android.apps.bard', 'com.microsoft.copilot', 'com.perplexity.app', 'com.character.ai'];
    const foundProcess = processes.find(p => aiBlacklist.some(a => p.processName?.includes(a)));
    if (foundProcess) failures.push({
      code: 'AI_PROCESS_RUNNING',
      message: 'AI app is currently running: ' + foundProcess.processName,
      instruction: 'Close and force stop the AI app before starting the exam. Settings > Apps > [App Name] > Force Stop',
    });
  } catch {}

  // Running services check
  try {
    const services: any[] = await ExamGuardNative.getRunningServices?.() ?? [];
    const aiBlacklist = ['com.openai.chatgpt', 'com.anthropic.claude', 'com.google.android.apps.bard', 'com.microsoft.copilot', 'com.perplexity.app'];
    const foundService = services.find(s => aiBlacklist.some(a => s.service?.includes(a) || s.process?.includes(a)));
    if (foundService) failures.push({
      code: 'AI_SERVICE_RUNNING',
      message: 'AI app service is active in background: ' + foundService.service,
      instruction: 'Force stop the AI app. Settings > Apps > [App Name] > Force Stop',
    });
  } catch {}

  if (Platform.OS === 'ios') {
    // iOS: Check Guided Access instead of Device Admin
    try {
      const guidedAccess = await ExamGuardNative.isGuidedAccessEnabled?.();
      if (!guidedAccess) failures.push({
        code: 'GUIDED_ACCESS_OFF',
        message: 'Guided Access is not enabled',
        instruction: 'Settings > Accessibility > Guided Access > turn ON. Then triple-click the side button when starting exam to lock the app',
      });
    } catch {}

    // iOS: Siri check removed for now — it was unconditionally flagging a failure (no actual
    // detection), so disabling Siri could never clear it. Re-add with a real state check later.

    // iOS: Check screen recording
    try {
      const recording = await ExamGuardNative.isScreenBeingRecorded?.();
      if (recording) failures.push({
        code: 'SCREEN_RECORDING',
        message: 'Screen is currently being recorded',
        instruction: 'Stop screen recording before starting the exam',
      });
    } catch {}

  } else {
    // Android: Device Admin check
    try {
      const adminActive = await ExamGuardNative.isDeviceAdminActive?.();
      if (!adminActive) failures.push({ code: 'DEVICE_ADMIN_OFF', message: 'Exam Guard Device Admin is not enabled', instruction: 'Tap the Grant Admin button to enable kiosk mode for secure exam taking' });
    } catch {}

    // Android: Do Not Disturb / Notification Policy access — not strictly required
    // (incoming calls still fall back to vibrate-only without it), but needed for
    // CallDetectionGuard to fully silence the ringer during an exam.
    try {
      const dndAccess = await ExamGuardNative.isNotificationPolicyAccessGranted?.();
      if (!dndAccess) failures.push({
        code: 'DND_ACCESS_MISSING',
        message: 'Do Not Disturb access is not granted',
        instruction: 'Settings > Apps > Special app access > Do Not Disturb access > allow this app, so incoming calls are fully silenced instead of just vibrating',
      });
    } catch {}

    // 🚫 Android: Call-screening role — INTENTIONALLY NOT CHECKED. Requiring the student to make
    // this app the default "Caller ID & spam" handler is a Play-policy rejection risk and a
    // system-wide overreach (see the commented CallScreeningService in the manifest). Detection
    // + ringer silencing work without it; only auto-reject needed it. Re-enable later only if the
    // call-screening service is shipped and the Play implications are resolved.
    // try {
    //   const screeningGranted = await ExamGuardNative.isCallScreeningRoleGranted?.();
    //   if (!screeningGranted) failures.push({
    //     code: 'CALL_SCREENING_ROLE_MISSING',
    //     message: 'Call screening role is not granted',
    //     instruction: 'Settings > Apps > Default apps > Caller ID & spam app',
    //   });
    // } catch {}
  }

  return { passed: failures.length === 0, failures };
}