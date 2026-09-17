package com.edwisely.coursereg.Network;

import okhttp3.RequestBody;
import okhttp3.ResponseBody;
import retrofit2.Call;
import retrofit2.http.Body;
import retrofit2.http.GET;
import retrofit2.http.Header;
import retrofit2.http.POST;
import retrofit2.http.Query;
import retrofit2.http.Url;

public interface ApiInterface {

    @GET
    Call<ResponseBody> getAndUpdateCourseRegSlotsCount(@Url String url,
                                                       @Header("Authorization") String token,
                                                       @Query("redis_key") String ids);

    @POST
    Call<ResponseBody> updateCourseRegIndividuallyReopenedStatus(@Url String url,
                                                                 @Header("Authorization") String token,
                                                                 @Body RequestBody body);
}
