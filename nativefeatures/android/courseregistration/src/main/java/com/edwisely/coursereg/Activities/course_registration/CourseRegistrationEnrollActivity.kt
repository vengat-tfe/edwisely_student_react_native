package com.edwisely.coursereg.Activities.course_registration

import android.app.Activity
import android.content.Intent
import android.os.CountDownTimer
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.core.content.ContextCompat
import androidx.lifecycle.lifecycleScope
import androidx.recyclerview.widget.LinearLayoutManager
import com.google.firebase.firestore.CollectionReference
import com.google.firebase.firestore.FirebaseFirestore
import com.google.gson.Gson
import com.edwisely.coursereg.Activities.course_registration.CourseRegistrationActivity.Companion.printDebugLog
import com.edwisely.coursereg.Activities.course_registration.CourseRegistrationActivity.Companion.printErrorLog
import com.edwisely.coursereg.Activities.intellectpoints.base.BaseActivity
import com.edwisely.coursereg.Adapters.courseregistration.CourseRegEnrollGroupAdapter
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
import com.edwisely.coursereg.ViewModel.courseregistartion.CourseRegistrationViewModel
import com.edwisely.coursereg.databinding.CourseRegistrationEnrollActivityBinding
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import okhttp3.ResponseBody
import org.json.JSONObject
import retrofit2.Call
import retrofit2.Callback
import retrofit2.Response
import java.util.Locale
import java.util.concurrent.TimeUnit


