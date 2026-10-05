//
//  FeedbacksNativeModule.swift
//  FeedbacksNative
//
//  The ONLY entry point from React Native into the ported Feedback screens.
//
//  Flow: JS fetches the legacy token (`/auth/getLegacyToken` — the same call course
//  registration makes), calls setSession(...), then open({ type, ... }). Each flow runs
//  as a modally-presented UINavigationController, so the ported UIKit screens (which
//  push/pop freely) are self-contained and hand control back to RN when the student
//  pops past the first screen.
//
//  Mirrors CourseRegistrationNativeModule deliberately — same session → open →
//  whenClosed/event contract — so the two JS wrappers read the same.
//

import UIKit
import React
import NativeFeaturesCommon

@objc(FeedbacksNative)
final class FeedbacksNativeModule: RCTEventEmitter {

    /// Fired when a feedback flow is dismissed and control returns to React Native.
    static let closedEvent = "feedbacksClosed"

    /// NOT weak — see CourseRegistrationNativeModule.current for why.
    private static var current: FeedbacksNativeModule?

    override init() {
        super.init()
        Self.current = self
    }

    /// Promises from `whenClosed`, resolved the moment the flow is dismissed.
    ///
    /// STATIC, not per-instance: under the New Architecture's legacy-module interop the
    /// instance JS calls `whenClosed` on is not guaranteed to be `current` (the one the
    /// dismiss handler reaches). Per-instance storage parked the resolver on one instance
    /// and flushed another, so the promise never settled and the wall / dashboard never
    /// refreshed after a submit. A shared list is settled no matter which instance flushes.
    private static var closeResolvers: [RCTPromiseResolveBlock] = []

    @objc override class func requiresMainQueueSetup() -> Bool { true }

    override var methodQueue: DispatchQueue { DispatchQueue.main }

    override func supportedEvents() -> [String]! { [Self.closedEvent] }

    @objc(whenClosed:rejecter:)
    func whenClosed(_ resolve: @escaping RCTPromiseResolveBlock,
                    rejecter reject: @escaping RCTPromiseRejectBlock) {
        Self.closeResolvers.append(resolve)
    }

    /// Called by the host navigation controller once the flow has actually gone away.
    /// Settles every pending `whenClosed` promise (the path that can't be dropped), then
    /// also emits the event — JS listens to both and delivers once.
    static func emitClosed() {
        let pending = closeResolvers
        closeResolvers.removeAll()
        #if DEBUG
        print("[feedbacks] emitClosed -> resolving \(pending.count) whenClosed promise(s) + \(closedEvent)")
        #endif
        pending.forEach { $0(nil) }
        Self.current?.sendEvent(withName: Self.closedEvent, body: nil)
    }

    // MARK: - Session

    /// Expected keys (see src/modules/feedbacks/services/feedbacksNative.ts):
    ///   accessToken         : String  legacy JWT from /auth/getLegacyToken
    ///   legacyApiBaseUrl    : String  legacy Python server, e.g. https://stagingstudentpython.edwisely.com/
    ///   pointsModuleEnabled : Bool    show the points "Congrats" sheet after a submit
    ///   primaryColor        : String  brand hex, tints the native alerts
    @objc(setSession:resolver:rejecter:)
    func setSession(_ session: NSDictionary,
                    resolver resolve: @escaping RCTPromiseResolveBlock,
                    rejecter reject: @escaping RCTPromiseRejectBlock) {

        let str = { (key: String) -> String in (session[key] as? String) ?? "" }

        let accessToken = str("accessToken")
        guard !accessToken.isEmpty else {
            reject("E_NO_TOKEN", "Feedbacks: legacy access token is empty.", nil)
            return
        }
        let baseUrl = str("legacyApiBaseUrl")
        guard !baseUrl.isEmpty else {
            reject("E_NO_BASE_URL", "Feedbacks: legacyApiBaseUrl is empty.", nil)
            return
        }

        FBSession.shared.configure(accessToken: accessToken,
                                   legacyApiBaseUrl: baseUrl,
                                   pointsModuleEnabled: (session["pointsModuleEnabled"] as? Bool) ?? false)

        let primaryColor = str("primaryColor")
        if !primaryColor.isEmpty { NFConfig.shared.primaryColorHex = primaryColor }

        resolve(nil)
    }

