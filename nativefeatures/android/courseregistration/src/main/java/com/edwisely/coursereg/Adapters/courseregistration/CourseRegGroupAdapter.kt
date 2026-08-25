package com.edwisely.coursereg.Adapters.courseregistration

import android.content.Context
import android.view.LayoutInflater
import android.view.View.GONE
import android.view.View.VISIBLE
import android.view.ViewGroup
import androidx.recyclerview.widget.RecyclerView
import com.edwisely.coursereg.Model.courseregistation.CourseRegGroupItem
import com.edwisely.coursereg.databinding.CourseRegistrationSubjectGroupItemBinding
import io.reactivex.subjects.PublishSubject

class CourseRegGroupAdapter(
    private var list: ArrayList<CourseRegGroupItem>?
) :
    RecyclerView.Adapter<CourseRegGroupAdapter.SubjectGroupAdapterViewHolder>() {
    fun updateData(data: List<CourseRegGroupItem>) {
        this.list?.clear()
        data.let { this.list?.addAll(it) }
        notifyDataSetChanged()
    }

    fun clearData() {
        this.list?.clear()
        notifyDataSetChanged()
    }

    val viewAll: PublishSubject<CourseRegGroupItem> = PublishSubject.create()

    inner class SubjectGroupAdapterViewHolder(
        private val binding: CourseRegistrationSubjectGroupItemBinding,
        val context: Context
    ) : RecyclerView.ViewHolder(binding.root) {

        fun bind(item: CourseRegGroupItem, pos: Int) {
            binding.tvGroupName.text = item.groupName
            val size = item.subjects.size - 4
            var subjects =
                item.subjects.filterIndexed { index, data -> index < 4 }.joinToString(", ")
            if (size > 0)
                subjects = subjects.plus(", +$size subjects")
            if (subjects.isEmpty())
                binding.tvSubjects.visibility = GONE
            else {
                binding.tvSubjects.visibility = VISIBLE
                binding.tvSubjects.text = subjects
            }

            binding.llViewAll.tag = pos
            binding.llViewAll.setOnClickListener {
                val p = it.tag as Int
                val c = list?.get(p)
                c?.let { viewAll.onNext(it) }
            }
        }
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): SubjectGroupAdapterViewHolder {
        val binding: CourseRegistrationSubjectGroupItemBinding =
            CourseRegistrationSubjectGroupItemBinding.inflate(
                LayoutInflater.from(parent.context),
                parent,
                false
            )
        return SubjectGroupAdapterViewHolder(binding, parent.context)
    }

    override fun getItemCount(): Int = list?.size ?: 0
    override fun onBindViewHolder(holder: SubjectGroupAdapterViewHolder, position: Int) {
        list?.get(position)?.let { holder.bind(it, position) }
    }
}