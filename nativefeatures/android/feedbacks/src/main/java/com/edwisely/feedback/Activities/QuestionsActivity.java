package com.edwisely.feedback.Activities;

import android.app.Activity;
import android.app.Dialog;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.os.Bundle;
import android.text.TextUtils;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.ImageButton;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.TimeUnit;

import androidx.annotation.Nullable;
import androidx.viewpager.widget.ViewPager;

import com.edwisely.feedback.Adapters.QuestionsPagerAdapter;
import com.edwisely.feedback.base.BaseActivity;
import com.edwisely.core.config.ConfigValues;
import com.edwisely.core.network.ApiClient;
import com.edwisely.core.network.ApiClient1;
import com.edwisely.core.network.ApiInterface;
import com.edwisely.feedback.R;
import com.edwisely.core.utils.AmplitudeUtils;
import com.edwisely.core.utils.Common_Functions;
import com.edwisely.core.utils.Common_SharedPreferences;
import com.edwisely.core.utils.Constants;
import com.edwisely.core.utils.MyProgressDialog;
import com.edwisely.core.pojos.QuesAnsPojo;
import com.edwisely.core.pojos.QuesListPojo;
import com.edwisely.core.pojos.QuesQuePojo;
import okhttp3.MediaType;
import okhttp3.MultipartBody;
import okhttp3.RequestBody;
import okhttp3.ResponseBody;
import retrofit2.Call;
import retrofit2.Callback;
import retrofit2.Response;

public class QuestionsActivity extends BaseActivity implements View.OnClickListener, ViewPager.OnPageChangeListener {
    protected View view;
    private ImageButton btnNext, btnFinish;
    private ViewPager intro_images;
    private LinearLayout pager_indicator;
    private int dotsCount;
    private ImageView[] dots;
    private ImageView back;
    private QuestionsPagerAdapter mAdapter;
    private Common_Functions com;
    private Common_SharedPreferences comShare;
    private Button done;
    private TextView headerTxt;
    private String type;
    ArrayList<String> question_answe = new ArrayList<>();
    ArrayList<String> question_answe_unans = new ArrayList<>();
    TextView tv_timer_txt;
    private static final long START_TIME_IN_MILLS = 600000;
    private long mTimeLeftInMills = START_TIME_IN_MILLS;
    private MyProgressDialog progressDialog;
    private Context context;
    private BaseActivity baseActivity;

