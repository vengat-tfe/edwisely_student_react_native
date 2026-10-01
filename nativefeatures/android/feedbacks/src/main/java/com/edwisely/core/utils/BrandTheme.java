package com.edwisely.core.utils;

import android.content.res.ColorStateList;
import android.graphics.Color;
import android.view.View;

import androidx.core.graphics.ColorUtils;
import androidx.core.view.ViewCompat;

import com.edwisely.core.config.ConfigValues;

/**
 * One place for "paint this the way the React Native app paints it".
 *
 * The host app pushes its primary colour over the bridge (setSession → {@link ConfigValues}), so
 * these native screens stay brand-correct without hard-coding a brand here — the library ships for
 * every white-label brand.
 */
public final class BrandTheme {

    private BrandTheme() {
    }

    /** The host app's primary colour, or null when unset (standalone harness) or unparseable. */
    public static Integer primaryColor() {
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
     * Repaint an action button (Start / Give Feedback / Next / Submit) in the app's primary colour,
     * keeping a darker pressed state so the press still reads. Tinting the existing selector keeps
     * each button's own corner radius and padding. No-op when no colour was pushed.
     */
    public static void tintButton(View button) {
        if (button == null) return;
        Integer color = primaryColor();
        if (color == null) return;
        int pressed = ColorUtils.blendARGB(color, Color.BLACK, 0.15f);
        ViewCompat.setBackgroundTintList(button, new ColorStateList(
                new int[][]{new int[]{android.R.attr.state_pressed}, new int[0]},
                new int[]{pressed, color}));
    }
}
