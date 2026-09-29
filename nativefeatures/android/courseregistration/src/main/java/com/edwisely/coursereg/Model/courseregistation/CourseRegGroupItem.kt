package com.edwisely.coursereg.Model.courseregistation

data class CourseRegGroupItem(
    val divisionId: String,
    val groupId: String,
    val groupName: String,
    val subjects: List<String>,
    val csmIds: String
)

data class Subject(
    var csm_id: String = "",
    val subject_name: String = "",
    val subject_code: String? = "",
    var faculty_id: String = "",
    var faculty_name: String = "",
    var section_id: String = "",
    var section_name: String = "",
    var isEnrolled: Boolean = false,
    var student_ids: String? = "",
){
    fun getStudentIds(): List<String>{
        return student_ids?.split(",")?.map { it.trim() }
            ?.filter { it.isNotEmpty() }
            ?: emptyList()
    }
}

data class BucketData(
    //New addition for Sports / Elective subjects flow
    var bucket_available: Int = 0,
    var bucket_id: String = "0",
    var bucket_rule_min: Int = 0,
    var bucket_rule_max: Int = 0,
    var bucket_is_elective: Int = 0, //0 → Sport, 1 → Elective, -1 → Linked Course
    var group_slots: Int = 0,
    var section_selection :String? = ""
)

data class Section(
    var documentId: String = "", //sectionId
    var remaining_slots_count: Int = 0,
    val band_1_total_slots: Int = 0,
    var band_1_occupied_slots: Int = 0,
    val band_2_total_slots: Int = 0,
    var band_2_occupied_slots: Int = 0,
    val band_3_total_slots: Int = 0,
    var band_3_occupied_slots: Int = 0,
//    val elective_section_code: Int = 0,
//    val elective_section_name: String = "",
    val occupied_slots: Int = 0,
    val total_slots: Int = 0,
    val section_name: String = "",
    val faculty_ids: String = "",
    val faculty_names: String = "",
    var isSelected: Int = 0,
    var isEnrolled: Boolean = false
) {
    fun getSlotCount(bandId: String): Int {
        var totalSlots = 0
        var occupiedSlots = 0
        var band = bandId
        if (band.isEmpty())
            band = "-1"
        when (band) {
            "1" -> {
                totalSlots = band_1_total_slots
                occupiedSlots = band_1_occupied_slots
            }

            "2" -> {
                totalSlots = band_2_total_slots
                occupiedSlots = band_2_occupied_slots
            }

            "3" -> {
                totalSlots = band_3_total_slots
                occupiedSlots = band_3_occupied_slots
            }

            "-1" -> {
                totalSlots = total_slots
                occupiedSlots = occupied_slots
            }
        }
        val availableSlots = totalSlots - occupiedSlots
//        return if (availableSlots < 0) 0 else availableSlots
        return remaining_slots_count //as we are getting it from API we can use remaining_slots_count
    }
}

data class SubjectWithSections(
    val subjectId: String = "", //csmId
    val subjectData: Subject,
    val bucketData: BucketData,
    var isOpenState: Int = 0,
    var showSlotHint: Int = 0,
    var checkBoxChecked: Boolean = false,
    val sections: List<Section>,
    var selectedSection: Section? = null,
    var hideFacultySelection: Boolean = false //This will be use full while doing the enroll if any subjects get 0 slots then the remaining enrolled subject need to be disabled
) {
    fun getSelectedFacultyNameAndSlots(): Map<String, Int> {
        for (section in sections) {
            if (section.isSelected == 1) {
                return mapOf(section.faculty_names to section.remaining_slots_count)
            }
        }
        return emptyMap() // Return empty map if no section is selected
    }

    fun getSelectedFacultySlots(): Int {
        for (section in sections) {
            if (section.isSelected == 1) {
                return section.remaining_slots_count
            }
        }
        return -1 // Return -1 if no section is selected
    }

    fun getSelectedSectionDetails(): Section? {
        for (section in sections) {
            if (section.isSelected == 1) {
                return section
            }
        }
        return null // Return null if no section is selected
    }

    fun clearSelection() {
        for (section in sections) {
            section.isSelected = 0
        }
    }
}

//This class for the :new flow addition -> to show the subjects as group(like, 2 subjects in single card)
//Sports, Elective subjects, bucket concept implementation
data class GroupOfSubjectWithSections(
    var min: Int = 0,
    var max: Int = 0,
    var isLinkedCourse: Boolean = false, //bucket_is_elective: Int = 0, //0 → Sport, 1 → Elective, -1 → Linked Course
    var selectedCount: Int = 0,
    val subjects: List<SubjectWithSections>,
) {
    fun getHintContent(): String {
        if (subjects.size > 1) {
            if (min == 0) {
                var maxStr = ""
                if (max > 1)
                    maxStr = " Max. $max courses can select."
                return "Please select any one course.$maxStr"
            } else {
                var minStr = if (min == 1)
                    "Please select min. 1 course."
                else
                    "Please select min. $min courses."
                var maxStr = ""
                if (max > 1)
                    maxStr = " Max. $max courses can select."
                if (min == max) {
                    if (min == 1)
                        minStr = "Please select any one course."
                    else
                        minStr = "Please select any $min courses."
                    if(isLinkedCourse) //For linked course we need to show different message. In linked course scenario : selection of one course will auto select other courses. So msg shld be different
                        minStr = "Selecting any course faculty will auto select the other course faculty."
                    maxStr = ""
                }
                return "$minStr$maxStr"
            }
        } else return ""
    }

    fun isBackgroundNeed(): Boolean {
        return subjects.size > 1
    }
}