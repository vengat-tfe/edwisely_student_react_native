package com.edwisely.feedback.api;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;

import org.json.JSONObject;

import com.edwisely.core.config.ConfigValues;
import com.edwisely.core.utils.Common_SharedPreferences;
import com.edwisely.feedback.Activities.QuestionsActivity;
import com.edwisely.feedback.Activities.SemesterFeedbackListActivity;
import com.edwisely.feedback.Activities.UnitFeedbackListActivity;

/**
 * Public entry point for the Feedback module — the ONLY class a host app (the React Native bridge,
 * or the standalone test harness) needs to touch. One entry, three flows, routed by featureId.
 *
 * <pre>
 *   FeedbackModule.seedSession(context, jwt, profileJson);   // token (profile optional)
 *   FeedbackModule.open(context, featureId, payloadJson);    // featureId picks the flow
 * </pre>
 *
 * featureId + payloadJson (from the faculty-created card on the RN activity wall):
 * <ul>
 *   <li><b>"feedback"</b> (questions feedback) → {@code {"question_id":"123","owner_id":"45"}}
 *       (QuestionsActivity fetches the questions itself from the API using question_id)</li>
 *   <li><b>"semester_feedback"</b> → {@code {"full_json":{...},"feedbacks":[...]}}</li>
 *   <li><b>"unit_feedback"</b> → {@code {"unit_id":"9","unit_name":"Unit 1","subject_name":"Maths"}}</li>
 * </ul>
 */
public final class FeedbackModule {

    public static final String FEATURE_FEEDBACK = "feedback";
    public static final String FEATURE_SEMESTER_FEEDBACK = "semester_feedback";
    public static final String FEATURE_UNIT_FEEDBACK = "unit_feedback";

    private FeedbackModule() {}

    public static void init(Context context) {
        Common_SharedPreferences.init(context);
    }

    /** Stores the auth token the feedback flows read on startup. */
    public static void seedSession(Context context, String token, String profileJson) {
        Common_SharedPreferences.init(context);
        Common_SharedPreferences.writeToken(token == null ? "" : token);
    }

    /**
     * Full session hand-off from the RN bridge (mirrors the iOS FBSession.configure): stores the
     * legacy token, points the flows at the environment-correct legacy base URL, and carries the
     * points-module flag + brand colour. Call before {@link #open}.
     */
    public static void configure(Context context, String token, String baseUrl,
                                 boolean pointsModuleEnabled, String primaryColor) {
        Common_SharedPreferences.init(context);
        Common_SharedPreferences.writeToken(token == null ? "" : token);
        ConfigValues.setLegacyBaseUrl(baseUrl);
        ConfigValues.setPointsModuleEnabled(pointsModuleEnabled);
        ConfigValues.setPrimaryColorHex(primaryColor);
    }

    /** Clears the stored token on logout so it never leaks into the next session. */
    public static void clearSession(Context context) {
        Common_SharedPreferences.init(context);
        Common_SharedPreferences.writeToken("");
    }

    /** Launches the relevant feedback flow for the given featureId. Call seedSession first. */
    public static void open(Context context, String featureId, String payloadJson) {
        Common_SharedPreferences.init(context);

        JSONObject p;
        try {
            p = (payloadJson != null && !payloadJson.isEmpty()) ? new JSONObject(payloadJson) : new JSONObject();
        } catch (Exception e) {
            p = new JSONObject();
        }

        String fid = featureId == null ? "" : featureId.trim().toLowerCase();
        Intent intent;

        if (FEATURE_FEEDBACK.equals(fid)) {
            intent = new Intent(context, QuestionsActivity.class);
            intent.putExtra("name", "Feedback");
            intent.putExtra("question_id", p.optString("question_id", ""));
            intent.putExtra("owner_id", p.optString("owner_id", ""));
        } else if (FEATURE_SEMESTER_FEEDBACK.equals(fid)) {
            intent = new Intent(context, SemesterFeedbackListActivity.class);
            intent.putExtra("full_json", asJsonString(p.opt("full_json")));
            intent.putExtra("feedbacks", asJsonString(p.opt("feedbacks")));
        } else if (FEATURE_UNIT_FEEDBACK.equals(fid)) {
            intent = new Intent(context, UnitFeedbackListActivity.class);
            intent.putExtra("unit_id", p.optString("unit_id", ""));
            intent.putExtra("unit_name", p.optString("unit_name", ""));
            intent.putExtra("subject_name", p.optString("subject_name", ""));
        } else {
            return; // unknown featureId
        }

        if (!(context instanceof Activity)) {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        }
        context.startActivity(intent);
    }

    /** full_json / feedbacks may arrive as a nested object/array OR an already-serialized string. */
    private static String asJsonString(Object value) {
        if (value == null) return "";
        return value.toString();
    }
}
