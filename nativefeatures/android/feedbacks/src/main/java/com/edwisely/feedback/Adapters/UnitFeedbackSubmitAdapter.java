package com.edwisely.feedback.Adapters;

import android.annotation.SuppressLint;
import android.graphics.Color;
import android.view.LayoutInflater;
import android.view.MotionEvent;
import android.view.View;

import com.edwisely.core.utils.BrandTheme;
import android.view.ViewGroup;

import androidx.annotation.NonNull;
import androidx.recyclerview.widget.RecyclerView;

import java.util.ArrayList;
import java.util.List;

import com.edwisely.feedback.base.BaseActivity;
import com.edwisely.feedback.databinding.UnitFeedbackSubmitItemBinding;
import com.edwisely.feedback.pojos.UnitFeedbackQuestionItem;

/**
 * Created by vengat_tfe
 */
public class UnitFeedbackSubmitAdapter extends RecyclerView.Adapter<UnitFeedbackSubmitAdapter.ViewHolder> {

    private ArrayList<UnitFeedbackQuestionItem> items;

    public interface ListActionListener {
        void onClickRating(int position, int value);
    }

    public void setData(List<UnitFeedbackQuestionItem> items) {
        this.items = new ArrayList<>();
        this.items.addAll(items);
        notifyDataSetChanged();
    }

    BaseActivity baseActivity;
    boolean canPostFeedback;
    ListActionListener listActionListener;

    public UnitFeedbackSubmitAdapter(BaseActivity baseActivity, ArrayList<UnitFeedbackQuestionItem> models,
                                     boolean canPostFeedback, ListActionListener listActionListener) {
        this.items = models;
        this.baseActivity = baseActivity;
        this.canPostFeedback = canPostFeedback;
        this.listActionListener = listActionListener;
    }

    // inflates the cell layout from xml when needed
    @NonNull
    @Override
    public ViewHolder onCreateViewHolder(@NonNull ViewGroup parent, int viewType) {
        return new ViewHolder(UnitFeedbackSubmitItemBinding.inflate(LayoutInflater.from(baseActivity), parent, false),
                listActionListener);
    }

    // binds the data to the textview in each cell
    @SuppressLint("ClickableViewAccessibility")
    @Override
    public void onBindViewHolder(ViewHolder holder, int position) {
        UnitFeedbackQuestionItem item = items.get(position);

        holder.binding.tvQues.setText(item.getQuestion());

        holder.binding.ratingBarFeedback.setNumberOfStars(item.getMaxScale());
        BrandTheme.tintRatingBar(holder.binding.ratingBarFeedback);

        double ratingValue;
        if (item.getValue() instanceof String)
            ratingValue = 0;
        else
            ratingValue = (double) item.getValue();

        holder.binding.ratingBarFeedback.setRating((float) ratingValue);

        holder.binding.ratingBarFeedback.setTag((int) ratingValue);

        if (item.getSubmissionCount() < 2 && canPostFeedback) {
            holder.binding.ratingBarFeedback.setOnTouchListener(new View.OnTouchListener() {
                @Override
                public boolean onTouch(View v, MotionEvent event) {
                    return false;
                }
            });
            holder.binding.ratingBarFeedback.setAlpha(1);
        } else {
            holder.binding.ratingBarFeedback.setOnTouchListener(new View.OnTouchListener() {
                @Override
                public boolean onTouch(View v, MotionEvent event) {
                    return true;
                }
            });
            if (item.getSubmissionCount() > 0)
                holder.binding.ratingBarFeedback.setAlpha(.7f);
            else
                holder.binding.ratingBarFeedback.setAlpha(.4f);
        }
    }

    // total number of cells
    @Override
    public int getItemCount() {
        return items.size();
    }

    // stores and recycles views as they are scrolled off screen
    public static class ViewHolder extends RecyclerView.ViewHolder {

        UnitFeedbackSubmitItemBinding binding;

        ListActionListener listActionListener;

        public ViewHolder(UnitFeedbackSubmitItemBinding binding, ListActionListener listActionListener) {
            super(binding.getRoot());
            this.binding = binding;
            this.listActionListener = listActionListener;

            binding.ratingBarFeedback.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    if (listActionListener != null) {
                        int existingValue = (int) binding.ratingBarFeedback.getTag();
                        if (existingValue != (int) binding.ratingBarFeedback.getRating()) {
                            listActionListener.onClickRating(getAdapterPosition(),
                                    (int) binding.ratingBarFeedback.getRating());
                        }
                    }
                }
            });
        }
    }

    public UnitFeedbackQuestionItem getItem(int id) {
        return items.get(id);
    }
}