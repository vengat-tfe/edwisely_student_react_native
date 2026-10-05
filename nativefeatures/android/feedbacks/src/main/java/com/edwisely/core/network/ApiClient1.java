package com.edwisely.core.network;

import android.content.Context;

import java.util.concurrent.TimeUnit;

import okhttp3.OkHttpClient;
import okhttp3.logging.HttpLoggingInterceptor;
import retrofit2.Retrofit;
import retrofit2.converter.gson.GsonConverterFactory;

/**
 * Secondary Retrofit client (kept separate from {@link ApiClient} because the host app used two
 * cached client instances). Functionally identical for the flows in this module.
 */
public class ApiClient1 {

    private static Retrofit retrofit = null;
    private static String lastBaseUrl = null;

    public static Retrofit getClient1(Context context, String base_url) {
        // Rebuild when the base URL changes — the legacy base is set at runtime (setSession),
        // so a cached client built for a different environment must not be reused.
        if (retrofit != null && base_url != null && base_url.equals(lastBaseUrl)) {
            return retrofit;
        }

        OkHttpClient.Builder builder = new OkHttpClient.Builder();
        builder.readTimeout(250, TimeUnit.SECONDS);
        builder.writeTimeout(250, TimeUnit.SECONDS);

        HttpLoggingInterceptor loggingInterceptor = new HttpLoggingInterceptor();
        loggingInterceptor.setLevel(HttpLoggingInterceptor.Level.BODY);
        builder.addInterceptor(loggingInterceptor);

        OkHttpClient client = builder.build();
        retrofit = new Retrofit.Builder()
                .baseUrl(base_url)
                .client(client)
                .addConverterFactory(GsonConverterFactory.create())
                .build();
        lastBaseUrl = base_url;
        return retrofit;
    }
}
