package com.edwisely.feedback.Adapters;

import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;

import androidx.annotation.NonNull;
import androidx.recyclerview.widget.RecyclerView;

import java.util.ArrayList;
import java.util.List;

import com.edwisely.feedback.base.BaseActivity;
import com.edwisely.feedback.databinding.SemesterFeedbackSubmitRadioItemBinding;
import com.edwisely.feedback.pojos.SemesterFeedbackQuesOptions;

/**
 * Created by vengat_tfe
 */
public class SemesterFeedbackSubmitRadioAdapter extends RecyclerView.Adapter<SemesterFeedbackSubmitRadioAdapter.ViewHolder> {

    private ArrayList<SemesterFeedbackQuesOptions> items;

    public interface GridActionListener {
        void onClickRadioButton(SemesterFeedbackSubmitRadioAdapter adapter,
                                int questionPosition, int clickedPosition, int value);
    }

    public void setData(List<SemesterFeedbackQuesOptions> items) {
        this.items = new ArrayList<>();
        this.items.addAll(items);
        notifyDataSetChanged();
    }

    BaseActivity baseActivity;
    int questionPosition;

    GridActionListener gridActionListener;

    public SemesterFeedbackSubmitRadioAdapter(BaseActivity baseActivity,
                                              ArrayList<SemesterFeedbackQuesOptions> models,
                                              int questionPosition,
                                              GridActionListener gridActionListener) {
        this.items = models;
        this.baseActivity = baseActivity;
        this.questionPosition = questionPosition;
        this.gridActionListener = gridActionListener;
    }

    // inflates the cell layout from xml when needed
    @NonNull
    @Override
    public ViewHolder onCreateViewHolder(@NonNull ViewGroup parent, int viewType) {
        return new ViewHolder(SemesterFeedbackSubmitRadioItemBinding.inflate(LayoutInflater.from(baseActivity),
                parent, false), gridActionListener, questionPosition, this);
    }

    // binds the data to the textview in each cell
    @Override
    public void onBindViewHolder(ViewHolder holder, int position) {
        SemesterFeedbackQuesOptions item = items.get(position);

        holder.binding.rb.setText(item.getName());
        holder.binding.rb.setTag(item.getId());

        holder.binding.rb.setChecked(item.isSelected());
    }

    // total number of cells
    @Override
    public int getItemCount() {
        return items.size();
    }

    // stores and recycles views as they are scrolled off screen
    public static class ViewHolder extends RecyclerView.ViewHolder {

        SemesterFeedbackSubmitRadioItemBinding binding;

        GridActionListener gridActionListener;
        int questionPosition;
        SemesterFeedbackSubmitRadioAdapter adapter;

        public ViewHolder(SemesterFeedbackSubmitRadioItemBinding binding,
                          GridActionListener gridActionListener, int questionPosition,
                          SemesterFeedbackSubmitRadioAdapter adapter) {
            super(binding.getRoot());
            this.binding = binding;
            this.gridActionListener = gridActionListener;
            this.questionPosition = questionPosition;
            this.adapter = adapter;

            binding.rb.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    if (gridActionListener != null)
                        gridActionListener.onClickRadioButton(adapter, questionPosition, getAdapterPosition(), (int) binding.rb.getTag());
                }
            });
        }
    }

    public SemesterFeedbackQuesOptions getItem(int id) {
        return items.get(id);
    }
}