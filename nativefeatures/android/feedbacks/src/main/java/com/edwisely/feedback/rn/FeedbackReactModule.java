package com.edwisely.feedback.rn;

import android.app.Activity;
import android.content.Context;

import com.facebook.react.bridge.LifecycleEventListener;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.bridge.ReadableMapKeySetIterator;
import com.facebook.react.bridge.ReadableType;
import com.facebook.react.modules.core.DeviceEventManagerModule;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

import com.edwisely.feedback.api.FeedbackModule;

/**
 * React Native bridge for the Feedback flows. Exposed to JS as {@code NativeModules.FeedbacksNative}.
 *
 * This deliberately mirrors the iOS bridge (FeedbacksNativeModule.swift) so the ONE JS wrapper
 * (src/modules/feedbacks/services/feedbacksNative.ts) drives both platforms identically:
 *
 *   setSession({ accessToken, legacyApiBaseUrl, pointsModuleEnabled, primaryColor })
 *   open({ type: 'unit'|'semester'|'general', ... })
 *   whenClosed()  +  the "feedbacksClosed" event    // resolved when the student returns
 *   clearSession()                                    // logout
 *
 * The typed `open` params are translated to the module's existing string-routed entry
 * (FeedbackModule.open(featureId, payloadJson)), so the on-device-verified flows are reused as-is.
 *
 * Compiled against React Native via {@code compileOnly}.
 */
public class FeedbackReactModule extends ReactContextBaseJavaModule implements LifecycleEventListener {

    private static final String CLOSED_EVENT = "feedbacksClosed";

    private final List<Promise> closeResolvers = new ArrayList<>();
    private boolean pendingClose = false;
    private boolean sessionConfigured = false;

    public FeedbackReactModule(ReactApplicationContext reactContext) {
        super(reactContext);
        reactContext.addLifecycleEventListener(this);
    }

    @Override
    public String getName() {
        return "FeedbacksNative";
    }

    // ------------------------------------------------------------------ Session

    @ReactMethod
    public void setSession(ReadableMap session, Promise promise) {
        String accessToken = optString(session, "accessToken");
        if (accessToken.isEmpty()) {
            promise.reject("E_NO_TOKEN", "Feedbacks: legacy access token is empty.");
            return;
        }
        String baseUrl = optString(session, "legacyApiBaseUrl");
        if (baseUrl.isEmpty()) {
            promise.reject("E_NO_BASE_URL", "Feedbacks: legacyApiBaseUrl is empty.");
            return;
        }
        boolean pointsEnabled = session.hasKey("pointsModuleEnabled")
                && !session.isNull("pointsModuleEnabled")
                && session.getBoolean("pointsModuleEnabled");
        String primaryColor = optString(session, "primaryColor");

        FeedbackModule.configure(getReactApplicationContext(), accessToken, baseUrl, pointsEnabled, primaryColor);
        sessionConfigured = true;
        promise.resolve(null);
    }

    @ReactMethod
    public void clearSession(Promise promise) {
        FeedbackModule.clearSession(getReactApplicationContext());
        sessionConfigured = false;
        promise.resolve(null);
    }

    // ------------------------------------------------------------------ Presentation

    @ReactMethod
    public void open(ReadableMap params, Promise promise) {
        if (!sessionConfigured) {
            promise.reject("E_NO_SESSION", "Feedbacks session not set. Call setSession() before open().");
            return;
        }

        String type = optString(params, "type");
        Activity current = getCurrentActivity();
        Context ctx = current != null ? current : getReactApplicationContext();

        try {
            switch (type) {
                case "unit": {
                    int unitId = optInt(params, "unitId");
                    if (unitId <= 0) {
                        promise.reject("E_BAD_PARAMS", "Unit feedback: unitId is missing or 0.");
                        return;
                    }
                    JSONObject payload = new JSONObject();
                    payload.put("unit_id", String.valueOf(unitId));
                    payload.put("subject_name", optString(params, "subjectName"));
                    payload.put("unit_name", ""); // not supplied by the JS card
                    FeedbackModule.open(ctx, FeedbackModule.FEATURE_UNIT_FEEDBACK, payload.toString());
                    break;
                }
                case "semester": {
                    ReadableArray feedbacks = params.hasKey("feedbacks") && !params.isNull("feedbacks")
                            ? params.getArray("feedbacks") : null;
                    if (feedbacks == null || feedbacks.size() == 0) {
                        promise.reject("E_BAD_PARAMS", "Semester feedback: `feedbacks` is missing or empty.");
                        return;
                    }
                    JSONArray arr = toJsonArray(feedbacks);
                    JSONObject fullJson = new JSONObject();
                    fullJson.put("title", optString(params, "title"));
                    // The submit-status update rewrites full_json.feedbacks[pos].submitted, so it
                    // must carry the same list the screen renders.
                    fullJson.put("feedbacks", arr);
                    JSONObject payload = new JSONObject();
                    payload.put("feedbacks", arr);
                    payload.put("full_json", fullJson);
                    FeedbackModule.open(ctx, FeedbackModule.FEATURE_SEMESTER_FEEDBACK, payload.toString());
                    break;
                }
                case "general": {
                    int feedbackId = optInt(params, "feedbackId");
                    if (feedbackId <= 0) {
                        promise.reject("E_BAD_PARAMS", "General feedback: feedbackId is missing or 0.");
                        return;
                    }
                    JSONObject payload = new JSONObject();
                    payload.put("question_id", String.valueOf(feedbackId));
                    payload.put("owner_id", ""); // analytics-only on Android; not required by the submit
                    FeedbackModule.open(ctx, FeedbackModule.FEATURE_FEEDBACK, payload.toString());
                    break;
                }
                default:
                    promise.reject("E_BAD_PARAMS", "Feedbacks: unknown type '" + type + "'.");
                    return;
            }
        } catch (Exception e) {
            promise.reject("E_LOAD_FAILED", e.getMessage() != null ? e.getMessage() : "Could not open feedback.", e);
            return;
        }

        // A feedback Activity is now on top; the RN host activity is paused. When it resumes
        // (onHostResume), the flow has closed and the student is back — see below.
        pendingClose = true;
        promise.resolve(null);
    }

