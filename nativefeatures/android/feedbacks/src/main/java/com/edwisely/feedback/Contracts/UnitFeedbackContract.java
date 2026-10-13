package com.edwisely.feedback.Contracts;

import com.edwisely.core.utils.AppLog;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import com.edwisely.feedback.BaseFragmentPresenter;
import com.edwisely.feedback.pojos.UnitFeedbackQuestionItem;

public interface UnitFeedbackContract {
    interface BaseResponseValidator {
        boolean isValidResponse(String response);
    }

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

    interface UnitFeedbackPresenter extends BaseFragmentPresenter<UnitFeedbackView> {
        void getFeedbacksList(String unitId);

        void submitFeedback(String feedbackId, String questionId, String ratingValue,
                            UnitFeedbackQuestionItem quesDetails, int position);
    }

    interface UnitFeedbackView extends View {
        void parseFeedbacksListResponse(String response);

        void parseSubmitFeedbackResponse(String response, UnitFeedbackQuestionItem quesDetails,
                                         int position, String ratingValue);
    }
}