    // MARK: - Loader

    /// Shows the native spinner. JS calls this at the very START of a tap — before the
    /// `/auth/getLegacyToken` exchange — so the whole hand-off (token → setSession → open →
    /// first screen's load) runs under ONE spinner. Two different loaders (RN's overlay
    /// handing off to this one) always overlapped, because RN's holds a 550 ms minimum.
    @objc(showLoader:rejecter:)
    func showLoader(_ resolve: @escaping RCTPromiseResolveBlock,
                    rejecter reject: @escaping RCTPromiseRejectBlock) {
        ProgressView.shared.showProgressView()
        resolve(nil)
    }

    /// Hides it — JS calls this when the hand-off fails BEFORE `open` (e.g. the token
    /// exchange). Once `open` runs, the bridge/first screen hide it themselves.
    @objc(hideLoader:rejecter:)
    func hideLoader(_ resolve: @escaping RCTPromiseResolveBlock,
                    rejecter reject: @escaping RCTPromiseRejectBlock) {
        ProgressView.shared.hideProgressView()
        resolve(nil)
    }

    /// Called from the RN logout path so no student token leaks to the next user.
    @objc(clearSession:rejecter:)
    func clearSession(_ resolve: @escaping RCTPromiseResolveBlock,
                      rejecter reject: @escaping RCTPromiseRejectBlock) {
        FBSession.shared.clear()
        resolve(nil)
    }

    // MARK: - Presentation

    /// Presents one feedback flow. `type` picks it:
    ///
    ///   "unit"     unitId: Int, subjectName: String
    ///              → SubjectFeedbackListVC (the legacy `unit_feedback` notification tap)
    ///   "semester" title: String, feedbacks: [{ id, title, submitted, ... }]
    ///              → semesterFeedbackListVC (the legacy `semester_feedback` tap)
    ///   "general"  feedbackId: Int
    ///              → loads the questions, then SurvayPaginationVC (the legacy
    ///                `Feedback` tap — CollegeNotificationsVC.getFeedbackData)
    ///
    /// Resolves once the flow is PRESENTED; `whenClosed` resolves when it goes away.
    @objc(open:resolver:rejecter:)
    func open(_ params: NSDictionary,
              resolver resolve: @escaping RCTPromiseResolveBlock,
              rejecter reject: @escaping RCTPromiseRejectBlock) {

        guard FBSession.shared.isConfigured else {
            reject("E_NO_SESSION", "Feedbacks session not set. Call setSession() before open().", nil)
            return
        }

        // ONE loader across the hand-off. React Native hides its own loader right before
        // calling `open` (it can't draw over a native modal anyway), and the native spinner
        // takes over from here: through the general-survey load, the slide-in, and — for
        // Unit — the first screen's own fetch, whose showProgressView() simply continues
        // this same spinner (ProgressView is one shared, idempotent overlay) and whose
        // response hides it. Every rejection below hides it first.
        ProgressView.shared.showProgressView()
        let fail: RCTPromiseRejectBlock = { code, message, error in
            ProgressView.shared.hideProgressView()
            reject(code, message, error)
        }

        let str = { (key: String) -> String in (params[key] as? String) ?? "" }
        let int = { (key: String) -> Int in (params[key] as? NSNumber)?.intValue ?? 0 }
        let storyboard = UIStoryboard(name: "Feedbacks", bundle: nil)

        switch str("type") {

        case "unit":
            let unitId = int("unitId")
            guard unitId > 0 else {
                fail("E_BAD_PARAMS", "Unit feedback: unitId is missing or 0.", nil)
                return
            }
            guard let root = storyboard.instantiateViewController(withIdentifier: "SubjectFeedbackListVC")
                    as? SubjectFeedbackListVC else {
                fail("E_NO_SCENE", "Feedbacks.storyboard has no scene 'SubjectFeedbackListVC'.", nil)
                return
            }
            // The legacy callers passed these as String? (`String(currentObj.unitID)`).
            root.unitId = String(unitId)
            root.subjectName = str("subjectName")
            // The list fetches on appear and hides the spinner itself.
            present(root, keepLoader: true, resolve: resolve, reject: fail)

        case "semester":
            guard let raw = params["feedbacks"] as? [Any], !raw.isEmpty,
                  let data = try? JSONSerialization.data(withJSONObject: raw),
                  let feedbacks = try? JSONDecoder().decode([Feedback].self, from: data),
                  !feedbacks.isEmpty else {
                fail("E_BAD_PARAMS", "Semester feedback: `feedbacks` is missing or empty.", nil)
                return
            }
            guard let root = storyboard.instantiateViewController(withIdentifier: "semesterFeedbackListVC")
                    as? semesterFeedbackListVC else {
                fail("E_NO_SCENE", "Feedbacks.storyboard has no scene 'semesterFeedbackListVC'.", nil)
                return
            }
            // The ported screens read (and on each submit, rewrite) the list through this
            // UserDefaults key — exactly what the legacy host screen did before pushing.
            if let encoded = try? JSONEncoder().encode(feedbacks) {
                UserDefaults.standard.set(encoded, forKey: kSemesterFeedbacksKey)
            }
            root.titleText = str("title")
            // The list renders from the passed data — nothing to wait for.
            present(root, keepLoader: false, resolve: resolve, reject: fail)

        case "general":
            let feedbackId = int("feedbackId")
            guard feedbackId > 0 else {
                fail("E_BAD_PARAMS", "General feedback: feedbackId is missing or 0.", nil)
                return
            }
            loadGeneralFeedback(feedbackId: feedbackId, storyboard: storyboard,
                                resolve: resolve, reject: fail)

        default:
            fail("E_BAD_PARAMS", "Feedbacks: unknown type '\(str("type"))'.", nil)
        }
    }

