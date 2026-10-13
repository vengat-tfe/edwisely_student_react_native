//
//  WebServices.swift
//  NativeFeaturesCommon (moved from CourseRegistrationNative — shared by every ported feature)
//
//  SLIM port of the iOS app's Supporting_Files/Helper/WebServices.swift (4,086 lines):
//  only the methods the ported features call. Signatures are byte-for-byte the
//  originals (Alamofire 4's `DataResponse<Any>`) so the ported files compile unchanged.
//
//  TWO FAMILIES, ON PURPOSE:
//
//  1. `apiGetWithoutToken` / `apiPostJSONEncoding` — course registration's three
//     Lambdas. ⚠️ NO AUTH HEADER: the legacy methods built an `authHeaders` value and
//     then passed `headers: nil`, so those endpoints have always been called
//     unauthenticated and the gateway accepts them that way. Preserved verbatim.
//
//  2. `apiGet` / `apiPost` — the legacy Python server (Feedbacks). These DO send
//     `Authorization: Bearer <legacy token>` + `Accept: application/json`, exactly as
//     the legacy methods did. The token is `NFConfig.shared.legacyAccessToken`, which
//     React Native fetches from `/auth/getLegacyToken` on every open.
//
//     The legacy app retried a 401 after `auth/refresh` with a stored refresh token.
//     This app has no legacy refresh token (RN owns the session), so a 401 is surfaced
//     as a "session expired" alert and passed through to the caller instead — the next
//     open fetches a fresh token.
//

import UIKit
import Alamofire

open class WebServices: NSObject {

    public static let shared: WebServices = {
        let sharedInstance = WebServices()
        return sharedInstance
    }()

    private let reachability = NetworkReachabilityManager(host: "www.apple.com")

    public func isNetworkReachable() -> Bool {
        return reachability?.isReachable ?? false
    }

    /// Mirrors the legacy guard: kill the loader and show the offline alert, then
    /// abort the request. Returns true when the caller should bail.
    public func failOffline() -> Bool {
        guard !isNetworkReachable() else { return false }
        ProgressView.shared.hideProgressView()
        showAlertMsgOnMainWindow(title: kOOps, message: kNoInternet)
        return true
    }

    /// The legacy `Authorization` + `Accept` headers for the authenticated family.
    /// Public so a feature's own typed call (e.g. Feedbacks' `apiGetFeedBackData`,
    /// which decodes straight into a model) sends exactly the same headers.
    public var authHeaders: HTTPHeaders {
        [
            "Authorization": "Bearer \(NFConfig.shared.legacyAccessToken)",
            "Accept": "application/json",
        ]
    }

    /// The shared Alamofire manager with the legacy 120s timeout.
    public var manager: SessionManager {
        let manager = Alamofire.SessionManager.default
        manager.session.configuration.timeoutIntervalForRequest = 120
        return manager
    }

    // MARK: - GET (no token — course registration, see the file header)

    public func apiGetWithoutToken(serviceName: String,
                                   parameters: [String: Any]?,
                                   completionHandler: @escaping (_ response: DataResponse<Any>) -> ()) {

        if failOffline() { return }

        manager.request(serviceName,
                        method: .get,
                        parameters: parameters,
                        encoding: URLEncoding.default,
                        headers: nil)
            .responseJSON { (response: DataResponse<Any>) in
                NFLog.request(serviceName, parameters: parameters, response: response)
                completionHandler(response)
            }
    }

    // MARK: - POST (JSON body, no token — course registration, see the file header)

    public func apiPostJSONEncoding(serviceName: String,
                                    parameters: [String: Any]?,
                                    completionHandler: @escaping (_ response: DataResponse<Any>) -> ()) {

        if failOffline() { return }

        manager.request(serviceName,
                        method: .post,
                        parameters: parameters,
                        encoding: JSONEncoding.default,
                        headers: nil)
            .responseJSON { (response: DataResponse<Any>) in
                NFLog.request(serviceName, parameters: parameters, response: response)
                completionHandler(response)
            }
    }

    // MARK: - GET / POST with the legacy Bearer token (legacy Python server)

    /// Legacy `apiGet` (WebServices.swift:227): GET, URL-encoded query, Bearer token.
    public func apiGet(serviceName: String,
                       parameters: [String: Any]?,
                       completionHandler: @escaping (_ response: DataResponse<Any>) -> ()) {
        authenticated(.get, serviceName: serviceName, parameters: parameters,
                      completionHandler: completionHandler)
    }

    /// Legacy `apiPost` (WebServices.swift:409): POST, FORM-encoded body (URLEncoding,
    /// not JSON — the legacy server reads form fields), Bearer token.
    public func apiPost(serviceName: String,
                        parameters: [String: Any]?,
                        completionHandler: @escaping (_ response: DataResponse<Any>) -> ()) {
        authenticated(.post, serviceName: serviceName, parameters: parameters,
                      completionHandler: completionHandler)
    }

    private func authenticated(_ method: HTTPMethod,
                               serviceName: String,
                               parameters: [String: Any]?,
                               completionHandler: @escaping (_ response: DataResponse<Any>) -> ()) {

        if failOffline() { return }

        manager.request(serviceName,
                        method: method,
                        parameters: parameters,
                        encoding: URLEncoding.default,
                        headers: authHeaders)
            .responseJSON { [weak self] (response: DataResponse<Any>) in
                NFLog.request(serviceName, parameters: parameters, response: response)
                self?.alertIfUnauthorized(response.response?.statusCode,
                                          body: response.result.value)
                completionHandler(response)
            }
    }

    /// The legacy server reports an expired token either as HTTP 401 or as a 200 whose
    /// JSON `status` is 401 (the legacy code decoded a `Token` model for that). No
    /// refresh token exists here, so tell the student instead of failing silently.
    public func alertIfUnauthorized(_ httpStatus: Int?, body: Any?) {
        let jsonStatus = (body as? [String: Any])?["status"] as? Int
        guard httpStatus == 401 || jsonStatus == 401 else { return }
        ProgressView.shared.hideProgressView()
        showAlertMsgOnMainWindow(title: kOOps, message: kSessionExpired)
    }
}

// MARK: - Offline / session strings (internal — only this file shows them)

let kOOps = "Oops!"
let kNoInternet = "Please check your internet connection and try again."
let kSessionExpired = "Your session has expired. Please go back and open this again."

// MARK: - Logging

/// The original inlined ~25 lines of pretty-printing into every method. Factored out
/// here, and silent in release so response bodies (which carry student data) never
/// reach device logs on a shipped build.
public enum NFLog {
    public static func request<T>(_ serviceName: String,
                                  parameters: [String: Any]?,
                                  response: DataResponse<T>) {
        #if DEBUG
        print("\\\\ NATIVE FEATURE API \\\\")
        print("Service Name :: \(serviceName)")
        if let parameters { print("Params :: \(parameters)") }
        print("HTTP :: \(response.response?.statusCode ?? -1)")
        if let data = response.data,
           let jsonObject = try? JSONSerialization.jsonObject(with: data, options: []),
           let prettyData = try? JSONSerialization.data(withJSONObject: jsonObject,
                                                        options: .prettyPrinted),
           let prettyString = String(data: prettyData, encoding: .utf8) {
            print("📦 Response JSON:\n\(prettyString)")
        }
        #endif
    }
}
