package com.edwisely.coursereg.Activities.course_registration

import android.annotation.SuppressLint
import android.app.Dialog
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.os.CountDownTimer
import android.view.LayoutInflater
import android.view.Window
import android.widget.LinearLayout
import androidx.activity.viewModels
import androidx.core.content.ContextCompat
import androidx.lifecycle.lifecycleScope
import androidx.recyclerview.widget.LinearLayoutManager
import com.google.firebase.firestore.CollectionReference
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.SetOptions
import com.google.gson.Gson
import com.google.gson.reflect.TypeToken
import com.edwisely.coursereg.Activities.course_registration.CourseRegistrationActivity.Companion.printDebugLog
import com.edwisely.coursereg.Activities.course_registration.CourseRegistrationActivity.Companion.printErrorLog
import com.edwisely.coursereg.Activities.intellectpoints.base.BaseActivity
import com.edwisely.coursereg.Adapters.courseregistration.CourseRegSelectionGroupAdapter
import com.edwisely.coursereg.Adapters.courseregistration.CustomDividerItemDecoration
import com.edwisely.coursereg.Model.courseregistation.BucketData
import com.edwisely.coursereg.Model.courseregistation.CourseRegGroupItem
import com.edwisely.coursereg.Model.courseregistation.GroupOfSubjectWithSections
import com.edwisely.coursereg.Model.courseregistation.Section
import com.edwisely.coursereg.Model.courseregistation.Subject
import com.edwisely.coursereg.Model.courseregistation.SubjectWithSections
import com.edwisely.coursereg.Network.ApiClient
import com.edwisely.coursereg.Network.ApiEndPoints
import com.edwisely.coursereg.Network.ApiInterface
import com.edwisely.coursereg.R
import com.edwisely.coursereg.utils.Common_SharedPreferences
import com.edwisely.coursereg.utils.Constants
import com.edwisely.coursereg.utils.DialogUtils
import com.edwisely.coursereg.ViewModel.courseregistartion.CourseRegistrationViewModel
import com.edwisely.coursereg.databinding.CourseRegSuccessPopupBinding
import com.edwisely.coursereg.databinding.CourseRegistrationFacultySelectionActivityBinding
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.ResponseBody
import org.json.JSONObject
import retrofit2.Call
import retrofit2.Callback
import retrofit2.Response
import java.util.Locale
import java.util.concurrent.TimeUnit

