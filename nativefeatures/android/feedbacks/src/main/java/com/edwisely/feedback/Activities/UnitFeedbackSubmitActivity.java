package com.edwisely.feedback.Activities;

import static com.edwisely.feedback.Activities.UnitFeedbackListActivity.FEEDBACK_LIST_REFRESH_CODE;

import android.os.Bundle;
import android.text.TextUtils;
import android.view.View;

import androidx.annotation.Nullable;
import androidx.fragment.app.Fragment;

import com.google.gson.Gson;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import com.edwisely.feedback.Adapters.UnitFeedbackVPAdapter;
import com.edwisely.feedback.base.BaseActivity;
import com.edwisely.feedback.Contracts.UnitFeedbackContract;
import com.edwisely.feedback.Fragments.UnitFeedbackSubmitFragment;
import com.edwisely.feedback.Presenter.UnitFeedbackPresenter;
import com.edwisely.feedback.R;
import com.edwisely.core.utils.DialogUtils;
import com.edwisely.feedback.databinding.UnitFeedbackSubmitActivityBinding;
import com.edwisely.feedback.pojos.UnitFeedbackModel;
import com.edwisely.feedback.pojos.UnitFeedbackQuestionItem;

/**
 * Created by vengat_tfe
 */
public class UnitFeedbackSubmitActivity extends BaseActivity implements
        UnitFeedbackContract.UnitFeedbackView,
        UnitFeedbackSubmitFragment.UnitFeedbackSubmitListener {

    UnitFeedbackSubmitActivityBinding binding;

    UnitFeedbackContract.UnitFeedbackPresenter presenter;

    String unitId = "", unitName = "", subjectName = "";
    UnitFeedbackModel feedbackModel;

    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        binding = UnitFeedbackSubmitActivityBinding.inflate(getLayoutInflater());
        setContentView(binding.getRoot());

        presenter = new UnitFeedbackPresenter();
        presenter.init(this, baseActivity);

        initializeView();
    }

    private void initializeView() {
        unitId = bundle.getString("unit_id", "");
        unitName = bundle.getString("unit_name", "");
        subjectName = bundle.getString("subject_name", "");

        feedbackModel = new Gson().fromJson(bundle.getString("json"), UnitFeedbackModel.class);

        binding.tvSubject.setText(subjectName + " (" + unitName + ")");
        String facultyName = feedbackModel.getFacultyName().substring(0, 1).toUpperCase(Locale.ROOT)+feedbackModel.getFacultyName().substring(1);
        binding.tvFacultyName.setText(facultyName);

        binding.llThanks.setVisibility(View.GONE);
        binding.llContent.setVisibility(View.VISIBLE);

        binding.ivHeaderBack.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                onBackPressed();
            }
        });

        setViewPager();
    }

    private void setViewPager() {
        boolean isAllQuestionsSubmitted = false;
        List<Fragment> fragments = new ArrayList<>();
        for (int i = 0; i < feedbackModel.getQuestions().size(); i++) {
            isAllQuestionsSubmitted = feedbackModel.getQuestions().get(i).getSubmissionCount() >= 2;
            Fragment fragment = UnitFeedbackSubmitFragment.getInstance(i, feedbackModel.getQuestions().get(i), feedbackModel.isCanPostFeedback());
            fragments.add(fragment);
        }

        if (isAllQuestionsSubmitted) {
            binding.llThanks.setVisibility(View.VISIBLE);
            binding.llContent.setVisibility(View.GONE);

            binding.llThanks.postDelayed(new Runnable() {
                @Override
                public void run() {
                    binding.llThanks.setVisibility(View.GONE);
                    binding.llContent.setVisibility(View.VISIBLE);
                }
            }, 2500);
        } else {
            binding.llThanks.setVisibility(View.GONE);
            binding.llContent.setVisibility(View.VISIBLE);
        }

        UnitFeedbackVPAdapter adapter = new UnitFeedbackVPAdapter(getSupportFragmentManager(),
                fragments);
        binding.vpUnitFeedback.setAdapter(adapter);

//        binding.indicatorVpUnitFeedback.setViewPager(binding.vpUnitFeedback);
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
    public void onClickFeedbackSubmit(int position, UnitFeedbackQuestionItem quesDetails, int value) {
        if (isNetworkAvailable()) {
            showProgressDialog();
            presenter.submitFeedback(feedbackModel.getFeedbackId() + "",
                    quesDetails.getId() + "", value + "", quesDetails, position);
        } else
            DialogUtils.showToast(context, "Internet might not be available!");
    }

    @Override
    public void onClickSkip() {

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
                quesDetails.setValue(Double.valueOf(ratingValue));
                feedbackModel.getQuestions().get(position).setValue(Double.valueOf(ratingValue));
                binding.vpUnitFeedback.getAdapter().notifyDataSetChanged();
            } else {
                if (!jsonObject.optString("message").isEmpty())
                    DialogUtils.showNotifyDialog(context, jsonObject.optString("message"), null);
            }
        } catch (Exception e) {
            e.printStackTrace();
            DialogUtils.showNotifyDialog(UnitFeedbackSubmitActivity.this, e.getMessage(), null);
        }
    }

    boolean isFeedbackPosted = false;

    @Override
    public void onBackPressed() {
        if (isFeedbackPosted)
            setResult(FEEDBACK_LIST_REFRESH_CODE);
        finish();
    }
}
