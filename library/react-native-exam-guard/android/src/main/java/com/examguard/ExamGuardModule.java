// ExamGuardModule.java
// Native Android module for react-native-exam-guard
// Handles: USB debug detection, foreground app polling, secure window,
//          ADB detection, accessibility service enumeration

package com.examguard;

import android.app.Activity;
import android.app.ActivityManager;
import android.app.NotificationManager;
import android.app.usage.UsageStats;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.pm.PackageManager;
import android.media.AudioManager;
import android.os.Build;
import android.provider.Settings;
import android.telecom.TelecomManager;
import android.telephony.PhoneStateListener;
import android.telephony.TelephonyCallback;
import android.telephony.TelephonyManager;
import android.view.WindowManager;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.modules.core.DeviceEventManagerModule;

import java.util.List;
import java.util.SortedMap;
import java.util.TreeMap;

public class ExamGuardModule extends ReactContextBaseJavaModule {

    private static final String MODULE_NAME = "ExamGuardNative";
    private final ReactApplicationContext reactContext;

    private TelephonyManager telephonyManager;
    private PhoneStateListener legacyCallStateListener;
    private TelephonyCallback callStateCallback;
    private Integer previousRingerMode = null;

    public ExamGuardModule(ReactApplicationContext reactContext) {
        super(reactContext);
        this.reactContext = reactContext;
    }

    @NonNull
    @Override
    public String getName() {
        return MODULE_NAME;
    }

    // â”€â”€ Secure Window (blocks screenshots + screen record preview) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    @ReactMethod
    public void enableSecureWindow(boolean enable) {
        // Capture the activity reference before posting to UI thread to avoid
        // a race where getCurrentActivity() returns null inside the lambda.
        Activity activity = getCurrentActivity();
        if (activity == null) return;
        activity.runOnUiThread(() -> {
            if (enable) {
                activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
            } else {
                activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
            }
        });
    }

    // â”€â”€ USB Debugging / ADB â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    @ReactMethod
    public void isUsbDebuggingEnabled(Promise promise) {
        try {
            int debugEnabled = Settings.Global.getInt(
                reactContext.getContentResolver(),
                Settings.Global.ADB_ENABLED, 0
            );
            promise.resolve(debugEnabled == 1);
        } catch (Exception e) {
            promise.resolve(false);
        }
    }

    @ReactMethod
    public void isAdbConnected(Promise promise) {
        try {
            int connected = Settings.Global.getInt(
                reactContext.getContentResolver(),
                "adb_connected", 0
            );
            promise.resolve(connected == 1);
        } catch (Exception e) {
            promise.resolve(false);
        }
    }

    @ReactMethod
    public void isDeveloperOptionsEnabled(Promise promise) {
        try {
            int devOpts = Settings.Global.getInt(
                reactContext.getContentResolver(),
                Settings.Global.DEVELOPMENT_SETTINGS_ENABLED, 0
            );
            promise.resolve(devOpts == 1);
        } catch (Exception e) {
            promise.resolve(false);
        }
    }

    // â”€â”€ Device Security â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    @ReactMethod
    public void isDeviceSecure(Promise promise) {
        android.app.KeyguardManager km = (android.app.KeyguardManager)
            reactContext.getSystemService(Context.KEYGUARD_SERVICE);
        if (km != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            promise.resolve(km.isDeviceSecure());
        } else {
            promise.resolve(true);
        }
    }

    // â”€â”€ Foreground App Detection â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    // Requires PACKAGE_USAGE_STATS permission in AndroidManifest.xml