    /// Ported from CollegeNotificationsVC+TestandFeedback.swift `getFeedbackData`: load the
    /// survey, then push SurvayPaginationVC with its questions. Rejections carry a message
    /// RN shows through its own alert host.
    private func loadGeneralFeedback(feedbackId: Int,
                                     storyboard: UIStoryboard,
                                     resolve: @escaping RCTPromiseResolveBlock,
                                     reject: @escaping RCTPromiseRejectBlock) {
        // The offline guard in WebServices returns without calling back; RN checks
        // connectivity before calling open, so this is only a last-resort check.
        guard WebServices.shared.isNetworkReachable() else {
            reject("E_OFFLINE", "No internet connection. Please try again.", nil)
            return
        }

        WebServices.shared.apiGetFeedBackData(serviceName: APIs.getFeedBackData,
                                              parameters: ["feedback_id": feedbackId]) { [weak self] response in
            DispatchQueue.main.async {
                guard let self else { return }
                guard case .success(let obj) = response.result, obj.status == 200 else {
                    reject("E_LOAD_FAILED", kPleaseTryAgainLater, nil)
                    return
                }
                let questions = obj.feedbackQuestions ?? []
                // The ported pager iterates `0...answers.count-1`, which traps on an
                // empty survey — refuse here instead.
                guard !questions.isEmpty else {
                    reject("E_EMPTY", "This feedback has no questions.", nil)
                    return
                }
                guard let root = storyboard.instantiateViewController(withIdentifier: "SurvayPaginationVC")
                        as? SurvayPaginationVC else {
                    reject("E_NO_SCENE", "Feedbacks.storyboard has no scene 'SurvayPaginationVC'.", nil)
                    return
                }
                root.questions = questions
                root.feedBackId = obj.feedbackId ?? feedbackId
                // Questions are already loaded — the spinner can go once it's on screen.
                self.present(root, keepLoader: false, resolve: resolve, reject: reject)
            }
        }
    }

