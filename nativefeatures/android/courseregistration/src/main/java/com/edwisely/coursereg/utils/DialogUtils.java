package com.edwisely.coursereg.utils;

import android.content.Context;
import android.widget.Toast;

import androidx.appcompat.app.AlertDialog;

/**
 * Slim replacement of the host app's DialogUtils, with only the two entry points
 * the Course Registration flow uses.
 */
public class DialogUtils {

    public static void showToast(Context context, String msg) {
        Toast.makeText(context, msg, Toast.LENGTH_SHORT).show();
    }

    public static void showNotifyDialog(Context context, String message, Runnable onOk) {
        try {
            new AlertDialog.Builder(context)
                    .setMessage(message == null ? "" : message)
                    .setCancelable(false)
                    .setPositiveButton("OK", (dialog, which) -> {
                        dialog.dismiss();
                        if (onOk != null) onOk.run();
                    })
                    .show();
        } catch (Exception e) {
            e.printStackTrace();
        }
    }
}
