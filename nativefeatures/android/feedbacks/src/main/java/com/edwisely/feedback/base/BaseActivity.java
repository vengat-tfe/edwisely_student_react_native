package com.edwisely.feedback.base;

import android.content.Context;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.os.Bundle;

import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.graphics.ColorUtils;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.edwisely.core.config.ConfigValues;
import com.edwisely.core.utils.Common_Functions;
import com.edwisely.core.utils.Common_SharedPreferences;
import com.edwisely.core.utils.MyProgressDialog;

/**
 * Slim replacement of the host app's Java BaseActivity — only the surface the feedback flows use:
 * the {@code com} helper, a {@code baseActivity} self-reference, a progress dialog, and a network check.
 * It intentionally does NOT set a content view (each feedback activity inflates its own ViewBinding).
 */
public abstract class BaseActivity extends AppCompatActivity {

    public Common_Functions com;
    public BaseActivity baseActivity;
    public MyProgressDialog progressDialog;
    public Context context = this;
    public Bundle bundle;

    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        baseActivity = this;
        context = this;
        com = new Common_Functions(this);
        progressDialog = new MyProgressDialog(this);
        Common_SharedPreferences.init(this);
        bundle = getIntent() != null ? getIntent().getExtras() : null;
        applyStatusBarColor();
    }

    /**
     * Tint the status bar with the app's primary colour (pushed in via setSession → the RN bridge)
     * so the native feedback pages match the host app instead of showing the theme's white bar.
     * Applied here in the shared base so every feedback Activity gets it. No-op when no colour was
     * supplied (e.g. the standalone test harness) or the value can't be parsed.
     */
    protected void applyStatusBarColor() {
        String hex = ConfigValues.getPrimaryColorHex();
        if (hex == null || hex.isEmpty()) return;
        try {
            int color = Color.parseColor(hex);
            getWindow().setStatusBarColor(color);
            // Keep the clock/battery icons legible: dark icons on a light bar, light on a dark bar.
            boolean lightBar = ColorUtils.calculateLuminance(color) > 0.5;
            WindowInsetsControllerCompat controller =
                    WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
            controller.setAppearanceLightStatusBars(lightBar);
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    /** Overridable hooks the flow activities implement (empty by default). */
    public void initView() {
    }

    public void onRootTokenExpired() {
    }

    /** Slimmed: host app navigated to login; here just surface the message. */
    public void tokenExpired() {
        if (com != null) com.showAlertDialogOK("Session expired. Please log in again.");
    }

    public String getUserToken() {
        return Common_SharedPreferences.getToken();
    }

    public void showProgressDialog() {
        try {
            if (progressDialog != null && !progressDialog.isShowing()) progressDialog.show();
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    public void dismissProgressDialog() {
        try {
            if (progressDialog != null && progressDialog.isShowing()) progressDialog.dismiss();
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    public boolean isNetworkAvailable() {
        try {
            ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            NetworkInfo ni = cm != null ? cm.getActiveNetworkInfo() : null;
            return ni != null && ni.isConnected();
        } catch (Exception e) {
            return true;
        }
    }
}