    /// - Parameter keepLoader: leave the native spinner up after presenting, because the
    ///   first screen fetches on appear and hides it itself (Unit). Otherwise it is
    ///   hidden once the flow is on screen.
    private func present(_ root: UIViewController,
                         keepLoader: Bool,
                         resolve: @escaping RCTPromiseResolveBlock,
                         reject: @escaping RCTPromiseRejectBlock) {
        guard let presenter = Self.topViewController() else {
            reject("E_NO_PRESENTER", "Could not find a view controller to present from.", nil)
            return
        }
        let nav = FBHostNavigationController(rootViewController: root)
        nav.modalPresentationStyle = .fullScreen
        // The ported screens draw their own headers and hide the bar themselves.
        nav.isNavigationBarHidden = true
        // Animate as a navigation PUSH, like every RN screen. `transitioningDelegate` is
        // weak — the nav controller holds the delegate too.
        nav.transitioningDelegate = NFPushTransitionDelegate.shared
        nav.fbTransitionDelegate = NFPushTransitionDelegate.shared
        Self.applyDarkStatusBar()
        presenter.present(nav, animated: true) {
            if !keepLoader { ProgressView.shared.hideProgressView() }
            resolve(nil)
        }
    }

    // MARK: - Status bar

    /// ⚠️ PLATFORM: iOS-only — the twin of Android's `BaseActivity.applyStatusBarColor()`.
    ///
    /// Every feedback screen is white, so the bar needs DARK content. It does not get it on its
    /// own: Expo sets `UIViewControllerBasedStatusBarAppearance` to NO (React Native owns the bar
    /// app-wide via SystemBars), which means a `preferredStatusBarStyle` override on these view
    /// controllers is ignored, and whatever style the launching RN route set — `light`, i.e. white
    /// icons, on any of the plum-header routes — stays put over the white flow. White on white.
    ///
    /// The app-level setter is the only lever left while that Info.plist key is NO; it is
    /// deprecated but is exactly what the key keeps alive, so the warning is expected here.
    private static var styleBeforeFlow: UIStatusBarStyle?

    fileprivate static func applyDarkStatusBar() {
        if styleBeforeFlow == nil { styleBeforeFlow = UIApplication.shared.statusBarStyle }
        UIApplication.shared.setStatusBarStyle(.darkContent, animated: false)
    }

    /// Hand the bar back to React Native; its own `syncStatusBar` re-asserts the style on the next
    /// navigation change anyway, this just avoids a dark-on-plum frame in between.
    fileprivate static func restoreStatusBar() {
        guard let previous = styleBeforeFlow else { return }
        UIApplication.shared.setStatusBarStyle(previous, animated: false)
        styleBeforeFlow = nil
    }

    // MARK: - Helpers

    private static func topViewController() -> UIViewController? {
        let keyWindow = UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }
            .first(where: { $0.activationState == .foregroundActive })?
            .windows
            .first(where: { $0.isKeyWindow })

        guard var top = keyWindow?.rootViewController else { return nil }
        while let presented = top.presentedViewController, !presented.isBeingDismissed {
            top = presented
        }
        return top
    }
}

/// Hosts a feedback flow. The ported screens call `popViewController` to go back —
/// including from their first screen, which in the legacy app returned to the
/// notification list. Here there is nothing underneath, so popping past the root
/// dismisses back to React Native.
final class FBHostNavigationController: UINavigationController {

    /// Strong hold for the (weak) transitioning delegate — see CRHostNavigationController.
    var fbTransitionDelegate: UIViewControllerTransitioningDelegate?

    override func popViewController(animated: Bool) -> UIViewController? {
        if viewControllers.count <= 1 {
            dismissFlow(animated: animated)
            return nil
        }
        return super.popViewController(animated: animated)
    }

    override func popToRootViewController(animated: Bool) -> [UIViewController]? {
        if viewControllers.count <= 1 {
            dismissFlow(animated: animated)
            return nil
        }
        return super.popToRootViewController(animated: animated)
    }

    private func dismissFlow(animated: Bool) {
        // The semester list turns the idle timer off (legacy behaviour, so the screen
        // doesn't lock mid-feedback); the legacy app never turned it back on.
        UIApplication.shared.isIdleTimerDisabled = false
        FeedbacksNativeModule.restoreStatusBar()
        dismiss(animated: animated) { FeedbacksNativeModule.emitClosed() }
    }
}
