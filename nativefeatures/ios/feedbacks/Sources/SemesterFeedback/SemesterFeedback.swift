//
//  SemesterFeedback.swift
//  FeedbacksNative — ported from the legacy iOS student app. Changes are marked PORT EDIT.
//
//  Created by Vignesh Kumar on 08/02/24.
//  Copyright © 2024 HAKATE Technologies Pvt Ltd. All rights reserved.
//

import Foundation

// MARK: - Welcome
struct SemesterFeedback: Codable {
    let data: [SemesterFeedbackData]?
    let message: String?
    let status: Int?
}

// MARK: - Datum
struct SemesterFeedbackData: Codable {
    let collegeAccountID, collegeDepartmentSectionID, collegeID: Int?
    let createdAt, description, doe: String?
    let facultyID: Int?
    let feedbackCategories: [SemesterFeedbackCategory]?
    let feedbackID: Int?
    let feedbackQuestions: [SemesterFeedbackQuestion]?
    let feedbackType, gradePoints: Int?
    let modifiedAt, name: String?
    let ratingScale: Int?
    let startTime: String?
    let subjectSemesterID, submitted: Int?

    enum CodingKeys: String, CodingKey {
        case collegeAccountID = "college_account_id"
        case collegeDepartmentSectionID = "college_department_section_id"
        case collegeID = "college_id"
        case createdAt = "created_at"
        case description, doe
        case facultyID = "faculty_id"
        case feedbackCategories = "feedback_categories"
        case feedbackID = "feedback_id"
        case feedbackQuestions = "feedback_questions"
        case feedbackType = "feedback_type"
        case gradePoints = "grade_points"
        case modifiedAt = "modified_at"
        case name
        case ratingScale = "rating_scale"
        case startTime = "start_time"
        case subjectSemesterID = "subject_semester_id"
        case submitted
    }
}

// MARK: - FeedbackCategory
struct SemesterFeedbackCategory: Codable {
    let id: Int?
    let name: String?
    let answer : Int?
}

// PORT EDIT: the legacy file also declared `enum Name { case academic }` here — unused,
// and too generic a name to leak into a pod's module namespace. Removed.

// MARK: - FeedbackQuestion
struct SemesterFeedbackQuestion: Codable {
    let categoryID: Int?
    let categoryName: String?
    let id: Int?
    let name: String?
    let options: [SemesterFeedbackCategory]?
    let type: Int?
    var answer : Double?
    var answerText : String?
    
    enum CodingKeys: String, CodingKey {
        case categoryID = "category_id"
        case categoryName = "category_name"
        case id, name, options, type
        case answer,answerText
    }
}

