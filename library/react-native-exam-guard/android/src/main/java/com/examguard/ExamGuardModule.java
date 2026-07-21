// ExamGuardModule.java
// Native Android module for react-native-exam-guard
// Handles: USB debug detection, foreground app polling, secure window,
//          ADB detection, accessibility service enumeration

package com.examguard;

import android.app.Activity;
import android.app.ActivityManager;
import android.app.usage.UsageStats;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.os.Build;
import android.provider.Settings;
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
                        promise.resolve(topApp != null ? topApp.getPackageName() : null);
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
            return tasks.get(0).topActivity.getPackageName();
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
                    if (device != null && !device.isVirtual() &&
                        (device.getSources() & android.view.InputDevice.SOURCE_KEYBOARD) != 0) {
                        promise.resolve(true); return;
                    }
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

    @ReactMethod
    public void getQuickSettingsTiles(Promise promise) {
        try {
            String tiles = Settings.Secure.getString(
                reactContext.getContentResolver(), "sysui_qs_tiles");
            promise.resolve(tiles != null ? tiles : "");
        } catch (Exception e) { promise.resolve(""); }
    }

    @ReactMethod
    public void startSystemMonitor() {}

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

