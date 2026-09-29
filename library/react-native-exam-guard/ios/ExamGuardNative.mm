#import "ExamGuardNative.h"
#import <React/RCTLog.h>
#import <UIKit/UIKit.h>
#import <AVFoundation/AVFoundation.h>
#import <CoreBluetooth/CoreBluetooth.h>
#import <CallKit/CallKit.h>
#import <LocalAuthentication/LocalAuthentication.h>
#import <TargetConditionals.h>

@interface ExamGuardNative () <CBCentralManagerDelegate, CXCallObserverDelegate>
@property (nonatomic, strong) CBCentralManager *bluetoothManager;
@property (nonatomic, strong) CXCallObserver *callObserver;
@property (nonatomic, strong) NSTimer *screenRecordTimer;
@property (nonatomic, strong) UITextField *secureField;
@end

@implementation ExamGuardNative

RCT_EXPORT_MODULE();

- (NSArray<NSString *> *)supportedEvents {
    return @[
        @"onScreenRecordingStarted",
        @"onScreenshotTaken",
        @"onVoiceAssistantTriggered",
        @"onBluetoothDeviceConnected",
        @"onPhoneCallStateChange",
        @"onExternalDisplayConnected",
        @"onGuidedAccessStatusChange",
    ];
}

// ── Secure Window ─────────────────────────────────────────────────────────────
// iOS has no FLAG_SECURE equivalent, but a secure UITextField causes iOS to
// blank the screen in App Switcher and during screen recordings.
RCT_EXPORT_METHOD(enableSecureWindow:(BOOL)enable) {
    dispatch_async(dispatch_get_main_queue(), ^{
        if (enable) {
            if (!self.secureField) {
                self.secureField = [[UITextField alloc] init];
                self.secureField.secureTextEntry = YES;
                UIWindow *keyWindow = [UIApplication sharedApplication].keyWindow;
                if (keyWindow) {
                    self.secureField.userInteractionEnabled = NO;
                    [keyWindow addSubview:self.secureField];
                    [keyWindow layer].superlayer.contents = nil;
                }
            }
        } else {
            [self.secureField removeFromSuperview];
            self.secureField = nil;
        }
    });
}

// ── Screenshot Detection ──────────────────────────────────────────────────────
RCT_EXPORT_METHOD(startScreenshotDetection) {
    [[NSNotificationCenter defaultCenter]
        addObserver:self
        selector:@selector(screenshotTaken)
        name:UIApplicationUserDidTakeScreenshotNotification
        object:nil];
}

- (void)screenshotTaken {
    [self sendEventWithName:@"onScreenshotTaken"
                      body:@{@"timestamp": @([[NSDate date] timeIntervalSince1970])}];
}

// ── Screen Recording Detection ────────────────────────────────────────────────
RCT_EXPORT_METHOD(isScreenBeingRecorded:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
    if (@available(iOS 11.0, *)) {
        resolve(@([UIScreen mainScreen].isCaptured));
    } else {
        resolve(@NO);
    }
}

RCT_EXPORT_METHOD(startScreenRecordingMonitor) {
    self.screenRecordTimer = [NSTimer scheduledTimerWithTimeInterval:2.0
        target:self selector:@selector(checkScreenRecording) userInfo:nil repeats:YES];
}

- (void)checkScreenRecording {
    if (@available(iOS 11.0, *)) {
        if ([UIScreen mainScreen].isCaptured) {
            [self sendEventWithName:@"onScreenRecordingStarted" body:@{}];
        }
    }
}

// ── VPN Detection ─────────────────────────────────────────────────────────────
RCT_EXPORT_METHOD(isVpnActive:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
    NSDictionary *dict = CFBridgingRelease(CFNetworkCopySystemProxySettings());
    NSArray *keys = [dict[@"__SCOPED__"] allKeys];
    BOOL vpnActive = NO;
    for (NSString *key in keys) {
        if ([key rangeOfString:@"tap"].location != NSNotFound ||
            [key rangeOfString:@"tun"].location != NSNotFound ||
            [key rangeOfString:@"ipsec"].location != NSNotFound ||
            [key rangeOfString:@"ppp"].location != NSNotFound) {
            vpnActive = YES;
            break;
        }
    }
    resolve(@(vpnActive));
}

