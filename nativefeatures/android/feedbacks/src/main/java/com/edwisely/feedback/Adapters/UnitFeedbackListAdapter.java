package com.edwisely.feedback.Adapters;

import android.text.Html;
import android.view.LayoutInflater;
import android.view.View;

import com.edwisely.core.utils.BrandTheme;
import android.view.ViewGroup;

import androidx.annotation.NonNull;
import androidx.recyclerview.widget.RecyclerView;

import java.util.ArrayList;
import java.util.List;

import com.edwisely.feedback.base.BaseActivity;
import com.edwisely.core.utils.Common_Functions;
import com.edwisely.core.utils.DialogUtils;
import com.edwisely.feedback.databinding.UnitFeedbackListItemBinding;
import com.edwisely.feedback.pojos.UnitFeedbackModel;

/**
 * Created by vengat_tfe
 */
public class UnitFeedbackListAdapter extends RecyclerView.Adapter<UnitFeedbackListAdapter.ViewHolder> {

    private ArrayList<UnitFeedbackModel> items;

    public interface ListActionListener {
        void onClickGiveFeedback(int position, boolean canPostFeedback);
    }

    public void setData(List<UnitFeedbackModel> items) {
        this.items = new ArrayList<>();
        this.items.addAll(items);
        notifyDataSetChanged();
    }

    BaseActivity baseActivity;

    ListActionListener listActionListener;

    public UnitFeedbackListAdapter(BaseActivity baseActivity, ArrayList<UnitFeedbackModel> models,
                                   ListActionListener listActionListener) {
        this.items = models;
        this.baseActivity = baseActivity;
        this.listActionListener = listActionListener;
    }

    // inflates the cell layout from xml when needed
    @NonNull
    @Override
    public ViewHolder onCreateViewHolder(@NonNull ViewGroup parent, int viewType) {
        return new ViewHolder(UnitFeedbackListItemBinding.inflate(LayoutInflater.from(baseActivity), parent, false),
                listActionListener);
    }

    // binds the data to the textview in each cell
    @Override
    public void onBindViewHolder(@NonNull ViewHolder holder, int position) {
        UnitFeedbackModel item = items.get(position);

        String startDate = DialogUtils.getDateStringFromMS(
                DialogUtils.getMSfromDate(item.getStartTime(), "yyyy-MM-dd HH:mm:ss"),
                "EEE, dd MMM yyyy hh:mm aa");
        String endDate = DialogUtils.getDateStringFromMS(
                DialogUtils.getMSfromDate(item.getDoe(), "yyyy-MM-dd HH:mm:ss"),
                "EEE, dd MMM yyyy hh:mm aa");

        String title = Common_Functions.getString1stLetterCaps(item.getFeedbackName());
        String facultyName = "by : "+Common_Functions.getString1stLetterCaps(item.getFacultyName());
        String quesCount = "Questions : "+item.getQuestions().size();

        holder.binding.tvFeedbackTitle.setText(Html.fromHtml(title));
        holder.binding.tvNoQuestions.setText(quesCount);
        holder.binding.tvFromDate.setText(startDate);
        holder.binding.tvToDate.setText(endDate);

        holder.binding.tvGiveFeedback.setTag(item.isCanPostFeedback());
        BrandTheme.tintButton(holder.binding.tvGiveFeedback);

        if(item.isCanPostFeedback())
            holder.binding.tvGiveFeedback.setText("Give Feedback");
        else
            holder.binding.tvGiveFeedback.setText("View Feedback");
    }

    // total number of cells
    @Override
    public int getItemCount() {
        return items.size();
    }

    // stores and recycles views as they are scrolled off screen
    public static class ViewHolder extends RecyclerView.ViewHolder implements View.OnClickListener {

        UnitFeedbackListItemBinding binding;

        ListActionListener listActionListener;

        public ViewHolder(UnitFeedbackListItemBinding binding, ListActionListener listActionListener) {
            super(binding.getRoot());
            this.binding = binding;
            this.listActionListener = listActionListener;

            binding.tvGiveFeedback.setOnClickListener(this);
        }

        @Override
        public void onClick(View view) {
            if (view == binding.tvGiveFeedback) {
                if (listActionListener != null)
                {
                    boolean canPostFeedback = (boolean) binding.tvGiveFeedback.getTag();
                    listActionListener.onClickGiveFeedback(getBindingAdapterPosition(), canPostFeedback);
                }
            }
        }
    }

    public UnitFeedbackModel getItem(int id) {
        return items.get(id);
    }
}