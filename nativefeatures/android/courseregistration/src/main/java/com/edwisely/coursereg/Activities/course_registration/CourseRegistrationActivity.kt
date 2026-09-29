package com.edwisely.coursereg.Activities.course_registration

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.os.CountDownTimer
import com.edwisely.coursereg.utils.AppLog
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.core.content.ContextCompat
import androidx.recyclerview.widget.LinearLayoutManager
import com.google.firebase.firestore.FirebaseFirestore
import com.google.gson.Gson
import com.edwisely.coursereg.Activities.intellectpoints.base.BaseActivity
import com.edwisely.coursereg.Adapters.courseregistration.CourseRegGroupAdapter
import com.edwisely.coursereg.Model.courseregistation.CourseRegGroupItem
import com.edwisely.coursereg.R
import com.edwisely.coursereg.utils.Common_SharedPreferences
import com.edwisely.coursereg.utils.DialogUtils
import com.edwisely.coursereg.ViewModel.courseregistartion.CourseRegistrationViewModel
import com.edwisely.coursereg.databinding.CourseRegistrationActivityBinding
import io.reactivex.android.schedulers.AndroidSchedulers
import java.util.Locale
import java.util.concurrent.TimeUnit

class CourseRegistrationActivity :
    BaseActivity<CourseRegistrationViewModel, CourseRegistrationActivityBinding>() {
    override val viewModel: CourseRegistrationViewModel by viewModels()
    override val layout = R.layout.course_registration_activity

    private var restrictedGroupIdsList: List<String> = arrayListOf()
    private lateinit var adapter: CourseRegGroupAdapter
    private var countDownTimer: CountDownTimer? = null

    @SuppressLint("CheckResult")
    override fun initViews() {
        super.initViews()

        setStatusBarColor(ContextCompat.getColor(this, R.color.selected_tab_color))

        binding.tvSem.text="Sem "+Common_SharedPreferences.readSemesterId()

        val collectionsRootId = intent.getStringExtra("root_id")
        val restrictedGroupIds = intent.getStringExtra("restricted_group_ids")
        val startEndDate = intent.getStringExtra("start_end_date")
        val startDate = startEndDate?.split("_")?.let { if(it.size>0) it[0] else "" }
        val endDate = startEndDate?.split("_")?.let { if(it.size>1) it[1] else "" }

        val timerMilliSecs: Long = com?.getDifferenceInMilliSecsFromCurrentTime(endDate) ?:0
        startTimer(timerMilliSecs)

        if(restrictedGroupIds?.isNotEmpty() == true){
            restrictedGroupIdsList = if(restrictedGroupIds.contains(",")){
                restrictedGroupIds.split(",").map { it.trim() }
            }else
                arrayListOf(restrictedGroupIds)
        }

        adapter = CourseRegGroupAdapter(arrayListOf())
        binding.rvGroups.layoutManager =
            LinearLayoutManager(this)
        binding.rvGroups.adapter = adapter

        binding.ivHeaderBack.setOnClickListener {
            finish()
        }

        adapter.viewAll.observeOn(AndroidSchedulers.mainThread()).subscribe({
            val intent = Intent(this, CourseRegistrationEnrollActivity::class.java)
            intent.putExtra("data", Gson().toJson(it, CourseRegGroupItem::class.java))
            getIntent().extras?.let { it1 -> intent.putExtras(it1) }
            activityLauncher.launch(intent)
        }, {
            AppLog.e("Error", it.localizedMessage ?: "")
        })

        if (collectionsRootId != null) {
            viewModel.showProgressBar.postValue(true)
            getGroupsFromFireStore(collectionsRootId)
        }else
            finish()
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

    private fun getGroupsFromFireStore(collectionRootId : String){
        val listItem: ArrayList<CourseRegGroupItem> = ArrayList()

        val db = FirebaseFirestore.getInstance()

        val mainCollectionRef = db.collection("course_registration_division_group_students")
        val documentId = collectionRootId/*"64_5_2"*/ //CollegeId_AcademicId_SemesterId
        val subCollectionName = "divisions"

        val nestedCollectionRef = mainCollectionRef
            .document(documentId)
            .collection(subCollectionName)

        // Get documents from the subCollection
        nestedCollectionRef.get()
            .addOnSuccessListener { documents ->
                if (!documents.isEmpty) {
                    var divisionId = "0"
                    documents.forEach{
                        if(it.id == Common_SharedPreferences.readDivisionId().toString())
                            divisionId = it.id
                    }
//                    if(divisionId.isEmpty())
//                        divisionId = documents.documents[0].id //No need to set the 1st ID as default if no data. Please close the page if division id is empty
                    printDebugLog("Division ID: $divisionId")

                    // Get subCollections of the division Id
                    nestedCollectionRef.document(divisionId).collection("groups")
                        .get()
                        .addOnSuccessListener { groups ->
                            if(groups.isEmpty){
                                closeWithAlert("Groups details are missing!")
                            }
                            else {
                                for (group in groups) {
                                    if(restrictedGroupIdsList.contains(group.id)){
                                        printDebugLog("Restricted Group ID skipped: ${group.id}")
                                        continue
                                    }
                                    val groupId = group.id
                                    val groupName = group.data["group_name"].toString()
                                    printDebugLog("subCollection under $divisionId: $groupId")
                                    printDebugLog("Group name $groupName")

                                    var subjects: List<String> = arrayListOf()
                                    if (group.data.contains("subject_names")) {
                                        subjects = if (group.data["subject_names"].toString()
                                                .contains(",")
                                        ) {
                                            group.data["subject_names"].toString().split(",")
                                        } else
                                            arrayListOf(group.data["subject_names"].toString())
                                    }
                                    var csmIds = ""
                                    if (group.data.contains("college_subject_mapping_ids")) {
                                        csmIds =
                                            group.data["college_subject_mapping_ids"].toString()
                                    }
                                    listItem.add(
                                        CourseRegGroupItem(
                                            divisionId, groupId,
                                            groupName, subjects, csmIds
                                        )
                                    )

//                                group.reference.collection("students").get()
//                                    .addOnSuccessListener { subDocs ->
//                                        for (doc in subDocs) {
//                                            AppLog.d("Firestore", "Doc in ${group.id}: ${doc.id} => ${doc.data}")
//                                        }
//                                    }
                                }
                                viewModel.showProgressBar.postValue(false)
                                if(listItem.isEmpty()){
                                    closeWithAlert("No groups available for your division!")
                                }
                                else {
                                    adapter.updateData(listItem)
                                }
                            }
                        }
                        .addOnFailureListener { e ->
                            printErrorLog("Failed to list subCollections $e")
                            closeWithAlert("Division detail is missing!")
                        }
                } else {
                    printDebugLog("No documents found in subCollection")
                    closeWithAlert("Division detail is missing!")
                }
            }
            .addOnFailureListener { e ->
                printErrorLog("Failed to fetch subCollection documents $e")
                closeWithAlert("Failed to get division details!")
            }
    }
    
    companion object{
        fun printDebugLog(msg:String){
            AppLog.d("FireStore", msg)
        }
        fun printErrorLog(msg:String){
            AppLog.e("FireStore", msg)
        }
    }

    private var activityLauncher = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        if (result.resultCode == Activity.RESULT_OK) {
            finish()
        }
    }

    private fun closeWithAlert(msg : String){
        DialogUtils.showToast(baseContext, msg)
        finish()
    }

    override fun onDestroy() {
        countDownTimer?.cancel()
        super.onDestroy()
    }
}