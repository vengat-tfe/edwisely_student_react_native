package com.edwisely.feedback.Presenter;

import androidx.annotation.NonNull;

import org.json.JSONObject;

import com.edwisely.feedback.base.BaseActivity;
import com.edwisely.feedback.Contracts.UnitFeedbackContract;
import com.edwisely.core.network.ApiClient;
import com.edwisely.core.network.ApiInterface;
import com.edwisely.feedback.R;
import com.edwisely.core.utils.Common_SharedPreferences;
import com.edwisely.core.utils.Constants;
import com.edwisely.feedback.pojos.UnitFeedbackQuestionItem;
import okhttp3.ResponseBody;
import retrofit2.Call;
import retrofit2.Callback;

public class UnitFeedbackPresenter implements UnitFeedbackContract.UnitFeedbackPresenter {

    UnitFeedbackContract.UnitFeedbackView view;
    BaseActivity baseActivity;

    @Override
    public void init(UnitFeedbackContract.UnitFeedbackView view, BaseActivity baseActivity) {
        this.baseActivity = baseActivity;
        this.view = view;
    }

    @Override
    public void getFeedbacksList(String unitId) {
        final ApiInterface apiService = ApiClient.getClient1(baseActivity, com.edwisely.core.config.ConfigValues.baseUrlWithSlash()).create(ApiInterface.class);
        Call<ResponseBody> call = apiService.getUnitLevelFeedbacks(Common_SharedPreferences.getToken(), unitId);
        call.enqueue(new Callback<ResponseBody>() {
            @Override
            public void onResponse(@NonNull Call<ResponseBody> call, @NonNull retrofit2.Response<ResponseBody> response) {
                try {
                    if (response.body() != null) {

                        JSONObject jsonObject;
                        if (response.code() == Constants.ErrorCode500) {
                            view.showResultsError(baseActivity.getString(R.string.failure));
                            return;
                        }

                        if (response.code() == 400) {
                            if (response.errorBody() != null) {
                                jsonObject = new JSONObject(response.errorBody().string());
                            }
                            else jsonObject=new JSONObject();
                            String success = jsonObject.getString("success");
                            if (success.equals("false")) {
                                view.showSessionExpired(baseActivity.getResources().getString(R.string.signature_expired));
                            }
                            return;
                        }

                        jsonObject = new JSONObject(response.body().string());
                        String status = jsonObject.getString(baseActivity.getString(R.string.status));
                        String message = jsonObject.getString(baseActivity.getString(R.string.message));

                        if (status.equalsIgnoreCase(Constants.ErrorCode400) || status.equalsIgnoreCase(Constants.ErrorCode401)) {
                            view.showSessionExpired(jsonObject.getString(baseActivity.getString(R.string.message)));
                            return;
                        }

                        if (status.equals("200")) {
                            view.parseFeedbacksListResponse(jsonObject.toString());
                        } else if (message.equalsIgnoreCase(baseActivity.getString(R.string.signature_expired))) {
                            view.showSessionExpired(message);
                        } else {
                            view.showResultsError(message);
                        }

                    } else {
                        view.showResultsError(baseActivity.getString(R.string.something_went_wrong));
                    }
                } catch (Exception e) {
                    e.printStackTrace();
                    view.showResultsError(baseActivity.getString(R.string.something_went_wrong));

                }
            }

            @Override
            public void onFailure(@NonNull Call<ResponseBody> call, @NonNull Throwable t) {
                try {
                    view.showResultsError(t.getMessage());
                } catch (Exception e) {
                    view.showResultsError(baseActivity.getString(R.string.something_went_wrong));
                }
            }
        });
    }

    @Override
    public void submitFeedback(String feedbackId, String questionId, String ratingValue,
                               UnitFeedbackQuestionItem quesDetails, int position) {
        final ApiInterface apiService = ApiClient.getClient1(baseActivity, com.edwisely.core.config.ConfigValues.baseUrlWithSlash()).create(ApiInterface.class);
        Call<ResponseBody> call = apiService.submitUnitLevelFeedback(Common_SharedPreferences.getToken(),
                feedbackId, questionId, ratingValue);
        call.enqueue(new Callback<ResponseBody>() {
            @Override
            public void onResponse(@NonNull Call<ResponseBody> call, @NonNull retrofit2.Response<ResponseBody> response) {
                try {
                    if (response.body() != null) {

                        JSONObject jsonObject;
                        if (response.code() == Constants.ErrorCode500) {
                            view.showResultsError(baseActivity.getString(R.string.failure));
                            return;
                        }

                        if (response.code() == 400) {
                            if (response.errorBody() != null) {
                                jsonObject = new JSONObject(response.errorBody().string());
                            }
                            else jsonObject=new JSONObject();
                            String success = jsonObject.getString("success");
                            if (success.equals("false")) {
                                view.showSessionExpired(baseActivity.getResources().getString(R.string.signature_expired));
                            }
                            return;
                        }

                        jsonObject = new JSONObject(response.body().string());
                        String status = jsonObject.getString(baseActivity.getString(R.string.status));
                        String message = jsonObject.getString(baseActivity.getString(R.string.message));

                        if (status.equalsIgnoreCase(Constants.ErrorCode400) || status.equalsIgnoreCase(Constants.ErrorCode401)) {
                            view.showSessionExpired(jsonObject.getString(baseActivity.getString(R.string.message)));
                            return;
                        }

                        if (status.equals("200")) {
                            view.parseSubmitFeedbackResponse(jsonObject.toString(), quesDetails, position, ratingValue);
                        } else if (message.equalsIgnoreCase(baseActivity.getString(R.string.signature_expired))) {
                            view.showSessionExpired(message);
                        } else {
                            view.showResultsError(message);
                        }

                    } else {
                        view.showResultsError(baseActivity.getString(R.string.something_went_wrong));
                    }
                } catch (Exception e) {
                    e.printStackTrace();
                    view.showResultsError(baseActivity.getString(R.string.something_went_wrong));

                }
            }

            @Override
            public void onFailure(@NonNull Call<ResponseBody> call, @NonNull Throwable t) {
                try {
                    view.showResultsError(t.getMessage());
                } catch (Exception e) {
                    view.showResultsError(baseActivity.getString(R.string.something_went_wrong));
                }
            }
        });
    }
}
