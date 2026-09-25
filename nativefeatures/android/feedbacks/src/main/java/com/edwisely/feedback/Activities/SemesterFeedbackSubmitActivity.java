package com.edwisely.feedback.Activities;

import static com.edwisely.feedback.Activities.SemesterFeedbackListActivity.FEEDBACK_LIST_REFRESH_CODE;
import static com.edwisely.feedback.Activities.SemesterFeedbackListActivity.KEY_FEEDBACK_ID;
import static com.edwisely.feedback.Activities.SemesterFeedbackListActivity.KEY_FEEDBACK_NAME;
import static com.edwisely.feedback.Activities.SemesterFeedbackListActivity.KEY_FEEDBACK_POS;
import static com.edwisely.feedback.Activities.SemesterFeedbackListActivity.KEY_FEEDBACK_QUESTIONS;
import static com.edwisely.feedback.Activities.SemesterFeedbackListActivity.KEY_FEEDBACK_RATING_SCALE;
import static com.edwisely.feedback.Activities.SemesterFeedbackListActivity.KEY_FEEDBACK_TITLE;
import static com.edwisely.feedback.Activities.SemesterFeedbackListActivity.KEY_FEEDBACK_TOTAL_SUBJECTS;

import android.content.Intent;
import android.os.Bundle;
import android.text.TextUtils;

import com.edwisely.core.utils.AppLog;

import android.view.View;
import android.widget.EditText;

import androidx.annotation.Nullable;
import androidx.lifecycle.ViewModelProvider;
import androidx.recyclerview.widget.LinearLayoutManager;

import com.google.gson.Gson;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.Map;

import com.edwisely.feedback.Adapters.SemesterFeedbackSubmitAdapter;
import com.edwisely.feedback.base.BaseActivity;
import com.edwisely.feedback.Contracts.SemesterFeedbackContract;
import com.edwisely.feedback.Presenter.SemesterFeedbackPresenterImpl;
import com.edwisely.feedback.R;
import com.edwisely.core.utils.DialogUtils;
import com.edwisely.feedback.databinding.SemesterFeedbackSubmitActivityBinding;
import com.edwisely.feedback.pojos.SemesterFeedbackQuesModel;

/**
 * Created by vengat_tfe
 */
