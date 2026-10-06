package com.edwisely.feedback.Presenter;

import com.edwisely.core.network.ApiEndPoints;

import com.android.volley.AuthFailureError;
import com.android.volley.Request;
import com.android.volley.Response;
import com.android.volley.VolleyError;
import com.android.volley.toolbox.StringRequest;
import com.google.gson.Gson;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.HashMap;
import java.util.Map;

import com.edwisely.feedback.base.BaseActivity;
import com.edwisely.feedback.VolleySingleton;
import com.edwisely.feedback.Contracts.SemesterFeedbackContract;
import com.edwisely.feedback.R;

public class SemesterFeedbackPresenterImpl implements SemesterFeedbackContract.SemesterFeedbackPresenter {

    SemesterFeedbackContract.SemesterFeedbackView view;
    BaseActivity baseActivity;

    @Override
    public void init(SemesterFeedbackContract.SemesterFeedbackView view, BaseActivity baseActivity) {
        this.baseActivity = baseActivity;
        this.view = view;
    }

    @Override
    public void getFeedbackQuestions(String feedbackId, int position) {
        try {

            HashMap<String, String> params = new HashMap<>();
            params.put("feedback_id", feedbackId);

            String url = ApiEndPoints.URL_SEM_FEEDBACK_GET_QUESTIONS()+"?feedback_id="+feedbackId;

            StringRequest postRequest = new StringRequest(Request.Method.GET, url,
                    new Response.Listener<String>() {
                        @Override
                        public void onResponse(String response) {
                            if (view.isValidResponse(response)) {
                                view.parseFeedbackQuestions(response, position);
                            }
                        }
                    },
                    new Response.ErrorListener() {
                        @Override
                        public void onErrorResponse(VolleyError error) {
                            view.showResultsError(error.getMessage());
                        }
                    }
            ) {
                @Override
                protected Map<String, String> getParams() {
                    return params;
                }

                @Override
                public Map<String, String> getHeaders() throws AuthFailureError {
                    HashMap<String, String> headers = new HashMap<>();
                    // getUserToken() already returns "Bearer <jwt>" (Common_SharedPreferences
                    // normalizes it), so use it as-is — prepending "Bearer " again produced
                    // "Bearer Bearer <jwt>" and the server rejected it with "Invalid token".
                    headers.put("Authorization", baseActivity.getUserToken());
                    return headers;
                }
            };
            VolleySingleton.getInstance(baseActivity).addToRequestQueue(postRequest);
        } catch (Exception e) {
            e.printStackTrace();
            view.showResultsError(baseActivity.getString(R.string.something_went_wrong));
        }
    }

    @Override
    public void submitFeedback(String feedbackId, String quesAnswers) {
        try {

            HashMap<String, String> params = new HashMap<>();
            params.put("feedback_id", feedbackId);
            params.put("question_answers", quesAnswers);

            StringRequest postRequest = new StringRequest(Request.Method.POST, ApiEndPoints.URL_SEM_FEEDBACK_SUBMIT(),
                    new Response.Listener<String>() {
                        @Override
                        public void onResponse(String response) {
                            if (view.isValidResponse(response)) {
                                view.parseSubmitFeedbackResponse(response);
                            }
                        }
                    },
                    new Response.ErrorListener() {
                        @Override
                        public void onErrorResponse(VolleyError error) {
                            view.showResultsError(error.getMessage());
                        }
                    }
            ) {
                @Override
                protected Map<String, String> getParams() {
                    return params;
                }

                @Override
                public Map<String, String> getHeaders() throws AuthFailureError {
                    HashMap<String, String> headers = new HashMap<>();
                    // getUserToken() already returns "Bearer <jwt>" (Common_SharedPreferences
                    // normalizes it), so use it as-is — prepending "Bearer " again produced
                    // "Bearer Bearer <jwt>" and the server rejected it with "Invalid token".
                    headers.put("Authorization", baseActivity.getUserToken());
                    return headers;
                }
            };
            VolleySingleton.getInstance(baseActivity).addToRequestQueue(postRequest);
        } catch (Exception e) {
            e.printStackTrace();
            view.showResultsError(baseActivity.getString(R.string.something_went_wrong));
        }
    }
}
