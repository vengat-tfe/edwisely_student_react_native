package configs;

/**
 * Legacy config constants. NOTE (RN port): these are NO LONGER the source of truth.
 *
 *  • The AWS API-Gateway STAGE for the slot-counter Lambdas is now runtime-driven from the host
 *    app's environment — see {@link com.edwisely.coursereg.Network.ApiEndPoints} +
 *    {@code Common_SharedPreferences.readLambdaEnv()} (set via CourseRegModule.setEnvironment()).
 *    APP_ENVIRONMENT below is kept only for reference and is intentionally unused.
 *
 *  • BASE_URL_PY / the {@code api_base_url_python} string resource is passed to Retrofit as its base
 *    URL but is IGNORED at runtime — every course-registration call uses an absolute {@code @Url}
 *    (the Lambda host), so the base URL never affects a request.
 */
public class ConfigValues {
    /** @deprecated Retrofit base URL is ignored (all calls use absolute @Url). Not env-switched. */
    @Deprecated
    public static final String BASE_URL_PY = "https://dbchangesstudent.edwisely.com";

    /** @deprecated Superseded by Common_SharedPreferences.readLambdaEnv() (host app environment). */
    @Deprecated
    public static final String APP_ENVIRONMENT = "prod";
}
