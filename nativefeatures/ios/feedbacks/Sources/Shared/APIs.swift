//
//  APIs.swift
//  FeedbacksNative
//
//  The eight endpoints the three feedback flows use, ported from the legacy
//  Supporting_Files/APIs.swift (lines 103-110, 146-147, 522-524). Nothing else from
//  that 500-endpoint file is reachable from these screens.
//
//  All live on the legacy Python server (`APIs.studentPythonBaseUrl` = `pythonUrl`),
//  which React Native now pushes in as FBSession.legacyApiBaseUrl.
//
//  Computed, not `static let`: a `let` would capture the base URL at class-load time —
//  before the bridge has configured it — and pin every request to "".
//

import Foundation

enum APIs {

    private static var base: String { FBSession.shared.legacyApiBaseUrl }
    private static let v2 = "v2/"

    // MARK: Unit feedback (faculty performance, per unit)

    /// GET `unit_id` → the unit's faculty feedbacks.
    static var getfacultyFeedBack: String { base + "faculty_feedback/getFacultyFeedbacks" }
    /// GET `feedback_id` → that feedback's rating questions.
    static var getfacultyFeedBackQuestions: String { base + "faculty_feedback/getFacultyFeedbackQuestions" }
    /// GET (sic — the legacy app submits with GET) `feedback_id`, `answer`, `question_id`.
    static var submitFacultyfeedBack: String { base + "faculty_feedback/submitFacultyPerformanceFeedback" }

    // MARK: Subjective (semester) feedback

    /// GET `feedback_id`.
    static var getSemesterFeedback: String { base + "semester_feedback/" + v2 + "getSemesterFeedback" }
    /// POST form `feedback_id`, `question_answers` (JSON string).
    static var submitSemesterFeedback: String { base + "semester_feedback/" + v2 + "submitFeedback" }

    // MARK: General (classroom survey) feedback

    /// POST form `feedback_id` → questions + options (decoded into `FeedBack`).
    static var getFeedBackData: String { base + "feedback/" + v2 + "getFeedback" }
    /// POST form `survey_id`, `question_answers` (JSON string of {questionId: answerId}).
    static var collegeTabSubmitFeedBack: String { base + "college/" + v2 + "submitSurvey" }

    // MARK: Points ("Congrats" sheet — only when the points module is on)

    /// POST `unit_feedback_id`.
    static var getUPTriggerUnitFeedback: String { base + "points/unit_feedback_points_calculation" }
    /// POST `semester_feedback_id`.
    static var getUPTriggerSemesterFeedback: String { base + "points/semesterFeedbackPoints" }
}
