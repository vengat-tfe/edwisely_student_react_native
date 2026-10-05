//
//  WebServices+GeneralFeedback.swift
//  FeedbacksNative
//
//  The legacy `WebServices.apiGetFeedBackData` (Supporting_Files/Helper/WebServices.swift:1885),
//  which loads a classroom survey's questions and decodes them straight into `FeedBack`.
//  Added onto the shared NativeFeaturesCommon WebServices so it sends the SAME Bearer
//  headers and offline guard as every other authenticated call.
//
//  Same wire shape as the legacy one: POST, form-encoded `feedback_id`, typed decode.
//  PORT EDIT: the legacy 401 → `auth/refresh` → retry path is gone (no legacy refresh
//  token here) — a 401 surfaces the shared "session expired" alert instead.
//

import Foundation
import Alamofire
import NativeFeaturesCommon

extension WebServices {

    func apiGetFeedBackData(serviceName: String,
                            parameters: [String: Any]?,
                            completionHandler: @escaping (_ response: DataResponse<FeedBack>) -> ()) {

        if failOffline() { return }

        manager.request(serviceName,
                        method: .post,
                        parameters: parameters,
                        encoding: URLEncoding.default,
                        headers: authHeaders)
            .responseFeedBack { (response: DataResponse<FeedBack>) in
                NFLog.request(serviceName, parameters: parameters, response: response)
                self.alertIfUnauthorized(response.response?.statusCode,
                                         body: response.result.value.map { ["status": $0.status ?? 0] })
                completionHandler(response)
            }
    }
}
