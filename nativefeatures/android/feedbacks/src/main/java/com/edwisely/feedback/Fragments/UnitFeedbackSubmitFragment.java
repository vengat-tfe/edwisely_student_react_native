package com.edwisely.feedback.Fragments;

import android.annotation.SuppressLint;
import android.content.Context;
import android.os.Bundle;
import android.text.Html;
import android.text.method.ScrollingMovementMethod;
import android.view.LayoutInflater;
import android.view.MotionEvent;
import android.view.View;

import com.edwisely.core.utils.BrandTheme;
import android.view.ViewGroup;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;

import com.google.gson.Gson;
import com.iarcuschin.simpleratingbar.SimpleRatingBar;

import com.edwisely.core.utils.Common_Functions;
import com.edwisely.core.utils.DialogUtils;
import com.edwisely.feedback.databinding.UnitFeedbackSubmitFragmentBinding;
import com.edwisely.feedback.pojos.UnitFeedbackQuestionItem;

/**
 * Created by vengat_tfe
 */
public class UnitFeedbackSubmitFragment extends BaseFragment {

    static String KEY_POSITION = "position";
    static String KEY_DATA = "data";
    static String KEY_CAN_SUBMIT = "can_submit";

    UnitFeedbackSubmitFragmentBinding binding;
    View view;

    boolean canSubmitFeedback = false;
    int position = 0;
    UnitFeedbackQuestionItem quesDetails;

    public static UnitFeedbackSubmitFragment getInstance(int position, UnitFeedbackQuestionItem item,
                                                         boolean canPostFeedback) {
        UnitFeedbackSubmitFragment fragment = new UnitFeedbackSubmitFragment();
        Bundle bundle = new Bundle();
        bundle.putInt(KEY_POSITION, position);
        bundle.putString(KEY_DATA, new Gson().toJson(item));
        bundle.putBoolean(KEY_CAN_SUBMIT, canPostFeedback);
        fragment.setArguments(bundle);

        return fragment;
    }

    @Nullable
    @Override
    public View onCreateView(@NonNull LayoutInflater inflater, @Nullable ViewGroup container, @Nullable Bundle savedInstanceState) {
        super.onCreateView(inflater, container, savedInstanceState);

        if (view == null) {
            binding = UnitFeedbackSubmitFragmentBinding.inflate(inflater, container, false);
            view = binding.getRoot();

            initializeView();
        }
        return view;
    }

    @SuppressLint("ClickableViewAccessibility")
    private void initializeView() {
        position = bundle.getInt(KEY_POSITION);
        String data = bundle.getString(KEY_DATA, "");
        canSubmitFeedback = bundle.getBoolean(KEY_CAN_SUBMIT, false);

        quesDetails = new Gson().fromJson(data, UnitFeedbackQuestionItem.class);

        if (quesDetails.getSubmissionCount() < 2 && canSubmitFeedback)
        {
            binding.tvSubmit.setVisibility(View.VISIBLE);
        }
        else
        {
            binding.tvSubmit.setVisibility(View.GONE);
            binding.ratingBarFeedback.setOnTouchListener(new View.OnTouchListener() {
                @Override
                public boolean onTouch(View v, MotionEvent event) {
                    return true;
                }
            });
        }

        String title = Common_Functions.getString1stLetterCaps(quesDetails.getQuestion());

        binding.tvFeedbackTitle.setText(Html.fromHtml(title));
        binding.tvFeedbackTitle.setMovementMethod(new ScrollingMovementMethod());
        binding.ratingBarFeedback.setNumberOfStars(quesDetails.getMaxScale());
        BrandTheme.tintRatingBar(binding.ratingBarFeedback);

        double ratingBarValue;
        if (quesDetails.getValue() instanceof String)
            ratingBarValue = 0;
        else
            ratingBarValue = (double) quesDetails.getValue();

        binding.ratingBarFeedback.setRating((float) ratingBarValue);

        binding.ratingBarFeedback.setOnRatingBarChangeListener(new SimpleRatingBar.OnRatingBarChangeListener() {
            @Override
            public void onRatingChanged(SimpleRatingBar simpleRatingBar, float rating, boolean fromUser) {

            }
        });

        BrandTheme.tintButton(binding.tvSubmit);
        binding.tvSubmit.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                if (quesDetails.getSubmissionCount() < 2) {
                    if (binding.ratingBarFeedback.getRating() == 0) {
                        DialogUtils.showToast(context, "Please give your rating!");
                    } else
                        submitListener.onClickFeedbackSubmit(position, quesDetails, (int) binding.ratingBarFeedback.getRating());
                }
            }
        });

    }

    public interface UnitFeedbackSubmitListener {
        void onClickFeedbackSubmit(int position, UnitFeedbackQuestionItem quesDetails, int value);

        void onClickSkip();
    }

    UnitFeedbackSubmitListener submitListener;

    @Override
    public void onAttach(@NonNull Context context) {
        super.onAttach(context);
        if (context instanceof UnitFeedbackSubmitListener) {
            submitListener = (UnitFeedbackSubmitListener) context;
        }
    }
}
