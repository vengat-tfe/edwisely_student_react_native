package com.edwisely.core.config;

/**
 * Runtime configuration for the feedback flows.
 *
 * The legacy Python base URL is environment-specific (staging vs production), so it is NOT a
 * compile-time constant: the React Native bridge pushes it in via {@code setSession(legacyApiBaseUrl)}
 * (see FeedbackReactModule / FeedbackModule.configure). It defaults to production so the standalone
 * test harness still works without a bridge. Stored WITHOUT a trailing slash — read it through
 * {@link #baseUrlWithSlash()} (Retrofit requires a trailing slash) or {@link #baseUrlNoSlash()}
 * (for manual URL concatenation, e.g. ApiEndPoints).
 */
public class ConfigValues {

    public static final String APP_ENVIRONMENT = "prod";

    private static String legacyBaseUrl = "https://dbchangesstudent.edwisely.com";
    private static boolean pointsModuleEnabled = false;
    private static String primaryColorHex = "";

    private ConfigValues() {}

    /** Set from the RN bridge's setSession(). Normalizes to no trailing slash; ignores empty. */
    public static void setLegacyBaseUrl(String url) {
        if (url == null) return;
        String v = url.trim();
        while (v.endsWith("/")) v = v.substring(0, v.length() - 1);
        if (!v.isEmpty()) legacyBaseUrl = v;
    }

    /** The legacy base with no trailing slash, e.g. {@code https://host.edwisely.com}. */
    public static String baseUrlNoSlash() { return legacyBaseUrl; }

    /** The legacy base with exactly one trailing slash — for Retrofit {@code .baseUrl(...)}. */
    public static String baseUrlWithSlash() { return legacyBaseUrl + "/"; }

    public static void setPointsModuleEnabled(boolean enabled) { pointsModuleEnabled = enabled; }
    public static boolean isPointsModuleEnabled() { return pointsModuleEnabled; }

    public static void setPrimaryColorHex(String hex) { if (hex != null) primaryColorHex = hex.trim(); }
    public static String getPrimaryColorHex() { return primaryColorHex; }
}
