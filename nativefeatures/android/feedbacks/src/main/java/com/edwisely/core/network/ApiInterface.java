package com.edwisely.core.network;

import org.json.JSONObject;

import okhttp3.MultipartBody;
import okhttp3.RequestBody;
import okhttp3.ResponseBody;
import retrofit2.Call;
import retrofit2.http.Body;
import retrofit2.http.Field;
import retrofit2.http.FormUrlEncoded;
import retrofit2.http.GET;
import retrofit2.http.Header;
import retrofit2.http.Multipart;
import retrofit2.http.POST;
import retrofit2.http.Part;
import retrofit2.http.Query;
import retrofit2.http.Url;

public interface ApiInterface {

    // ---- Course Registration ----
    @GET
    Call<ResponseBody> getAndUpdateCourseRegSlotsCount(@Url String url,
                                                       @Header("Authorization") String token,
                                                       @Query("redis_key") String ids);

    @POST
    Call<ResponseBody> updateCourseRegIndividuallyReopenedStatus(@Url String url,
                                                                 @Header("Authorization") String token,
                                                                 @Body RequestBody body);

    // ---- FEEDBACK (questions) ----
    @Multipart
    @POST("/feedback/v2/getFeedback")
    Call<ResponseBody> getFeedback(@Header("Authorization") String token,
                                   @Part MultipartBody.Part params1);

    @FormUrlEncoded
    @POST("/college/v2/submitSurvey")
    Call<ResponseBody> submitSurvey(@Header("Authorization") String token,
                                    @Field("survey_id") String survey_id,
                                    @Field("question_answers") JSONObject question_answers);

    // ---- UNIT_FEEDBACK ----
    @GET("/faculty_feedback/getFacultyFeedbacks")
    Call<ResponseBody> getUnitLevelFeedbacks(@Header("Authorization") String token,
                                             @Query("unit_id") String unitId);

    @GET("/faculty_feedback/submitFacultyPerformanceFeedback")
    Call<ResponseBody> submitUnitLevelFeedback(@Header("Authorization") String token,
                                               @Query("feedback_id") String feedbackId,
                                               @Query("question_id") String questionId,
                                               @Query("answer") String value);
}
