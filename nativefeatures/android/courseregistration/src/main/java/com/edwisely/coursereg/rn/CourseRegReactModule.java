package com.edwisely.coursereg.rn;

import android.app.Activity;
import android.content.Context;

import androidx.annotation.NonNull;

import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.bridge.ReadableType;

import com.edwisely.coursereg.api.CourseRegModule;

import org.json.JSONObject;

/**
 * React Native bridge for Course Registration.
 *
 * Exposed to JS as {@code NativeModules.CourseRegistrationNative} — the SAME module name and method
 * shape as the iOS bridge (nativefeatures/ios/courseregistration/.../CourseRegistrationNativeModule),
 * so the shared JS seam (src/modules/course-registration/services/courseRegistrationNative.ts) works
 * UNCHANGED on both platforms. Each method takes a single object (never positional args, so a wrong
 * order can't silently swap ids) and returns a Promise.
 *
 * Internally it translates the RN camelCase payload into the library's expected profile/registration
 * JSON and delegates to {@link CourseRegModule} (which writes the prefs + launches the flow).
 *
 * Compiled against React Native via {@code compileOnly} — RN is provided by the host app at runtime.
 */
public class CourseRegReactModule extends ReactContextBaseJavaModule {

    public CourseRegReactModule(ReactApplicationContext reactContext) {
        super(reactContext);
    }

    @NonNull
    @Override
    public String getName() {
        // MUST equal the iOS module name and NativeModules.CourseRegistrationNative in JS.
        return "CourseRegistrationNative";
    }

    // ── ReadableMap helpers ──────────────────────────────────────────────────────
    /** A numeric OR string id rendered as a plain integer string ("123"), never "123.0". */
    private static String idString(ReadableMap m, String key) {
        if (m == null || !m.hasKey(key)) return "";
        ReadableType t = m.getType(key);
        if (t == ReadableType.Number) return String.valueOf((long) m.getDouble(key));
        if (t == ReadableType.String) {
            String s = m.getString(key);
            return s == null ? "" : s;
        }
        return "";
    }

    private static String str(ReadableMap m, String key) {
        if (m == null || !m.hasKey(key) || m.getType(key) != ReadableType.String) return "";
        String s = m.getString(key);
        return s == null ? "" : s;
    }

    private static int intVal(ReadableMap m, String key) {
        if (m == null || !m.hasKey(key) || m.getType(key) != ReadableType.Number) return 0;
        return (int) m.getDouble(key);
    }

    /**
     * Stores the student session (legacy token + ids) the flow reads on startup. Must resolve
     * before {@link #open}. Mirrors the iOS setSession(session:).
     *
     * `session` keys (from CourseRegistrationSession): userId, collegeId, semesterId, name,
     * departmentName, rollNumber, accessToken, performanceBand, academicYearId, divisionId
     * (plus primaryColor / lambdaEnv, iOS-only tint/stage hints — unused on Android).
     */
    @ReactMethod
    public void setSession(ReadableMap session, Promise promise) {
        try {
            String token = str(session, "accessToken");
            if (token.isEmpty()) {
                promise.reject("E_NO_TOKEN", "Course registration session token is missing.");
                return;
            }
            JSONObject profile = new JSONObject();
            profile.put("user_id", idString(session, "userId"));
            profile.put("user_name", str(session, "name"));
            profile.put("roll_number", str(session, "rollNumber"));
            profile.put("department_name", str(session, "departmentName"));
            profile.put("college_id", idString(session, "collegeId"));
            profile.put("semester_id", idString(session, "semesterId"));
            profile.put("academic_year_id", intVal(session, "academicYearId"));
            profile.put("band_id", intVal(session, "performanceBand"));
            profile.put("division_id", intVal(session, "divisionId"));

            CourseRegModule.seedSession(getReactApplicationContext(), token, profile.toString());
            // Slot-counter Lambda stage — mirror the host app's environment (test | prod | vapt).
            CourseRegModule.setEnvironment(getReactApplicationContext(), str(session, "lambdaEnv"));
            promise.resolve(null);
        } catch (Exception e) {
            promise.reject("E_SET_SESSION", e);
        }
    }

    /** Clears the stored session on logout. Mirrors iOS clearSession(). */
    @ReactMethod
    public void clearSession(Promise promise) {
        try {
            CourseRegModule.clearSession(getReactApplicationContext());
            promise.resolve(null);
        } catch (Exception e) {
            promise.reject("E_CLEAR_SESSION", e);
        }
    }

    /**
     * Launches the ported flow. Call {@link #setSession} first. Mirrors iOS open(params:).
     *
     * `params` keys (from CourseRegistrationOpenParams): startTime, endTime, restrictedGroupIds
     * (enrollmentStatus / individuallyReopened are read from Firestore by the flow, so they are
     * accepted for parity but not forwarded). root_id is built from the seeded ids.
     */
    @ReactMethod
    public void open(ReadableMap params, Promise promise) {
        try {
            JSONObject reg = new JSONObject();
            reg.put("start_time", str(params, "startTime"));
            reg.put("end_time", str(params, "endTime"));
            reg.put("restricted_group_ids", str(params, "restrictedGroupIds"));

            Activity current = getCurrentActivity();
            Context ctx = current != null ? current : getReactApplicationContext();
            CourseRegModule.open(ctx, reg.toString());
            promise.resolve(null);
        } catch (Exception e) {
            promise.reject("E_OPEN", e);
        }
    }
}
