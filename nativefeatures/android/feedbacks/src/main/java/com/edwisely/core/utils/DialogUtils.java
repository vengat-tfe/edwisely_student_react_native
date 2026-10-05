package com.edwisely.core.utils;

import android.content.Context;
import android.widget.Toast;

import androidx.appcompat.app.AlertDialog;

import java.text.ParseException;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Slim replacement of the host app's DialogUtils, with the entry points the
 * Course Registration + Feedback flows use.
 */
public class DialogUtils {

    public static long getMSfromDate(String date, String format) {
        try {
            SimpleDateFormat sdf = new SimpleDateFormat(format, Locale.US);
            Date d = sdf.parse(date);
            return d != null ? d.getTime() : 0;
        } catch (ParseException e) {
            e.printStackTrace();
            return 0;
        }
    }

    public static String getDateStringFromMS(long inputMS, String format) {
        try {
            SimpleDateFormat sdf = new SimpleDateFormat(format, Locale.US);
            return sdf.format(new Date(inputMS));
        } catch (Exception e) {
            e.printStackTrace();
            return "";
        }
    }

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
