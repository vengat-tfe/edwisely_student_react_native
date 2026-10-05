package com.edwisely.feedback.Contracts;

import com.edwisely.core.utils.AppLog;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import com.edwisely.feedback.BaseFragmentPresenter;

public interface SemesterFeedbackContract {

    interface BaseResponseValidator {
        boolean isValidResponse(String response);
    }

    /*This View is common for all ChallengeModule classes*/
    interface View extends BaseResponseValidator {
        @Override
        default boolean isValidResponse(String response) {
            AppLog.INSTANCE.d("HTTP_Response", response);
            boolean isValid = false;
            try {
                JSONObject jsonObject = new JSONObject(response);
                Object dataObject = jsonObject.opt("data");
                if (jsonObject.optInt("status") == 200) {
                    isValid = true;
                } /*else if (jsonObject.optInt("status") >=400 && jsonObject.optInt("status")<500)
                    showSessionExpired(jsonObject.optString("message"));*/ else if ((dataObject instanceof JSONObject && ((JSONObject) dataObject).keys().hasNext()) ||
                        (dataObject instanceof JSONArray && ((JSONArray) dataObject).length() > 0)) {
                    isValid = true;
                } else
                    showResultsError(jsonObject.optString("message"));
            } catch (JSONException e) {
                e.printStackTrace();
                showResultsError(e.getMessage());
            }
            return isValid;
        }

        void showSessionExpired(String msg);

        void showResultsError(String msg);
    }

    interface SemesterFeedbackPresenter extends BaseFragmentPresenter<SemesterFeedbackView> {

        void getFeedbackQuestions(String feedbackId, int position);

        void submitFeedback(String feedbackId, String quesAnswers);
    }

    /*This is for Admin Side Challenge Create Screen*/
    interface SemesterFeedbackView extends View {
        void parseFeedbackQuestions(String response, int position);

        void parseSubmitFeedbackResponse(String response);
    }
}
