package com.edwisely.coursereg.Adapters.courseregistration

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.view.LayoutInflater
import android.view.View
import android.view.View.GONE
import android.view.View.VISIBLE
import android.view.ViewGroup
import androidx.core.content.ContextCompat
import androidx.core.widget.NestedScrollView
import androidx.databinding.DataBindingUtil
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.edwisely.coursereg.Model.courseregistation.GroupOfSubjectWithSections
import com.edwisely.coursereg.Model.courseregistation.SubjectWithSections
import com.edwisely.coursereg.R
import com.edwisely.coursereg.databinding.CourseRegistrationFacultySelectionItemBinding
import com.edwisely.coursereg.utils.DialogUtils
import io.reactivex.subjects.PublishSubject

@SuppressLint("CheckResult")
class CourseRegSelectionGroupSubjectAdapter(
    var list: ArrayList<SubjectWithSections>?,
    val nestedScrollView: NestedScrollView,
    val needCheckbox: Boolean,
    val parenGroupOfSubjectWithSections: GroupOfSubjectWithSections
//    private val parentPosition: Int,
//    private val onClickCheckBox: PublishSubject<Pair<Int, Int>>
) : RecyclerView.Adapter<CourseRegSelectionGroupSubjectAdapter.CourseFacultySelectionAdapterViewHolder>() {
    fun updateData(data: List<SubjectWithSections>) {
        this.list?.clear()
        data.let { this.list?.addAll(it) }
        notifyDataSetChanged()
    }

    fun clearData() {
        this.list?.clear()
        notifyDataSetChanged()
    }

    val childClickSubject: PublishSubject<Pair<Int, Int>> = PublishSubject.create()

    init {
        childClickSubject.subscribe { (parentPosition, childPosition) ->
            if (list?.get(parentPosition)?.bucketData?.bucket_available == 1
                && list?.get(parentPosition)?.bucketData?.bucket_is_elective == -1
            ) {
                for ((subjectIndex, subject) in list?.withIndex()!!) {
                    subject.checkBoxChecked=true
                    subject.selectedSection = null
                    for ((index, section) in subject.sections.withIndex()) {
                        if (index == childPosition) {
                            subject.sections[index].isSelected = 1
                            if (subject.sections[index].remaining_slots_count == 0) {
                                subject.showSlotHint = 1
                                subject.isOpenState = 1
                            } else {
                                subject.selectedSection = section
                                subject.showSlotHint = 0
                                subject.isOpenState = 0
                            }
                        } else subject.sections[index].isSelected = 0
                    }
                }
                notifyDataSetChanged()
            } else {
                list?.get(parentPosition)?.selectedSection = null
                for ((index, section) in list?.get(parentPosition)?.sections!!.withIndex()) {
                    if (index == childPosition) {
                        list?.get(parentPosition)?.sections!![index].isSelected = 1
//                    if(list?.get(parentPosition)?.sections!![index].getSlotCount(Common_SharedPreferences.readStudentBandId())==0)
                        if (list?.get(parentPosition)?.sections!![index].remaining_slots_count == 0) {
                            list?.get(parentPosition)?.showSlotHint = 1
                            list?.get(parentPosition)?.isOpenState = 1
                        } else {
                            list?.get(parentPosition)?.selectedSection = section
                            list?.get(parentPosition)?.showSlotHint = 0
                            list?.get(parentPosition)?.isOpenState = 0
                        }
                    } else list?.get(parentPosition)?.sections!![index].isSelected = 0
                }
                notifyItemChanged(parentPosition)
            }
        }
    }

    inner class CourseFacultySelectionAdapterViewHolder(
        private val binding: CourseRegistrationFacultySelectionItemBinding, val context: Context
    ) : RecyclerView.ViewHolder(binding.root) {
        init {
            val dividerDrawable =
                ContextCompat.getDrawable(context, R.drawable.course_registration_divider_sub_item)
            dividerDrawable?.let {
                binding.rvFaculty.addItemDecoration(CustomDividerItemDecoration(it))
            }
        }

        fun bind(item: SubjectWithSections, pos: Int) {

            binding.tvSubjectName.text = item.subjectData.subject_name

            if (needCheckbox) {
                binding.checkBox.visibility = VISIBLE
                if (item.checkBoxChecked) {
                    binding.checkBox.isChecked = true
                } else {//If not checked then we need to hide click action
                    binding.checkBox.isChecked = false
                    binding.llSubjectRoot.alpha = 0.5f
                    binding.llDummy.visibility = VISIBLE
                    binding.llDummy.setOnClickListener { }
                }
            } else {
                binding.checkBox.visibility = GONE
                binding.llSubjectRoot.alpha = 1f
                binding.llDummy.visibility = GONE
                binding.llDummy.setOnClickListener(null)
            }

            binding.checkBox.setOnClickListener {
                val count = parenGroupOfSubjectWithSections.selectedCount
                if (binding.checkBox.isChecked) {
                    if (count < parenGroupOfSubjectWithSections.max) {
                        parenGroupOfSubjectWithSections.selectedCount = count + 1
                        item.checkBoxChecked = true

                        binding.llSubjectRoot.alpha = 1f
                        binding.llDummy.visibility = GONE
                        binding.llDummy.setOnClickListener(null)
                    } else {
                        binding.checkBox.isChecked = false
                        if (parenGroupOfSubjectWithSections.max == 1) DialogUtils.showToast(
                            context,
                            "You can select only one course"
                        )
                        else DialogUtils.showToast(
                            context,
                            "You can select only $parenGroupOfSubjectWithSections.max courses"
                        )
                    }
                } else {
                    parenGroupOfSubjectWithSections.selectedCount = count - 1
                    item.checkBoxChecked = false

                    item.selectedSection = null
                    item.clearSelection()
                    notifyItemChanged(pos)

                    binding.llSubjectRoot.alpha = 0.5f
                    binding.llDummy.visibility = VISIBLE
                    binding.llDummy.setOnClickListener { }
                }
            }

            val adapter = CourseRegSelectionGroupSubjectChildAdapter(
                ArrayList(item.sections), pos,
                childClickSubject
            )
            binding.rvFaculty.layoutManager = LinearLayoutManager(context)
            binding.rvFaculty.adapter = adapter

            if (item.isOpenState == 0)
                binding.rvFaculty.visibility = View.GONE
            else
                binding.rvFaculty.visibility = View.VISIBLE

            if (item.showSlotHint == 1 || item.getSelectedFacultySlots() == 0) {
                binding.tvSlotFullHint.visibility = View.VISIBLE
                binding.llSpinner.setBackgroundResource(R.drawable.course_registration_spinner_bg_red)
            } else {
                binding.tvSlotFullHint.visibility = View.GONE
                binding.llSpinner.setBackgroundResource(R.drawable.course_registration_spinner_bg)
            }

            val selectionDetails =
                item.getSelectedFacultyNameAndSlots()
            if (selectionDetails.isNotEmpty()) {
                binding.tvSpinnerDummy.visibility = GONE
                binding.llSpinnerFacultyName.visibility = VISIBLE
                val (facultyName, slotCount) = selectionDetails.entries.first()
                binding.tvFacultyName.text = facultyName
                val availableSlotsStr =
                    if (slotCount == 1) "$slotCount slot" else "$slotCount slots"
                binding.tvSlotCount.text = availableSlotsStr
                if (slotCount == 0) {
                    item.selectedSection =
                        null //If the slot 0, then selection details we can remove if any case it was added
                    binding.tvSlotCount.setTextColor(Color.parseColor("#F44336"))
                } else {
                    item.selectedSection = item.getSelectedSectionDetails()
                    binding.tvSlotCount.setTextColor(Color.parseColor("#1076D4"))
                }
                if (item.subjectData.isEnrolled) {
                    binding.tvEnrolled.visibility = VISIBLE
                    binding.tvSlotCount.visibility = GONE
                } else {
                    binding.tvEnrolled.visibility = GONE
                    binding.tvSlotCount.visibility = VISIBLE
                }
            } else {
                binding.tvSpinnerDummy.visibility = VISIBLE
                binding.llSpinnerFacultyName.visibility = GONE
            }

            binding.llSpinner.tag = pos
            binding.llSpinner.setOnClickListener {
                val p = it.tag as Int
                val c = list?.get(p)
                if (list?.get(p)?.isOpenState == 0) {
                    list?.get(p)!!.isOpenState = 1

                    binding.rvFaculty.visibility = View.VISIBLE

                    binding.root.post {
                        // Scroll down a bit (adjust offset as needed)
//                        nestedScrollView.smoothScrollTo(0, binding.root.top - 100)
                    }
                } else {
                    list?.get(p)!!.isOpenState = 0
                    binding.rvFaculty.visibility = View.GONE
                }
//                notifyDataSetChanged()
            }

            if (item.hideFacultySelection || item.subjectData.isEnrolled) {
                binding.llSpinner.isEnabled = false
                binding.llSpinner.alpha = .7f
            } else {
                binding.llSpinner.isEnabled = true
                binding.llSpinner.alpha = 1f
            }
        }
    }

    override fun onCreateViewHolder(
        parent: ViewGroup, viewType: Int
    ): CourseFacultySelectionAdapterViewHolder {
        val binding: CourseRegistrationFacultySelectionItemBinding = DataBindingUtil.inflate(
            LayoutInflater.from(parent.context),
            R.layout.course_registration_faculty_selection_item,
            parent,
            false
        )
        return CourseFacultySelectionAdapterViewHolder(binding, parent.context)
    }

    override fun getItemCount(): Int = list?.size ?: 0
    override fun onBindViewHolder(holder: CourseFacultySelectionAdapterViewHolder, position: Int) {
        list?.get(position)?.let { holder.bind(it, position) }
    }
}