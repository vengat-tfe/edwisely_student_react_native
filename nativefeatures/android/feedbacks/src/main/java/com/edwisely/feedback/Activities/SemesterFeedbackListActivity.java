package com.edwisely.feedback.Activities;

import android.annotation.SuppressLint;
import android.content.Intent;
import android.os.Bundle;
import android.text.TextUtils;
import android.view.View;

import androidx.activity.result.ActivityResult;
import androidx.activity.result.ActivityResultCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.Nullable;
import androidx.recyclerview.widget.LinearLayoutManager;

import com.google.gson.Gson;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;

import com.edwisely.feedback.Adapters.SemesterFeedbackListAdapter;
import com.edwisely.feedback.base.BaseActivity;
import com.edwisely.feedback.Contracts.SemesterFeedbackContract;
import com.edwisely.feedback.Presenter.SemesterFeedbackPresenterImpl;
import com.edwisely.feedback.R;
import com.edwisely.core.utils.Common_Functions;
import com.edwisely.core.utils.DialogUtils;
import com.edwisely.feedback.databinding.SemesterFeedbackListActivityBinding;
import com.edwisely.feedback.pojos.SemesterFeedbackListModel;

/**
 * Created by vengat_tfe
 */
public class SemesterFeedbackListActivity extends BaseActivity implements
        SemesterFeedbackContract.SemesterFeedbackView,
        SemesterFeedbackListAdapter.ListActionListener {

    public static int FEEDBACK_LIST_REFRESH_CODE = 681;

    public static String KEY_FEEDBACK_TITLE = "feedback_title";
    public static String KEY_FEEDBACK_POS = "position";
    public static String KEY_FEEDBACK_ID = "feedback_id";
    public static String KEY_FEEDBACK_NAME = "feedback_name";
    public static String KEY_FEEDBACK_QUESTIONS = "questions";
    public static String KEY_FEEDBACK_RATING_SCALE = "rating_scale";
    public static String KEY_FEEDBACK_TOTAL_SUBJECTS = "total_subjects";

    SemesterFeedbackListActivityBinding binding;

    SemesterFeedbackContract.SemesterFeedbackPresenter presenter;

    JSONObject fullJSON = new JSONObject();
    SemesterFeedbackListAdapter adapter;
    ArrayList<SemesterFeedbackListModel> models = new ArrayList<>();

    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        binding = SemesterFeedbackListActivityBinding.inflate(getLayoutInflater());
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

        adapter = new SemesterFeedbackListAdapter(SemesterFeedbackListActivity.this,
                models, this);
        binding.rvFeedbacks.setLayoutManager(new LinearLayoutManager(this));
        binding.rvFeedbacks.setAdapter(adapter);

        setFeedbackList();
    }

    public void setFeedbackList() {
        try {
            models.clear();
            if (bundle != null && bundle.containsKey("full_json")) {
                fullJSON = new JSONObject(bundle.getString("full_json"));
                String feedbackTitle = fullJSON.optString("title");
                binding.tvHeading.setText(feedbackTitle);
            }
            JSONArray feedbacksArray = new JSONArray();
            if (bundle != null && bundle.containsKey("feedbacks")) {
                feedbacksArray = new JSONArray(bundle.getString("feedbacks"));
            }
            for (int i = 0; i < feedbacksArray.length(); i++) {
                JSONObject object = feedbacksArray.optJSONObject(i);
                if (object == null)
                    continue;
                SemesterFeedbackListModel model = new Gson().fromJson(object.toString(),
                        SemesterFeedbackListModel.class);
                models.add(model);
            }
            if (models.size() == 0) {
                binding.tvEmpty.setVisibility(View.VISIBLE);
                binding.rvFeedbacks.setVisibility(View.GONE);
            } else {
                binding.tvEmpty.setVisibility(View.GONE);
                binding.rvFeedbacks.setVisibility(View.VISIBLE);
                adapter.setData(models);
            }

        } catch (Exception e) {
            e.printStackTrace();
            binding.tvEmpty.setVisibility(View.VISIBLE);
            binding.rvFeedbacks.setVisibility(View.GONE);
            DialogUtils.showNotifyDialog(SemesterFeedbackListActivity.this, e.getMessage(), null);
        }
    }

    private void getFeedbackQuestions(String feedbackId, int position) {
        if (isNetworkAvailable()) {
            showProgressDialog();
            presenter.getFeedbackQuestions(feedbackId, position);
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
    public void onClickStart(int position) {
        getFeedbackQuestions(models.get(position).getId() + "", position);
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
//        binding.rvFeedbacks.setVisibility(View.GONE);
        if (TextUtils.isEmpty(msg))
            msg = getString(R.string.something_went_wrong);
        DialogUtils.showNotifyDialog(baseActivity, msg, null);
    }

    @Override
    public void parseFeedbackQuestions(String response, int position) {
        dismissProgressDialog();
        try {
            /*Local Sample JSON*/
//            response = new Utils(context).readFromAssetFile("semester_feedback_sample.json");
            JSONObject jsonObject = new JSONObject(response);
            JSONArray dataArray = jsonObject.optJSONArray("data");
            if (dataArray != null && dataArray.length() > 0) {
                JSONObject feedbackDetails = dataArray.optJSONObject(0);
                String feedbackId = feedbackDetails.optString("feedback_id");
                String feedbackName = feedbackDetails.optString("name");
                JSONArray questions = feedbackDetails.optJSONArray("feedback_questions");
                int ratingScale = feedbackDetails.optInt("rating_scale");

                if (questions == null) {
                    DialogUtils.showToast(context, "Feedback will be loaded!");
                    return;
                }

                Intent in = new Intent(baseActivity, SemesterFeedbackSubmitActivity.class);
                in.putExtra(KEY_FEEDBACK_TITLE, binding.tvHeading.getText());
                in.putExtra(KEY_FEEDBACK_POS, position);
                in.putExtra(KEY_FEEDBACK_ID, feedbackId);
                in.putExtra(KEY_FEEDBACK_NAME, feedbackName);
                in.putExtra(KEY_FEEDBACK_QUESTIONS, questions.toString());
                in.putExtra(KEY_FEEDBACK_RATING_SCALE, ratingScale);
                in.putExtra(KEY_FEEDBACK_TOTAL_SUBJECTS, models.size());
                activityResultLauncher.launch(in);
            } else
                DialogUtils.showToast(context, "Data missing!");
        } catch (JSONException e) {
            e.printStackTrace();
        }
    }

    @Override
    public void parseSubmitFeedbackResponse(String response) {
    }

    ActivityResultLauncher<Intent> activityResultLauncher = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(),
            new ActivityResultCallback<ActivityResult>() {
                @Override
                public void onActivityResult(ActivityResult result) {
                    if (result.getResultCode() >= FEEDBACK_LIST_REFRESH_CODE) {
                        if (result.getData() != null) {
                            int pos = result.getData().getExtras().getInt(KEY_FEEDBACK_POS, -1);
                            if (pos >= 0) {
                                models.get(pos).setSubmitted(1);
                                adapter.notifyItemChanged(pos);
                                try {
                                    fullJSON.getJSONArray("feedbacks").getJSONObject(pos).put("submitted", 1);

                                    Common_Functions.updateSemesterFeedbackSubmittedStats(context, fullJSON.optString("id"),
                                            0, fullJSON.toString());
                                } catch (JSONException e) {
                                    e.printStackTrace();
                                }
                                boolean canOpenFeedbackSubmitPage = false;
                                for (int i = 0; i < models.size(); i++) {
                                    if (models.get(i).getSubmitted() == 0) {
                                        canOpenFeedbackSubmitPage = true;
                                        break;
                                    }
                                }
                                if (canOpenFeedbackSubmitPage) {
                                    int nextFeedbackPosition = pos + 1;
                                    if (nextFeedbackPosition >= models.size()) {
                                        for (int i = 0; i < models.size(); i++) {
                                            if (models.get(i).getSubmitted() == 0) {
                                                nextFeedbackPosition = i;
                                                break;
                                            }
                                        }
                                    }
                                    getFeedbackQuestions(models.get(nextFeedbackPosition).getId() + "",
                                            nextFeedbackPosition);
                                }
                            }
                        }
                    }
                }
            });

    @SuppressLint("NotifyDataSetChanged")
    @Override
    protected void onResume() {
        super.onResume();
        adapter.notifyDataSetChanged();
    }

    @Override
    public void onBackPressed() {
//        finish();
        boolean allSubmitted = true;
        for (int i = 0; i < models.size(); i++) {
            if (models.get(i).getSubmitted() == 0) {
                allSubmitted = false;
                break;
            }
        }
        if(allSubmitted){
            finish();
        }else{
            DialogUtils.showNotifyDialog(context, "Please submit your feedback for all the subjects!", null);
        }
    }
}
