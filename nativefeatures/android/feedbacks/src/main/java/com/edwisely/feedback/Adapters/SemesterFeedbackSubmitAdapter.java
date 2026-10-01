package com.edwisely.feedback.Adapters;

import android.annotation.SuppressLint;
import android.os.Handler;
import android.text.Editable;
import android.text.Html;
import android.text.TextWatcher;
import com.edwisely.core.utils.AppLog;
import android.view.KeyEvent;
import android.view.LayoutInflater;
import android.view.View;

import com.edwisely.core.utils.BrandTheme;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.widget.EditText;
import android.widget.TextView;

import androidx.annotation.NonNull;
import androidx.recyclerview.widget.GridLayoutManager;
import androidx.recyclerview.widget.LinearLayoutManager;
import androidx.recyclerview.widget.RecyclerView;

import com.google.android.material.slider.Slider;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

import com.edwisely.feedback.Activities.SemesterFeedbackSubmitActivity;
import com.edwisely.feedback.base.BaseActivity;
import com.edwisely.feedback.databinding.SemesterFeedbackSubmitItemBinding;
import com.edwisely.feedback.pojos.SemesterFeedbackQuesModel;
import com.edwisely.feedback.pojos.SemesterFeedbackQuesOptions;

/**
 * Created by vengat_tfe
 */
public class SemesterFeedbackSubmitAdapter extends RecyclerView.Adapter<SemesterFeedbackSubmitAdapter.ViewHolder> {

    private ArrayList<SemesterFeedbackQuesModel> items;

    public interface ListActionListener {
        void onClickRating(int position, int value);

        void onEnterAnswer(int position, EditText etValue);

        void onClickRadioButton(int position, int value);
    }

    public void setData(List<SemesterFeedbackQuesModel> items) {
        this.items = new ArrayList<>();
        this.items.addAll(items);
        notifyDataSetChanged();
    }

    BaseActivity baseActivity;

    int maxRatingValue;
    boolean isStartRating;
    SemesterFeedbackSubmitActivity semesterFeedbackSubmitActivity;

    ListActionListener listActionListener;

    public SemesterFeedbackSubmitAdapter(BaseActivity baseActivity, ArrayList<SemesterFeedbackQuesModel> models,
                                         int maxRating, ListActionListener listActionListener) {
        this.items = models;
        this.baseActivity = baseActivity;
        this.semesterFeedbackSubmitActivity = (SemesterFeedbackSubmitActivity) baseActivity;
        maxRatingValue = maxRating;
        this.isStartRating = maxRating <= 5;
        this.listActionListener = listActionListener;
    }

    // inflates the cell layout from xml when needed
    @NonNull
    @Override
    public ViewHolder onCreateViewHolder(@NonNull ViewGroup parent, int viewType) {
        return new ViewHolder(SemesterFeedbackSubmitItemBinding.inflate(LayoutInflater.from(baseActivity), parent, false),
                listActionListener);
    }

    // binds the data to the textview in each cell
    @Override
    public void onBindViewHolder(ViewHolder holder, int position) {
        SemesterFeedbackQuesModel item = items.get(position);

        holder.binding.tvQues.setText(Html.fromHtml(item.getName()));

        holder.binding.tvLegend.setVisibility(View.GONE);

        if (item.getOptions() != null) {
            StringBuilder legend = new StringBuilder();
            for (int i = 0; i < item.getOptions().size(); i++) {
                if (legend.length() > 0)
                    legend.append("\n");
                legend.append(item.getOptions().get(i).getName());
            }
            if (legend.length() > 0 && item.getType() != 2) {
                holder.binding.tvLegend.setVisibility(View.VISIBLE);
                holder.binding.tvLegend.setText(legend);
            }
        }

        holder.binding.ratingBarFeedback.setVisibility(View.GONE);
        holder.binding.slider.setVisibility(View.GONE);
        BrandTheme.tintRatingBar(holder.binding.ratingBarFeedback);
        BrandTheme.tintSlider(holder.binding.slider);

        holder.binding.llRating.setVisibility(View.GONE);
        holder.binding.etAnswer.setVisibility(View.GONE);
        holder.binding.rvRadioButtons.setVisibility(View.GONE);
        if (item.getType() == 0) {
            holder.binding.llRating.setVisibility(View.VISIBLE);
            if (isStartRating) {
                holder.binding.tvTooltip.setVisibility(View.GONE);
                holder.binding.ratingBarFeedback.setVisibility(View.VISIBLE);
                holder.binding.ratingBarFeedback.setNumberOfStars(maxRatingValue);
                holder.binding.ratingBarFeedback.setRating(item.getRating());
            } else {
                holder.binding.slider.setVisibility(View.VISIBLE);
                holder.binding.slider.setValueTo(maxRatingValue);
                holder.binding.slider.setValue(item.getRating());
            }
        } else if (item.getType() == 1) {
            holder.binding.etAnswer.setVisibility(View.VISIBLE);
            if (semesterFeedbackSubmitActivity.editTexts != null) {
                EditText editText = semesterFeedbackSubmitActivity.editTexts.get(item.getId() + "");
                if (editText != null) {
                    holder.binding.etAnswer.setText(editText.getText().toString().trim());
                    holder.binding.etAnswer.setSelection(editText.getText().toString().trim().length());
                }
            }
        } else if (item.getType() == 2) {
            holder.binding.rvRadioButtons.setVisibility(View.VISIBLE);
            SemesterFeedbackSubmitRadioAdapter adapter = new SemesterFeedbackSubmitRadioAdapter(baseActivity,
                    (ArrayList<SemesterFeedbackQuesOptions>) item.getOptions(), position,
                    new SemesterFeedbackSubmitRadioAdapter.GridActionListener() {
                        @Override
                        public void onClickRadioButton(SemesterFeedbackSubmitRadioAdapter adapter,
                                                       int questionPosition, int clickedPosition, int value) {
                            ArrayList<SemesterFeedbackQuesOptions> options = (ArrayList<SemesterFeedbackQuesOptions>) items.get(questionPosition).getOptions();
                            for (int i = 0; i < options.size(); i++) {
                                options.get(i).setSelected(false);
                                if (i == clickedPosition)
                                    options.get(clickedPosition).setSelected(true);
                            }
                            items.get(questionPosition).setOptions(options);
//                            adapter.setData(options);

                            if (listActionListener != null)
                                listActionListener.onClickRadioButton(questionPosition, value);
                        }
                    });
            holder.binding.rvRadioButtons.setLayoutManager(new GridLayoutManager(baseActivity.context, 2));
            holder.binding.rvRadioButtons.setAdapter(adapter);
        }

        if (position == items.size() - 1) {
            holder.binding.etAnswer.setImeOptions(EditorInfo.IME_ACTION_DONE);
        } else {
            holder.binding.etAnswer.setImeOptions(EditorInfo.IME_ACTION_NEXT);
        }
    }

