package com.edwisely.feedback.base;

import android.content.Context;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.os.Bundle;
import android.view.View;

import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.edwisely.feedback.R;
import com.edwisely.core.utils.BrandTheme;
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
     * ⚠️ PLATFORM: Android-only — keep the status bar WHITE with DARK icons.
     *
     * The bar deliberately is NOT painted with the app's primary colour. What has to be set is the
     * icon appearance: the window would otherwise keep whatever the host RN activity left behind
     * (light icons for the app's dark purple header), and white icons on this flow's white bar are
     * invisible. Dark icons is the only thing that makes the clock/battery readable here.
     */
    protected void applyStatusBarColor() {
        // Still painted for pre-Android-15 devices; from 15 the window is edge-to-edge and this is
        // a no-op, which is fine — these screens are white under the bar anyway.
        getWindow().setStatusBarColor(Color.WHITE);
        WindowInsetsControllerCompat controller =
                WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        controller.setAppearanceLightStatusBars(true);
    }

    /**
     * Runs on every setContentView, which is where the header first exists (BaseActivity's onCreate
     * runs BEFORE the subclass inflates its binding).
     */
    @Override
    public void onContentChanged() {
        super.onContentChanged();
        // The bar appearance is set per-activity: a native Activity started on top of the RN one
        // inherits its window flags.
        applyStatusBarColor();
        try {
            // Every action button across the three flows: Next/Submit (unit + subject) and Done
            // (general). The per-row Start / Give Feedback buttons are tinted in their adapters.
            BrandTheme.tintButton(findViewById(R.id.tv_submit));
            BrandTheme.tintButton(findViewById(R.id.done));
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
