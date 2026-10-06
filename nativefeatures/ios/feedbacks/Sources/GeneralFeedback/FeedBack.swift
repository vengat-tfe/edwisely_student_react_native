//
//  FeedBack.swift
//  FeedbacksNative — ported from the legacy iOS student app. Changes are marked PORT EDIT.
//
//  Created by Manoj Gadamsetty on 10/07/19.
//  Copyright © 2019 HAKATE Technologies Pvt Ltd. All rights reserved.
//

// To parse the JSON, add this file to your project and do:
//
//   let feedBack = try? newJSONDecoder().decode(FeedBack.self, from: jsonData)
//
// To parse values from Alamofire responses:
//
//   Alamofire.request(url).responseFeedBack { response in
//     if let feedBack = response.result.value {
//       ...
//     }
//   }

import Foundation
import Alamofire

// MARK: - FeedBack
class FeedBack: Codable {
    let status: Int?
    let message: String?
    let feedbackId: Int?
    let name, feedBackDescription: String?
    let feedbackQuestions: [FeedbackQuestion]?
    
    enum CodingKeys: String, CodingKey {
        case status, message
        case feedbackId = "feedback_id"
        case name
        case feedBackDescription = "description"
        case feedbackQuestions = "feedback_questions"
    }
    
    init(status: Int?, message: String?, feedbackId: Int?, name: String?, feedBackDescription: String?, feedbackQuestions: [FeedbackQuestion]?) {
        self.status = status
        self.message = message
        self.feedbackId = feedbackId
        self.name = name
        self.feedBackDescription = feedBackDescription
        self.feedbackQuestions = feedbackQuestions
    }
}

// MARK: - FeedbackQuestion
class FeedbackQuestion: Codable {
    let id: Int?
    let name: String?
    let feedbackQuestionsOptions: [FeedbackOption]?
    
    enum CodingKeys: String, CodingKey {
        case id, name
        case feedbackQuestionsOptions = "feedback_questions_options"
    }
    
    init(id: Int?, name: String?, feedbackQuestionsOptions: [FeedbackOption]?) {
        self.id = id
        self.name = name
        self.feedbackQuestionsOptions = feedbackQuestionsOptions
    }
}

// MARK: - FeedbackQuestionsOption
class FeedbackOption: Codable {
    let id: Int?
    let name: String?
    let feedbackQuestionId: Int?
    
    enum CodingKeys: String, CodingKey {
        case id, name
        case feedbackQuestionId = "feedback_question_id"
    }
    
    init(id: Int?, name: String?, feedbackQuestionId: Int?) {
        self.id = id
        self.name = name
        self.feedbackQuestionId = feedbackQuestionId
    }
}

// PORT EDIT: the legacy file also extended URLSession with `feedBackTask` — unused
// (every call goes through Alamofire's `responseFeedBack` below). Removed.

// MARK: - Alamofire response handlers

extension DataRequest {
    fileprivate func decodableResponseSerializer<T: Decodable>() -> DataResponseSerializer<T> {
        return DataResponseSerializer { _, response, data, error in
            guard error == nil else { return .failure(error!) }
            
            guard let data = data else {
                return .failure(AFError.responseSerializationFailed(reason: .inputDataNil))
            }
            
            return Result { try newJSONDecoder().decode(T.self, from: data) }
        }
    }
    
    @discardableResult
    fileprivate func responseDecodable<T: Decodable>(queue: DispatchQueue? = nil, completionHandler: @escaping (DataResponse<T>) -> Void) -> Self {
        return response(queue: queue, responseSerializer: decodableResponseSerializer(), completionHandler: completionHandler)
    }
    
    @discardableResult
    func responseFeedBack(queue: DispatchQueue? = nil, completionHandler: @escaping (DataResponse<FeedBack>) -> Void) -> Self {
        return responseDecodable(queue: queue, completionHandler: completionHandler)
    }
}
