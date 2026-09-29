package com.edwisely.coursereg.Activities.course_registration



data class SubjectContentList(
    val `data`: List<SubjectContent>,
    val message: String,
    val status: Int
)



data class SubjectContent(
    val csm_id: Int,
    val faculty_id: Int,
    val faculty_name: String,
    val file_type: String?,
    val file_url: String?,
    val id: Int,
    var name: String?,
    val subject_content_category_id: Int,
    val subject_name: String?
)