public class SemesterFeedbackSubmitActivity extends BaseActivity implements
        SemesterFeedbackContract.SemesterFeedbackView,
        SemesterFeedbackSubmitAdapter.ListActionListener {

    SemesterFeedbackSubmitActivityBinding binding;

    SemesterFeedbackContract.SemesterFeedbackPresenter presenter;

    int feedbackPosition, ratingScale;
    String feedBackTitle, feedbackId, feedbackName, feedbackQuestions;

    HashMap<String, String> quesAnswers = new HashMap<>();
    public HashMap<String, EditText> editTexts = new HashMap<>();

    SemesterFeedbackSubmitAdapter adapter;
    ArrayList<SemesterFeedbackQuesModel> models = new ArrayList<>();

    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        binding = SemesterFeedbackSubmitActivityBinding.inflate(getLayoutInflater());
        setContentView(binding.getRoot());

        presenter = new SemesterFeedbackPresenterImpl();
        presenter.init(this, baseActivity);

        initializeView();
    }

    private void initializeView() {
        binding.tvEmpty.setVisibility(View.GONE);

        binding.ivHeaderBack.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                onBackPressed();
            }
        });

        binding.tvSubmit.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                if (setSubmitButtonAction())
                    submitFeedback();
                else {
                    DialogUtils.showToast(context, "Please give your answer for all questions!");
                }
            }
        });

        setSubmitButtonAction();

        feedBackTitle = bundle.getString(KEY_FEEDBACK_TITLE, "");
        feedbackPosition = bundle.getInt(KEY_FEEDBACK_POS);
        ratingScale = bundle.getInt(KEY_FEEDBACK_RATING_SCALE);
        feedbackId = bundle.getString(KEY_FEEDBACK_ID);
        feedbackName = bundle.getString(KEY_FEEDBACK_NAME, "");
        feedbackQuestions = bundle.getString(KEY_FEEDBACK_QUESTIONS, "");
        int totalSubjects = bundle.getInt(KEY_FEEDBACK_TOTAL_SUBJECTS, -1);

        if (feedbackPosition == (totalSubjects - 1)) {
            binding.tvSubmit.setText("Submit");
        } else
            binding.tvSubmit.setText("Next");

        binding.tvHeading.setText(feedBackTitle);
        binding.tvTitle.setText(feedbackName);

        adapter = new SemesterFeedbackSubmitAdapter(SemesterFeedbackSubmitActivity.this,
                models, ratingScale, this);
        binding.rvQuestions.setLayoutManager(new LinearLayoutManager(this));
        binding.rvQuestions.setAdapter(adapter);

        setQuestionsList();
    }

    public void setQuestionsList() {
        try {
            models.clear();
            JSONArray dataArray = new JSONArray(feedbackQuestions);
            for (int i = 0; i < dataArray.length(); i++) {
                JSONObject object = dataArray.optJSONObject(i);
                if (object == null)
                    continue;
                SemesterFeedbackQuesModel model = new Gson().fromJson(object.toString(),
                        SemesterFeedbackQuesModel.class);
                quesAnswers.put(model.getId() + "", "0");
                models.add(model);
            }
            if (models.size() == 0) {
                binding.tvEmpty.setVisibility(View.VISIBLE);
                binding.rvQuestions.setVisibility(View.GONE);
            } else {
                binding.tvEmpty.setVisibility(View.GONE);
                binding.rvQuestions.setVisibility(View.VISIBLE);
                adapter.setData(models);
            }

        } catch (Exception e) {
            e.printStackTrace();
            binding.tvEmpty.setVisibility(View.VISIBLE);
            binding.rvQuestions.setVisibility(View.GONE);
            DialogUtils.showNotifyDialog(SemesterFeedbackSubmitActivity.this, e.getMessage(), null);
        }
    }

    private boolean setSubmitButtonAction() {
        boolean isAllAnswered = false;
        for (String key : quesAnswers.keySet()) {
            String value = quesAnswers.get(key);
            if (value == null || value.equalsIgnoreCase("0") || value.length() == 0) {
                EditText editText = editTexts.get(key);
                if (editText != null && editText.getText().toString().trim().length() > 0) {
                    isAllAnswered = true;
                    continue;
                }
                isAllAnswered = false;
                break;
            }
            isAllAnswered = !value.equalsIgnoreCase("0");
        }
        if (isAllAnswered) {
            binding.tvSubmit.setEnabled(true);
            binding.tvSubmit.setAlpha(1);
        } else {
            binding.tvSubmit.setEnabled(false);
            binding.tvSubmit.setAlpha(.5f);
        }
        return isAllAnswered;
    }

    private void submitFeedback() {
        if (isNetworkAvailable()) {
            showProgressDialog();
            JSONArray jsonArray = new JSONArray();
            for (Map.Entry<String, String> entry : quesAnswers.entrySet()) {
                String key = entry.getKey();
                Object value = entry.getValue();
            }
            for (int i = 0; i < models.size(); i++) {
                int questionId = models.get(i).getId();
                String answer = quesAnswers.get(questionId + "");
                int type = models.get(i).getType();
                if (type == 1) {
                    EditText editText = editTexts.get(questionId + "");
                    if (editText != null) {
                        answer = editText.getText().toString().trim();
                    }
                }
                try {
                    JSONObject jsonObject = new JSONObject();
                    jsonObject.put("question_id", questionId);
                    jsonObject.put("question_answer", answer);
                    jsonObject.put("type", type);
                    jsonArray.put(jsonObject);
                } catch (JSONException e) {
                    e.printStackTrace();
                }
            }
            AppLog.INSTANCE.i("Answers_", jsonArray.toString());
            presenter.submitFeedback(feedbackId, jsonArray.toString());
        } else
            DialogUtils.showToast(context, "Internet might not be available!");
    }

    @Override
    public void initView() {
    }

    @Override
    public void onRootTokenExpired() {
    }

    @Override
    public void onClickRating(int position, int value) {
        quesAnswers.put(models.get(position).getId() + "", value + "");
        models.get(position).setRating(value);
        adapter.notifyItemChanged(position);
        setSubmitButtonAction();
    }

    @Override
    public void onEnterAnswer(int position, EditText etValue) {
        editTexts.put(models.get(position).getId() + "", etValue);
        setSubmitButtonAction();
    }

    @Override
    public void onClickRadioButton(int position, int value) {
        quesAnswers.put(models.get(position).getId() + "", value + "");
        adapter.notifyItemChanged(position);
        setSubmitButtonAction();
    }

    @Override
    public void showSessionExpired(String msg) {
        dismissProgressDialog();
        DialogUtils.showToast(context, msg);
        tokenExpired();
    }

    @Override
    public void showResultsError(String msg) {
        dismissProgressDialog();
        if (adapter.getItemCount() == 0)
            binding.tvEmpty.setVisibility(View.VISIBLE);
//        binding.rvQuestions.setVisibility(View.GONE);
        if (TextUtils.isEmpty(msg))
            msg = getString(R.string.something_went_wrong);
        DialogUtils.showNotifyDialog(baseActivity, msg, null);
    }

    @Override
    public void parseFeedbackQuestions(String response, int position) {
    }

    @Override
    public void parseSubmitFeedbackResponse(String response) {
        dismissProgressDialog();
        try {
            JSONObject jsonObject = new JSONObject(response);
            DialogUtils.showToast(context, jsonObject.optString("message"));
            if (jsonObject.optInt("status") == 200) {
                // Points side-effect removed for the module; return to the list on success.
                Intent intent = new Intent();
                intent.putExtra(KEY_FEEDBACK_POS, feedbackPosition);
                setResult(FEEDBACK_LIST_REFRESH_CODE, intent);
                finish();
            }
        } catch (JSONException e) {
            e.printStackTrace();
        }
    }

    @Override
    public void onBackPressed() {
//        finish();
        DialogUtils.showNotifyDialog(context, "Please answer all the questions!", null);
    }
}
