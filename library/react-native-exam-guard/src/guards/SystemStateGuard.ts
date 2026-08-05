import { NativeModules, NativeEventEmitter, Platform } from 'react-native';
import { violationBus } from '../utils/ViolationEventBus';

const { ExamGuardNative } = NativeModules;

// Known overlay/floating window apps
const OVERLAY_PACKAGES = [
  'com.openai.chatgpt',
  'com.google.android.googlequicksearchbox',
  'com.anthropic.claude',
  'com.microsoft.copilot',
  'com.perplexity.app',
  'com.facebook.orca', // Messenger bubbles
  'com.google.android.talk', // Google Chat bubbles
];

// Known screen sharing apps
const SCREEN_SHARING_PACKAGES = [
  'com.google.android.apps.meetings', // Google Meet
  'us.zoom.videomeetings',             // Zoom
  'com.microsoft.teams',               // Teams
  'com.discord',                       // Discord
  'com.anydesk.anydeskandroid',        // AnyDesk
  'com.teamviewer.teamviewer',         // TeamViewer
];

// Known app cloners
const APP_CLONER_PACKAGES = [
  'com.lbe.parallel.intl',             // Parallel Space
  'com.excelliance.dualaid',           // Dual Space
  'com.ludashi.dualspace',             // Dual Space
  'com.polestar.cloner',               // App Cloner
  'com.applisto.appcloner',            // App Cloner
  'com.fenomen.cloner',
];

export class SystemStateGuard {
  private pollInterval: ReturnType<typeof setInterval> | null = null;
  private nativeEventSubscriptions: Array<{ remove: () => void }> = [];
  private wifiInitiallyEnabled: boolean | null = null;
  private wifiDisabledFlagged = false;

  start(): void {
    this.runChecks();
    this.pollInterval = setInterval(this.runChecks, 3000);
    this.listenForNativeEvents();
    if (Platform.OS === 'ios') {
      this.startIOSMonitors();
    }
  }

  stop(): void {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
    this.nativeEventSubscriptions.forEach(s => s.remove());
    this.nativeEventSubscriptions = [];
    if (ExamGuardNative?.stopSystemMonitor) {
      ExamGuardNative.stopSystemMonitor();
    }
  }

  private listenForNativeEvents(): void {
    if (!ExamGuardNative) return;
    const emitter = new NativeEventEmitter(ExamGuardNative);

    const splitSub = emitter.addListener('onSplitScreenDetected', () => {
      violationBus.emit('SPLIT_SCREEN_DETECTED', 'Split screen / multi-window mode detected', undefined, 'critical');
    });

    const displaySub = emitter.addListener('onExternalDisplayConnected', (e) => {
      violationBus.emit('EXTERNAL_DISPLAY_DETECTED', 'External display connected during exam', e, 'critical');
    });

    const bluetoothSub = emitter.addListener('onBluetoothDeviceConnected', (e) => {
      violationBus.emit('BLUETOOTH_DEVICE_CONNECTED', 'Bluetooth device connected: ' + (e?.name ?? 'unknown'), e, 'medium');
    });

    this.nativeEventSubscriptions.push(splitSub, displaySub, bluetoothSub);

    if (ExamGuardNative.startSystemMonitor) {
      ExamGuardNative.startSystemMonitor();
    }
  }

  private startIOSMonitors(): void {
    if (!ExamGuardNative) return;
    // Screenshot/screen-recording detection is started by ScreenLockGuard
    if (ExamGuardNative.startBluetoothMonitor) ExamGuardNative.startBluetoothMonitor();
  }

