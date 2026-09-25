//
//  FacultyfeedbackQuestions.swift
//  FeedbacksNative — ported from the legacy iOS student app. Changes are marked PORT EDIT.
//
//  Created by Vignesh Kumar on 11/10/23.
//  Copyright © 2023 HAKATE Technologies Pvt Ltd. All rights reserved.
//

import Foundation


// MARK: - Welcome
struct FacultyfeedbackQuestions: Codable {
    let status: Int?
    let message: String?
    let data: [FacultyfeedbackQuestion]?
}

