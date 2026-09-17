package com.edwisely.coursereg.Adapters;

import android.content.Context;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;

import androidx.annotation.NonNull;
import androidx.recyclerview.widget.RecyclerView;

import java.util.ArrayList;
import java.util.List;

import com.edwisely.coursereg.Model.courseregistation.Subject;
import com.edwisely.coursereg.databinding.DashboardCourseSubjectsItemBinding;

/**
 * Created by vengat_tfe
 */
public class DashboardEnrolledSubjectListAdapter extends RecyclerView.Adapter<DashboardEnrolledSubjectListAdapter.ViewHolder> {

    Context baseActivity;
    ArrayList<Subject> items;

    YourListItemClickListener listItemClickListener;

    public DashboardEnrolledSubjectListAdapter(Context baseActivity,
                                               ArrayList<Subject> models,
                                               YourListItemClickListener listItemClickListener) {
        this.baseActivity = baseActivity;
        this.items = models;
        this.listItemClickListener = listItemClickListener;
    }

    @NonNull
    @Override
    public ViewHolder onCreateViewHolder(@NonNull ViewGroup parent, int viewType) {
        return new ViewHolder(DashboardCourseSubjectsItemBinding.inflate(LayoutInflater.from(baseActivity), parent, false));
    }

    @Override
    public void onBindViewHolder(@NonNull ViewHolder holder, int position) {
        Subject item = items.get(position);

        holder.binding.tvSubjectName.setText(item.getSubject_name());
        holder.binding.tvFacultyName.setText(item.getFaculty_name().replace(",", "/"));
        if (position == items.size() - 1)
            holder.binding.viewLine.setVisibility(View.GONE);
        else
            holder.binding.viewLine.setVisibility(View.VISIBLE);
    }

    @Override
    public int getItemCount() {
        return items.size();
    }

    public static class ViewHolder extends RecyclerView.ViewHolder {

        DashboardCourseSubjectsItemBinding binding;

        public ViewHolder(DashboardCourseSubjectsItemBinding binding) {
            super(binding.getRoot());
            this.binding = binding;
        }
    }

    public Subject getItem(int id) {
        return items.get(id);
    }

    public void setData(List<Subject> items) {
        this.items = new ArrayList<>();
        this.items.addAll(items);
        notifyDataSetChanged();
    }

    public interface YourListItemClickListener {
        void onClickLeastListItem(int position);
    }
}