package com.edwisely.coursereg.Network;

import com.edwisely.coursereg.utils.Common_SharedPreferences;

/**
 * Slot-counter Lambda endpoints (AWS API Gateway). The stage segment is the host RN app's
 * environment (test | prod | vapt), read at call time from prefs — NOT a compile-time constant —
 * so the native flow always hits the SAME environment as the app. Set via
 * CourseRegModule.setEnvironment() (bridged from the RN session). Defaults to "prod" when unset.
 *
 * These are absolute URLs passed to Retrofit as `@Url`, so Retrofit ignores its base URL for them.
 */
public class ApiEndPoints {

    private ApiEndPoints() {}

    private static final String HOST = "https://74y5swqp16.execute-api.ap-south-1.amazonaws.com/";

    /** The AWS API-Gateway stage for this session, from the host app's environment. */
    private static String stage() {
        return Common_SharedPreferences.readLambdaEnv();
    }

    public static String courseRegGetCounts() {
        return HOST + stage() + "/getCourseRegistrationCacheData";
    }

    public static String courseRegUpdateCounts() {
        return HOST + stage() + "/updateCourseRegistrationCacheData";
    }

    public static String courseRegUpdateIndividuallyReopenedStatus() {
        return HOST + stage() + "/update_student_active_status";
    }
}
