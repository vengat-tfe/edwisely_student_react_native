package com.edwisely.coursereg.utils;

import android.content.Context;
import android.content.SharedPreferences;

/**
 * Slim replacement of the host app's Common_SharedPreferences, exposing only the
 * keys the Course Registration flow reads, plus writers so the standalone
 * Launcher screen can seed the session (token / ids) for live Firestore testing.
 */
public class Common_SharedPreferences {

    private static final String PREF_NAME = "edwisely_coursereg";
    private static SharedPreferences prefs;

    public static void init(Context context) {
        if (prefs == null && context != null) {
            prefs = context.getApplicationContext()
                    .getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
        }
    }

    private static SharedPreferences p() {
        return prefs;
    }

    // ---- Token ----
    public static String getToken() {
        return p().getString("token", "");
    }

    public static void writeToken(String value) {
        p().edit().putString("token", value).apply();
    }

    // ---- User ----
    public static String readUserId() {
        return p().getString("user_id", "");
    }

    public static void writeUserId(String value) {
        p().edit().putString("user_id", value).apply();
    }

    public static String readUserName() {
        return p().getString("user_name", "");
    }

    public static void writeUserName(String value) {
        p().edit().putString("user_name", value).apply();
    }

    public static String readUserRollNo() {
        return p().getString("user_roll_no", "");
    }

    public static void writeUserRollNo(String value) {
        p().edit().putString("user_roll_no", value).apply();
    }

    public static String readDepartmentName() {
        return p().getString("department_name", "");
    }

    public static void writeDepartmentName(String value) {
        p().edit().putString("department_name", value).apply();
    }

    // ---- College / semester ----
    public static String readCollegeId() {
        return p().getString("college_id", "");
    }

    public static void writeCollegeId(String value) {
        p().edit().putString("college_id", value).apply();
    }

    public static String readSemesterId() {
        return p().getString("semester_id", "");
    }

    public static void writeSemesterId(String value) {
        p().edit().putString("semester_id", value).apply();
    }

    // ---- Academic / band / division (ints) ----
    public static void writeAcademicId(int academicId) {
        p().edit().putInt("academic_id", academicId).apply();
    }

    public static int readAcademicId() {
        return p().getInt("academic_id", 0);
    }

    public static void writeStudentBandId(int bandId) {
        p().edit().putInt("band_id", bandId).apply();
    }

    public static int readStudentBandId() {
        return p().getInt("band_id", 0);
    }

    public static void writeDivisionId(int divisionId) {
        p().edit().putInt("division_id", divisionId).apply();
    }

    public static int readDivisionId() {
        return p().getInt("division_id", 0);
    }

    // ---- Lambda environment (AWS API-Gateway stage: test | prod | vapt) ----
    // Set from the RN host's app environment via CourseRegModule.setEnvironment(); the slot-counter
    // Lambda URLs (ApiEndPoints) are built against it so the flow hits the SAME stage as the app.
    // Defaults to "prod" (the legacy hardcoded value) when unset.
    public static void writeLambdaEnv(String value) {
        p().edit().putString("lambda_env", (value == null || value.isEmpty()) ? "prod" : value).apply();
    }

    public static String readLambdaEnv() {
        // Null-safe: ApiEndPoints could read before init on a cold path — fall back to prod.
        return prefs == null ? "prod" : prefs.getString("lambda_env", "prod");
    }
}
