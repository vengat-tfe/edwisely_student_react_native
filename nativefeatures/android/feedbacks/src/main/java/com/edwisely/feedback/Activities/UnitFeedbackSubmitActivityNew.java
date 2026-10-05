package com.edwisely.feedback.Activities;

import static com.edwisely.feedback.Activities.UnitFeedbackListActivity.FEEDBACK_LIST_REFRESH_CODE;

import android.content.Intent;
import android.os.Bundle;
import android.text.TextUtils;
import android.view.View;

import androidx.annotation.Nullable;
import androidx.recyclerview.widget.LinearLayoutManager;

import com.google.gson.Gson;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Locale;

import com.edwisely.feedback.Adapters.UnitFeedbackSubmitAdapter;
import com.edwisely.feedback.base.BaseActivity;
import com.edwisely.feedback.Contracts.UnitFeedbackContract;
import com.edwisely.feedback.Presenter.UnitFeedbackPresenter;
import com.edwisely.feedback.R;
import com.edwisely.core.utils.DialogUtils;
import com.edwisely.feedback.databinding.UnitFeedbackSubmitActivityNewBinding;
import com.edwisely.feedback.pojos.UnitFeedbackModel;
import com.edwisely.feedback.pojos.UnitFeedbackQuestionItem;

/**
 * Created by vengat_tfe
 */
public class UnitFeedbackSubmitActivityNew extends BaseActivity implements
        UnitFeedbackContract.UnitFeedbackView,
        UnitFeedbackSubmitAdapter.ListActionListener {

    UnitFeedbackSubmitActivityNewBinding binding;

    UnitFeedbackContract.UnitFeedbackPresenter presenter;

    String unitId = "", unitName = "", subjectName = "";
    boolean canPostFeedback;
    UnitFeedbackModel feedbackModel;

    UnitFeedbackSubmitAdapter adapter;
    ArrayList<UnitFeedbackQuestionItem> models = new ArrayList<>();

    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        binding = UnitFeedbackSubmitActivityNewBinding.inflate(getLayoutInflater());
        setContentView(binding.getRoot());

        presenter = new UnitFeedbackPresenter();
        presenter.init(this, baseActivity);

        initializeView();
    }

    private void initializeView() {
        unitId = bundle.getString("unit_id", "");
        unitName = bundle.getString("unit_name", "");
        subjectName = bundle.getString("subject_name", "");
        canPostFeedback = bundle.getBoolean("can_post_feedback", false);

        feedbackModel = new Gson().fromJson(bundle.getString("json"), UnitFeedbackModel.class);

        binding.tvSubject.setText(subjectName + " (" + unitName + ")");
        String facultyName = feedbackModel.getFacultyName().substring(0, 1).toUpperCase(Locale.ROOT) + feedbackModel.getFacultyName().substring(1);
        binding.tvFacultyName.setText(facultyName);

        binding.llThanks.setVisibility(View.GONE);

        binding.ivHeaderBack.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                onBackPressed();
            }
        });

        adapter = new UnitFeedbackSubmitAdapter(this,
                models, canPostFeedback, this);
        binding.rvFeedbacks.setLayoutManager(new LinearLayoutManager(this));
        binding.rvFeedbacks.setAdapter(adapter);

        setQuestionsList();
    }

    private void setQuestionsList() {
        boolean isAllQuestionsSubmitted = false;
        models.clear();
        for (int i = 0; i < feedbackModel.getQuestions().size(); i++) {
            isAllQuestionsSubmitted = feedbackModel.getQuestions().get(i).getSubmissionCount() >= 2;

            models.add(feedbackModel.getQuestions().get(i));
        }

        if (isAllQuestionsSubmitted) {
            binding.llThanks.setVisibility(View.VISIBLE);

            binding.llThanks.postDelayed(new Runnable() {
                @Override
                public void run() {
                    binding.llThanks.setVisibility(View.GONE);
                }
            }, 2500);
        }

        if (models.size() == 0) {
            binding.tvEmpty.setVisibility(View.VISIBLE);
            binding.rvFeedbacks.setVisibility(View.GONE);
        } else {
            binding.tvEmpty.setVisibility(View.GONE);
            binding.rvFeedbacks.setVisibility(View.VISIBLE);
            adapter.setData(models);
        }
    }

    @Override
    public void initView() {
    }

    @Override
    public void onRootTokenExpired() {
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
        if (TextUtils.isEmpty(msg))
            msg = getString(R.string.something_went_wrong);
        DialogUtils.showNotifyDialog(baseActivity, msg, null);
    }

    @Override
    public void onClickRating(int position, int value) {
        if (isNetworkAvailable()) {
            showProgressDialog();
            presenter.submitFeedback(feedbackModel.getFeedbackId() + "",
                    models.get(position).getId() + "", value + "", models.get(position), position);
        } else
            DialogUtils.showToast(context, "Internet might not be available!");
    }

    @Override
    public void parseFeedbacksListResponse(String response) {
    }

    @Override
    public void parseSubmitFeedbackResponse(String response, UnitFeedbackQuestionItem quesDetails,
                                            int position, String ratingValue) {
        try {
            dismissProgressDialog();
            /*{"status": 200, "message": "Successfully submitted the data"}*/
            JSONObject jsonObject = new JSONObject(response);
            if (jsonObject.optInt("status") == 200) {
                isFeedbackPosted = true;
                DialogUtils.showToast(context, jsonObject.optString("message"));
                models.get(position).setSubmissionCount(models.get(position).getSubmissionCount() + 1);
                models.get(position).setValue(Double.valueOf(ratingValue));
                adapter.notifyItemChanged(position);
            } else {
                if (!jsonObject.optString("message").isEmpty())
                    DialogUtils.showNotifyDialog(context, jsonObject.optString("message"), null);
            }
        } catch (Exception e) {
            e.printStackTrace();
            DialogUtils.showNotifyDialog(UnitFeedbackSubmitActivityNew.this, e.getMessage(), null);
        }
    }

    boolean isFeedbackPosted = false;

    @Override
    public void onBackPressed() {
        if (isFeedbackPosted)
        {
            boolean isAllQuestionsSubmittedAtleastOnce = false;
            for (int i = 0; i < feedbackModel.getQuestions().size(); i++) {
                isAllQuestionsSubmittedAtleastOnce = feedbackModel.getQuestions().get(i).getSubmissionCount() >0;
            }
            Intent intent = new Intent();
            intent.putExtra("can_trigger_points", isAllQuestionsSubmittedAtleastOnce);
            intent.putExtra("feedback_id", feedbackModel.getFeedbackId()+"");
            setResult(FEEDBACK_LIST_REFRESH_CODE, intent);
        }
        finish();
    }
}