    @ReactMethod
    public void getForegroundApp(Promise promise) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP_MR1) {
                UsageStatsManager usageStatsManager = (UsageStatsManager)
                    reactContext.getSystemService(Context.USAGE_STATS_SERVICE);
                if (usageStatsManager == null) {
                    promise.resolve(null);
                    return;
                }
                long time = System.currentTimeMillis();
                List<UsageStats> stats = usageStatsManager.queryUsageStats(
                    UsageStatsManager.INTERVAL_DAILY, time - 1000 * 10, time
                );
                if (stats != null && !stats.isEmpty()) {
                    SortedMap<Long, UsageStats> runningTask = new TreeMap<>();
                    for (UsageStats usageStats : stats) {
                        runningTask.put(usageStats.getLastTimeUsed(), usageStats);
                    }
                    if (!runningTask.isEmpty()) {
                        UsageStats topApp = runningTask.get(runningTask.lastKey());
                        String pkg = topApp != null ? topApp.getPackageName() : null;
                        // Own app in the foreground is not suspicious — resolve null so callers
                        // (AppMonitorGuard) never flag the exam app itself. Brand-agnostic: uses
                        // the actual installed package for whatever brand this is built as, so no
                        // hardcoded/placeholder package name is needed on the JS side.
                        promise.resolve(pkg != null && pkg.equals(reactContext.getPackageName()) ? null : pkg);
                        return;
                    }
                }
                // UsageStats unavailable (permission not granted); resolve null
                // so callers know to prompt the user to grant PACKAGE_USAGE_STATS.
                promise.resolve(null);
                return;
            }
            // Fallback for Android < 5.1 â€” getRunningTasks is deprecated above API 21
            // and only returns the caller's own tasks on newer APIs.
            promise.resolve(getForegroundAppLegacy());
        } catch (Exception e) {
            promise.resolve(null);
        }
    }

    @SuppressWarnings("deprecation")
    private @Nullable String getForegroundAppLegacy() {
        ActivityManager am = (ActivityManager)
            reactContext.getSystemService(Context.ACTIVITY_SERVICE);
        if (am == null) return null;
        List<ActivityManager.RunningTaskInfo> tasks = am.getRunningTasks(1);
        if (!tasks.isEmpty() && tasks.get(0).topActivity != null) {
            String pkg = tasks.get(0).topActivity.getPackageName();
            // Same own-app filter as the UsageStats path — never report the exam app itself.
            return pkg.equals(reactContext.getPackageName()) ? null : pkg;
        }
        return null;
    }

    // â”€â”€ Accessibility Services â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    @ReactMethod
    public void getActiveAccessibilityServices(Promise promise) {
        try {
            String enabledServices = Settings.Secure.getString(
                reactContext.getContentResolver(),
                Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
            );
            WritableArray result = Arguments.createArray();
            if (enabledServices != null && !enabledServices.isEmpty()) {
                String[] services = enabledServices.split(":");
                for (String service : services) {
                    if (!service.isEmpty()) {
                        result.pushString(service);
                    }
                }
            }
            promise.resolve(result);
        } catch (Exception e) {
            promise.resolve(Arguments.createArray());
        }
    }

    // â”€â”€ Network Monitor (start/stop flagged domain tracking) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    // No-op: native/VPN-level network interception is not implemented in this
    // version. AI-domain blocking happens at the JS layer (NetworkMonitorGuard
    // patches fetch/XHR). These methods exist so the JS guard can call them
    // safely on any platform without a native/VPN service being present.
    @ReactMethod
    public void startNetworkMonitor(ReadableArray blockedDomains) {}

    @ReactMethod
    public void stopNetworkMonitor() {}

    // -- Phone Call Detection + Ringer Silencing -------------------------------------
    // Requires READ_PHONE_STATE to listen for call state changes. Silencing the
    // ringer to RINGER_MODE_SILENT requires Do Not Disturb / Notification Policy
    // access (granted manually via requestNotificationPolicyAccess); without it we
    // fall back to RINGER_MODE_VIBRATE, which does not require that grant.

    @ReactMethod
    @SuppressWarnings("deprecation")
    public void startCallMonitor() {
        if (telephonyManager != null) return; // already running
        try {
            telephonyManager = (TelephonyManager)
                reactContext.getSystemService(Context.TELEPHONY_SERVICE);
            if (telephonyManager == null) return;

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                callStateCallback = new CallStateCallback();
                telephonyManager.registerTelephonyCallback(
                    reactContext.getMainExecutor(),
                    callStateCallback
                );
            } else {
                legacyCallStateListener = new PhoneStateListener() {
                    @Override
                    public void onCallStateChanged(int state, String phoneNumber) {
                        handleCallStateChanged(state);
                    }
                };
                telephonyManager.listen(legacyCallStateListener, PhoneStateListener.LISTEN_CALL_STATE);
            }
        } catch (SecurityException e) {
            // READ_PHONE_STATE not granted; call detection unavailable on this device.
            telephonyManager = null;
        } catch (Exception e) {
            telephonyManager = null;
        }
    }

    @ReactMethod
    @SuppressWarnings("deprecation")
    public void stopCallMonitor() {
        try {
            if (telephonyManager != null) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && callStateCallback != null) {
                    telephonyManager.unregisterTelephonyCallback(callStateCallback);
                } else if (legacyCallStateListener != null) {
                    telephonyManager.listen(legacyCallStateListener, PhoneStateListener.LISTEN_NONE);
                }
            }
        } catch (Exception e) {
            // best-effort cleanup
        }
        telephonyManager = null;
        callStateCallback = null;
        legacyCallStateListener = null;
        restoreRinger();
    }

    private class CallStateCallback extends TelephonyCallback implements TelephonyCallback.CallStateListener {
        @Override
        public void onCallStateChanged(int state) {
            handleCallStateChanged(state);
        }
    }

    private void handleCallStateChanged(int state) {
        String stateName;
        switch (state) {
            case TelephonyManager.CALL_STATE_RINGING:
                stateName = "RINGING";
                silenceRinger();
                rejectRingingCall(); // auto-decline the incoming call during the exam
                break;
            case TelephonyManager.CALL_STATE_OFFHOOK:
                stateName = "OFFHOOK";
                break;
            default:
                stateName = "IDLE";
                restoreRinger();
                break;
        }
        com.facebook.react.bridge.WritableMap map = Arguments.createMap();
        map.putString("state", stateName);
        sendEvent("onPhoneCallStateChange", map);
    }

    // Auto-decline an incoming (RINGING) cellular call while a proctored exam is on screen. Uses
    // TelecomManager.endCall(), which rejects the ringing call — the lighter alternative to becoming
    // the system call-screening app (no "Caller ID & spam" role needed). Best-effort by design:
    //   • API 28+ only (endCall() was added in Android 9; deprecated-but-functional since 10).
    //   • Needs the ANSWER_PHONE_CALLS runtime permission (granted at pre-flight) — skip if not held.
    //   • Reactive: fires on RINGING, so a brief ring may occur before it's cut; not guaranteed on
    //     every OEM. Wrapped so it can NEVER crash the exam session.
    @SuppressWarnings("deprecation") // TelecomManager.endCall(): deprecated in API 29, still works.
    private void rejectRingingCall() {
        try {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return; // endCall() is API 28+
            if (reactContext.checkSelfPermission(android.Manifest.permission.ANSWER_PHONE_CALLS)
                    != PackageManager.PERMISSION_GRANTED) return; // permission not granted → skip
            TelecomManager tm =
                (TelecomManager) reactContext.getSystemService(Context.TELECOM_SERVICE);
            if (tm != null) tm.endCall(); // rejects the ringing call
        } catch (Exception e) {
            // best-effort -- never crash the exam session over call rejection
        }
    }

    private void silenceRinger() {
        try {
            AudioManager am = (AudioManager) reactContext.getSystemService(Context.AUDIO_SERVICE);
            if (am == null) return;
            if (previousRingerMode == null) previousRingerMode = am.getRingerMode();
            try {
                am.setRingerMode(AudioManager.RINGER_MODE_SILENT);
            } catch (SecurityException noDndAccess) {
                try {
                    am.setRingerMode(AudioManager.RINGER_MODE_VIBRATE);
                } catch (SecurityException stillDenied) {
                    try {
                        am.adjustStreamVolume(AudioManager.STREAM_RING, AudioManager.ADJUST_MUTE, 0);
                    } catch (Exception ignored) {}
                }
            }
        } catch (Exception e) {
            // best-effort -- never crash the exam session over ringer control
        }
    }

    private void restoreRinger() {
        if (previousRingerMode == null) return;
        int modeToRestore = previousRingerMode;
        previousRingerMode = null;
        try {
            AudioManager am = (AudioManager) reactContext.getSystemService(Context.AUDIO_SERVICE);
            if (am == null) return;
            try {
                am.setRingerMode(modeToRestore);
            } catch (Exception ignored) {
                try {
                    am.adjustStreamVolume(AudioManager.STREAM_RING, AudioManager.ADJUST_UNMUTE, 0);
                } catch (Exception ignored2) {}
            }
        } catch (Exception e) {
            // best-effort
        }
    }

    @ReactMethod
    public void isNotificationPolicyAccessGranted(Promise promise) {
        try {
            NotificationManager nm = (NotificationManager)
                reactContext.getSystemService(Context.NOTIFICATION_SERVICE);
            promise.resolve(nm != null && nm.isNotificationPolicyAccessGranted());
        } catch (Exception e) {
            promise.resolve(false);
        }
    }

    @ReactMethod
    public void requestNotificationPolicyAccess() {
        try {
            android.content.Intent intent =
                new android.content.Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS);
            intent.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
            reactContext.startActivity(intent);
        } catch (Exception e) {
            // Settings screen not available on this OEM/Android version.
        }
    }

    // One-shot "is a call in progress right now" check for preflight — unlike
    // startCallMonitor, this doesn't require the listener to already be
    // registered, so it can run before the exam session mounts.
    @ReactMethod
    public void isCallActive(Promise promise) {
        try {
            TelephonyManager tm = (TelephonyManager)
                reactContext.getSystemService(Context.TELEPHONY_SERVICE);
            promise.resolve(tm != null && tm.getCallState() != TelephonyManager.CALL_STATE_IDLE);
        } catch (Exception e) {
            promise.resolve(false);
        }
    }

    // Generic "is any VoIP call active" check — TelephonyManager only sees
    // native SIM/carrier calls, not WhatsApp/Slack/Zoom/etc. Those apps put
    // the system audio session into MODE_IN_COMMUNICATION while a voice/video
    // call is active, regardless of which app owns it, so this catches any
    // VoIP calling app without needing an app-specific package blacklist.
    @ReactMethod
    public void isVoipCallActive(Promise promise) {
        try {
            AudioManager am = (AudioManager) reactContext.getSystemService(Context.AUDIO_SERVICE);
            promise.resolve(am != null && am.getMode() == AudioManager.MODE_IN_COMMUNICATION);
        } catch (Exception e) {
            promise.resolve(false);
        }
    }

    // -- Auto-Reject Incoming Cellular Calls (ExamGuardCallScreeningService) --------
    // Requires the standalone "Caller ID & spam app" role (API 29+), granted via
    // requestCallScreeningRole() — a one-time settings prompt, not silent. Exam
    // state is handed to the service via SharedPreferences since it runs
    // independently of the RN bridge/JS thread and may be started by the OS
    // without this module's process already running.

    private static final String CALL_SCREENING_PREFS = "examguard_call_screening";

    @ReactMethod
    public void isCallScreeningRoleGranted(Promise promise) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                android.app.role.RoleManager rm = (android.app.role.RoleManager)
                    reactContext.getSystemService(Context.ROLE_SERVICE);
                promise.resolve(rm != null
                    && rm.isRoleHeld(android.app.role.RoleManager.ROLE_CALL_SCREENING));
            } else {
                promise.resolve(false);
            }
        } catch (Exception e) {
            promise.resolve(false);
        }
    }

    @ReactMethod
    public void requestCallScreeningRole() {
        try {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return;
            Activity activity = getCurrentActivity();
            if (activity == null) return;
            android.app.role.RoleManager rm = (android.app.role.RoleManager)
                reactContext.getSystemService(Context.ROLE_SERVICE);
            if (rm == null) return;
            android.content.Intent intent =
                rm.createRequestRoleIntent(android.app.role.RoleManager.ROLE_CALL_SCREENING);
            activity.startActivityForResult(intent, 1002);
        } catch (Exception e) {
            // Role not available on this device/OS version.
        }
    }

    @ReactMethod
    public void setExamCallScreeningActive(boolean active) {
        try {
            android.content.SharedPreferences prefs =
                reactContext.getSharedPreferences(CALL_SCREENING_PREFS, Context.MODE_PRIVATE);
            prefs.edit().putBoolean("exam_active", active).apply();
        } catch (Exception e) {
            // best-effort
        }
    }

    @ReactMethod
    public void getAndClearRejectedCallCount(Promise promise) {
        try {
            android.content.SharedPreferences prefs =
                reactContext.getSharedPreferences(CALL_SCREENING_PREFS, Context.MODE_PRIVATE);
            int count = prefs.getInt("rejected_count", 0);
            if (count > 0) prefs.edit().putInt("rejected_count", 0).apply();
            promise.resolve(count);
        } catch (Exception e) {
            promise.resolve(0);
        }
    }

    // â”€â”€ Event Emitter â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    @SuppressWarnings("unused")
    private void sendEvent(String eventName, @Nullable Object params) {
        reactContext
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class)
            .emit(eventName, params);
    }

    @ReactMethod
    public void isGeminiPowerButtonEnabled(Promise promise) {
        try {
            String samsungSideKey = Settings.System.getString(
                reactContext.getContentResolver(),
                "key_now_bar_com_google_android_googlequicksearchbox");
            String voiceService = Settings.Secure.getString(
                reactContext.getContentResolver(),
                "voice_interaction_service");
            boolean isGeminiOnSideKey = "1".equals(samsungSideKey);
            boolean isGeminiAssistant = voiceService != null &&
                voiceService.contains("googlequicksearchbox");
            promise.resolve(isGeminiOnSideKey || isGeminiAssistant);
        } catch (Exception e) {
            promise.resolve(false);
        }
    }

    @ReactMethod
    public void isInSplitScreenMode(Promise promise) {
        try {
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.N) {
                Activity activity = getCurrentActivity();
                if (activity != null) { promise.resolve(activity.isInMultiWindowMode()); return; }
            }
            promise.resolve(false);
        } catch (Exception e) { promise.resolve(false); }
    }

    @ReactMethod
    public void isVpnActive(Promise promise) {
        try {
            android.net.ConnectivityManager cm = (android.net.ConnectivityManager)
                reactContext.getSystemService(android.content.Context.CONNECTIVITY_SERVICE);
            if (cm != null) {
                for (android.net.Network network : cm.getAllNetworks()) {
                    android.net.NetworkCapabilities caps = cm.getNetworkCapabilities(network);
                    if (caps != null && caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_VPN)) {
                        promise.resolve(true); return;
                    }
                }
            }
            promise.resolve(false);
        } catch (Exception e) { promise.resolve(false); }
    }

    @ReactMethod
    public void isHotspotEnabled(Promise promise) {
        try {
            android.net.wifi.WifiManager wm = (android.net.wifi.WifiManager)
                reactContext.getSystemService(android.content.Context.WIFI_SERVICE);
            if (wm != null) {
                java.lang.reflect.Method method = wm.getClass().getDeclaredMethod("isWifiApEnabled");
                method.setAccessible(true);
                promise.resolve((Boolean) method.invoke(wm));
            } else { promise.resolve(false); }
        } catch (Exception e) { promise.resolve(false); }
    }

    @ReactMethod
    public void isPhysicalKeyboardConnected(Promise promise) {
        try {
            android.hardware.input.InputManager im = (android.hardware.input.InputManager)
                reactContext.getSystemService(android.content.Context.INPUT_SERVICE);
            if (im != null) {
                for (int id : im.getInputDeviceIds()) {
                    android.view.InputDevice device = im.getInputDevice(id);
                    if (device == null || device.isVirtual()) continue;
                    // SOURCE_KEYBOARD alone is NOT "a QWERTY keyboard is attached": the physical
                    // volume/power buttons (gpio-keys) and, on emulators, the built-in
                    // "AT Translated Set 2 keyboard" all advertise SOURCE_KEYBOARD too. Require a
                    // FULL alphabetic keyboard (KEYBOARD_TYPE_ALPHABETIC) to exclude the buttons,
                    // AND that it's EXTERNAL to exclude the emulator's built-in one — otherwise this
                    // fires on every device on every 3s poll (false PHYSICAL_KEYBOARD_DETECTED).
                    boolean isKeyboard =
                        (device.getSources() & android.view.InputDevice.SOURCE_KEYBOARD) != 0;
                    boolean isAlphabetic =
                        device.getKeyboardType() == android.view.InputDevice.KEYBOARD_TYPE_ALPHABETIC;
                    if (!isKeyboard || !isAlphabetic) continue;
                    // InputDevice.isExternal() is @hide (not in the public SDK) → reflection, with a
                    // safe default of "external" if the method is unavailable on this API level.
                    boolean external = true;
                    try {
                        Object r = android.view.InputDevice.class.getMethod("isExternal").invoke(device);
                        if (r instanceof Boolean) external = (Boolean) r;
                    } catch (Throwable ignored) {}
                    if (external) { promise.resolve(true); return; }
                }
            }
            promise.resolve(false);
        } catch (Exception e) { promise.resolve(false); }
    }

    @ReactMethod
    public void isMockLocationEnabled(Promise promise) {
        try {
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.M) {
                android.app.AppOpsManager aom = (android.app.AppOpsManager)
                    reactContext.getSystemService(android.content.Context.APP_OPS_SERVICE);
                if (aom != null) {
                    int op = aom.checkOpNoThrow(android.app.AppOpsManager.OPSTR_MOCK_LOCATION,
                        android.os.Process.myUid(), reactContext.getPackageName());
                    promise.resolve(op == android.app.AppOpsManager.MODE_ALLOWED); return;
                }
            }
            String mock = Settings.Secure.getString(reactContext.getContentResolver(), Settings.Secure.ALLOW_MOCK_LOCATION);
            promise.resolve("1".equals(mock));
        } catch (Exception e) { promise.resolve(false); }
    }

    @ReactMethod
    public void getInstalledPackages(Promise promise) {
        try {
            android.content.pm.PackageManager pm = reactContext.getPackageManager();
            java.util.List<android.content.pm.ApplicationInfo> apps =
                pm.getInstalledApplications(android.content.pm.PackageManager.GET_META_DATA);
            WritableArray result = Arguments.createArray();
            for (android.content.pm.ApplicationInfo app : apps) { result.pushString(app.packageName); }
            promise.resolve(result);
        } catch (Exception e) { promise.resolve(Arguments.createArray()); }
    }

    @ReactMethod
    public void isSideKeyGemini(Promise promise) {
        try {
            String samsungSideKey = Settings.System.getString(
                reactContext.getContentResolver(),
                "app_shortcuts_command_a");
            // Also check home button long press
            String homeLongPress = Settings.Secure.getString(
                reactContext.getContentResolver(), "assist_long_press_home_enabled");
            boolean sideKeyAssistant = "android.app.role.ASSISTANT".equals(samsungSideKey);
            boolean homeAssistant = "1".equals(homeLongPress);
            promise.resolve(sideKeyAssistant || homeAssistant);
        } catch (Exception e) { promise.resolve(false); }
    }

    @ReactMethod
    public void isGeminiDefaultAssistant(Promise promise) {
        try {
            String voiceService = Settings.Secure.getString(
                reactContext.getContentResolver(), "voice_interaction_service");
            boolean isGemini = voiceService != null &&
                voiceService.contains("googlequicksearchbox");
            promise.resolve(isGemini);
        } catch (Exception e) { promise.resolve(false); }
    }

    // ⚠️ INTENTIONALLY DISABLED — always resolves null (never reads sysui_qs_tiles).
    //
    // The AI_QUICK_SETTINGS_TILE pre-flight check (PreFlightCheck.ts) looks for an AI app's
    // package inside the `sysui_qs_tiles` secure setting. Reading that setting proved
    // UNRELIABLE IN BOTH DIRECTIONS on real devices, so we neutralise the read here and keep
    // the check wired (null → "" → no match → never fails) until a dependable signal exists:
    //
    //   1. NOT READABLE on newer OEM builds → FALSE NEGATIVE. On Samsung One UI 7 /
    //      Android 15 (e.g. SM-M146B) Settings.Secure.getString(..., "sysui_qs_tiles")
    //      returns null for a normal app (OEM/AOSP readable-settings restriction), so a
    //      genuinely-active ChatGPT tile is missed entirely — the student is let in.
    //   2. PERSISTED LIST, not "currently visible" → FALSE POSITIVE. On builds where it IS
    //      readable (Samsung One UI 5.1 / Android 13, e.g. SM-A225F) the string keeps a
    //      custom(com.openai.chatgpt/…) entry even when the tile sits on page 2, in the edit
    //      tray, or is left over from a past add — flagging students who have no one-tap tile.
    //   3. REDUNDANT under lockdown. A kiosk / screen-pinned exam already blocks the
    //      notification shade, and KioskGuard reactively calls collapseNotificationPanel(),
    //      so the tile can't be reached during a monitored test anyway.
    //
    // Net effect: a consistent no-op on every device instead of inconsistent false pass/fail.
    // Re-enable by restoring the Settings.Secure read (git history) once a reliable,
    // OEM-agnostic way to enumerate reachable third-party QS tiles is available.
    @ReactMethod
    public void getQuickSettingsTiles(Promise promise) {
        // Forced no-op (see comment above). To re-enable the real read, delete the
        // resolve(null) line below and uncomment the original implementation:
        promise.resolve(null);
        // try {
        //     String tiles = Settings.Secure.getString(
        //         reactContext.getContentResolver(), "sysui_qs_tiles");
        //     promise.resolve(tiles != null ? tiles : "");
        // } catch (Exception e) { promise.resolve(""); }
    }

    // Detects an external display being connected (HDMI/USB-C dock, wireless
    // display adapter) while the exam is running. Note: some OEMs register
    // extra virtual displays for internal use, which can occasionally cause
    // a false positive here — this is a best-effort heuristic, same as the
    // hotspot/mock-location checks above.
    private android.hardware.display.DisplayManager displayManager;
    private android.hardware.display.DisplayManager.DisplayListener displayListener;

    @ReactMethod
    public void startSystemMonitor() {
        try {
            displayManager = (android.hardware.display.DisplayManager)
                reactContext.getSystemService(Context.DISPLAY_SERVICE);
            if (displayManager == null) return;

            displayListener = new android.hardware.display.DisplayManager.DisplayListener() {
                @Override
                public void onDisplayAdded(int displayId) {
                    android.view.Display display = displayManager.getDisplay(displayId);
                    com.facebook.react.bridge.WritableMap map = Arguments.createMap();
                    map.putString("target", display != null ? display.getName() : "unknown");
                    sendEvent("onExternalDisplayConnected", map);
                }

                @Override
                public void onDisplayRemoved(int displayId) {}

                @Override
                public void onDisplayChanged(int displayId) {}
            };
            displayManager.registerDisplayListener(displayListener, null);

            // Flag a display that was already connected before monitoring started.
            android.view.Display[] displays = displayManager.getDisplays();
            if (displays != null && displays.length > 1) {
                com.facebook.react.bridge.WritableMap map = Arguments.createMap();
                map.putString("target", "already-connected");
                sendEvent("onExternalDisplayConnected", map);
            }
        } catch (Exception e) {
            // best-effort
        }
    }

    @ReactMethod
    public void stopSystemMonitor() {
        try {
            if (displayManager != null && displayListener != null) {
                displayManager.unregisterDisplayListener(displayListener);
            }
        } catch (Exception e) {
            // best-effort
        }
        displayManager = null;
        displayListener = null;
    }

    // ── Wi-Fi State (Android only — iOS has no public API to read radio state) ──

    @ReactMethod
    public void isWifiEnabled(Promise promise) {
        try {
            android.net.wifi.WifiManager wm = (android.net.wifi.WifiManager)
                reactContext.getSystemService(Context.WIFI_SERVICE);
            promise.resolve(wm != null && wm.isWifiEnabled());
        } catch (Exception e) {
            promise.resolve(true); // fail open — don't flag what we can't verify
        }
    }

    // ── Emulator / Virtual Device Detection ─────────────────────────────────────────

    @ReactMethod
    public void isRunningOnEmulator(Promise promise) {
        try {
            boolean isEmulator =
                (Build.FINGERPRINT != null && (Build.FINGERPRINT.startsWith("generic")
                    || Build.FINGERPRINT.startsWith("unknown")))
                || (Build.MODEL != null && (Build.MODEL.contains("google_sdk")
                    || Build.MODEL.contains("Emulator")
                    || Build.MODEL.contains("Android SDK built for x86")))
                || (Build.MANUFACTURER != null && Build.MANUFACTURER.contains("Genymotion"))
                || (Build.BRAND != null && Build.BRAND.startsWith("generic")
                    && Build.DEVICE != null && Build.DEVICE.startsWith("generic"))
                || "google_sdk".equals(Build.PRODUCT)
                || (Build.HARDWARE != null && (Build.HARDWARE.contains("goldfish")
                    || Build.HARDWARE.contains("ranchu")
                    || Build.HARDWARE.contains("vbox86")))
                || (Build.PRODUCT != null && (Build.PRODUCT.contains("sdk_gphone")
                    || Build.PRODUCT.contains("vbox86p")));
            promise.resolve(isEmulator);
        } catch (Exception e) {
            promise.resolve(false);
        }
    }

    // ── App Signature / Tamper Detection ────────────────────────────────────────────
    // Returns SHA-256 hashes of the signing certificate(s) this installed APK was
    // signed with, so the JS layer can compare against ExamGuardConfig's
    // expectedSignatureHashes and flag a repackaged/resigned build.

    @ReactMethod
    public void getAppSignatureHashes(Promise promise) {
        WritableArray hashes = Arguments.createArray();
        try {
            android.content.pm.PackageManager pm = reactContext.getPackageManager();
            String pkg = reactContext.getPackageName();
            java.security.MessageDigest md = java.security.MessageDigest.getInstance("SHA-256");
            android.content.pm.Signature[] signatures;

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                android.content.pm.PackageInfo info = pm.getPackageInfo(pkg,
                    android.content.pm.PackageManager.GET_SIGNING_CERTIFICATES);
                android.content.pm.SigningInfo signingInfo = info.signingInfo;
                signatures = signingInfo.hasMultipleSigners()
                    ? signingInfo.getApkContentsSigners()
                    : signingInfo.getSigningCertificateHistory();
            } else {
                @SuppressWarnings("deprecation")
                android.content.pm.PackageInfo info = pm.getPackageInfo(pkg,
                    android.content.pm.PackageManager.GET_SIGNATURES);
                @SuppressWarnings("deprecation")
                android.content.pm.Signature[] legacySignatures = info.signatures;
                signatures = legacySignatures;
            }

            for (android.content.pm.Signature signature : signatures) {
                md.reset();
                byte[] digest = md.digest(signature.toByteArray());
                StringBuilder hex = new StringBuilder();
                for (byte b : digest) hex.append(String.format("%02x", b));
                hashes.pushString(hex.toString());
            }
            promise.resolve(hashes);
        } catch (Exception e) {
            promise.resolve(hashes);
        }
    }

    // ── Notification Panel / Foreground (used by KioskGuard & VoiceAssistantGuard) ─

    @ReactMethod
    public void collapseNotificationPanel() {
        try {
            Object statusBarService = reactContext.getSystemService("statusbar");
            Class<?> statusBarManager = Class.forName("android.app.StatusBarManager");
            java.lang.reflect.Method collapse = statusBarManager.getMethod("collapsePanels");
            collapse.setAccessible(true);
            collapse.invoke(statusBarService);
        } catch (Exception e) {
            // Not available on this OEM/Android version; safe to ignore.
        }
    }

    @ReactMethod
    public void bringToForeground() {
        Activity activity = getCurrentActivity();
        if (activity == null) return;
        activity.runOnUiThread(() -> {
            android.content.Intent intent = new android.content.Intent(reactContext, activity.getClass());
            intent.addFlags(android.content.Intent.FLAG_ACTIVITY_REORDER_TO_FRONT
                | android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
            reactContext.startActivity(intent);
        });
    }

    @ReactMethod
    public void enterKioskMode() {
        Activity activity = getCurrentActivity();
        if (activity == null) return;
        activity.runOnUiThread(() -> {
            try {
                // Start lock task (kiosk/pinning mode)
                activity.startLockTask();

                // Hide status bar and navigation bar
                android.view.View decorView = activity.getWindow().getDecorView();
                int flags = android.view.View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | android.view.View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    | android.view.View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | android.view.View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | android.view.View.SYSTEM_UI_FLAG_FULLSCREEN
                    | android.view.View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY;
                decorView.setSystemUiVisibility(flags);
            } catch (Exception e) {
                // Device may not support lock task
            }
        });
    }

    @ReactMethod
    public void exitKioskMode() {
        Activity activity = getCurrentActivity();
        if (activity == null) return;
        activity.runOnUiThread(() -> {
            try {
                activity.stopLockTask();
                // Restore system UI
                android.view.View decorView = activity.getWindow().getDecorView();
                decorView.setSystemUiVisibility(android.view.View.SYSTEM_UI_FLAG_VISIBLE);
            } catch (Exception e) {}
        });
    }

    @ReactMethod
    public void isInKioskMode(Promise promise) {
        try {
            android.app.ActivityManager am = (android.app.ActivityManager)
                reactContext.getSystemService(android.content.Context.ACTIVITY_SERVICE);
            if (am != null && android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.M) {
                int lockState = am.getLockTaskModeState();
                promise.resolve(lockState != android.app.ActivityManager.LOCK_TASK_MODE_NONE);
            } else {
                promise.resolve(false);
            }
        } catch (Exception e) { promise.resolve(false); }
    }
    // iOS-only (Guided Access session notifications). No-ops here so JS can call them on both
    // platforms; Android's lockdown state is polled through isInKioskMode instead.
    @ReactMethod
    public void startGuidedAccessMonitor() {}

    @ReactMethod
    public void stopGuidedAccessMonitor() {}

    @ReactMethod
    public void isDeviceAdminActive(Promise promise) {
        try {
            android.app.admin.DevicePolicyManager dpm = (android.app.admin.DevicePolicyManager)
                reactContext.getSystemService(android.content.Context.DEVICE_POLICY_SERVICE);
            android.content.ComponentName adminComponent = new android.content.ComponentName(
                reactContext, ExamGuardAdminReceiver.class);
            promise.resolve(dpm != null && dpm.isAdminActive(adminComponent));
        } catch (Exception e) { promise.resolve(false); }
    }

    @ReactMethod
    public void requestDeviceAdmin() {
        Activity activity = getCurrentActivity();
        if (activity == null) return;
        android.content.ComponentName adminComponent = new android.content.ComponentName(
            reactContext, ExamGuardAdminReceiver.class);
        android.content.Intent intent = new android.content.Intent(android.app.admin.DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN);
        intent.putExtra(android.app.admin.DevicePolicyManager.EXTRA_DEVICE_ADMIN, adminComponent);
        intent.putExtra(android.app.admin.DevicePolicyManager.EXTRA_ADD_EXPLANATION,
            "Device Admin is required to lock the app during exams and prevent cheating.");
        activity.startActivityForResult(intent, 1001);
    }

    @ReactMethod
    public void enterKioskModeWithAdmin() {
        Activity activity = getCurrentActivity();
        if (activity == null) return;
        activity.runOnUiThread(() -> {
            try {
                activity.startLockTask();
                android.view.View decorView = activity.getWindow().getDecorView();
                int flags = android.view.View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | android.view.View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    | android.view.View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | android.view.View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | android.view.View.SYSTEM_UI_FLAG_FULLSCREEN
                    | android.view.View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY;
                decorView.setSystemUiVisibility(flags);
            } catch (Exception e) {}
        });
    }
    @ReactMethod
    public void getRunningProcesses(Promise promise) {
        try {
            android.app.ActivityManager am = (android.app.ActivityManager)
                reactContext.getSystemService(android.content.Context.ACTIVITY_SERVICE);
            java.util.List<android.app.ActivityManager.RunningAppProcessInfo> processes =
                am.getRunningAppProcesses();
            WritableArray result = Arguments.createArray();
            if (processes != null) {
                for (android.app.ActivityManager.RunningAppProcessInfo process : processes) {
                    com.facebook.react.bridge.WritableMap map = Arguments.createMap();
                    map.putString("processName", process.processName);
                    map.putInt("importance", process.importance);
                    result.pushMap(map);
                }
            }
            promise.resolve(result);
        } catch (Exception e) { promise.resolve(Arguments.createArray()); }
    }

    @ReactMethod
    public void getRunningServices(Promise promise) {
        try {
            android.app.ActivityManager am = (android.app.ActivityManager)
                reactContext.getSystemService(android.content.Context.ACTIVITY_SERVICE);
            java.util.List<android.app.ActivityManager.RunningServiceInfo> services =
                am.getRunningServices(100);
            WritableArray result = Arguments.createArray();
            if (services != null) {
                for (android.app.ActivityManager.RunningServiceInfo service : services) {
                    com.facebook.react.bridge.WritableMap map = Arguments.createMap();
                    map.putString("service", service.service.getPackageName());
                    map.putString("process", service.process);
                    map.putBoolean("foreground", service.foreground);
                    result.pushMap(map);
                }
            }
            promise.resolve(result);
        } catch (Exception e) { promise.resolve(Arguments.createArray()); }
    }
    @ReactMethod
    public void getOemAssistantSettings(Promise promise) {
        try {
            com.facebook.react.bridge.WritableMap result = Arguments.createMap();

            // Samsung side key
            String samsungSideKey = Settings.System.getString(
                reactContext.getContentResolver(), "app_shortcuts_command_a");
            result.putString("samsung_side_key", samsungSideKey != null ? samsungSideKey : "");

            // Samsung home long press
            String samsungHome = Settings.Secure.getString(
                reactContext.getContentResolver(), "assist_long_press_home_enabled");
            result.putString("samsung_home_long_press", samsungHome != null ? samsungHome : "0");

            // Motorola / Pixel / OnePlus assist gesture
            String assistGesture = Settings.Secure.getString(
                reactContext.getContentResolver(), "assist_gesture_enabled");
            result.putString("assist_gesture", assistGesture != null ? assistGesture : "0");

            // Motorola active display / chop gesture
            String motoChop = Settings.Secure.getString(
                reactContext.getContentResolver(), "assist_gesture_sensitivity");
            result.putString("moto_gesture", motoChop != null ? motoChop : "");

            // Google Pixel squeeze
            String pixelSqueeze = Settings.Secure.getString(
                reactContext.getContentResolver(), "assist_gesture_wake_enabled");
            result.putString("pixel_squeeze", pixelSqueeze != null ? pixelSqueeze : "0");

            // Xiaomi
            String miuiAssist = Settings.Secure.getString(
                reactContext.getContentResolver(), "xiaomi_assistant_trigger");
            result.putString("xiaomi_assist", miuiAssist != null ? miuiAssist : "");

            // OnePlus
            String oneplusKey = Settings.System.getString(
                reactContext.getContentResolver(), "oneplus_key_extra_action");
            result.putString("oneplus_key", oneplusKey != null ? oneplusKey : "");

            // Voice interaction service (all OEMs)
            String voiceService = Settings.Secure.getString(
                reactContext.getContentResolver(), "voice_interaction_service");
            result.putString("voice_interaction_service", voiceService != null ? voiceService : "");

            // Default assistant
            String assistant = Settings.Secure.getString(
                reactContext.getContentResolver(), "assistant");
            result.putString("assistant", assistant != null ? assistant : "");

            promise.resolve(result);
        } catch (Exception e) { promise.resolve(Arguments.createMap()); }
    }






    @ReactMethod
    public void addListener(String eventName) {
        // Required for RCTEventEmitter subclasses
    }

    @ReactMethod
    public void removeListeners(Integer count) {
        // Required for RCTEventEmitter subclasses
    }
}

