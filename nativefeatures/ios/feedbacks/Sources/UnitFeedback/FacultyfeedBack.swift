//
//  FeedBack.swift
//  FeedbacksNative — ported from the legacy iOS student app. Changes are marked PORT EDIT.
//
//  Created by Vignesh Kumar on 11/10/23.
//  Copyright © 2023 HAKATE Technologies Pvt Ltd. All rights reserved.
//

import Foundation

// MARK: - Welcome
struct Facultyfeedback: Codable {
    let status: Int?
    let message: String?
    let data: [FacultyfeedbackData]?
}

// MARK: - Datum
struct FacultyfeedbackData: Codable {
    let feedbackID, collegeAccountID: Int?
    let facultyName, feedbackName, doe, startTime: String?
    let questions: [FacultyfeedbackQuestion]?
    let submittedFeedback: SubmittedFeedback?
    
    enum CodingKeys: String, CodingKey {
        case feedbackID = "feedback_id"
        case collegeAccountID = "college_account_id"
        case facultyName = "faculty_name"
        case feedbackName = "feedback_name"
        case doe
        case startTime = "start_time"
        case questions
        case submittedFeedback = "submitted_feedback"
    }
}

// MARK: - Question
struct FacultyfeedbackQuestion: Codable {
    let id: Int?
    let question: String?
    let maxScale, submissionCount: Int?
    let value: RatingValue?
    let rating : Double?

    enum CodingKeys: String, CodingKey {
        case id, question
        case maxScale = "max_scale"
        case submissionCount = "submission_count"
        case value,rating
    }
}

enum RatingValue: Codable {
    case double(Double)
        case string(String)

        init(from decoder: Decoder) throws {
            let container = try decoder.singleValueContainer()
            if let x = try? container.decode(Double.self) {
                self = .double(x)
                return
            }
            if let x = try? container.decode(String.self) {
                self = .string(x)
                return
            }
            throw DecodingError.typeMismatch(RatingValue.self, DecodingError.Context(codingPath: decoder.codingPath, debugDescription: "Wrong type for SubmittedFeedback"))
        }

        func encode(to encoder: Encoder) throws {
            var container = encoder.singleValueContainer()
            switch self {
            case .double(let x):
                try container.encode(x)
            case .string(let x):
                try container.encode(x)
            }
        }
}

enum SubmittedFeedback: Codable {
    case double(Double)
    case string(String)

    init(from decoder: Decoder) throws {
        let container = try decoder.singleValueContainer()
        if let x = try? container.decode(Double.self) {
            self = .double(x)
            return
        }
        if let x = try? container.decode(String.self) {
            self = .string(x)
            return
        }
        throw DecodingError.typeMismatch(SubmittedFeedback.self, DecodingError.Context(codingPath: decoder.codingPath, debugDescription: "Wrong type for SubmittedFeedback"))
    }

    func encode(to encoder: Encoder) throws {
        var container = encoder.singleValueContainer()
        switch self {
        case .double(let x):
            try container.encode(x)
        case .string(let x):
            try container.encode(x)
        }
    }
}
