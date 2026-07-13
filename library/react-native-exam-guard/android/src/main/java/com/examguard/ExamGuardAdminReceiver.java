package com.examguard;

import android.app.admin.DeviceAdminReceiver;
import android.content.Context;
import android.content.Intent;

public class ExamGuardAdminReceiver extends DeviceAdminReceiver {

    @Override
    public void onEnabled(Context context, Intent intent) {
        // Device admin enabled
    }

    @Override
    public void onDisabled(Context context, Intent intent) {
        // Device admin disabled
    }
}