// ── Guided Access ─────────────────────────────────────────────────────────────
// NOTE: despite the name, UIAccessibilityIsGuidedAccessEnabled() reports whether a Guided Access
// SESSION IS RUNNING — not whether the toggle in Settings > Accessibility > Guided Access is on.
// iOS exposes no API for that toggle, so "on in Settings but not started" is indistinguishable
// from "off". Callers must treat this as "a session is active right now".
RCT_EXPORT_METHOD(isGuidedAccessEnabled:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
    resolve(@(UIAccessibilityIsGuidedAccessEnabled()));
}

// Push session start/end to JS the instant iOS posts it, instead of making JS poll. Same caveat as
// above: this fires when a SESSION begins or ends, never when the Settings toggle changes.
RCT_EXPORT_METHOD(startGuidedAccessMonitor) {
    [[NSNotificationCenter defaultCenter]
        addObserver:self
        selector:@selector(guidedAccessStatusChanged)
        name:UIAccessibilityGuidedAccessStatusDidChangeNotification
        object:nil];
    [self guidedAccessStatusChanged]; // sync JS to the current state on subscribe
}

- (void)guidedAccessStatusChanged {
    [self sendEventWithName:@"onGuidedAccessStatusChange"
                      body:@{@"active": @(UIAccessibilityIsGuidedAccessEnabled())}];
}

RCT_EXPORT_METHOD(stopGuidedAccessMonitor) {
    [[NSNotificationCenter defaultCenter] removeObserver:self
        name:UIAccessibilityGuidedAccessStatusDidChangeNotification object:nil];
}

// ── Bluetooth Detection ───────────────────────────────────────────────────────
RCT_EXPORT_METHOD(startBluetoothMonitor) {
    self.bluetoothManager = [[CBCentralManager alloc] initWithDelegate:self queue:nil];
}

- (void)centralManagerDidUpdateState:(CBCentralManager *)central {
    if (central.state == CBManagerStatePoweredOn) {
        [central scanForPeripheralsWithServices:nil options:nil];
    }
}

- (void)centralManager:(CBCentralManager *)central
    didDiscoverPeripheral:(CBPeripheral *)peripheral
    advertisementData:(NSDictionary *)advertisementData
    RSSI:(NSNumber *)RSSI {
    [self sendEventWithName:@"onBluetoothDeviceConnected"
                      body:@{@"name": peripheral.name ?: @"Unknown Device"}];
}

// ── Call Detection via CallKit ────────────────────────────────────────────────
RCT_EXPORT_METHOD(startCallMonitor) {
    self.callObserver = [[CXCallObserver alloc] init];
    [self.callObserver setDelegate:self queue:nil];
}

- (void)callObserver:(CXCallObserver *)callObserver callChanged:(CXCall *)call {
    NSString *state = @"IDLE";
    if (!call.hasEnded && !call.hasConnected) {
        state = @"RINGING";
    } else if (call.hasConnected && !call.hasEnded) {
        state = @"OFFHOOK";
    }
    [self sendEventWithName:@"onPhoneCallStateChange" body:@{@"state": state}];
}

RCT_EXPORT_METHOD(stopCallMonitor) {
    self.callObserver = nil;
}

// iOS has no public API to silence the system ringer or answer/reject calls on
// an app's behalf (CallKit only lets you *observe* call state). These exist so
// JS can call them unconditionally on both platforms; on iOS they're no-ops.
RCT_EXPORT_METHOD(isNotificationPolicyAccessGranted:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) { resolve(@NO); }
RCT_EXPORT_METHOD(requestNotificationPolicyAccess) {}

// One-shot "is a call in progress right now" check for preflight — reads the
// call observer's current snapshot directly, so it works even before
// startCallMonitor has registered a delegate.
RCT_EXPORT_METHOD(isCallActive:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
    CXCallObserver *observer = self.callObserver ?: [[CXCallObserver alloc] init];
    BOOL active = NO;
    for (CXCall *call in observer.calls) {
        if (!call.hasEnded) { active = YES; break; }
    }
    resolve(@(active));
}