class CourseRegistrationFacultySelectionActivity :
    BaseActivity<CourseRegistrationViewModel, CourseRegistrationFacultySelectionActivityBinding>() {
    override val viewModel: CourseRegistrationViewModel by viewModels()
    override val layout = R.layout.course_registration_faculty_selection_activity

    private lateinit var adapter: CourseRegSelectionGroupAdapter
    private var countDownTimer: CountDownTimer? = null

    private var collectionRootId = ""
    private lateinit var groupItem: CourseRegGroupItem
    private var enrolledSubjectsList: List<Subject>? = null

    private var isEnrollmentUpdated = false

    private var preSelectedSubjectsList: MutableList<SubjectWithSections> = mutableListOf() //Completed Subjects List

    @SuppressLint("CheckResult")
    override fun initViews() {
        super.initViews()

        setStatusBarColor(ContextCompat.getColor(this, R.color.selected_tab_color))

        binding.tvSem.text = "Sem " + Common_SharedPreferences.readSemesterId()

        collectionRootId = intent.getStringExtra("root_id").toString()
        val startEndDate = intent.getStringExtra("start_end_date")
        val startDate = startEndDate?.split("_")?.let { if (it.size > 0) it[0] else "" }
        val endDate = startEndDate?.split("_")?.let { if (it.size > 1) it[1] else "" }
        val data = intent.getStringExtra("data")
        groupItem = Gson().fromJson(data, CourseRegGroupItem::class.java)
        intent.getStringExtra("enrolled_subjects").let {
            val listType = object : TypeToken<List<Subject>>() {}.type
            enrolledSubjectsList = Gson().fromJson(it, listType)
        }

        val timerMilliSecs: Long = com?.getDifferenceInMilliSecsFromCurrentTime(endDate) ?: 0
        startTimer(timerMilliSecs)

        binding.tvGroupName.text = groupItem.groupName

        adapter = CourseRegSelectionGroupAdapter(arrayListOf(), binding.scrollView)
        binding.rvSubjects.layoutManager = LinearLayoutManager(this)
        binding.rvSubjects.adapter = adapter
        val dividerDrawable =
            ContextCompat.getDrawable(this, R.drawable.course_registration_divider)
        dividerDrawable?.let {
            binding.rvSubjects.addItemDecoration(CustomDividerItemDecoration(it))
        }

        binding.ivHeaderBack.setOnClickListener {
            onBackPressed()
        }

        /*CAV_CHANGE*/
        binding.tvSubmit.setOnClickListener {
            val groupsList = adapter.list
            var isAllSubjectSelected = 0
            var enrollmentStatus = 2 //2 - Complete enrollment done, 1 - Partial enrollment done
            if (groupsList != null) {
                val subjectListAdded = mutableListOf<SubjectWithSections>()
                for ((index, groupWithSubjectSection) in groupsList.withIndex()) {
                    val subjectsList = adapter.list?.get(index)?.subjects
                    if (subjectsList != null) {
                        val subjectListTemp = mutableListOf<SubjectWithSections>()
                        for ((index, subjectSection) in subjectsList.withIndex()) {
                            if (!subjectSection.subjectData.isEnrolled) {
                                if (subjectSection.selectedSection != null) {
                                    isAllSubjectSelected = 1
                                    subjectListTemp.add(subjectSection)
                                    printDebugLog(subjectSection.toString())
                                } else {
                                    var isSlotsAvailable = 0
                                    for ((index1, section) in subjectSection.sections.withIndex()) {
                                        var bandId =
                                            Common_SharedPreferences.readStudentBandId().toString()
                                        if (subjectSection.bucketData.bucket_available == 1 && subjectSection.bucketData.bucket_is_elective == 0) bandId =
                                            ""
                                        if (section.getSlotCount(bandId) > 0) {
                                            isSlotsAvailable = 1
                                            break
                                        }
                                    }
                                    if (isSlotsAvailable == 1) {
                                        isAllSubjectSelected = 0
//                                        break
                                    } else enrollmentStatus = 1
                                }
                            }
                        }
                        if (subjectListTemp.isEmpty() && subjectsList[0].bucketData.bucket_available == 1 && subjectsList[0].bucketData.bucket_rule_min == 0) {
                            isAllSubjectSelected = 1
                        } else if (subjectListTemp.size >= groupWithSubjectSection.min) {
                            isAllSubjectSelected = 1
                        } else {
                            isAllSubjectSelected = 0
                            break
                        }
                        subjectListAdded.addAll(subjectListTemp)
                    } else com?.Toast_Short("Data is missing!")
                }
                if (isAllSubjectSelected == 1) {
                    viewModel.showProgressBar.postValue(true)
                    updateEnrollInAPI(subjectListAdded, enrollmentStatus)
                } else com?.Toast_Short("Please select all subjects")
            } else com?.Toast_Short("Data is missing!")
        }

        if (collectionRootId.isNotEmpty()) {
            viewModel.showProgressBar.postValue(true)
            getSubjectsFromFireStore(collectionRootId, groupItem)
        } else finish()
    }

    private fun startTimer(durationInMillis: Long) {
        countDownTimer = object : CountDownTimer(durationInMillis, 1000) {
            override fun onTick(millisUntilFinished: Long) {
                val days = TimeUnit.MILLISECONDS.toDays(millisUntilFinished).toInt()
                val hrs = TimeUnit.MILLISECONDS.toHours(millisUntilFinished).toInt() % 24
                val min = TimeUnit.MILLISECONDS.toMinutes(millisUntilFinished).toInt() % 60
                val sec = TimeUnit.MILLISECONDS.toSeconds(millisUntilFinished).toInt() % 60
                val timeFormat = if (days == 1) {
                    String.format(Locale.US, "%02d day %02d:%02d:%02d", days, hrs, min, sec)
                } else if (days > 1) {
                    String.format(Locale.US, "%02d days %02d:%02d:%02d", days, hrs, min, sec)
                } else {
                    String.format(Locale.US, "%02d:%02d:%02d", hrs, min, sec)
                }

                val formattedTime = String.format(Locale.US, timeFormat)
                binding.tvCountDown.text = formattedTime
            }

            override fun onFinish() {
                binding.tvCountDown.text = "00:00:00"
            }
        }.start()
    }

    private fun getSubjectsFromFireStore(collectionRootId: String, model: CourseRegGroupItem) {

        val db = FirebaseFirestore.getInstance()

        val collectionName = "course_registration_subjects"
        val rootId = collectionRootId/*"64_5_2"*/ //CollegeId_AcademicId_SemesterId
        val level1CollectionName = "subjects"

        val level1DocIds: List<String> = model.csmIds.split(",").map { it.trim() } //CSMIds

        val subjectDocRef =
            db.collection(collectionName).document(rootId).collection(level1CollectionName)

        fetchSubjectsBasedData(
            subjectDocRef, model.groupId, level1DocIds, 0, mutableListOf<SubjectWithSections>()
        )
    }

    private fun fetchSubjectsBasedData(
        subjectDocRef: CollectionReference, groupId: String, level1DocIds: List<String>,//csmIDS
        index: Int = 0, subjectSectionsList: MutableList<SubjectWithSections> = mutableListOf()
    ) {
        val level2CollectionName = "groups"
        val level2CollectionsDocumentId = groupId
        val level3CollectionName = "sections"

        if (index >= level1DocIds.size) {
            // All data fetched, now update UI
            adapter.updateData(groupedSubjectWithSectionsData(subjectSectionsList))
            viewModel.showProgressBar.postValue(false)
            lifecycleScope.launch {
                delay(5000) // wait for 5 seconds
                println("API call after 5 seconds")
                getSlotCountsInSingleGo()
            }
            return
        }

        val subjectId = level1DocIds[index]

        subjectDocRef.document(subjectId).get().addOnSuccessListener { subjectSnapshot ->
            if (subjectSnapshot.exists()) {
                val subjectData = subjectSnapshot.toObject(Subject::class.java) ?: Subject()
                subjectData.csm_id = subjectId

                var enrolledSectionId = ""
                enrolledSubjectsList.let {
                    val matchedSubject = enrolledSubjectsList?.find { it.csm_id == subjectId }
                    if (matchedSubject != null) {
                        enrolledSectionId = matchedSubject.section_id
                        subjectData.isEnrolled = true
                    }
                }

                // Go to level2 -> level3
                val groupRef =
                    subjectDocRef.document(level1DocIds[index]).collection(level2CollectionName)
                        .document(level2CollectionsDocumentId)

                groupRef.get().addOnSuccessListener { groupDocument ->
                    if (groupDocument.exists()) {
                        val bucketData =
                            groupDocument.toObject(BucketData::class.java) ?: BucketData()

                        if (subjectData.getStudentIds().contains(Common_SharedPreferences.readUserId())) {
                            val preSelectedSubjectData = SubjectWithSections(
                                subjectId = subjectId,
                                subjectData = subjectData,
                                bucketData = bucketData,
                                sections = arrayListOf()
                            )
                            preSelectedSubjectsList.add(preSelectedSubjectData)
                            //if the current student ID is available in the studentIds string then no need to show that subject in list
                            // Recursive call to fetch the next subject
                            fetchSubjectsBasedData(subjectDocRef, groupId, level1DocIds, index + 1, subjectSectionsList)
                        } else {

                            val sectionsOrderById =
                                bucketData.section_selection//If this data is not null or not empty then section should be based on this order. In this string section ids are with comma(,) separator (1444,1445)

                            val sectionRef = groupRef.collection(level3CollectionName)

                            sectionRef.get().addOnSuccessListener { sectionSnapshot ->
                                val sectionList = sectionSnapshot.documents.mapNotNull { doc ->
                                    val section = doc.toObject(Section::class.java)
                                    section?.apply { documentId = doc.id }
                                }
                                val finalSectionList = if (!sectionsOrderById.isNullOrEmpty()) {
                                    val sectionIdsList =
                                        sectionsOrderById.split(",").map { it.trim() }
                                            .filter { it.isNotEmpty() }

                                    // Reorder sectionList based on this ID order
                                    val orderedList = sectionIdsList.mapNotNull { id ->
                                        sectionList.find { it.documentId == id }
                                    }

                                    // Add any sections NOT present in sectionIdsList (optional)
                                    val remaining =
                                        sectionList.filter { it.documentId !in sectionIdsList }

                                    orderedList + remaining
                                } else {
                                    sectionList
                                }
                                var sectionSubjectBandIs = ""
                                finalSectionList.forEach { item ->
                                    sectionSubjectBandIs = if (sectionSubjectBandIs.isEmpty()) {
                                        if (bucketData.bucket_available == 1 && bucketData.bucket_is_elective == 0) {
                                            if (bucketData.group_slots > 0) subjectId + "_" + groupId
                                            else subjectId
                                        } else item.documentId + "_" + subjectId + "_" + Common_SharedPreferences.readStudentBandId()
                                    } else {
                                        if (bucketData.bucket_available == 1 && bucketData.bucket_is_elective == 0) if (bucketData.group_slots > 0) "$sectionSubjectBandIs,$subjectId" + "_$groupId"
                                        else "$sectionSubjectBandIs,$subjectId"
                                        else sectionSubjectBandIs + "," + item.documentId + "_" + subjectId + "_" + Common_SharedPreferences.readStudentBandId()
                                    }
                                    printDebugLog("Loaded section $item.")
                                }

                                getSlotCounts(
                                    subjectId,
                                    subjectData,
                                    bucketData,
                                    finalSectionList,
                                    subjectDocRef,
                                    groupId,
                                    level1DocIds,
                                    index,
                                    subjectSectionsList,
                                    sectionSubjectBandIs
                                )

//                    val combinedData = SubjectWithSections(
//                        subjectId = subjectId,
//                        subjectData = subjectData,
//                        sections = sectionList
//                    )
//
//                    subjectSectionsList.add(combinedData)
//                    printDebugLog("Loaded subject $subjectId with ${sectionList.size} sections")
//
//                    // Recursive call to fetch the next subject
//                    fetchSubjectsBasedData(
//                        subjectDocRef,
//                        groupId,
//                        level1DocIds,
//                        index + 1,
//                        subjectSectionsList
//                    )
                            }.addOnFailureListener {
                                printErrorLog("Failed to fetch sections for subject $subjectId $it")
                                viewModel.showProgressBar.postValue(false)
                            }
                        }
                    } else {
                        printDebugLog("Group $level2CollectionsDocumentId not found.")
                        viewModel.showProgressBar.postValue(false)
                    }
                }.addOnFailureListener {
                    printErrorLog("Failed to fetch groupId $level2CollectionsDocumentId $it")
                    viewModel.showProgressBar.postValue(false)
                }
            } else {
                printDebugLog("Subject $subjectId not found.")
                viewModel.showProgressBar.postValue(false)
            }
        }.addOnFailureListener {
            printErrorLog("Failed to fetch subject $subjectId $it")
            viewModel.showProgressBar.postValue(false)
        }
    }

    private fun getSlotCounts(
        subjectId: String,
        subjectData: Subject,
        bucketData: BucketData,
        sectionList: List<Section>,
        subjectDocRef: CollectionReference,
        groupId: String,
        level1DocIds: List<String>,//csmIDS
        index: Int,
        subjectSectionsList: MutableList<SubjectWithSections>,
        sectionSubjectBandIs: String
    ) {
        val apiService = ApiClient.getClient1(
            baseContext, baseContext?.getString(R.string.api_base_url_python)
        ).create(ApiInterface::class.java)
        Common_SharedPreferences.init(baseContext)
        val token = Common_SharedPreferences.getToken().replace("Bearer ", "")
        val call = apiService.getAndUpdateCourseRegSlotsCount(
            ApiEndPoints.courseRegGetCounts(), "Bearer $token", sectionSubjectBandIs
        )
        call.enqueue(object : Callback<ResponseBody?> {
            override fun onResponse(call: Call<ResponseBody?>, response: Response<ResponseBody?>) {
                try {
                    if (response.body() == null) {
                        viewModel.showProgressBar.postValue(false)
                        com?.showAlertDialogOK(
                            baseContext?.getString(R.string.something_went_wrong) ?: ""
                        )
                        return
                    }

                    if (response.code() == Constants.ErrorCode500) {
                        viewModel.showProgressBar.postValue(false)
                        com?.showAlertDialogOK(
                            baseContext?.resources?.getString(R.string.failure) ?: ""
                        )
                        return
                    }

                    if (response.code() == Constants.SuccessCode200) {
                        val jsonObject = JSONObject(response.body()!!.string())
                        val status = jsonObject.getString("statusCode")
                        if (status.equals("200", ignoreCase = true)) {
                            val dataObject = jsonObject.getJSONObject("data")
                            val bandId = Common_SharedPreferences.readStudentBandId()
                            sectionList.forEach { item ->
                                var keyName = item.documentId + "_" + subjectId + "_" + bandId;
                                if (bucketData.bucket_available == 1 && bucketData.bucket_is_elective == 0) keyName =
                                    if (bucketData.group_slots > 0) subjectId + "_" + groupId
                                    else subjectId
                                val remainingSlots = dataObject.optInt(
                                    keyName, 0
                                )
                                item.remaining_slots_count = remainingSlots
                            }

                            val combinedData = SubjectWithSections(
                                subjectId = subjectId,
                                subjectData = subjectData,
                                bucketData = bucketData,
                                sections = sectionList
                            )

                            subjectSectionsList.add(combinedData)
                            printDebugLog("Loaded subject $subjectId with ${sectionList.size} sections")

                            // Recursive call to fetch the next subject
                            fetchSubjectsBasedData(
                                subjectDocRef, groupId, level1DocIds, index + 1, subjectSectionsList
                            )
                        }
                    } else viewModel.showProgressBar.postValue(false)
                } catch (e: Exception) {
                    e.printStackTrace()
                    viewModel.showProgressBar.postValue(false)
                    com?.showAlertDialogOK(e.message)
                }

            }

            override fun onFailure(call: Call<ResponseBody?>, t: Throwable) {
                println("Error: ${t.message}")
                viewModel.showProgressBar.postValue(false)
                com?.showAlertDialogOK(baseContext?.resources?.getString(R.string.strErrorMessage))
            }
        })
    }

    private fun groupedSubjectWithSectionsData(subjectList: List<SubjectWithSections>): List<GroupOfSubjectWithSections> {
        val groupedList = mutableListOf<GroupOfSubjectWithSections>()

        //Filter the PreSelected/PreCompleted subjects by bucket data
        val groupedPreSelectedSubjectsData = preSelectedSubjectsList.filter { it.bucketData.bucket_available == 1 }
            .groupBy { it.bucketData.bucket_id }

        // 1. Get items where bucket_available == 1 and group them by bucket_id
        val groupedByBucket = subjectList.filter { it.bucketData.bucket_available == 1 }
            .groupBy { it.bucketData.bucket_id }

        // Add each group to final list
        groupedByBucket.values.forEach { group ->
            val bucketId = group.first().bucketData.bucket_id
            var bucketMin = group.first().bucketData.bucket_rule_min
            var bucketMax = group.first().bucketData.bucket_rule_max
            val isLinkedCourse = group.first().bucketData.bucket_is_elective == -1 && group.first().bucketData.section_selection.isNullOrEmpty().not()
            //This is to adjust the max count for preSelectedSubjects. (PreSelected Subjects which falling under bucket rules, need to remove the bucket max count. So the enrollment time validation will be managed. Otherwise "validation issue" will come
            if(groupedPreSelectedSubjectsData.containsKey(bucketId)){
                bucketMax = maxOf(0, bucketMax - (groupedPreSelectedSubjectsData[bucketId]?.size ?: 0))
                if(isLinkedCourse)
                    bucketMin = maxOf(0, bucketMin - (groupedPreSelectedSubjectsData[bucketId]?.size ?: 0))
            }
            groupedList.add(
                GroupOfSubjectWithSections(
                    min = bucketMin,
                    max = bucketMax,
                    isLinkedCourse = isLinkedCourse,
                    subjects = group
                )
            )
        }

        // 2. Add remaining items (those that don't have bucket_available == 1)
        val remaining = subjectList.filter { it.bucketData.bucket_available != 1 }
        remaining.forEach {
            //Here we can pass min=1, max=1 as the subjects are mandatory to select which are not having bucket
            groupedList.add(GroupOfSubjectWithSections(min = 1, max = 1, subjects = listOf(it)))
        }

        return groupedList
    }

    private fun getSlotCountsInSingleGo() {
        val apiService = ApiClient.getClient1(
            baseContext, baseContext?.getString(R.string.api_base_url_python)
        ).create(ApiInterface::class.java)
        Common_SharedPreferences.init(baseContext)
        val token = Common_SharedPreferences.getToken().replace("Bearer ", "")
        val bandId = Common_SharedPreferences.readStudentBandId()
        //section_csmId_bandId or csmId only for bucket elective subject
        val sectionSubjectBandIds = adapter.list?.asSequence()
            ?.flatMap { subjectGroup -> subjectGroup.subjects.asSequence() }
            ?.flatMap { subjectWithSections ->
                subjectWithSections.sections.asSequence().map { section ->
                    // build keyName
                    var keyName =
                        section.documentId + "_" + subjectWithSections.subjectId + "_" + bandId
                    if (subjectWithSections.bucketData.bucket_available == 1 && subjectWithSections.bucketData.bucket_is_elective == 0) {
                        keyName =
                            if (subjectWithSections.bucketData.group_slots > 0) subjectWithSections.subjectId + "_" + groupItem.groupId
                            else subjectWithSections.subjectId
                    }

                    // return keyName for joinToString
                    keyName
                }
            }?.filter { it.isNotEmpty() }?.joinToString(",") ?: ""

        val call = apiService.getAndUpdateCourseRegSlotsCount(
            ApiEndPoints.courseRegGetCounts(), "Bearer $token", sectionSubjectBandIds
        )
        call.enqueue(object : Callback<ResponseBody?> {
            override fun onResponse(call: Call<ResponseBody?>, response: Response<ResponseBody?>) {
                try {
                    if (response.body() == null) {
                        return
                    }

                    if (response.code() == Constants.ErrorCode500) {
                        return
                    }

                    if (response.code() == Constants.SuccessCode200) {
                        val jsonObject = JSONObject(response.body()!!.string())
                        val status = jsonObject.getString("statusCode")
                        if (status.equals("200", ignoreCase = true)) {
                            val dataObject = jsonObject.getJSONObject("data")
                            adapter.list?.forEach { subjectGroup ->
                                subjectGroup.subjects.forEach { subject ->
                                    subject.sections.forEach { section ->
                                        // Build keyName
                                        var keyName =
                                            section.documentId + "_" + subject.subjectId + "_" + bandId
                                        if (subject.bucketData.bucket_available == 1 && subject.bucketData.bucket_is_elective == 0) {
                                            keyName =
                                                if (subject.bucketData.group_slots > 0) subject.subjectId + "_" + groupItem.groupId
                                                else subject.subjectId
                                        }
                                        // Fetch slots from API response
                                        val remainingSlots = dataObject.optInt(keyName, 0)
                                        // Update section
                                        section.remaining_slots_count = remainingSlots
                                    }
                                }
                            }

                            // Notify UI
                            adapter.notifyDataSetChanged()
                        }
                    }
                } catch (e: Exception) {
                    e.printStackTrace()
                }
                lifecycleScope.launch {
                    delay(5000) // wait for 5 seconds
                    println("API call after 5 seconds")
                    getSlotCountsInSingleGo()
                }
            }

            override fun onFailure(call: Call<ResponseBody?>, t: Throwable) {
                println("Error: ${t.message}")
                lifecycleScope.launch {
                    delay(5000) // wait for 5 seconds
                    println("API call after 5 seconds")
                    getSlotCountsInSingleGo()
                }
            }
        })
    }

    private fun updateEnrollInAPI(list: List<SubjectWithSections>?, enrollStatus: Int) {
        val typedList = list ?: return
        var updatedEnrollStatus = enrollStatus

        var sectionSubjectBandIs = ""
        for (subjectWithSections in typedList) {
            if (subjectWithSections.selectedSection != null) {
                sectionSubjectBandIs = if (sectionSubjectBandIs.isEmpty()) {
                    if (subjectWithSections.bucketData.bucket_available == 1 && subjectWithSections.bucketData.bucket_is_elective == 0) if (subjectWithSections.bucketData.group_slots > 0) subjectWithSections.subjectData.csm_id + "_" + groupItem.groupId
                    else subjectWithSections.subjectData.csm_id
                    else subjectWithSections.selectedSection?.documentId + "_" + subjectWithSections.subjectData.csm_id + "_" + Common_SharedPreferences.readStudentBandId()
                } else {
                    if (subjectWithSections.bucketData.bucket_available == 1 && subjectWithSections.bucketData.bucket_is_elective == 0) {
                        if (subjectWithSections.bucketData.group_slots > 0) sectionSubjectBandIs + "," + subjectWithSections.subjectData.csm_id + "_" + groupItem.groupId
                        else sectionSubjectBandIs + "," + subjectWithSections.subjectData.csm_id
                    } else sectionSubjectBandIs + "," + subjectWithSections.selectedSection?.documentId + "_" + subjectWithSections.subjectData.csm_id + "_" + Common_SharedPreferences.readStudentBandId()
                }
            }
        }

        val apiService = ApiClient.getClient1(
            baseContext, baseContext?.getString(R.string.api_base_url_python)
        ).create(ApiInterface::class.java)
        Common_SharedPreferences.init(baseContext)
        val token = Common_SharedPreferences.getToken().replace("Bearer ", "")
        val call = apiService.getAndUpdateCourseRegSlotsCount(
            ApiEndPoints.courseRegUpdateCounts(), "Bearer $token", sectionSubjectBandIs
        )
        call.enqueue(object : Callback<ResponseBody?> {
            override fun onResponse(call: Call<ResponseBody?>, response: Response<ResponseBody?>) {
                try {
                    if (response.body() == null) {
                        viewModel.showProgressBar.postValue(false)
                        com?.showAlertDialogOK(
                            baseContext?.getString(R.string.something_went_wrong) ?: ""
                        )
                        return
                    }

                    if (response.code() == Constants.ErrorCode500) {
                        viewModel.showProgressBar.postValue(false)
                        com?.showAlertDialogOK(
                            baseContext?.resources?.getString(R.string.failure) ?: ""
                        )
                        return
                    }

                    if (response.code() == Constants.SuccessCode200) {
                        val jsonObject = JSONObject(response.body()!!.string())
                        //Dummy JSON to Test
//                        val jsonObject = JSONObject(
//                            """
//                            {"statusCode":200,"can_update_firestore":false,"results":{"72654":{"can_update":false,"new_value":0},"72658":{"can_update":true,"new_value":96},"1435_72656_1":{"can_update":false,"new_value":0},"1435_72604_1":{"can_update":true,"new_value":75},"1435_72605_1":{"can_update":false,"new_value":0},"1436_72608_1":{"can_update":true,"new_value":75},"1436_72606_1":{"can_update":false,"new_value":0},"1436_72607_1":{"can_update":true,"new_value":75}}}
//                            """.trimIndent()
//                        )
                        val status = jsonObject.getString("statusCode")
                        if (status.equals("200", ignoreCase = true)) {
                            val canUpdateFireStore =
                                jsonObject.optBoolean("can_update_firestore", false)
                            val dataObject = jsonObject.getJSONObject("results")
                            val bandId = Common_SharedPreferences.readStudentBandId()

                            val filteredSubjectWithSections = arrayListOf<SubjectWithSections>()
                            val failedIds = hashMapOf<String, String>()
                            val failedIdsSlotCount = hashMapOf<String, Int>()
                            for ((index, subjectWithSections) in typedList.withIndex()) {
                                if (subjectWithSections.selectedSection != null) {
                                    //sectionSubjectBandId
                                    var keyName =
                                        subjectWithSections.selectedSection?.documentId + "_" + subjectWithSections.subjectData.csm_id + "_" + Common_SharedPreferences.readStudentBandId()
                                    if (subjectWithSections.bucketData.bucket_available == 1 && subjectWithSections.bucketData.bucket_is_elective == 0) {
                                        keyName =
                                            if (subjectWithSections.bucketData.group_slots > 0) subjectWithSections.subjectData.csm_id + "_" + groupItem.groupId
                                            else subjectWithSections.subjectData.csm_id
                                    }
                                    if (dataObject.has(keyName)) {
                                        val sectionObject = dataObject.getJSONObject(keyName)
                                        if (sectionObject.optBoolean(
                                                "can_update", false
                                            )
                                        ) filteredSubjectWithSections.add(subjectWithSections)
                                        else {
                                            updatedEnrollStatus = 1
                                            failedIds[subjectWithSections.subjectData.csm_id] =
                                                subjectWithSections.selectedSection?.documentId.toString()
                                            failedIdsSlotCount[subjectWithSections.subjectData.csm_id] =
                                                sectionObject.optInt("new_value", 0)
                                        }
                                    } else {
                                        updatedEnrollStatus = 1
                                        failedIds[subjectWithSections.subjectData.csm_id] =
                                            subjectWithSections.selectedSection?.documentId.toString()
                                        failedIdsSlotCount[subjectWithSections.subjectData.csm_id] =
                                            0
                                    }
                                }
                            }
                            if (canUpdateFireStore) {
                                updateEnrollInDB(
                                    filteredSubjectWithSections, updatedEnrollStatus, failedIds
                                )
                            } else {
                                viewModel.showProgressBar.postValue(false)
                                DialogUtils.showNotifyDialog(
                                    this@CourseRegistrationFacultySelectionActivity,
                                    "The selected faculty slots are full. Please select another option.",
                                    null
                                )
                                updateTheList(failedIds, failedIdsSlotCount)
                            }
                        }
                    } else viewModel.showProgressBar.postValue(false)
                } catch (e: Exception) {
                    e.printStackTrace()
                    viewModel.showProgressBar.postValue(false)
                    com?.showAlertDialogOK(e.message)
                }

            }

            override fun onFailure(call: Call<ResponseBody?>, t: Throwable) {
                println("Error: ${t.message}")
                viewModel.showProgressBar.postValue(false)
                com?.showAlertDialogOK(baseContext?.resources?.getString(R.string.strErrorMessage))
            }
        })
    }

    private fun updateEnrollInDB(
        list: List<SubjectWithSections>?, enrollStatus: Int, failedIds: HashMap<String, String>
    ) {
        val typedList = list ?: return

        val studentData = hashMapOf(
            "student_name" to Common_SharedPreferences.readUserName(),
            "roll_number" to Common_SharedPreferences.readUserRollNo(),
            "department_name" to Common_SharedPreferences.readDepartmentName(),
            "band_id" to Common_SharedPreferences.readStudentBandId().toInt(),
            "band_name" to "Band " + Common_SharedPreferences.readStudentBandId()
        )

        val subjectsList = arrayListOf<Subject>()
        for ((index, subjectWithSections) in typedList.withIndex()) {
            if (subjectWithSections.selectedSection != null) {
                val subjectData = Subject(
                    subjectWithSections.subjectData.csm_id,
                    subjectWithSections.subjectData.subject_name,
                    subjectWithSections.subjectData.subject_code,
                    subjectWithSections.selectedSection?.faculty_ids ?: "",
                    subjectWithSections.selectedSection?.faculty_names ?: "",
                    subjectWithSections.selectedSection?.documentId ?: "",
                    subjectWithSections.selectedSection?.section_name ?: ""
                )
                subjectsList.add(subjectData)
            }
        }

        val rootId = collectionRootId/*"64_5_2"*/ //CollegeId_AcademicId_SemesterId

        val db = FirebaseFirestore.getInstance()

        db.runTransaction { transaction ->
            val groupsRootCollectionName = "course_registration_division_group_students"
            val divisionCollectionName = "divisions"
            val divisionId = groupItem.divisionId
            val groupCollectionName = "groups"
            val groupId = groupItem.groupId
            val groupName = groupItem.groupName
            val groupsCsmIds = groupItem.csmIds
            val studentCollectionName = "students"
            val studentId = Common_SharedPreferences.readUserId()

            val groupDocRef = db.collection(groupsRootCollectionName).document(rootId)
                .collection(divisionCollectionName).document(divisionId)
                .collection(groupCollectionName).document(groupId)

            val groupsStudentDocRef =
                groupDocRef.collection(studentCollectionName).document(studentId)

            val studentsRootCollectionName = "course_registration_students"
            val subjectsCollectionName = "subjects"

            val studentsDocRef = db.collection(studentsRootCollectionName).document(rootId)
                .collection(studentCollectionName).document(studentId)
            val groupIdUpdateInStudents = hashMapOf(
                "division_id" to divisionId,
                "group_id" to groupId,
                "group_name" to groupName,
                "groups_csm_ids" to groupsCsmIds,
                "submitted_time" to FieldValue.serverTimestamp(),
                "is_enrolled" to /*enrollStatus*/2
            )

            val studentsSubjectDocRef = db.collection(studentsRootCollectionName).document(rootId)
                .collection(studentCollectionName).document(studentId)
                .collection(subjectsCollectionName)

            val subjectsRootCollectionName = "course_registration_subjects"
            val sectionsCollectionName = "sections"
            val facultyCollectionName = "faculty"

            val subjectDocRef = db.collection(subjectsRootCollectionName).document(rootId)
                .collection(subjectsCollectionName)

            subjectsList.forEach { subjectData ->
                val docRef = studentsSubjectDocRef.document(subjectData.csm_id)
                transaction.set(docRef, subjectData)

                val sectionRef =
                    subjectDocRef.document(subjectData.csm_id).collection(groupCollectionName)
                        .document(groupId).collection(sectionsCollectionName)
                        .document(subjectData.section_id)

                val sectionStudentRef =
                    sectionRef.collection(studentCollectionName).document(studentId)
                transaction.set(sectionStudentRef, studentData)
            }

            transaction.update(groupDocRef, "students_enrolled", FieldValue.increment(1))

            transaction.set(groupsStudentDocRef, studentData, SetOptions.merge())

            transaction.set(studentsDocRef, groupIdUpdateInStudents, SetOptions.merge())

        }.addOnSuccessListener {
            // Transaction completed
            printDebugLog("Transaction success: All data saved with slot limits respected")
            viewModel.showProgressBar.postValue(false)
            isEnrollmentUpdated = true
            if (failedIds.isEmpty()) {
//                DialogUtils.showNotifyDialog(this, "Enrollment completed successfully!") {
//                    setResult(RESULT_OK)
//                    finish()
//                }
                if(intent.getIntExtra("individually_reopened", 0)==1)
                    updateIndividuallyReopenedStudentStatusAPI()
                else
                    showSuccessPopup()
            } else {
                DialogUtils.showNotifyDialog(
                    this, "The selected faculty slots are full. Please select another option.", null
                )
                updateTheList(failedIds, null)
            }
        }.addOnFailureListener { e ->
            printErrorLog("Transaction failed: ${e.message}")
            viewModel.showProgressBar.postValue(false)
            if (e.message?.contains("__") == true) {
                val csmId = e.message?.split("__")?.get(0)
                val sectionId = e.message?.split("__")?.get(1)

                val subjectsList1 = adapter.list
                if (subjectsList1 != null) {/*CAV_CHANGE*/ /*No need below things*/
//                    for (subjectSection in subjectsList1) {
//                        if (subjectSection.subjectId == csmId) {
//                            for (section in subjectSection.sections) {
//                                if (section.documentId == sectionId) {
//                                    if (Common_SharedPreferences.readStudentBandId().equals("1")) {
//                                        section.band_1_occupied_slots = section.band_1_total_slots
//                                    } else if (Common_SharedPreferences.readStudentBandId()
//                                            .equals("2")
//                                    ) {
//                                        section.band_2_occupied_slots = section.band_2_total_slots
//                                    } else if (Common_SharedPreferences.readStudentBandId()
//                                            .equals("3")
//                                    ) {
//                                        section.band_3_occupied_slots = section.band_3_total_slots
//                                    }
//                                    break
//                                }
//                            }
//                            subjectSection.showSlotHint = 1
//                            subjectSection.isOpenState = 1
//                            subjectSection.selectedSection = null
//                            break
//                        }
//                    }
                    adapter.notifyDataSetChanged()
                }
            }
        }
    }

    private fun updateTheList(
        failedIds: HashMap<String, String>, failedIdsSlotCount: HashMap<String, Int>?
    ) {
        val groupsList = adapter.list
        if (groupsList != null) {
            for ((index, groupWithSubjectSection) in groupsList.withIndex()) {
                val subjectsList1 = adapter.list?.get(index)?.subjects
                if (subjectsList1 != null) {
                    for (subjectSection in subjectsList1) {
                        if (failedIds.contains(subjectSection.subjectId)) {
                            for (section in subjectSection.sections) {
                                if (section.documentId == failedIds[subjectSection.subjectId]) {
                                    section.remaining_slots_count = failedIdsSlotCount?.let {
                                        failedIdsSlotCount[subjectSection.subjectId] ?: 0
                                    } ?: 0
                                    //Checking the added slot count and if it 0 then removing the Section selection details for validation purpose
                                    if (section.remaining_slots_count == 0) subjectSection.selectedSection =
                                        null //We can remove selected details if slot count is 0
                                    break
                                }
                            }
                            if (failedIdsSlotCount == null || (failedIdsSlotCount.contains(
                                    subjectSection.subjectId
                                ) && failedIdsSlotCount[subjectSection.subjectId] == 0)
                            ) {
                                subjectSection.showSlotHint = 1
                                subjectSection.isOpenState = 1
                            }
                        } else {
                            //Currently this case wont come as the partial enrollment is not available now
                            subjectSection.selectedSection =
                                null //We can remove selected details if it is enrolled
                            subjectSection.hideFacultySelection = true
                            subjectSection.subjectData.isEnrolled = true
                        }
                    }
                }
            }
        }

        adapter.notifyDataSetChanged()
    }

    private fun updateIndividuallyReopenedStudentStatusAPI() {

        val jsonObject = JSONObject().apply {
            put("function_name", "migrate_reopened_student_to_rds")
            put("student_id", Common_SharedPreferences.readUserId().toInt())
            put("college_id", Common_SharedPreferences.readCollegeId().toInt())
            put("academic_year_id", Common_SharedPreferences.readAcademicId())
            put("semester_id", Common_SharedPreferences.readSemesterId().toInt())
        }

        val requestBody = jsonObject.toString().toRequestBody("application/json".toMediaTypeOrNull())

        val apiService = ApiClient.getClient1(
            baseContext, baseContext?.getString(R.string.api_base_url_python)
        ).create(ApiInterface::class.java)
        val token = Common_SharedPreferences.getToken().replace("Bearer ", "")
        val call = apiService.updateCourseRegIndividuallyReopenedStatus(
            ApiEndPoints.courseRegUpdateIndividuallyReopenedStatus(), "Bearer $token",
            requestBody)
        call.enqueue(object : Callback<ResponseBody?> {
            override fun onResponse(call: Call<ResponseBody?>, response: Response<ResponseBody?>) {
                try {
                    if (response.body() == null) {
                        viewModel.showProgressBar.postValue(false)
                        com?.showAlertDialogOK(
                            baseContext?.getString(R.string.something_went_wrong) ?: ""
                        )
                        return
                    }

                    if (response.code() == Constants.ErrorCode500) {
                        viewModel.showProgressBar.postValue(false)
                        com?.showAlertDialogOK(
                            baseContext?.resources?.getString(R.string.failure) ?: ""
                        )
                        return
                    }

                    if (response.code() == Constants.SuccessCode200) {
                        showSuccessPopup()
                    } else viewModel.showProgressBar.postValue(false)
                } catch (e: Exception) {
                    e.printStackTrace()
                    viewModel.showProgressBar.postValue(false)
                    com?.showAlertDialogOK(e.message)
                }
            }

            override fun onFailure(call: Call<ResponseBody?>, t: Throwable) {
                println("Error: ${t.message}")
                viewModel.showProgressBar.postValue(false)
                com?.showAlertDialogOK(baseContext?.resources?.getString(R.string.strErrorMessage))
            }
        })
    }

    private fun showSuccessPopup() {
        val dialog = Dialog(this@CourseRegistrationFacultySelectionActivity)
        try {
            dialog.requestWindowFeature(Window.FEATURE_NO_TITLE)
            val dialogBinding: CourseRegSuccessPopupBinding =
                CourseRegSuccessPopupBinding.inflate(LayoutInflater.from(this@CourseRegistrationFacultySelectionActivity))
            dialog.setContentView(dialogBinding.getRoot())
            dialog.window!!.setLayout(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
            )
            dialog.window!!.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))

            dialogBinding.ivClose.setOnClickListener {
                dialog.dismiss()
                setResult(RESULT_OK)
                finish()
            }

            dialog.setCancelable(false)
            dialog.setCanceledOnTouchOutside(false)
            dialog.show()
        } catch (exception: java.lang.Exception) {
            exception.printStackTrace()
        }
    }

    @SuppressLint("MissingSuperCall")
    override fun onBackPressed() {
        if (isEnrollmentUpdated) setResult(RESULT_OK)
        finish()
    }

    override fun onDestroy() {
        countDownTimer?.cancel()
        super.onDestroy()
    }
}