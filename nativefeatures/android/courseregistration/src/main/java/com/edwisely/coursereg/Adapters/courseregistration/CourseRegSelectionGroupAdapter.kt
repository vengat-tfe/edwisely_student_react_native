package com.edwisely.coursereg.Adapters.courseregistration

import android.content.Context
import android.view.LayoutInflater
import android.view.View.GONE
import android.view.View.VISIBLE
import android.view.ViewGroup
import androidx.core.content.ContextCompat
import androidx.core.widget.NestedScrollView
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.edwisely.coursereg.Model.courseregistation.GroupOfSubjectWithSections
import com.edwisely.coursereg.R
import com.edwisely.coursereg.databinding.CourseRegistrationEnrollGroupItemBinding
import io.reactivex.subjects.PublishSubject

class CourseRegSelectionGroupAdapter(
    var list: ArrayList<GroupOfSubjectWithSections>?, val nestedScrollView: NestedScrollView) : RecyclerView.Adapter<CourseRegSelectionGroupAdapter.CourseEnrollAdapterViewHolder>() {
    fun updateData(data: List<GroupOfSubjectWithSections>) {
        this.list?.clear()
        data.let { this.list?.addAll(it) }
        notifyDataSetChanged()
    }

    fun clearData() {
        this.list?.clear()
        notifyDataSetChanged()
    }

    private val onClickCheckBox: PublishSubject<Pair<Int, Int>> = PublishSubject.create()

    init {
        onClickCheckBox.subscribe { (parentPosition, value) ->
            var value = list?.get(parentPosition)
        }
    }

    inner class CourseEnrollAdapterViewHolder(
        private val binding: CourseRegistrationEnrollGroupItemBinding, val context: Context
    ) : RecyclerView.ViewHolder(binding.root) {

        fun bind(item: GroupOfSubjectWithSections, pos: Int) {
            val strHint = item.getHintContent()
            if (strHint.isEmpty())
                binding.tvGroupHint.visibility = GONE
            else
            {
                binding.tvGroupHint.visibility = VISIBLE
                binding.tvGroupHint.text = strHint
            }

            var needCheckbox = false
            if(item.isBackgroundNeed())
            {
                needCheckbox = true
                binding.llRoot.setBackgroundResource(R.drawable.bg_white_shadow)
            }
            else
                binding.llRoot.setBackgroundResource(0)

            if (item.isLinkedCourse && item.subjects.size>1)
            {
                needCheckbox = false
                binding.tvGroupLinkedCourseHint.visibility = VISIBLE
            }
            else
                binding.tvGroupLinkedCourseHint.visibility = GONE

            val adapter = CourseRegSelectionGroupSubjectAdapter(ArrayList(item.subjects), nestedScrollView, needCheckbox,item)
            binding.rvSubjects.layoutManager = LinearLayoutManager(context)
            binding.rvSubjects.adapter = adapter
//            val dividerDrawable =
//                ContextCompat.getDrawable(context, R.drawable.course_registration_divider)
//            dividerDrawable?.let {
//                binding.rvSubjects.addItemDecoration(CustomDividerItemDecoration(it))
//            }
            binding.rvSubjects.apply {
                while (itemDecorationCount > 0) {
                    removeItemDecorationAt(0)
                }
                ContextCompat.getDrawable(context, R.drawable.course_registration_divider)?.let {
                    addItemDecoration(CustomDividerItemDecoration(it))
                }
            }
        }
    }

    override fun onCreateViewHolder(
        parent: ViewGroup, viewType: Int
    ): CourseEnrollAdapterViewHolder {
        return CourseEnrollAdapterViewHolder(
            CourseRegistrationEnrollGroupItemBinding.inflate(
                LayoutInflater.from(parent.context),
                parent,
                false
            ), parent.context
        )
    }

    override fun getItemCount(): Int = list?.size ?: 0
    override fun onBindViewHolder(holder: CourseEnrollAdapterViewHolder, position: Int) {
        list?.get(position)?.let { holder.bind(it, position) }
    }
}