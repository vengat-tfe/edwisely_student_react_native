package com.edwisely.core.utils;

import android.content.res.ColorStateList;
import android.graphics.Color;
import android.view.View;

import androidx.core.graphics.ColorUtils;
import androidx.core.view.ViewCompat;

import com.edwisely.core.config.ConfigValues;
import com.google.android.material.slider.Slider;
import com.iarcuschin.simpleratingbar.SimpleRatingBar;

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

    /**
     * Repaint a star rating in the app's primary colour. The stars shipped salmon
     * (#F2816E) from the legacy app, which reads as red next to this app's purple.
     */
    public static void tintRatingBar(SimpleRatingBar bar) {
        if (bar == null) return;
        Integer color = primaryColor();
        if (color == null) return;
        bar.setBorderColor(color);
        bar.setFillColor(color);
        bar.setPressedBorderColor(color);
        bar.setPressedFillColor(color);
    }

    /**
     * Repaint a 0–10 answer slider in the app's primary colour — thumb, filled track and halo.
     * Its filled track shipped hot pink (#FF004E) and its thumb salmon. The unfilled track stays
     * the neutral grey it already was.
     */
    public static void tintSlider(Slider slider) {
        if (slider == null) return;
        Integer color = primaryColor();
        if (color == null) return;
        ColorStateList tint = ColorStateList.valueOf(color);
        slider.setThumbTintList(tint);
        slider.setTrackActiveTintList(tint);
        slider.setHaloTintList(ColorStateList.valueOf(ColorUtils.setAlphaComponent(color, 60)));
    }
}
