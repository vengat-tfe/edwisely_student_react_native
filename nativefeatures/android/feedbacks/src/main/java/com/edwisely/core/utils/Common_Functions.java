package com.edwisely.core.utils;

import android.content.Context;
import android.widget.Toast;

import androidx.appcompat.app.AlertDialog;

import com.edwisely.core.pojos.QuesListPojo;
import com.edwisely.core.pojos.SumbitAnsPojo;
import com.edwisely.core.pojos.SumbitAnsPojo1;

import java.text.ParseException;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/**
 * Slim replacement of the host app's Common_Functions, containing only the
 * helpers the Course Registration + Feedback flows rely on.
 */
public class Common_Functions {

    private final Context context;

    // ---- Generic "questions engine" state (shared by the FEEDBACK / QuestionsActivity flow) ----
    public long sStart_timeInMillis;
    public long mTest_timeInMillis;
    public long sEnd_timeInMillis;
    public static List<QuesListPojo> quesListPojoList = new ArrayList<>();
    public static List<SumbitAnsPojo> sumbitAnsList = new ArrayList<>();
    public static List<SumbitAnsPojo1> sumbitAnsList1 = new ArrayList<>();

    public Common_Functions(Context context) {
        this.context = context;
    }

    public String getString(int resource) {
        return context.getResources().getString(resource);
    }

    public int getWidth() {
        return context.getResources().getDisplayMetrics().widthPixels;
    }

    public boolean isNetworkAvailable() {
        try {
            android.net.ConnectivityManager cm = (android.net.ConnectivityManager)
                    context.getSystemService(Context.CONNECTIVITY_SERVICE);
            android.net.NetworkInfo ni = cm != null ? cm.getActiveNetworkInfo() : null;
            return ni != null && ni.isConnected();
        } catch (Exception e) {
            return true;
        }
    }

    public androidx.appcompat.app.AlertDialog showAlertDialogOK1(String message, String source) {
        try {
            return new AlertDialog.Builder(context)
                    .setMessage(message == null ? "" : message)
                    .setCancelable(false)
                    .setPositiveButton("OK", (dialog, which) -> dialog.dismiss())
                    .show();
        } catch (Exception e) {
            e.printStackTrace();
            return null;
        }
    }

    /**
     * Slimmed: the host app navigated to its own login screen. In the module the RN host owns
     * auth, so this just surfaces the message.
     */
    public void LoginExpired(String message) {
        showAlertDialogOK(message);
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

    // ---- Feedback flow helpers ----

    public static String getString1stLetterCaps(String s) {
        if (s != null && s.length() > 0) {
            return s.substring(0, 1).toUpperCase(Locale.ROOT) + s.substring(1);
        }
        return s;
    }

    /**
     * No-op in the module: these updated the host app's LOCAL classroom-notification cache
     * (SQLite). In the RN host, the classroom feed is owned by React Native, so there is no
     * local cache here to update.
     */
    public static void UpdateSubmittedField(Context context, String id, String type) {
        // intentionally no-op (host owns the classroom feed cache)
    }

    public static void updateSemesterFeedbackSubmittedStats(Context context, String id,
                                                            int isAllFeedbackSubmitted, String fullJSON) {
        // intentionally no-op (host owns the classroom feed cache)
    }
}