  private runChecks = async (): Promise<void> => {
    if (!ExamGuardNative) return;

    // Split screen check
    try {
      const splitScreen = await ExamGuardNative.isInSplitScreenMode?.();
      if (splitScreen) {
        violationBus.emit('SPLIT_SCREEN_DETECTED', 'App is in split screen / multi-window mode', undefined, 'critical');
      }
    } catch {}

    // VPN check
    try {
      const vpn = await ExamGuardNative.isVpnActive?.();
      if (vpn) {
        violationBus.emit('VPN_DETECTED', 'VPN connection detected during exam', undefined, 'high');
      }
    } catch {}

    // Hotspot check
    try {
      const hotspot = await ExamGuardNative.isHotspotEnabled?.();
      if (hotspot) {
        violationBus.emit('HOTSPOT_SHARING_DETECTED', 'Mobile hotspot is enabled during exam', undefined, 'medium');
      }
    } catch {}



    // Mock location check
    try {
      const mockLocation = await ExamGuardNative.isMockLocationEnabled?.();
      if (mockLocation) {
        violationBus.emit('MOCK_LOCATION_DETECTED', 'Mock location app is active', undefined, 'high');
      }
    } catch {}

    // Physical keyboard check
    try {
      const keyboardConnected = await ExamGuardNative.isPhysicalKeyboardConnected?.();
      if (keyboardConnected) {
        violationBus.emit('PHYSICAL_KEYBOARD_DETECTED', 'Physical keyboard connected during exam', undefined, 'medium');
      }
    } catch {}

    // Wi-Fi disabled check (Android only — iOS has no public API for radio
    // state). Only flags a *transition* from on to off, not simply "never
    // turned on", so cellular-only candidates aren't falsely flagged.
    if (Platform.OS === 'android') {
      try {
        const wifiEnabled: boolean = await ExamGuardNative.isWifiEnabled?.();
        if (this.wifiInitiallyEnabled === null) {
          this.wifiInitiallyEnabled = wifiEnabled;
        } else if (wifiEnabled) {
          this.wifiDisabledFlagged = false;
        } else if (this.wifiInitiallyEnabled && !this.wifiDisabledFlagged) {
          this.wifiDisabledFlagged = true;
          violationBus.emit('WIFI_DISABLED_DURING_EXAM', 'Wi-Fi was disabled during the exam', undefined, 'medium');
        }
      } catch {}
    }

    // Foreground app check for overlay, screen sharing, app cloners
    try {
      const packageName: string = await ExamGuardNative.getForegroundApp?.();
      if (!packageName) return;

      const isOverlay = OVERLAY_PACKAGES.some(p => packageName.includes(p));
      if (isOverlay) {
        violationBus.emit('OVERLAY_APP_DETECTED', 'Overlay/floating app detected: ' + packageName, { packageName }, 'critical');
      }

      const isScreenSharing = SCREEN_SHARING_PACKAGES.some(p => packageName.includes(p));
      if (isScreenSharing) {
        violationBus.emit('SCREEN_SHARING_DETECTED', 'Screen sharing app detected: ' + packageName, { packageName }, 'critical');
      }

      const isCloner = APP_CLONER_PACKAGES.some(p => packageName.includes(p));
      if (isCloner) {
        violationBus.emit('APP_CLONER_DETECTED', 'App cloner detected: ' + packageName, { packageName }, 'critical');
      }
    } catch {}

    // iOS: microphone in use check
    if (Platform.OS === 'ios') {
      try {
        const micInUse = await ExamGuardNative.isMicrophoneInUse?.();
        if (micInUse) {
          violationBus.emit('OVERLAY_APP_DETECTED', 'Another app is using the microphone during exam', undefined, 'critical');
        }
      } catch {}

      try {
        const screenRecording = await ExamGuardNative.isScreenBeingRecorded?.();
        if (screenRecording) {
          violationBus.emit('SCREEN_RECORD_STARTED', 'Screen is being recorded during exam', undefined, 'critical');
        }
      } catch {}
    }

    // Installed app cloner check
    try {
      const installedPackages: string[] = await ExamGuardNative.getInstalledPackages?.() ?? [];
      const cloner = installedPackages.find(p => APP_CLONER_PACKAGES.some(c => p.includes(c)));
      if (cloner) {
        violationBus.emit('APP_CLONER_DETECTED', 'App cloner installed on device: ' + cloner, { packageName: cloner }, 'critical');
      }
    } catch {}
  };
}
