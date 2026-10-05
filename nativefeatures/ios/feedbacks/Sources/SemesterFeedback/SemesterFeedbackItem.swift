//
//  SemesterFeedbackItem.swift
//  FeedbacksNative
//
//  The legacy `Feedback` struct (Features/College/Model_Classes/College.swift:271),
//  verbatim — one entry of a `semester_feedback` notification's `feedbacks` array.
//  The Subjective screens read `id` / `title` / `submitted` and copy the rest through.
//
//  (File named apart from the struct because General feedback's model file is
//  FeedBack.swift, and the two collide on a case-insensitive file system.)
//

import Foundation

// MARK: - Feedback
struct Feedback: Codable {
    let id: Int?
    let title, description, startTime, doe: String?
    let type, createdAt, modifiedAt: String?
    let submitted: Int?

    enum CodingKeys: String, CodingKey {
        case id, title, description
        case startTime = "start_time"
        case doe, type
        case createdAt = "created_at"
        case modifiedAt = "modified_at"
        case submitted
    }

    init(id: Int?, title: String?,description: String?, startTime: String?, doe: String?,type: String?, createdAt: String?, modifiedAt: String?,submitted: Int?) {
        self.id = id
        self.title = title
        self.description = description
        self.startTime = startTime
        self.doe = doe
        self.type = type
        self.createdAt = createdAt
        self.modifiedAt = modifiedAt
        self.submitted = submitted
    }
}