class CourseRegistrationEnrollActivity :
    BaseActivity<CourseRegistrationViewModel, CourseRegistrationEnrollActivityBinding>() {
    override val viewModel: CourseRegistrationViewModel by viewModels()
    override val layout = R.layout.course_registration_enroll_activity

    private lateinit var adapter: CourseRegEnrollGroupAdapter
    private var countDownTimer: CountDownTimer? = null

    private var collectionsRootId: String = ""
    private lateinit var model: CourseRegGroupItem

    private var preSelectedSubjectsList: MutableList<SubjectWithSections> = mutableListOf() //Completed Subjects List

    override fun initViews() {
        super.initViews()

        setStatusBarColor(ContextCompat.getColor(this, R.color.selected_tab_color))

        binding.tvSem.text = "Sem " + Common_SharedPreferences.readSemesterId()

        collectionsRootId = intent.getStringExtra("root_id").toString()
        val startEndDate = intent.getStringExtra("start_end_date")
        val startDate = startEndDate?.split("_")?.let { if (it.size > 0) it[0] else "" }
        val endDate = startEndDate?.split("_")?.let { if (it.size > 1) it[1] else "" }
        val data = intent.getStringExtra("data")
        model = Gson().fromJson(data, CourseRegGroupItem::class.java)

        val timerMilliSecs: Long = com?.getDifferenceInMilliSecsFromCurrentTime(endDate) ?: 0
        startTimer(timerMilliSecs)

        binding.tvGroupName.text = model.groupName

        adapter = CourseRegEnrollGroupAdapter(
            arrayListOf()
        )
        binding.rvGroupSubjects.layoutManager = LinearLayoutManager(this)
        binding.rvGroupSubjects.adapter = adapter
        val dividerDrawable =
            ContextCompat.getDrawable(this, R.drawable.course_registration_divider)
        dividerDrawable?.let {
            binding.rvGroupSubjects.addItemDecoration(CustomDividerItemDecoration(it))
        }

        binding.tvEnrollNow.setOnClickListener {
            val intent = Intent(this, CourseRegistrationFacultySelectionActivity::class.java)
            getIntent().extras?.let { it1 -> intent.putExtras(it1) }
            activityLauncher.launch(intent)
        }

        binding.ivHeaderBack.setOnClickListener {
            finish()
        }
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

        val subjectDocRef = db.collection(collectionName)
            .document(rootId)
            .collection(level1CollectionName)

        fetchSubjectsBasedData(
            subjectDocRef,
            model.groupId,
            level1DocIds,
            0,
            mutableListOf<SubjectWithSections>()
        )

//            {
//                val subjectDocRef = db.collection(collectionName)
//                    .document(rootId)
//                    .collection(level1CollectionName)
//                    .document(subjectId)
//
//                subjectDocRef.get().addOnSuccessListener { subjectSnapshot ->
//                    if (subjectSnapshot.exists()) {
//                        val subjectData = subjectSnapshot.toObject(Subject::class.java)?:Subject()
//
//                        // Go to level2 -> level3
//                        val sectionRef = subjectDocRef
//                            .collection(level2CollectionName)
//                            .document(level2CollectionsDocumentId)
//                            .collection(level3CollectionName)
//
//                        sectionRef.get().addOnSuccessListener { sectionSnapshot ->
//                            val sectionList = sectionSnapshot.documents.mapNotNull { it.toObject(Section::class.java) }
//                            sectionList.forEach { item ->
//                                printDebugLog("Loaded section $item.")
//                            }
//
//                            val combinedData = SubjectWithSections(
//                                subjectId = subjectId,
//                                subjectData = subjectData,
//                                sections = sectionList
//                            )
//
//                            subjectSectionsList.add(combinedData)
//                            printDebugLog("Loaded subject $subjectId with ${sectionList.size} sections")
//
//                            completedCount++
//                            if (completedCount == level1DocIds.size) {
//                                adapter.updateData(subjectSectionsList)
//                                viewModel.showProgressBar.postValue(false)
//                            }
//                        }.addOnFailureListener {
//                            printErrorLog("Failed to fetch chapters for $subjectId $it")
//                            viewModel.showProgressBar.postValue(false)
//                        }
//                    } else {
//                        printDebugLog("Subject $subjectId not found.")
//                        viewModel.showProgressBar.postValue(false)
//                    }
//                }.addOnFailureListener {
//                    printErrorLog("Failed to fetch subject $subjectId $it")
//                    viewModel.showProgressBar.postValue(false)
//                }
//            }
    }

    private fun fetchSubjectsBasedData(
        subjectDocRef: CollectionReference, groupId: String,
        level1DocIds: List<String>,//csmIDS
        index: Int = 0,
        subjectSectionsList: MutableList<SubjectWithSections> = mutableListOf()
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

                // Go to level2 -> level3
                val groupRef = subjectDocRef.document(level1DocIds[index])
                    .collection(level2CollectionName)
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
                                val sectionList =
                                    sectionSnapshot.documents.mapNotNull { doc ->
                                        val section = doc.toObject(Section::class.java)
                                        section?.apply { documentId = doc.id }
                                    }
                                val finalSectionList = if (!sectionsOrderById.isNullOrEmpty()) {
                                    val sectionIdsList = sectionsOrderById
                                        .split(",")
                                        .map { it.trim() }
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
                                            if (bucketData.group_slots > 0)
                                                subjectId + "_" + groupId
                                            else
                                                subjectId
                                        } else
                                            item.documentId + "_" + subjectId + "_" + Common_SharedPreferences.readStudentBandId()
                                    } else {
                                        if (bucketData.bucket_available == 1 && bucketData.bucket_is_elective == 0) {
                                            if (bucketData.group_slots > 0)
                                                "$sectionSubjectBandIs,$subjectId" + "_$groupId"
                                            else
                                                "$sectionSubjectBandIs,$subjectId"
                                        } else
                                            sectionSubjectBandIs + "," + item.documentId + "_" + subjectId + "_" + Common_SharedPreferences.readStudentBandId()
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
            baseContext,
            baseContext?.getString(R.string.api_base_url_python)
        ).create(ApiInterface::class.java)
        Common_SharedPreferences.init(baseContext)
        val token = Common_SharedPreferences.getToken().replace("Bearer ", "")
        val call = apiService.getAndUpdateCourseRegSlotsCount(
            ApiEndPoints.courseRegGetCounts(),
            "Bearer $token",
            sectionSubjectBandIs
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
                                if (bucketData.bucket_available == 1 && bucketData.bucket_is_elective == 0)
                                {
                                    keyName = if (bucketData.group_slots > 0)
                                        subjectId + "_" + groupId
                                    else
                                        subjectId
                                }
                                val remainingSlots = dataObject.optInt(
                                    keyName,
                                    0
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
                                subjectDocRef,
                                groupId,
                                level1DocIds,
                                index + 1,
                                subjectSectionsList
                            )
                        }
                    } else
                        viewModel.showProgressBar.postValue(false)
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
        //This will give Map<> with group Id as Key and group id based subjects in value
        val groupedByBucket = subjectList
            .filter { it.bucketData.bucket_available == 1 }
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
            baseContext,
            baseContext?.getString(R.string.api_base_url_python)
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
                    if (subjectWithSections.bucketData.bucket_available == 1 &&
                        subjectWithSections.bucketData.bucket_is_elective == 0
                    ) {
                        keyName = if (subjectWithSections.bucketData.group_slots > 0)
                            subjectWithSections.subjectId + "_" + model.groupId
                        else
                            subjectWithSections.subjectId
                    }

                    // return keyName for joinToString
                    keyName
                }
            }
            ?.filter { it.isNotEmpty() }
            ?.joinToString(",")
            ?: ""

        val call = apiService.getAndUpdateCourseRegSlotsCount(
            ApiEndPoints.courseRegGetCounts(),
            "Bearer $token",
            sectionSubjectBandIds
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
                                            keyName = if (subject.bucketData.group_slots > 0)
                                                subject.subjectId + "_" + model.groupId
                                            else
                                                subject.subjectId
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

    private var activityLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            if (result.resultCode == Activity.RESULT_OK) {
                setResult(RESULT_OK)
                finish()
            }
        }

    override fun onResume() {
        super.onResume()
        if (collectionsRootId.isNotEmpty()) {
            viewModel.showProgressBar.postValue(true)
            getSubjectsFromFireStore(collectionsRootId, model)
        } else
            finish()
    }

    override fun onDestroy() {
        countDownTimer?.cancel()
        super.onDestroy()
    }
}