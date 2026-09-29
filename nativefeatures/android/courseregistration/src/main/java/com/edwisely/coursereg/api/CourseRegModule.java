package com.edwisely.coursereg.api;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;

import org.json.JSONObject;

import com.edwisely.coursereg.Activities.course_registration.CourseRegistrationActivity;
import com.edwisely.coursereg.utils.Common_SharedPreferences;

/**
 * Public entry point for the Course Registration module — the ONLY class a host app (the React
 * Native bridge, or the standalone test harness) needs to touch.
 *
 * Typical use from the host:
 * <pre>
 *   CourseRegModule.seedSession(context, jwt, profileJson);   // student identity + ids
 *   CourseRegModule.open(context, registrationJson);          // which registration window
 * </pre>
 *
 * profileJson (all strings unless noted) — the logged-in student's session:
 * <pre>
 *   {
 *     "user_id": "123", "user_name": "John Doe", "roll_number": "20CS001",
 *     "department_name": "CSE", "college_id": "64", "semester_id": "2",
 *     "academic_year_id": 5,   // int
 *     "band_id": 1,            // int
 *     "division_id": 3         // int
 *   }
 * </pre>
 *
 * registrationJson — the course-registration window (from the dashboard API item):
 * <pre>
 *   {
 *     "root_id": "64_5_2",                    // optional: collegeId_academicId_semesterId; built from profile if absent
 *     "start_time": "2026-01-01 00:00:00",
 *     "end_time":   "2026-12-31 23:59:59",
 *     "restricted_group_ids": ""              // optional, comma-separated
 *   }
 * </pre>
 */
public final class CourseRegModule {

    private CourseRegModule() {}

    /** No-op hook kept for symmetry with other modules / future Application-context needs. */
    public static void init(Context context) {
        Common_SharedPreferences.init(context);
    }

    /** Stores the auth token and the student identity the flow reads on startup. */
    public static void seedSession(Context context, String token, String profileJson) {
        Common_SharedPreferences.init(context);
        Common_SharedPreferences.writeToken(token == null ? "" : token);

        if (profileJson == null || profileJson.isEmpty()) return;
        try {
            JSONObject p = new JSONObject(profileJson);
            Common_SharedPreferences.writeUserId(p.optString("user_id", ""));
            Common_SharedPreferences.writeUserName(p.optString("user_name", ""));
            Common_SharedPreferences.writeUserRollNo(p.optString("roll_number", ""));
            Common_SharedPreferences.writeDepartmentName(p.optString("department_name", ""));
            Common_SharedPreferences.writeCollegeId(p.optString("college_id", ""));
            Common_SharedPreferences.writeSemesterId(p.optString("semester_id", ""));
            Common_SharedPreferences.writeAcademicId(p.optInt("academic_year_id", 0));
            Common_SharedPreferences.writeStudentBandId(p.optInt("band_id", 0));
            Common_SharedPreferences.writeDivisionId(p.optInt("division_id", 0));
        } catch (Exception ignored) {
        }
    }

    /** Sets the AWS API-Gateway stage the slot-counter Lambdas run on (test | prod | vapt), so the
     *  native flow hits the SAME environment as the host RN app. Empty/null → "prod". Call alongside
     *  seedSession. */
    public static void setEnvironment(Context context, String env) {
        Common_SharedPreferences.init(context);
        Common_SharedPreferences.writeLambdaEnv(env);
    }

    /** Clears the stored session (token + all student ids) on logout, so no identity survives
     *  into the next login. Mirrors the iOS bridge's clearSession(). */
    public static void clearSession(Context context) {
        Common_SharedPreferences.init(context);
        Common_SharedPreferences.writeToken("");
        Common_SharedPreferences.writeUserId("");
        Common_SharedPreferences.writeUserName("");
        Common_SharedPreferences.writeUserRollNo("");
        Common_SharedPreferences.writeDepartmentName("");
        Common_SharedPreferences.writeCollegeId("");
        Common_SharedPreferences.writeSemesterId("");
        Common_SharedPreferences.writeAcademicId(0);
        Common_SharedPreferences.writeStudentBandId(0);
        Common_SharedPreferences.writeDivisionId(0);
    }

    /** Launches the Course Registration flow (start/timer/success card). Call seedSession first. */
    public static void open(Context context, String registrationJson) {
        Common_SharedPreferences.init(context);

        String rootId = "";
        String startTime = "";
        String endTime = "";
        String restrictedGroupIds = "";

        if (registrationJson != null && !registrationJson.isEmpty()) {
            try {
                JSONObject r = new JSONObject(registrationJson);
                rootId = r.optString("root_id", "");
                startTime = r.optString("start_time", "");
                endTime = r.optString("end_time", "");
                restrictedGroupIds = r.optString("restricted_group_ids", "");
            } catch (Exception ignored) {
            }
        }

        // Fall back to building root_id from the seeded profile: collegeId_academicId_semesterId
        if (rootId.isEmpty()) {
            String collegeId = Common_SharedPreferences.readCollegeId();
            int academicId = Common_SharedPreferences.readAcademicId();
            String semesterId = Common_SharedPreferences.readSemesterId();
            if (!collegeId.isEmpty() && academicId != 0 && !semesterId.isEmpty()) {
                rootId = collegeId + "_" + academicId + "_" + semesterId;
            }
        }

        // Open the group-selection screen DIRECTLY (the iOS bridge presents its equivalent
        // CourseRegGroupVC the same way). The intro CourseRegDashboardActivity is skipped: its
        // "Course Registration / Closes in / Enroll now" layout is already shown by the RN dashboard
        // card, so launching it here would be a redundant second copy of that screen.
        Intent intent = new Intent(context, CourseRegistrationActivity.class);
        intent.putExtra("root_id", rootId);
        intent.putExtra("start_end_date", startTime + "_" + endTime);
        intent.putExtra("restricted_group_ids", restrictedGroupIds);
        if (!(context instanceof Activity)) {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        }
        context.startActivity(intent);
    }
}
