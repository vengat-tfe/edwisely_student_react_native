package com.edwisely.feedback.Adapters;

import android.graphics.Color;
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
import com.edwisely.feedback.databinding.SemesterFeedbackListItemBinding;
import com.edwisely.feedback.pojos.SemesterFeedbackListModel;

/**
 * Created by vengat_tfe
 */
public class SemesterFeedbackListAdapter extends RecyclerView.Adapter<SemesterFeedbackListAdapter.ViewHolder> {

    private ArrayList<SemesterFeedbackListModel> items;

    public interface ListActionListener {
        void onClickStart(int position);
    }

    public void setData(List<SemesterFeedbackListModel> items) {
        this.items = new ArrayList<>();
        this.items.addAll(items);
        notifyDataSetChanged();
    }

    BaseActivity baseActivity;

    ListActionListener listActionListener;

    public SemesterFeedbackListAdapter(BaseActivity baseActivity, ArrayList<SemesterFeedbackListModel> models,
                                       ListActionListener listActionListener) {
        this.items = models;
        this.baseActivity = baseActivity;
        this.listActionListener = listActionListener;
    }

    // inflates the cell layout from xml when needed
    @NonNull
    @Override
    public ViewHolder onCreateViewHolder(@NonNull ViewGroup parent, int viewType) {
        return new ViewHolder(SemesterFeedbackListItemBinding.inflate(LayoutInflater.from(baseActivity), parent, false),
                listActionListener);
    }

    // binds the data to the textview in each cell
    @Override
    public void onBindViewHolder(ViewHolder holder, int position) {
        SemesterFeedbackListModel item = items.get(position);

        holder.binding.tvTitle.setText(item.getTitle());
        BrandTheme.tintButton(holder.binding.tvStart);
        // description is optional (the activity-wall / dashboard card sends only id/title/submitted),
        // so guard against null — Html.fromHtml(null) throws an NPE.
        String desc = item.getDescription();
        if (desc == null || desc.isEmpty()) {
            holder.binding.tvDesc.setVisibility(View.GONE);
        } else {
            holder.binding.tvDesc.setVisibility(View.VISIBLE);
            holder.binding.tvDesc.setText(Html.fromHtml(desc));
        }

        holder.binding.tvStatus.setVisibility(View.GONE);
        holder.binding.tvStart.setVisibility(View.GONE);
        if (item.getSubmitted() == 1) {
            holder.binding.tvStatus.setVisibility(View.VISIBLE);
            holder.binding.tvStatus.setText("Submitted");
            holder.binding.lContent.setBackgroundColor(Color.parseColor("#F4F4F4"));
        } else {
            if (isStartClickable(position)) {
                holder.binding.tvStart.setVisibility(View.VISIBLE);
            } else {
                holder.binding.tvStatus.setVisibility(View.VISIBLE);
                holder.binding.tvStatus.setText("Not submitted");
            }
            holder.binding.lContent.setBackgroundColor(Color.parseColor("#FFFFFF"));
        }
    }

    private boolean isStartClickable(int position) {
        for (int i = 0; i < items.size(); i++) {
            if (items.get(i).getSubmitted() == 0) {
                return i == position;
            }
        }
        return false;
    }

    // total number of cells
    @Override
    public int getItemCount() {
        return items.size();
    }

    // stores and recycles views as they are scrolled off screen
    public static class ViewHolder extends RecyclerView.ViewHolder implements View.OnClickListener {

        SemesterFeedbackListItemBinding binding;

        ListActionListener listActionListener;

        public ViewHolder(SemesterFeedbackListItemBinding binding, ListActionListener listActionListener) {
            super(binding.getRoot());
            this.binding = binding;
            this.listActionListener = listActionListener;

            binding.tvStart.setOnClickListener(this);
        }

        @Override
        public void onClick(View view) {
            if (view == binding.tvStart) {
                if (listActionListener != null)
                    listActionListener.onClickStart(getAdapterPosition());
            }
        }
    }

    public SemesterFeedbackListModel getItem(int id) {
        return items.get(id);
    }
}