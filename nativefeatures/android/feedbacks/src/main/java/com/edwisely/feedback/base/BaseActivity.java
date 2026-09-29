package com.edwisely.feedback.base;

import android.content.Context;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;

import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.graphics.ColorUtils;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.edwisely.core.config.ConfigValues;
import com.edwisely.feedback.R;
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
     *
     * Only the ICON appearance is set here — the bar itself is painted in {@link #onContentChanged()},
     * see the note there.
     */
    protected void applyStatusBarColor() {
        Integer color = primaryColor();
        if (color == null) return;
        // Kept for pre-Android-15 devices, where this still paints the bar.
        getWindow().setStatusBarColor(color);
        // Keep the clock/battery icons legible: dark icons on a light bar, light on a dark bar.
        boolean lightBar = ColorUtils.calculateLuminance(color) > 0.5;
        WindowInsetsControllerCompat controller =
                WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        controller.setAppearanceLightStatusBars(lightBar);
    }

    /** The host app's primary colour pushed in over the bridge, or null when unset/unparseable. */
    private Integer primaryColor() {
        String hex = ConfigValues.getPrimaryColorHex();
        if (hex == null || hex.isEmpty()) return null;
        try {
            return Color.parseColor(hex);
        } catch (Exception e) {
            e.printStackTrace();
            return null;
        }
    }

    /**
     * ⚠️ PLATFORM: Android-only — paints the status-bar strip and the header gradient ourselves.
     *
     * Why not just Window.setStatusBarColor(): this app targets SDK 36. From Android 15 edge-to-edge
     * is enforced and setStatusBarColor() is a no-op; the theme's
     * {@code android:windowOptOutEdgeToEdgeEnforcement} escape hatch is itself IGNORED once
     * targetSdk >= 36. So the bar stayed the window's white while
     * {@link #applyStatusBarColor()} had already switched the clock/battery to WHITE icons for a
     * dark primary — white on white, i.e. an invisible status bar.
     *
     * These screens keep {@code fitsSystemWindows="true"}, so the layout is already inset below the
     * bar; we only add an opaque strip of exactly the status-bar height on top of the content frame,
     * and start the header's gradient from the same colour so the two blend.
     *
     * Runs on every setContentView, which is where the header view first exists (BaseActivity's
     * onCreate runs BEFORE the subclass inflates its binding).
     */
    @Override
    public void onContentChanged() {
        super.onContentChanged();
        Integer color = primaryColor();
        if (color == null) return;
        try {
            paintStatusBarStrip(color);
            paintHeaderGradient(color);
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    private void paintStatusBarStrip(int color) {
        ViewGroup content = findViewById(android.R.id.content);
        if (content == null) return;
        int height = statusBarHeight();
        if (height <= 0) return;
        // Only for the screens whose layout is inset below the bar (fitsSystemWindows). A screen
        // that deliberately draws under the status bar would have its own top row covered.
        View layout = content.getChildCount() > 0 ? content.getChildAt(0) : null;
        if (layout == null || !layout.getFitsSystemWindows()) return;
        View strip = content.findViewById(R.id.feedback_status_bar_strip);
        if (strip == null) {
            strip = new View(this);
            strip.setId(R.id.feedback_status_bar_strip);
            // Added last => drawn above the activity layout, which is padded out of this area anyway.
            content.addView(strip, new FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT, height, Gravity.TOP));
        }
        strip.setBackgroundColor(color);
    }

    /**
     * Restart the header's top-to-bottom gradient from the brand colour. The static
     * {@code @drawable/bg_action_bar} is only the fallback for the standalone harness — every
     * header is the direct parent of {@code iv_header_back}.
     */
    private void paintHeaderGradient(int color) {
        View back = findViewById(R.id.iv_header_back);
        if (back == null || !(back.getParent() instanceof View)) return;
        View header = (View) back.getParent();
        header.setBackground(new GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM,
                new int[]{color, Color.WHITE, Color.WHITE}));
    }

    /** The framework's own status-bar inset height; 0 when the platform doesn't report one. */
    private int statusBarHeight() {
        int id = getResources().getIdentifier("status_bar_height", "dimen", "android");
        return id > 0 ? getResources().getDimensionPixelSize(id) : 0;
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