    // ------------------------------------------------------------------ Close signal

    /** Resolves when the flow is dismissed (the student returns to RN). Mirrors iOS whenClosed. */
    @ReactMethod
    public void whenClosed(Promise promise) {
        synchronized (closeResolvers) {
            closeResolvers.add(promise);
        }
    }

    @Override
    public void onHostResume() {
        if (!pendingClose) {
            return;
        }
        pendingClose = false;

        List<Promise> pending;
        synchronized (closeResolvers) {
            pending = new ArrayList<>(closeResolvers);
            closeResolvers.clear();
        }
        for (Promise p : pending) {
            p.resolve(null);
        }
        // JS listens on BOTH the promise and the event and delivers once — emit the event too.
        try {
            getReactApplicationContext()
                    .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class)
                    .emit(CLOSED_EVENT, null);
        } catch (Exception ignored) {
            // No active catalyst instance — the whenClosed promises above already fired.
        }
    }

    @Override
    public void onHostPause() { }

    @Override
    public void onHostDestroy() { }

    // NativeEventEmitter (Android) requires these to be present on the module.
    @ReactMethod
    public void addListener(String eventName) { }

    @ReactMethod
    public void removeListeners(double count) { }

    // ------------------------------------------------------------------ Helpers

    private static String optString(ReadableMap m, String key) {
        return m != null && m.hasKey(key) && !m.isNull(key) && m.getType(key) == ReadableType.String
                ? m.getString(key) : "";
    }

    private static int optInt(ReadableMap m, String key) {
        if (m == null || !m.hasKey(key) || m.isNull(key)) {
            return 0;
        }
        try {
            if (m.getType(key) == ReadableType.Number) {
                return (int) m.getDouble(key);
            }
            if (m.getType(key) == ReadableType.String) {
                return (int) Double.parseDouble(m.getString(key));
            }
        } catch (Exception ignored) {
            // fall through
        }
        return 0;
    }

    /** Generic ReadableArray -> JSONArray so whatever keys the JS card produced flow through. */
    private static JSONArray toJsonArray(ReadableArray a) throws Exception {
        JSONArray out = new JSONArray();
        for (int i = 0; i < a.size(); i++) {
            switch (a.getType(i)) {
                case Map:      out.put(toJsonObject(a.getMap(i))); break;
                case Array:    out.put(toJsonArray(a.getArray(i))); break;
                case String:   out.put(a.getString(i)); break;
                case Number:   out.put(numberOf(a.getDouble(i))); break;
                case Boolean:  out.put(a.getBoolean(i)); break;
                default:       out.put(JSONObject.NULL); break;
            }
        }
        return out;
    }

    private static JSONObject toJsonObject(ReadableMap m) throws Exception {
        JSONObject out = new JSONObject();
        ReadableMapKeySetIterator it = m.keySetIterator();
        while (it.hasNextKey()) {
            String key = it.nextKey();
            switch (m.getType(key)) {
                case Map:      out.put(key, toJsonObject(m.getMap(key))); break;
                case Array:    out.put(key, toJsonArray(m.getArray(key))); break;
                case String:   out.put(key, m.getString(key)); break;
                case Number:   out.put(key, numberOf(m.getDouble(key))); break;
                case Boolean:  out.put(key, m.getBoolean(key)); break;
                default:       out.put(key, JSONObject.NULL); break;
            }
        }
        return out;
    }

    /** RN numbers are all doubles; emit a whole number as a long so ids/flags stay integers. */
    private static Object numberOf(double d) {
        if (d == Math.rint(d) && !Double.isInfinite(d)) {
            return (long) d;
        }
        return d;
    }
}