    // total number of cells
    @Override
    public int getItemCount() {
        return items.size();
    }

    // stores and recycles views as they are scrolled off screen
    public static class ViewHolder extends RecyclerView.ViewHolder {

        SemesterFeedbackSubmitItemBinding binding;

        ListActionListener listActionListener;

        public ViewHolder(SemesterFeedbackSubmitItemBinding binding, ListActionListener listActionListener) {
            super(binding.getRoot());
            this.binding = binding;
            this.listActionListener = listActionListener;

            binding.tvTooltip.setVisibility(View.INVISIBLE);

            AppLog.INSTANCE.i("USE_", getAdapterPosition() + "---");

            binding.ratingBarFeedback.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    if (listActionListener != null)
                        listActionListener.onClickRating(getAdapterPosition(), (int) binding.ratingBarFeedback.getRating());
                }
            });

            binding.slider.addOnSliderTouchListener(new Slider.OnSliderTouchListener() {
                @SuppressLint("RestrictedApi")
                @Override
                public void onStartTrackingTouch(@NonNull Slider slider) {
                }

                @SuppressLint("RestrictedApi")
                @Override
                public void onStopTrackingTouch(@NonNull Slider slider) {
                    if (listActionListener != null)
                        listActionListener.onClickRating(getAdapterPosition(), (int) binding.slider.getValue());
                }
            });

            binding.slider.addOnChangeListener(new Slider.OnChangeListener() {
                @SuppressLint("RestrictedApi")
                @Override
                public void onValueChange(@NonNull Slider slider, float value, boolean fromUser) {
                    binding.tvTooltip.setText(String.valueOf(Math.round(value)));
                    if (Math.round(value) == 0)
                        binding.tvTooltip.setVisibility(View.INVISIBLE);
                    else
                        binding.tvTooltip.setVisibility(View.VISIBLE);
                    new Handler().post(new Runnable() {
                        @Override
                        public void run() {
                            updateValueLabelPosition();
                        }
                    });
                }
            });
            binding.etAnswer.setOnFocusChangeListener(new View.OnFocusChangeListener() {
                @Override
                public void onFocusChange(View v, boolean hasFocus) {
                    if (listActionListener != null)
                        listActionListener.onEnterAnswer(getAdapterPosition(), binding.etAnswer);
                }
            });
            binding.etAnswer.setOnEditorActionListener(new TextView.OnEditorActionListener() {
                @Override
                public boolean onEditorAction(TextView v, int actionId, KeyEvent event) {
                    if (listActionListener != null)
                        listActionListener.onEnterAnswer(getAdapterPosition(), binding.etAnswer);
                    return false;
                }
            });
            binding.etAnswer.addTextChangedListener(new TextWatcher() {
                @Override
                public void beforeTextChanged(CharSequence s, int start, int count, int after) {

                }

                @Override
                public void onTextChanged(CharSequence s, int start, int before, int count) {

                }

                @Override
                public void afterTextChanged(Editable s) {
                    EditText et = binding.etAnswer;
                    int length = et.getText().toString().trim().length();
                    if (length <= 1) {
                        //This will be use full while focusListener, Done Listener not triggered
                        if (listActionListener != null)
                            listActionListener.onEnterAnswer(getAdapterPosition(), binding.etAnswer);
                    }
                }
            });
        }

        private void updateValueLabelPosition() {
            float valueRangeSize = binding.slider.getValueTo() - binding.slider.getValueFrom();
            float valuePercent = (binding.slider.getValue() - binding.slider.getValueFrom()) / valueRangeSize;
            float valueXDistance = valuePercent * binding.slider.getTrackWidth();
            float offset = binding.slider.getX() + binding.slider.getTrackSidePadding() - ((float) binding.tvTooltip.getWidth() / 2);
            binding.tvTooltip.setX(valueXDistance + offset);
        }
    }

    public SemesterFeedbackQuesModel getItem(int id) {
        return items.get(id);
    }
}