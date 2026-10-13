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
// iOS has no FLAG_SECURE and no public API to block a screenshot. What iOS DOES keep out of every
// capture (screenshots, screen recordings, mirroring, the app-switcher snapshot) is the content of
// a SECURE TEXT FIELD. So we borrow that: a secure UITextField's private content container view
// (`_UITextLayoutCanvasView`) is taken out of the field and installed — as an ordinary SUBVIEW — in
// the app's root view, and the app's content views are moved inside it. With the field's
// secureTextEntry ON, anything inside that container renders BLACK in a capture, like Android.
// Toggling secureTextEntry switches the protection on/off. (Technique: ScreenshotPreventingView.)
//
// ⚠️ Why it's built this way — a first attempt moved the WINDOW's own *layer* into the secure
// canvas. UIKit derives `subviews` from the layer tree, so that made the hierarchy a cycle
// (window → field → canvas → window …) and react-native-keyboard-controller's
// UIView.findFirstResponder() recursed until it overflowed the stack the moment the keyboard
// opened. Here only real views are re-parented with addSubview — a normal tree, no cycle.
//
// ⚠️ Undocumented: relies on UIKit's private container class (name changed across iOS versions —
// matched loosely below). If it can't be found, setup bails out: no protection, nothing breaks.
// Verify on each new major iOS, on a REAL device — the Simulator's own Cmd+S captures from outside
// the app and isn't a valid test.
//
// Process-wide statics (not module properties): a JS reload re-creates this module, and the
// container must stay the same one the content already lives in.
static UITextField *sEGSecureField = nil;    // owns the secure state; toggled on/off
static UIView *sEGSecureContainer = nil;     // the field's secure container, re-hosted in the root

// The app's main window: the AppDelegate's, so a dev overlay window (LogBox, dev menu) that happens
// to be key is never wrapped by mistake. Falls back to the key window of the scenes.
static UIWindow *EGFindAppWindow(void) {
    id<UIApplicationDelegate> delegate = UIApplication.sharedApplication.delegate;
    if ([delegate respondsToSelector:@selector(window)] && delegate.window) {
        return delegate.window;
    }
    if (@available(iOS 13.0, *)) {
        for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
            if (![scene isKindOfClass:UIWindowScene.class]) continue;
            for (UIWindow *window in ((UIWindowScene *)scene).windows) {
                if (window.isKeyWindow) return window;
            }
        }
    }
    return nil;
}

// The secure field's content container — a private class whose name changed across iOS versions
// (_UITextLayoutCanvasView on iOS 15+, _UITextFieldCanvasView on 13–14, _UITextFieldContentView on
// 12), so it's matched loosely.
static UIView *EGFindSecureContainer(UITextField *field) {
    [field layoutIfNeeded];
    for (UIView *view in field.subviews) {
        NSString *name = NSStringFromClass(view.class);
        if ([name containsString:@"CanvasView"] || [name containsString:@"TextFieldContentView"]) {
            return view;
        }
    }
    return nil;
}

// Install the secure container in the root view (once) and make sure every content view of the
// root lives inside it. Re-run on every enable: React Native can re-attach its surface view
// directly to the root later, and that view must go back inside the container.
static BOOL EGEnsureSecureContainer(void) {
    UIView *root = EGFindAppWindow().rootViewController.view;
    if (!root) return NO;

    if (!sEGSecureField) {
        UITextField *field = [[UITextField alloc] init];
        field.secureTextEntry = YES;
        UIView *container = EGFindSecureContainer(field);
        if (!container) {
            RCTLogWarn(@"[ExamGuard] secure window unavailable: secure text container not found");
            return NO;
        }
        sEGSecureField = field;       // never added to the hierarchy — it only drives the state
        sEGSecureContainer = container;
    }

    UIView *container = sEGSecureContainer;
    if (container.superview != root) {
        [container removeFromSuperview];
        container.frame = root.bounds;
        container.autoresizingMask = UIViewAutoresizingFlexibleWidth | UIViewAutoresizingFlexibleHeight;
        container.backgroundColor = UIColor.clearColor;
        container.userInteractionEnabled = YES;
        [root insertSubview:container atIndex:0];
    }
    // Move the root's content into the container, preserving order (addSubview appends).
    for (UIView *sub in [root.subviews copy]) {
        if (sub != container) [container addSubview:sub];
    }
    return YES;
}

RCT_EXPORT_METHOD(enableSecureWindow:(BOOL)enable) {
    dispatch_async(dispatch_get_main_queue(), ^{
        if (enable) {
            if (!EGEnsureSecureContainer()) return;
            sEGSecureField.secureTextEntry = YES;
        } else if (sEGSecureField) {
            // Content stays inside the container (no re-parenting churn); it's simply no longer
            // protected, so captures of other screens work normally.
            sEGSecureField.secureTextEntry = NO;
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