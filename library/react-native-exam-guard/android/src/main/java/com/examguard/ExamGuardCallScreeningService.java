// ExamGuardCallScreeningService.java
// Auto-rejects incoming cellular calls while an exam is in progress.
//
// Only bound by the OS once the user grants this app the standalone
// "Caller ID & spam app" role (RoleManager.ROLE_CALL_SCREENING_APP, API 29+)
// via ExamGuardModule.requestCallScreeningRole() — no manual wiring needed
// beyond declaring this service in the manifest (see AndroidManifest.additions.xml).
//
// This runs independently of the React Native bridge/JS thread (the OS can
// invoke it even if the app's Activity isn't in the foreground), so exam
// state is passed in via SharedPreferences rather than any in-memory guard
// state, and rejected calls are recorded the same way for ExamGuardModule to
// pick up on its next poll and surface as a JS violation.

package com.examguard;

import android.content.Context;
import android.content.SharedPreferences;
import android.telecom.Call;
import android.telecom.CallScreeningService;

public class ExamGuardCallScreeningService extends CallScreeningService {

    static final String PREFS_NAME = "examguard_call_screening";
    static final String KEY_EXAM_ACTIVE = "exam_active";
    static final String KEY_REJECTED_COUNT = "rejected_count";

    @Override
    public void onScreenCall(Call.Details callDetails) {
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        boolean examActive = prefs.getBoolean(KEY_EXAM_ACTIVE, false);

        CallResponse.Builder response = new CallResponse.Builder();
        if (examActive) {
            response.setDisallowCall(true)
                    .setRejectCall(true)
                    .setSkipNotification(true);
            int rejectedCount = prefs.getInt(KEY_REJECTED_COUNT, 0);
            prefs.edit().putInt(KEY_REJECTED_COUNT, rejectedCount + 1).apply();
        } else {
            response.setDisallowCall(false).setRejectCall(false);
        }
        respondToCall(callDetails, response.build());
    }
}
