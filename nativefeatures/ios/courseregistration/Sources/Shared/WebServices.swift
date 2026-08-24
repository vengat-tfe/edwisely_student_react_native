//
//  WebServices.swift
//  CourseRegistrationNative
//
//  SLIM port of the iOS app's Supporting_Files/Helper/WebServices.swift (4,086 lines).
//  Course registration calls exactly two methods — apiGetWithoutToken (3x) and
//  apiPostJSONEncoding (1x) — so only those are here. Signatures are byte-for-byte the
//  originals (Alamofire 4's `DataResponse<Any>`) so the ported files compile unchanged.
//
//  ⚠️ NO AUTH HEADER, ON PURPOSE. The legacy methods built an `authHeaders` value and
//  then passed `headers: nil` to Alamofire — so these three Lambda endpoints have
//  always been called unauthenticated, and the gateway accepts them that way. That
//  quirk is preserved verbatim rather than "fixed": adding a bearer token here would
//  change what the backend receives, and this port is not the place to discover
//  whether it rejects one. It also means this pod needs no token plumbing from RN.
//

import UIKit
import Alamofire

class WebServices: NSObject {

    static let shared: WebServices = {
        let sharedInstance = WebServices()
        return sharedInstance
    }()

    private let reachability = NetworkReachabilityManager(host: "www.apple.com")

    func isNetworkReachable() -> Bool {
        return reachability?.isReachable ?? false
    }

    /// Mirrors the legacy guard: kill the loader and show the offline alert, then
    /// abort the request. Returns true when the caller should bail.
    private func failOffline() -> Bool {
        guard !isNetworkReachable() else { return false }
        ProgressView.shared.hideProgressView()
        showAlertMsgOnMainWindow(title: kOOps, message: kNoInternet)
        return true
    }

    // MARK: - GET (no token — see the file header)

    func apiGetWithoutToken(serviceName: String,
                            parameters: [String: Any]?,
                            completionHandler: @escaping (_ response: DataResponse<Any>) -> ()) {

        if failOffline() { return }

        let manager = Alamofire.SessionManager.default
        manager.session.configuration.timeoutIntervalForRequest = 120

        manager.request(serviceName,
                        method: .get,
                        parameters: parameters,
                        encoding: URLEncoding.default,
                        headers: nil)
            .responseJSON { (response: DataResponse<Any>) in
                CRLog.request(serviceName, parameters: parameters, response: response)
                completionHandler(response)
            }
    }

    // MARK: - POST (JSON body, no token — see the file header)

    func apiPostJSONEncoding(serviceName: String,
                             parameters: [String: Any]?,
                             completionHandler: @escaping (_ response: DataResponse<Any>) -> ()) {

        if failOffline() { return }

        let manager = Alamofire.SessionManager.default
        manager.session.configuration.timeoutIntervalForRequest = 120

        manager.request(serviceName,
                        method: .post,
                        parameters: parameters,
                        encoding: JSONEncoding.default,
                        headers: nil)
            .responseJSON { (response: DataResponse<Any>) in
                CRLog.request(serviceName, parameters: parameters, response: response)
                completionHandler(response)
            }
    }
}

// MARK: - Offline strings

let kOOps = "Oops!"
let kNoInternet = "Please check your internet connection and try again."

// MARK: - Logging

/// The original inlined ~25 lines of pretty-printing into every method. Factored out
/// here, and silent in release so response bodies (which carry student and slot data)
/// never reach device logs on a shipped build.
enum CRLog {
    static func request(_ serviceName: String,
                        parameters: [String: Any]?,
                        response: DataResponse<Any>) {
        #if DEBUG
        print("\\\\ COURSE REGISTRATION API \\\\")
        print("Service Name :: \(serviceName)")
        if let parameters { print("Params :: \(parameters)") }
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