// Not implemented on iOS: unlike Android's system-wide AudioManager mode,
// there is no public API to read another app's active audio session — each
// app's AVAudioSession is private to itself. Third-party VoIP apps that
// integrate CallKit (many mainstream ones do, including WhatsApp) already
// surface through isCallActive/onPhoneCallStateChange above; apps that don't
// adopt CallKit are not detectable here.
RCT_EXPORT_METHOD(isVoipCallActive:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) { resolve(@NO); }

// Not implemented on iOS: there is no public API for a third-party app to
// auto-reject another app's incoming call, or the system Phone app's calls,
// without being the device's registered call-handling provider (CXProvider),
// which doesn't apply here. These exist only so JS can call them
// unconditionally on both platforms.
RCT_EXPORT_METHOD(isCallScreeningRoleGranted:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) { resolve(@NO); }
RCT_EXPORT_METHOD(requestCallScreeningRole) {}

// ── Microphone Usage Detection ────────────────────────────────────────────────
RCT_EXPORT_METHOD(isMicrophoneInUse:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
    AVAudioSession *session = [AVAudioSession sharedInstance];
    resolve(@(session.isOtherAudioPlaying));
}

// ── Camera Usage Detection ────────────────────────────────────────────────────
RCT_EXPORT_METHOD(isCameraInUse:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
    if (@available(iOS 14.0, *)) {
        resolve(@([AVCaptureDevice authorizationStatusForMediaType:AVMediaTypeVideo] == AVAuthorizationStatusAuthorized));
    } else {
        resolve(@NO);
    }
}

// ── Split Screen Detection ────────────────────────────────────────────────────
RCT_EXPORT_METHOD(isInSplitScreenMode:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
    dispatch_async(dispatch_get_main_queue(), ^{
        if (@available(iOS 9.0, *)) {
            CGSize screenSize = [UIScreen mainScreen].bounds.size;
            UIWindow *window = [UIApplication sharedApplication].windows.firstObject;
            CGSize windowSize = window.bounds.size;
            BOOL isSplit = !CGSizeEqualToSize(screenSize, windowSize);
            resolve(@(isSplit));
        } else {
            resolve(@NO);
        }
    });
}

// ── Clipboard ─────────────────────────────────────────────────────────────────
RCT_EXPORT_METHOD(getClipboardContent:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
    NSString *content = [UIPasteboard generalPasteboard].string;
    resolve(content ? content : @"");
}

// ── External Display Detection ────────────────────────────────────────────────
RCT_EXPORT_METHOD(startSystemMonitor) {
    [[NSNotificationCenter defaultCenter]
        addObserver:self
        selector:@selector(externalScreenConnected)
        name:UIScreenDidConnectNotification
        object:nil];
    if ([UIScreen screens].count > 1) {
        [self sendEventWithName:@"onExternalDisplayConnected" body:@{@"target": @"already-connected"}];
    }
}

- (void)externalScreenConnected {
    [self sendEventWithName:@"onExternalDisplayConnected" body:@{@"target": @"airplay-or-external-screen"}];
}

RCT_EXPORT_METHOD(stopSystemMonitor) {
    [[NSNotificationCenter defaultCenter] removeObserver:self
        name:UIScreenDidConnectNotification object:nil];
}

// ── Simulator Detection ───────────────────────────────────────────────────────
// A simulator build is a genuinely different binary architecture than a device
// build, so this is a compile-time check, not a heuristic like the Android one.
RCT_EXPORT_METHOD(isRunningOnEmulator:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
#if TARGET_OS_SIMULATOR
    resolve(@YES);
#else
    resolve(@NO);
#endif
}

// ── App Signature / Tamper Detection ──────────────────────────────────────────
// Not implemented on iOS: Apple's App Store code-signing already prevents a
// tampered binary from running on a device without a jailbreak, which is a much
// larger threat model than this library covers. Returns an empty array so JS's
// expectedSignatureHashes comparison is skipped rather than false-flagged.
RCT_EXPORT_METHOD(getAppSignatureHashes:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) { resolve(@[]); }

