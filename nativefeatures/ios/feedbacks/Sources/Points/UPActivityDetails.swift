//
//  UPActivityDetails.swift
//  FeedbacksNative
//
//  The points-activity response models, lifted verbatim from the legacy
//  Features/Topics/FMFeedbackModuleVC/FMFeedbackModels.swift (lines 236-309). Only
//  these are used — by CongratsBSVC and the two `getUPActivityDetails` calls.
//

import Foundation


// ***** UPActivityDetails ****** //

// MARK: - Welcome
struct UPActivityDetails: Codable {
    let data: UPActivityDetailsData?
    let message: String?
    let status: Int?
}

// MARK: - DataClass
struct UPActivityDetailsData: Codable {
    let achievedDate: String?
    let activityID: Int?
    let activityName: String?
    let conductedFacultyID : Int?
    let conductedFacultyName: String?
    let finalPoints: Int?
    let seenPerfPoints: Int?
    let participationData: UPActivityDetailsParticipationData?
    let performanceData: UPActivityDetailsPerformanceData?
    let streakValue: Double?
    let subjectMasterID,subjectSemesterID: Int?
    let subjectName : String?
    let championPoints, championValue: Double?
    let rank,calculatedPerfPoints,featureId: Int?
    let flukeDeductionPercent: Double?
    
    let initiation_points : Double?
    
    enum CodingKeys: String, CodingKey {
        case achievedDate = "achieved_date"
        case activityID = "activity_id"
        case activityName = "activity_name"
        case conductedFacultyID = "conducted_faculty_id"
        case conductedFacultyName = "conducted_faculty_name"
        case finalPoints = "final_points"
        case participationData = "participation_data"
        case performanceData = "performance_data"
        case streakValue = "streak_value"
        case subjectMasterID = "subject_master_id"
        case subjectName = "subject_name"
        case subjectSemesterID = "subject_semester_id"
        case seenPerfPoints = "seen_performance_points"
        case championPoints = "champion_points"
        case championValue = "champion_value"
        case rank
        case calculatedPerfPoints = "calculated_performance_points"
        case featureId = "feature_id"
        case flukeDeductionPercent = "fluke_deduction_percent"
        case initiation_points
        
    }
}

// MARK: - ParticipationData
struct UPActivityDetailsParticipationData: Codable {
    let attemptedQues: Int?
    let participationPoints, pointsPerQue: Int?

    enum CodingKeys: String, CodingKey {
        case attemptedQues = "attempted_ques"
        case participationPoints = "participation_points"
        case pointsPerQue = "points_per_que"
    }
}

// MARK: - PerformanceData
struct UPActivityDetailsPerformanceData: Codable {
    let correctAnswer: Int?
    let performancePoints, pointsPerQue: Int?

    enum CodingKeys: String, CodingKey {
        case correctAnswer = "correct_answer"
        case performancePoints = "performance_points"
        case pointsPerQue = "points_per_que"
    }
}

