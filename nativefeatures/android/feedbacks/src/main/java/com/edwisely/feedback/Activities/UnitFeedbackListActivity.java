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
import androidx.lifecycle.ViewModelProvider;
import androidx.recyclerview.widget.LinearLayoutManager;
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout;

import com.google.gson.Gson;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.Locale;
import java.util.Objects;

import com.edwisely.feedback.Adapters.UnitFeedbackListAdapter;
import com.edwisely.feedback.base.BaseActivity;
import com.edwisely.feedback.Contracts.UnitFeedbackContract;
import com.edwisely.feedback.Presenter.UnitFeedbackPresenter;
import com.edwisely.feedback.R;
import com.edwisely.core.utils.DialogUtils;
import com.edwisely.feedback.databinding.UnitFeedbackListActivityBinding;
import com.edwisely.feedback.pojos.UnitFeedbackModel;
import com.edwisely.feedback.pojos.UnitFeedbackQuestionItem;

/**
 * Created by vengat_tfe
 */
public class UnitFeedbackListActivity extends BaseActivity implements
        UnitFeedbackContract.UnitFeedbackView,
        UnitFeedbackListAdapter.ListActionListener {

    public static int FEEDBACK_LIST_REFRESH_CODE = 671;

    UnitFeedbackListActivityBinding binding;

    UnitFeedbackContract.UnitFeedbackPresenter presenter;

    UnitFeedbackListAdapter adapter;
    ArrayList<UnitFeedbackModel> models = new ArrayList<>();

    String unitId = "", unitName = "", subjectName = "";

    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        binding = UnitFeedbackListActivityBinding.inflate(getLayoutInflater());
        setContentView(binding.getRoot());

        presenter = new UnitFeedbackPresenter();
        presenter.init(this, baseActivity);

        initializeView();
    }

    private void initializeView() {
        unitId = bundle.getString("unit_id", "");
        unitName = bundle.getString("unit_name", "");
        subjectName = bundle.getString("subject_name", "");

        binding.tvSubject.setText(subjectName + " (" + unitName + ")");

        binding.ivHeaderBack.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                onBackPressed();
            }
        });

        binding.swipeRefreshLayout.setOnRefreshListener(new SwipeRefreshLayout.OnRefreshListener() {
            @Override
            public void onRefresh() {
                binding.swipeRefreshLayout.setRefreshing(false);
                getFeedbackListFromAPI();
            }
        });

        adapter = new UnitFeedbackListAdapter(UnitFeedbackListActivity.this,
                models, this);
        binding.rvFeedbacks.setLayoutManager(new LinearLayoutManager(this));
        binding.rvFeedbacks.setAdapter(adapter);

        getFeedbackListFromAPI();
    }

    private void getFeedbackListFromAPI() {
        if (isNetworkAvailable()) {
            showProgressDialog();
            presenter.getFeedbacksList(unitId);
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
    public void onClickGiveFeedback(int position, boolean canPostFeedback) {
        String json = new Gson().toJson(models.get(position));
        Bundle bundle1 = new Bundle();
        bundle1.putAll(bundle);
        bundle1.putBoolean("can_post_feedback", canPostFeedback);
        bundle1.putString("json", json);
//        Intent intent = new Intent(context, UnitFeedbackSubmitActivity.class);
        Intent intent = new Intent(context, UnitFeedbackSubmitActivityNew.class);
        intent.putExtras(bundle1);
        activityResultLauncher.launch(intent);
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
        if (TextUtils.isEmpty(msg))
            msg = getString(R.string.something_went_wrong);
        DialogUtils.showNotifyDialog(baseActivity, msg, null);
    }

    @Override
    public void parseFeedbacksListResponse(String response) {
        try {
            dismissProgressDialog();
            models.clear();
            JSONObject jsonObject = new JSONObject(response);
            JSONArray dataArray = jsonObject.optJSONArray("data");
//            String data = new Utils(context).readFromAssetFile("chal_list.json");
//            JSONArray dataArray = new JSONArray(data);
            if (dataArray != null) {
                int pos = 0;
                for (int i = 0; i < dataArray.length(); i++) {
                    JSONObject object = dataArray.optJSONObject(i);
                    if (object == null)
                        continue;
                    UnitFeedbackModel model = new Gson().fromJson(object.toString(),
                            UnitFeedbackModel.class);

                    SimpleDateFormat sdf = new SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US);
                    long currentTime = new Date().getTime();
                    Date startDate_ = sdf.parse(model.getStartTime());
                    Date endDate_ = sdf.parse(model.getDoe());

                    if (startDate_ != null && endDate_ != null) {
                        if (currentTime > startDate_.getTime() && currentTime < endDate_.getTime())
                            model.setCanPostFeedback(true);
                    }
                    models.add(model);
                    pos++;
                }
            }
            if (models.size() == 0) {
                binding.tvEmpty.setVisibility(View.VISIBLE);
                binding.rvFeedbacks.setVisibility(View.GONE);
                if (jsonObject.optString("message").length() > 0) {
                    binding.tvEmpty.setText(jsonObject.optString("message"));
                }
            } else {
                binding.tvEmpty.setVisibility(View.GONE);
                binding.rvFeedbacks.setVisibility(View.VISIBLE);
                adapter.setData(models);
            }

        } catch (Exception e) {
            e.printStackTrace();
            binding.tvEmpty.setVisibility(View.VISIBLE);
            binding.rvFeedbacks.setVisibility(View.GONE);
            DialogUtils.showNotifyDialog(UnitFeedbackListActivity.this, e.getMessage(), null);
        }
    }

    @Override
    public void parseSubmitFeedbackResponse(String response, UnitFeedbackQuestionItem quesDetails,
                                            int position, String ratingValue) {
    }

    ActivityResultLauncher<Intent> activityResultLauncher = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(),
            new ActivityResultCallback<ActivityResult>() {
                @Override
                public void onActivityResult(ActivityResult result) {
                    if (result.getResultCode() >= FEEDBACK_LIST_REFRESH_CODE) {
                        getFeedbackListFromAPI();
                        // Points side-effect removed for the module.
                    }
                }
            });

    @SuppressLint("NotifyDataSetChanged")
    @Override
    protected void onResume() {
        super.onResume();
        adapter.notifyDataSetChanged();
    }
}
