package com.edwisely.coursereg.Adapters.courseregistration

import android.content.Context
import android.view.LayoutInflater
import android.view.ViewGroup
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.edwisely.coursereg.Model.courseregistation.SubjectWithSections
import com.edwisely.coursereg.databinding.CourseRegistrationEnrollGrpSubjectItemBinding

class CourseRegEnrollGroupSubjectAdapter(
    private var list: ArrayList<SubjectWithSections>?
) : RecyclerView.Adapter<CourseRegEnrollGroupSubjectAdapter.CourseEnrollAdapterViewHolder>() {
    fun updateData(data: List<SubjectWithSections>) {
        this.list?.clear()
        data.let { this.list?.addAll(it) }
        notifyDataSetChanged()
    }

    fun clearData() {
        this.list?.clear()
        notifyDataSetChanged()
    }

    inner class CourseEnrollAdapterViewHolder(
        private val binding: CourseRegistrationEnrollGrpSubjectItemBinding, val context: Context
    ) : RecyclerView.ViewHolder(binding.root) {

        fun bind(item: SubjectWithSections, pos: Int) {
            binding.tvSubjectName.text = item.subjectData.subject_name
            val adapter = CourseRegEnrollGroupSubjectChildAdapter(ArrayList(item.sections))
            binding.rvFaculty.layoutManager = LinearLayoutManager(context)
            binding.rvFaculty.adapter = adapter
        }
    }

    override fun onCreateViewHolder(
        parent: ViewGroup, viewType: Int
    ): CourseEnrollAdapterViewHolder {
        return CourseEnrollAdapterViewHolder(
            CourseRegistrationEnrollGrpSubjectItemBinding.inflate(
            LayoutInflater.from(parent.context),
            parent,
            false
        ), parent.context)
    }

    override fun getItemCount(): Int = list?.size ?: 0
    override fun onBindViewHolder(holder: CourseEnrollAdapterViewHolder, position: Int) {
        list?.get(position)?.let { holder.bind(it, position) }
    }
}