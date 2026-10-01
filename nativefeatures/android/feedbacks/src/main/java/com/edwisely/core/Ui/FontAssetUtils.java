package com.edwisely.core.Ui;

/**
 * Font files for the TextView subclasses below (TextViewRegular / TextViewBold / …).
 *
 * All weights point at INTER — the same family the React Native app uses (assets/fonts/Inter_*.ttf,
 * registered in @core/theme FONT_MAP) — so the native feedback screens read as part of the app.
 * The legacy Source Sans Pro / Roboto / Poppins faces are gone; the constant names are kept because
 * the vendored UI classes reference them.
 */
public class FontAssetUtils {

    public static String FONT_REGULAR = "fonts/Inter_400Regular.ttf";
    public static String FONT_MEDIUM = "fonts/Inter_500Medium.ttf";
    public static String FONT_SEMI_BOLD = "fonts/Inter_600SemiBold.ttf";
    public static String FONT_BOLD = "fonts/Inter_700Bold.ttf";
    public static String FONT_LIGHT = "fonts/Inter_400Regular.ttf";
    public static String FONT_SPLASH = "fonts/Inter_400Regular.ttf";
    // Inter ships no italic in this app — regular is a better fallback than a foreign face.
    public static String FONT_BOLD_ITALIC = "fonts/Inter_400Regular.ttf";
    public static String FONT_RAIL_BOLD = "fonts/Inter_700Bold.ttf";

    public static String POPPINS_FONT_BOLD = "fonts/Inter_700Bold.ttf";
    public static String POPPINS_FONT_MEDIUM = "fonts/Inter_500Medium.ttf";
    public static String POPPINS_FONT_REGULAR = "fonts/Inter_400Regular.ttf";
    public static String POPPINS_SEMI_BOLD = "fonts/Inter_600SemiBold.ttf";
}
