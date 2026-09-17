package com.edwisely.coursereg.Activities.course_registration

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.os.CountDownTimer
import android.view.View
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.recyclerview.widget.LinearLayoutManager
import com.edwisely.coursereg.Adapters.DashboardEnrolledSubjectListAdapter
import com.edwisely.coursereg.Model.courseregistation.Subject
import com.edwisely.coursereg.databinding.CourseRegDashboardActivityBinding
import com.edwisely.coursereg.utils.AppLog
import com.edwisely.coursereg.utils.Common_SharedPreferences
import com.google.firebase.firestore.FirebaseFirestore
import java.util.Locale
import java.util.concurrent.TimeUnit

/**
 * Standalone equivalent of the host app's dashboard "Course Registration" card.
 * Shows the enroll/timer state (or the completed-enrollment state) and launches
 * the rest of the flow. Reached from [LauncherActivity].
 */
class CourseRegDashboardActivity : AppCompatActivity() {

    private lateinit var binding: CourseRegDashboardActivityBinding
    private var countDownTimer: CountDownTimer? = null

    private var rootId: String = ""
    private var startEndDate: String = ""
    private var restrictedGroupIds: String = ""

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = CourseRegDashboardActivityBinding.inflate(layoutInflater)
        setContentView(binding.root)

        Common_SharedPreferences.init(this)

        rootId = intent.getStringExtra("root_id").orEmpty()
        startEndDate = intent.getStringExtra("start_end_date").orEmpty()
        restrictedGroupIds = intent.getStringExtra("restricted_group_ids").orEmpty()

        binding.tvSem.text = "Sem " + Common_SharedPreferences.readSemesterId()

        val endDate = startEndDate.split("_").let { if (it.size > 1) it[1] else "" }
        val timerMilliSecs = com.edwisely.coursereg.utils.Common_Functions(this)
            .getDifferenceInMilliSecsFromCurrentTime(endDate)
        startTimer(timerMilliSecs)

        binding.ivHeaderBack.setOnClickListener { finish() }

        binding.tvCourseRegStart.setOnClickListener {
            val i = Intent(this, CourseRegistrationActivity::class.java)
            i.putExtra("root_id", rootId)
            i.putExtra("start_end_date", startEndDate)
            i.putExtra("restricted_group_ids", restrictedGroupIds)
            activityLauncher.launch(i)
        }

        binding.rvEnrolledSubjects.layoutManager = LinearLayoutManager(this)

        showEnrollState()
        checkEnrollmentStatus()
    }

    private fun startTimer(durationInMillis: Long) {
        if (durationInMillis <= 0) {
            binding.tvCountDown.text = "00:00:00"
            return
        }
        countDownTimer = object : CountDownTimer(durationInMillis, 1000) {
            override fun onTick(millisUntilFinished: Long) {
                val days = TimeUnit.MILLISECONDS.toDays(millisUntilFinished).toInt()
                val hrs = TimeUnit.MILLISECONDS.toHours(millisUntilFinished).toInt() % 24
                val min = TimeUnit.MILLISECONDS.toMinutes(millisUntilFinished).toInt() % 60
                val sec = TimeUnit.MILLISECONDS.toSeconds(millisUntilFinished).toInt() % 60
                val timeFormat = when {
                    days == 1 -> String.format(Locale.US, "%02d day %02d:%02d:%02d", days, hrs, min, sec)
                    days > 1 -> String.format(Locale.US, "%02d days %02d:%02d:%02d", days, hrs, min, sec)
                    else -> String.format(Locale.US, "%02d:%02d:%02d", hrs, min, sec)
                }
                binding.tvCountDown.text = timeFormat
            }

            override fun onFinish() {
                binding.tvCountDown.text = "00:00:00"
            }
        }.start()
    }

    private fun showEnrollState() {
        binding.llCourseRegEnroll.visibility = View.VISIBLE
        binding.llCourseRegSuccess.visibility = View.GONE
        binding.tvCourseRegStart.visibility = View.VISIBLE
        binding.tvCourseRegSuccess.visibility = View.GONE
    }

    private fun showSuccessState(subjects: List<Subject>) {
        binding.tvCourseRegStart.visibility = View.GONE
        binding.tvCourseRegSuccess.visibility = View.VISIBLE
        binding.llCourseRegSuccess.visibility = View.VISIBLE
        binding.rvEnrolledSubjects.adapter =
            DashboardEnrolledSubjectListAdapter(this, ArrayList(subjects), null)
    }

    /** Checks course_registration_students/{rootId}/students/{studentId} for completed enrollment. */
    private fun checkEnrollmentStatus() {
        if (rootId.isEmpty()) return
        val studentId = Common_SharedPreferences.readUserId()
        if (studentId.isEmpty()) return

        val db = FirebaseFirestore.getInstance()
        val studentDocRef = db.collection("course_registration_students")
            .document(rootId)
            .collection("students")
            .document(studentId)

        studentDocRef.get().addOnSuccessListener { doc ->
            if (doc != null && doc.exists() && doc.contains("is_enrolled")) {
                studentDocRef.collection("subjects").get()
                    .addOnSuccessListener { subjectsSnap ->
                        val list = subjectsSnap.documents.mapNotNull { it.toObject(Subject::class.java) }
                        showSuccessState(list)
                    }
                    .addOnFailureListener {
                        AppLog.e("CourseRegDashboard", "subjects fetch failed: ${it.message}")
                        showSuccessState(emptyList())
                    }
            } else {
                showEnrollState()
            }
        }.addOnFailureListener {
            AppLog.e("CourseRegDashboard", "enroll status failed: ${it.message}")
            showEnrollState()
        }
    }

    private val activityLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            if (result.resultCode == Activity.RESULT_OK) {
                // Re-check after returning from the flow
                checkEnrollmentStatus()
            }
        }

    override fun onDestroy() {
        countDownTimer?.cancel()
        super.onDestroy()
    }
}
