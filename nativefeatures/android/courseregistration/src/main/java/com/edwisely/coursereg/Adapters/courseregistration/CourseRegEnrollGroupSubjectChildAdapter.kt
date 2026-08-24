package com.edwisely.coursereg.Adapters.courseregistration

import android.content.Context
import android.graphics.Color
import android.view.LayoutInflater
import android.view.ViewGroup
import androidx.recyclerview.widget.RecyclerView
import com.edwisely.coursereg.Model.courseregistation.Section
import com.edwisely.coursereg.databinding.CourseRegistrationEnrollGrpSubFacultyItemBinding
import com.edwisely.coursereg.utils.Common_SharedPreferences

class CourseRegEnrollGroupSubjectChildAdapter(
    private var list: ArrayList<Section>?
) :
    RecyclerView.Adapter<CourseRegEnrollGroupSubjectChildAdapter.CourseEnrollSubItemAdapterViewHolder>() {
    fun updateData(data: List<Section>) {
        this.list?.clear()
        data.let { this.list?.addAll(it) }
        notifyDataSetChanged()
    }

    fun clearData() {
        this.list?.clear()
        notifyDataSetChanged()
    }

    inner class CourseEnrollSubItemAdapterViewHolder(
        private val binding: CourseRegistrationEnrollGrpSubFacultyItemBinding,
        val context: Context
    ) : RecyclerView.ViewHolder(binding.root) {

        fun bind(item: Section, pos: Int) {
            binding.tvFacultyName.text = item.faculty_names.replace(",", "/")
            var availableSlots = item.getSlotCount(Common_SharedPreferences.readStudentBandId().toString())
            availableSlots = item.remaining_slots_count
            val availableSlotsStr =
                if (availableSlots == 1) "$availableSlots slot" else "$availableSlots slots"
            binding.tvSlotCount.text = availableSlotsStr

            if (availableSlots >= 1) {
                binding.tvFacultyName.setTextColor(Color.parseColor("#212B36"))
                binding.tvSlotCount.setTextColor(Color.parseColor("#1076D4"))
            } else {
                binding.tvFacultyName.setTextColor(Color.parseColor("#919EAB"))
                binding.tvSlotCount.setTextColor(Color.parseColor("#F44336"))
            }
        }
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): CourseEnrollSubItemAdapterViewHolder {
        return CourseEnrollSubItemAdapterViewHolder(
            CourseRegistrationEnrollGrpSubFacultyItemBinding.inflate(
            LayoutInflater.from(parent.context),
            parent,
            false
        ), parent.context)
    }

    override fun getItemCount(): Int = list?.size ?: 0
    override fun onBindViewHolder(holder: CourseEnrollSubItemAdapterViewHolder, position: Int) {
        list?.get(position)?.let { holder.bind(it, position) }
    }
}