// ── Siri Detection ────────────────────────────────────────────────────────────
RCT_EXPORT_METHOD(startAssistMonitor) {
    [[NSNotificationCenter defaultCenter]
        addObserver:self
        selector:@selector(siriActivated)
        name:@"SBAssistantControllerDidActivateAssistant"
        object:nil];
}

- (void)siriActivated {
    [self sendEventWithName:@"onVoiceAssistantTriggered"
                      body:@{@"packageName": @"com.apple.siri"}];
}

// ── Stubs for Android-only features ──────────────────────────────────────────
RCT_EXPORT_METHOD(isUsbDebuggingEnabled:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) { resolve(@NO); }
RCT_EXPORT_METHOD(isDeveloperOptionsEnabled:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) { resolve(@NO); }
RCT_EXPORT_METHOD(isAdbConnected:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) { resolve(@NO); }
RCT_EXPORT_METHOD(isDeviceSecure:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
    LAContext *context = [[LAContext alloc] init];
    NSError *error = nil;
    BOOL canEvaluate = [context canEvaluatePolicy:LAPolicyDeviceOwnerAuthentication error:&error];
    resolve(@(canEvaluate));
}
RCT_EXPORT_METHOD(isSideKeyGemini:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) { resolve(@NO); }
RCT_EXPORT_METHOD(isGeminiDefaultAssistant:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) { resolve(@NO); }
RCT_EXPORT_METHOD(getQuickSettingsTiles:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) { resolve(@""); }
RCT_EXPORT_METHOD(isMockLocationEnabled:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) { resolve(@NO); }
RCT_EXPORT_METHOD(getInstalledPackages:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) { resolve(@[]); }
RCT_EXPORT_METHOD(isDeviceAdminActive:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) { resolve(@(UIAccessibilityIsGuidedAccessEnabled())); }
RCT_EXPORT_METHOD(requestDeviceAdmin) { [[UIApplication sharedApplication] openURL:[NSURL URLWithString:UIApplicationOpenSettingsURLString] options:@{} completionHandler:nil]; }
RCT_EXPORT_METHOD(enterKioskMode) {}
RCT_EXPORT_METHOD(enterKioskModeWithAdmin) {}
RCT_EXPORT_METHOD(exitKioskMode) {}
RCT_EXPORT_METHOD(isInKioskMode:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) { resolve(@(UIAccessibilityIsGuidedAccessEnabled())); }
RCT_EXPORT_METHOD(getForegroundApp:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) { resolve(@""); }
RCT_EXPORT_METHOD(getActiveAccessibilityServices:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
    NSMutableArray *active = [NSMutableArray array];
    if (UIAccessibilityIsVoiceOverRunning()) {
        [active addObject:@"com.apple.accessibility.voiceover"];
    }
    if (UIAccessibilityIsSwitchControlRunning()) {
        [active addObject:@"com.apple.accessibility.switchcontrol"];
    }
    if (UIAccessibilityIsAssistiveTouchRunning()) {
        [active addObject:@"com.apple.accessibility.assistivetouch"];
    }
    resolve(active);
}
RCT_EXPORT_METHOD(collapseNotificationPanel) {}
RCT_EXPORT_METHOD(bringToForeground) {}
RCT_EXPORT_METHOD(isHotspotEnabled:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) { resolve(@NO); }
RCT_EXPORT_METHOD(isPhysicalKeyboardConnected:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) { resolve(@NO); }
RCT_EXPORT_METHOD(isGeminiPowerButtonEnabled:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) { resolve(@NO); }
RCT_EXPORT_METHOD(getRunningProcesses:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) { resolve(@[]); }
RCT_EXPORT_METHOD(getRunningServices:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) { resolve(@[]); }
RCT_EXPORT_METHOD(getOemAssistantSettings:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
    resolve(@{@"samsung_side_key": @"", @"samsung_home_long_press": @"0", @"assist_gesture": @"0",
              @"pixel_squeeze": @"0", @"voice_interaction_service": @"siri", @"assistant": @"siri"});
}
RCT_EXPORT_METHOD(addListener:(NSString *)eventName) {}
RCT_EXPORT_METHOD(removeListeners:(double)count) {}

- (void)dealloc {
    [self.screenRecordTimer invalidate];
    [[NSNotificationCenter defaultCenter] removeObserver:self];
}

@end