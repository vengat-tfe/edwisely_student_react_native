package com.edwisely.coursereg.Adapters.courseregistration

import android.content.Context
import android.graphics.Color
import android.view.LayoutInflater
import android.view.ViewGroup
import androidx.databinding.DataBindingUtil
import androidx.recyclerview.widget.RecyclerView
import com.edwisely.coursereg.Model.courseregistation.Section
import com.edwisely.coursereg.R
import com.edwisely.coursereg.databinding.CourseRegistrationFacultySelectionSpinnerItemBinding
import com.edwisely.coursereg.utils.Common_SharedPreferences
import io.reactivex.subjects.PublishSubject

class CourseRegSelectionGroupSubjectChildAdapter(
    private var list: ArrayList<Section>?,
    private val parentPosition: Int,
    private val clickSubject: PublishSubject<Pair<Int, Int>>
) :
    RecyclerView.Adapter<CourseRegSelectionGroupSubjectChildAdapter.CourseFacultySelectionSpinnerItemAdapterViewHolder>() {
    fun updateData(data: List<Section>) {
        this.list?.clear()
        data.let { this.list?.addAll(it) }
        notifyDataSetChanged()
    }

    fun clearData() {
        this.list?.clear()
        notifyDataSetChanged()
    }

    inner class CourseFacultySelectionSpinnerItemAdapterViewHolder(
        private val binding: CourseRegistrationFacultySelectionSpinnerItemBinding,
        val context: Context
    ) : RecyclerView.ViewHolder(binding.root) {

        init{

        }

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

            binding.llFacultyRoot.tag = pos
            binding.llFacultyRoot.setOnClickListener {
                clickSubject.onNext(parentPosition to (it.tag as Int))
            }
        }
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): CourseFacultySelectionSpinnerItemAdapterViewHolder {
        val binding: CourseRegistrationFacultySelectionSpinnerItemBinding = DataBindingUtil.inflate(
            LayoutInflater.from(parent.context),
            R.layout.course_registration_faculty_selection_spinner_item,
            parent,
            false
        )
        return CourseFacultySelectionSpinnerItemAdapterViewHolder(binding, parent.context)
    }

    override fun getItemCount(): Int = list?.size ?: 0
    override fun onBindViewHolder(holder: CourseFacultySelectionSpinnerItemAdapterViewHolder, position: Int) {
        list?.get(position)?.let { holder.bind(it, position) }
    }
}