package com.edwisely.coursereg.utils;

import android.content.Context;
import android.widget.Toast;

import androidx.appcompat.app.AlertDialog;

import java.text.ParseException;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Slim replacement of the host app's Common_Functions, containing only the
 * helpers the Course Registration flow relies on.
 */
public class Common_Functions {

    private final Context context;

    public Common_Functions(Context context) {
        this.context = context;
    }

    public void Toast_Short(String toastMessage) {
        Toast.makeText(context, toastMessage, Toast.LENGTH_SHORT).show();
    }

    public void showAlertDialogOK(String message) {
        try {
            new AlertDialog.Builder(context)
                    .setMessage(message == null ? "" : message)
                    .setCancelable(false)
                    .setPositiveButton("OK", (dialog, which) -> dialog.dismiss())
                    .show();
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    public long getDifferenceInMilliSecsFromCurrentTime(String strEndDate) {
        SimpleDateFormat simpleDateFormat = new SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US);
        try {
            Date startDate = new Date(); // Current date
            Date endDate = (strEndDate == null) ? new Date() : simpleDateFormat.parse(strEndDate);
            return (endDate != null ? endDate.getTime() : 0) - startDate.getTime();
        } catch (ParseException e) {
            e.printStackTrace();
            return 0;
        }
    }
}