    String feedBackId = "";

    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE);
        setContentView(R.layout.activity_questions);

        com = new Common_Functions(this);
        comShare.init(this);
        context = this;
        baseActivity = this;
        progressDialog = new MyProgressDialog(this);
        com.sStart_timeInMillis = System.currentTimeMillis();
        com.mTest_timeInMillis = com.sStart_timeInMillis;

        Intent i = getIntent();

        if (com.isNetworkAvailable()) {
            GetFeedbackQuestions(i.getStringExtra("question_id"));
        } else {
            com.showAlertDialogOK("No Internet Connectivity");
        }

    }

    @Override
    public void initView() {

    }

    @Override
    public void onRootTokenExpired() {

    }

    private void GetFeedbackQuestions(final String feedbackId) {
        progressDialog.show();
        this.feedBackId = feedbackId;
        MultipartBody.Part Id = MultipartBody.Part.createFormData("feedback_id", feedbackId);
        ApiInterface apiService = ApiClient.getClient1(baseActivity, ConfigValues.baseUrlWithSlash()).create(ApiInterface.class);
        Call<ResponseBody> call = apiService.getFeedback(comShare.getToken(), Id);
        call.enqueue(new Callback<ResponseBody>() {
            @Override
            public void onResponse(Call<ResponseBody> call, Response<ResponseBody> response) {
                progressDialog.dismiss();
                if (response.body() != null) {
                    try {

                        if (response.code() == 400) {
                            JSONObject jsonObject = null;
                            try {
                                jsonObject = new JSONObject(response.errorBody().string());
                                String success = jsonObject.getString("success");
                                if (success.equals("false")) {
                                    SessionExpired("Session Expired. Please Login ");
                                }
                            } catch (JSONException e) {
                                // e.printStackTrace();
                                UpdateError();
                            } catch (IOException e) {
                                //e.printStackTrace();
                                UpdateError();
                            }
                            return;
                        }

                        JSONObject jsonObject = new JSONObject(response.body().string());
                        String status = jsonObject.getString(baseActivity.getString(R.string.status));
                        String message = jsonObject.getString(baseActivity.getString(R.string.message));

                        if (status.equalsIgnoreCase(Constants.ErrorCode400) || status.equalsIgnoreCase(Constants.ErrorCode401)) {
                            com.LoginExpired(jsonObject.getString(baseActivity.getString(R.string.message)));
                            return;
                        }

                        JSONArray jsonArray = jsonObject.getJSONArray("feedback_questions");
                        ArrayList<QuesListPojo> listPojos = new ArrayList<>();
                        listPojos.clear();
                        for (int i = 0; i < jsonArray.length(); i++) {
                            JSONObject jsonObject1 = jsonArray.getJSONObject(i);
                            QuesListPojo quesListPojo = new QuesListPojo();
                            quesListPojo.setQuestionnaire_id(jsonObject.getString("feedback_id"));
                            quesListPojo.setQuestionnaire_questions_id(jsonObject1.getString("id"));
                            QuesQuePojo quesQuePojo = new QuesQuePojo();
                            quesQuePojo.setId(jsonObject1.getString("id"));
                            quesQuePojo.setName(jsonObject1.getString("name"));
                            JSONArray jsonArrayOptions = jsonObject1.getJSONArray("feedback_questions_options");
                            List<QuesAnsPojo> list = new ArrayList<>();
                            for (int j = 0; j < jsonArrayOptions.length(); j++) {
                                JSONObject object = jsonArrayOptions.getJSONObject(j);
                                QuesAnsPojo quesAnsPojo = new QuesAnsPojo();
                                quesAnsPojo.setId(object.getString("id"));
                                quesAnsPojo.setName(object.getString("name"));
                                quesAnsPojo.setQuestionnaire_questions_id(object.getString("feedback_question_id"));
                                quesAnsPojo.setStatus(null);
                                list.add(quesAnsPojo);
                            }
                            quesQuePojo.setQuestionnaire_question_options(list);
                            quesListPojo.setQuesQuePojo(quesQuePojo);
                            listPojos.add(quesListPojo);
                        }

                        //Set_Amplitude_Event~CAV
                        AmplitudeUtils.setClassroomFeedbackOpenEvent(
                                getIntent().getExtras().getString("question_id", ""),
                                getIntent().getExtras().getString("owner_id", ""),
                                listPojos.size() + "");

                        com.quesListPojoList.clear();
                        com.quesListPojoList = listPojos;

                        String success = jsonObject.getString("message");
                        String msg = "";
                        if (jsonObject.has("message")) {
                            msg = jsonObject.getString("message");
                        }

                        setReference();

                        clearQuestionsList();

                        if (com.quesListPojoList.size() == 1) {
                            done.setVisibility(View.VISIBLE);
                        }
//                        if (success.equals("Success")) {
//                            view.StartWelcomeActivity();
//                        } else {
//                            if (msg.length() > 0) {
//                                view.LoginErrorResponse(msg);
//                            }
//                        }
                    } catch (Exception e) {
                        e.printStackTrace();
                        UpdateError();
                    }

                } else {
                    UpdateError();
                }

            }

            @Override
            public void onFailure(Call<ResponseBody> call, Throwable t) {
                progressDialog.dismiss();
                // view.LoginErrorResponse("OTP Error ..");
            }
        });

    }

    private void clearQuestionsList() {
        com.sumbitAnsList.clear();
        com.sumbitAnsList1.clear();
        question_answe.clear();
    }

    int timelimit = 0;
    long doe = 0;

    public void setReference() {
        com.sumbitAnsList.clear();
        intro_images = (ViewPager) findViewById(R.id.pager_introduction);
        btnNext = (ImageButton) findViewById(R.id.btn_next);
        btnFinish = (ImageButton) findViewById(R.id.btn_finish);
        headerTxt = (TextView) findViewById(R.id.txtHeader);
        done = (Button) findViewById(R.id.done);
        back = (ImageView) findViewById(R.id.imgHeaderLeftBack);
        back.setOnClickListener(this);
        Intent intent = getIntent();
        type = intent.getStringExtra("name");
        doe = intent.getLongExtra("doe", 0);

        headerTxt.setText(intent.getStringExtra("name"));
        tv_timer_txt = findViewById(R.id.tv_timer);

        pager_indicator = (LinearLayout) findViewById(R.id.viewPagerCountDots);

        btnNext.setOnClickListener(this);
        btnFinish.setOnClickListener(this);
        done.setOnClickListener(this);

        //   mVolleyService = new VolleyService(mResultCallback, this);

        //mAdapter = new QuestionsPagerAdapter(QuestionsActivity.this, com.quesListPojoList);
        mAdapter = new QuestionsPagerAdapter(QuestionsActivity.this, com.quesListPojoList, com.sStart_timeInMillis);
        intro_images.setAdapter(mAdapter);
        intro_images.setCurrentItem(0);
        intro_images.setOnPageChangeListener(this);
        setUiPageViewController();

        if (com.quesListPojoList.size() > 0) {
            for (int i = 0; i < com.quesListPojoList.size(); i++) {
                question_answe.add(com.quesListPojoList.get(i).getQuestionnaire_questions_id());
                question_answe_unans.add(com.quesListPojoList.get(i).getQuestionnaire_questions_id());

                String time = com.quesListPojoList.get(i).getTimelimit();

                if (time != null) {
                    if (time.equals("null"))
                        time = "0";

                    int sampleTime = (int) TimeUnit.MILLISECONDS.toSeconds(doe - System.currentTimeMillis());

                    if (doe != 0) {
                        if (sampleTime < Integer.parseInt(time)) {
                            timelimit = sampleTime;
                        } else {
                            timelimit = Integer.parseInt(time);
                        }
                    } else {
                        timelimit = Integer.parseInt(time);
                    }
                } else {
                    time = "0";
                    timelimit = 100000;
                }
            }
        }

    }


    private void updateTime() {
        int minutes = (int) (mTimeLeftInMills / 1000) / 60;
        int seconds = (int) (mTimeLeftInMills / 1000) % 60;
        String timeLeft = String.format(Locale.getDefault(), "%02d:%02d", minutes, seconds);
        tv_timer_txt.setText(timeLeft);
    }

    private void setUiPageViewController() {

        dotsCount = mAdapter.getCount();
        dots = new ImageView[dotsCount];

        for (int i = 0; i < dotsCount; i++) {
            dots[i] = new ImageView(this);
            dots[i].setImageDrawable(getResources().getDrawable(R.drawable.nonselecteditem_dot));

            LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
            );

            params.setMargins(4, 0, 4, 0);
            pager_indicator.addView(dots[i], params);

        }
        dots[0].setImageDrawable(getResources().getDrawable(R.drawable.selecteditem_dot));
    }

    @Override
    public void onClick(View v) {
        // if/else instead of switch: R.id.* is not a compile-time constant in a library module.
        int id = v.getId();
        if (id == R.id.btn_next) {
            intro_images.setCurrentItem((intro_images.getCurrentItem() < dotsCount)
                    ? intro_images.getCurrentItem() + 1 : 0);
        } else if (id == R.id.btn_finish) {
            finish();
        } else if (id == R.id.imgHeaderLeftBack) {
            showTestExitDialog(QuestionsActivity.this);
        } else if (id == R.id.done) {
            ArrayList<String> anw_id = new ArrayList<>();
            ArrayList<String> un_anw_id = new ArrayList<>();
            for (int i = 0; i < com.sumbitAnsList.size(); i++) {
                anw_id.add(com.sumbitAnsList.get(i).getId());
            }
            for (int i = 0; i < question_answe_unans.size(); i++) {
                if (anw_id.contains(question_answe_unans.get(i))) {
                } else {
                    un_anw_id.add(String.valueOf(i + 1));
                }
            }

            if (un_anw_id.size() > 0) {
                showUnQuestions(un_anw_id);
            } else {
                sumbitQuestions();
            }
        }
    }


    private void sumbitQuestions1Submit(final String msg) {

    }

    private void showUnQuestions(final ArrayList<String> answe_id) {
        String listString = "";
        for (String s : answe_id) {
            listString += s + ",";

        }
        listString = listString.substring(0, listString.length() - 1);
        final Dialog dialog = new Dialog(QuestionsActivity.this);
        try {
            dialog.requestWindowFeature(Window.FEATURE_NO_TITLE);
            dialog.setContentView(R.layout.custom_alert);
            dialog.getWindow().setLayout(com.getWidth() - 40, LinearLayout.LayoutParams.WRAP_CONTENT);
            dialog.getWindow().setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
            LinearLayout linearLayoutYesNo = dialog.findViewById(R.id.linearLayout_CustomAlert_YesNo);
            LinearLayout linearLayoutOK = dialog.findViewById(R.id.linearLayout_CustomAlert_OK);
            TextView txtCustomAlert_Heading = dialog.findViewById(R.id.txt_CustomAlert_Heading);
            TextView txtCustomAlert_Message = dialog.findViewById(R.id.txt_CustomAlert_Message);
            TextView txtCustomAlert_Yes = dialog.findViewById(R.id.txt_CustomAlert_Yes);
            TextView txt_CustomAlert_No = dialog.findViewById(R.id.txt_CustomAlert_No);
            txt_CustomAlert_No.setText("Proceed anyway");
            txtCustomAlert_Yes.setText("Answer");
            txtCustomAlert_Heading.setText(getString(R.string.app_name_override) + " " + getString(R.string.strAlertTitle));

            txtCustomAlert_Message.setText(getResources().getString(R.string.kFeedbackAnswerALlQuestions) + "\n" +
                    "UnAnswered Q's are: " + listString);
            linearLayoutYesNo.setVisibility(View.VISIBLE);
            linearLayoutOK.setVisibility(View.GONE);

            txtCustomAlert_Yes.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    dialog.dismiss();
                    intro_images.setCurrentItem(Integer.parseInt(answe_id.get(0)) - 1);
                }
            });

            txt_CustomAlert_No.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    dialog.dismiss();
                    sumbitQuestions();
                }
            });
            dialog.setCancelable(false);
            dialog.setCanceledOnTouchOutside(false);
            dialog.show();
        } catch (Exception exception) {
            exception.printStackTrace();

        }
    }

    @Override
    public void onPageScrolled(int position, float positionOffset, int positionOffsetPixels) {
    }

    int mQuestionsCheck = 1;

    @Override
    public void onPageSelected(int position) {
        com.sStart_timeInMillis = System.currentTimeMillis();
        mAdapter.mStartTime = com.sStart_timeInMillis;

        for (int i = 0; i < dotsCount; i++) {
            dots[i].setImageDrawable(getResources().getDrawable(R.drawable.nonselecteditem_dot));
        }

        mQuestionsCheck = mQuestionsCheck + 1;

        dots[position].setImageDrawable(getResources().getDrawable(R.drawable.selecteditem_dot));


        if (position + 1 == dotsCount) {
            btnNext.setVisibility(View.GONE);
            btnFinish.setVisibility(View.GONE);
            done.setVisibility(View.VISIBLE);
        } else {
            btnNext.setVisibility(View.GONE);
            btnFinish.setVisibility(View.GONE);
            done.setVisibility(View.GONE);
        }


    }

    @Override
    public void onPageScrollStateChanged(int state) {
    }


    private void sumbitQuestions() {

        if (com.isNetworkAvailable()) {
            progressDialog.show();
            JSONObject jsonObject1 = new JSONObject();

            ApiInterface apiService = ApiClient1.getClient1(baseActivity, ConfigValues.baseUrlWithSlash()).create(ApiInterface.class);
            Call<ResponseBody> call = null;

            String survey_id = "";
            JSONObject question_answers = new JSONObject();
            JSONObject jsonObject = new JSONObject();
            try {
                jsonObject.put("survey_id", com.quesListPojoList.get(0).getQuestionnaire_id());
                survey_id = com.quesListPojoList.get(0).getQuestionnaire_id();
                JSONObject object = new JSONObject();
                if (com.sumbitAnsList.size() != 0) {
                    for (int i = 0; i < com.sumbitAnsList.size(); i++) {
                        object.put(com.sumbitAnsList.get(i).getId(), com.sumbitAnsList.get(i).getAnsId());
                    }
                } else {
                    com.showAlertDialogOK("Please Give Feedback");
                    progressDialog.dismiss();
                    return;
                }
//                AppLog.INSTANCE.d("rrttry", "onResponse:  " + object.toString());
                jsonObject.put("question_answers", object.toString());
                question_answers = object;
            } catch (JSONException exception) {
                exception.printStackTrace();
            }

            if (!TextUtils.isEmpty(survey_id) && !TextUtils.isEmpty(question_answers.toString())) {
                RequestBody body = RequestBody.create(MediaType.parse("application/json"), jsonObject.toString());
                call = apiService.submitSurvey(comShare.getToken(), survey_id, question_answers);
                call.enqueue(new Callback<ResponseBody>() {
                    @Override
                    public void onResponse(Call<ResponseBody> call, Response<ResponseBody> response) {
//                    AppLog.INSTANCE.d("rrttry", "onResponse:  " + response.toString());

                        try {
                            progressDialog.dismiss();
                            if (response.code() == 400) {
                                JSONObject jsonObject = null;
                                try {
                                    jsonObject = new JSONObject(response.errorBody().string());

                                    String success = jsonObject.getString("success");
                                    if (success.equals("false")) {
                                        SessionExpired("Session Expired. Please Login ");
                                        //Set_Amplitude_Event~CAV
                                        AmplitudeUtils.setClassroomFeedbackSubmitFailedEvent(feedBackId,
                                                getIntent().getExtras().getString("owner_id", ""),
                                                Common_Functions.quesListPojoList.size() + "",
                                                "Session Expired. Please Login ");
                                    }
                                } catch (JSONException e) {
                                    e.printStackTrace();
                                    UpdateError();
                                } catch (IOException e) {
                                    e.printStackTrace();
                                    UpdateError();
                                }
                                return;
                            }


                            if (response.code() == 200) {
                                JSONObject jsonObject = new JSONObject(response.body().string());

                                if (jsonObject.has(baseActivity.getString(R.string.status))) {
                                    String status = jsonObject.getString(baseActivity.getString(R.string.status));

                                    if (status.equalsIgnoreCase(Constants.ErrorCode400) || status.equalsIgnoreCase(Constants.ErrorCode401)) {
                                        com.LoginExpired(jsonObject.getString(baseActivity.getString(R.string.message)));
                                        //Set_Amplitude_Event~CAV
                                        AmplitudeUtils.setClassroomFeedbackSubmitFailedEvent(feedBackId,
                                                getIntent().getExtras().getString("owner_id", ""),
                                                Common_Functions.quesListPojoList.size() + "",
                                                jsonObject.getString(baseActivity.getString(R.string.message)));
                                        return;
                                    }

                                }

                                String success = "true";
                                success = jsonObject.has("success") ? jsonObject.getString("success") : success;
                                if (success.equals("true")) {
                                    //Set_Amplitude_Event~CAV
                                    AmplitudeUtils.setClassroomFeedbackSubmitEvent(feedBackId,
                                            getIntent().getExtras().getString("owner_id", ""),
                                            Common_Functions.quesListPojoList.size() + "");
                                    com.showAlertDialogOK1(getResources().getString(R.string.kFeedbackSubmittedSuccesfully), "Survey");
                                    Common_Functions.UpdateSubmittedField(context, com.quesListPojoList.get(0).getQuestionnaire_id(), "Feedback");
                                } else {
                                    com.showAlertDialogOK(com.getString(R.string.strErrorMessage));

                                    //Set_Amplitude_Event~CAV
                                    AmplitudeUtils.setClassroomFeedbackSubmitFailedEvent(feedBackId,
                                            getIntent().getExtras().getString("owner_id", ""),
                                            Common_Functions.quesListPojoList.size() + "",
                                            jsonObject.getString(baseActivity.getString(R.string.strErrorMessage)));
                                }
                            }

                        } catch (Exception e) {
                            e.printStackTrace();
                            com.showAlertDialogOK(com.getString(R.string.strErrorMessage));

                            //Set_Amplitude_Event~CAV
                            AmplitudeUtils.setClassroomFeedbackSubmitFailedEvent(feedBackId,
                                    getIntent().getExtras().getString("owner_id", ""),
                                    Common_Functions.quesListPojoList.size() + "",
                                    com.getString(R.string.strErrorMessage));
                        }

                    }

                    @Override
                    public void onFailure(Call<ResponseBody> call, Throwable t) {
                        try {
                            progressDialog.dismiss();
                            com.showAlertDialogOK(com.getString(R.string.strErrorMessage));
                        } catch (Exception e) {
                            com.showAlertDialogOK(com.getString(R.string.strErrorMessage));
                        }

                        //Set_Amplitude_Event~CAV
                        AmplitudeUtils.setClassroomFeedbackSubmitFailedEvent(feedBackId,
                                getIntent().getExtras().getString("owner_id", ""),
                                Common_Functions.quesListPojoList.size() + "",
                                "API Failure");
                    }

                });
            } else {
                progressDialog.dismiss();
                com.showAlertDialogOK("Invalid data to post");
            }
        } else {
            progressDialog.dismiss();
            com.showAlertDialogOK("No Internet Connectivity");
        }

    }

    private void SessionExpired(String message) {
        com.LoginExpired(message);
    }

    private void UpdateError() {
        com.showAlertDialogOK(getResources().getString(R.string.err_msg));
    }

    public void showTestExitDialog(Activity activity) {
        final Dialog dialog = new Dialog(context);

        try {
            dialog.requestWindowFeature(Window.FEATURE_NO_TITLE);
            dialog.setContentView(R.layout.custom_alert);
            dialog.getWindow().setLayout(com.getWidth() - 40, LinearLayout.LayoutParams.WRAP_CONTENT);
            dialog.getWindow().setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
            LinearLayout linearLayoutYesNo = dialog.findViewById(R.id.linearLayout_CustomAlert_YesNo);
            LinearLayout linearLayoutOK = dialog.findViewById(R.id.linearLayout_CustomAlert_OK);
            TextView txtCustomAlert_Heading = dialog.findViewById(R.id.txt_CustomAlert_Heading);
            TextView txtCustomAlert_Message = dialog.findViewById(R.id.txt_CustomAlert_Message);
            TextView txtCustomAlert_Yes = dialog.findViewById(R.id.txt_CustomAlert_Yes);
            TextView txt_CustomAlert_No = dialog.findViewById(R.id.txt_CustomAlert_No);
            txt_CustomAlert_No.setText("No");
            txtCustomAlert_Yes.setText("Yes");
            txtCustomAlert_Heading.setText(getString(R.string.app_name_override) + " " + getString(R.string.strAlertTitle));

            txtCustomAlert_Message.setText(context.getResources().getString(R.string.kHomeFeedbackBack));
            linearLayoutYesNo.setVisibility(View.VISIBLE);
            linearLayoutOK.setVisibility(View.GONE);

            txtCustomAlert_Yes.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    activity.finish();
                    //Set_Amplitude_Event~CAV
                    AmplitudeUtils.setClassroomFeedbackSubmitFailedEvent(feedBackId,
                            getIntent().getExtras().getString("owner_id", ""),
                            Common_Functions.quesListPojoList.size() + "",
                            "Back button clicked!");
                }
            });

            txt_CustomAlert_No.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    dialog.dismiss();
                }
            });
            dialog.setCancelable(false);
            dialog.setCanceledOnTouchOutside(false);
            dialog.show();

        } catch (Exception exception) {
            exception.printStackTrace();
        }

    }

    @Override
    public void onBackPressed() {
        super.onBackPressed();
        showTestExitDialog(QuestionsActivity.this);
    }
}
