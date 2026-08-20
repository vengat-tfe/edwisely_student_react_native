//
//  CourseRegistrationNativeModule.swift
//  CourseRegistrationNative
//
//  The ONLY entry point from React Native into the ported course-registration feature.
//
//  Flow: JS calls setSession(...) with the student identity + registration window,
//  then open(...). The feature runs as a modally-presented UINavigationController, so
//  the whole UIKit flow (which pushes/pops freely) is self-contained and hands control
//  back to RN when the user pops past its root.
//
//  Both methods take a dictionary rather than positional arguments: the session alone
//  is nine values, and a positional list that long is exactly where a silent
//  wrong-order bug lives (every id is an Int, so the compiler cannot catch a swap).
//

import UIKit
import React

@objc(CourseRegistrationNative)
final class CourseRegistrationNativeModule: NSObject {

    /// UIKit work must happen on the main thread; RN would otherwise call us on its
    /// own module queue and the first view access would trip the main-thread checker.
    @objc static func requiresMainQueueSetup() -> Bool { true }

    @objc var methodQueue: DispatchQueue { DispatchQueue.main }

    // MARK: - Session

    /// Pushes the student session in from JS. MUST be called (and resolved) before
    /// `open` — every Firestore path is built from collegeId/academicYearId/semesterId,
    /// so without it the flow would read an empty tree and show a confusingly blank UI
    /// rather than an error.
    ///
    /// Expected keys (see src/modules/course-registration/services/courseRegistrationNative.ts):
    ///   userId, collegeId, semesterId, performanceBand, academicYearId, divisionId : Int
    ///   name, departmentName, rollNumber, accessToken, primaryColor, lambdaEnv     : String
    @objc(setSession:resolver:rejecter:)
    func setSession(_ session: NSDictionary,
                    resolver resolve: @escaping RCTPromiseResolveBlock,
                    rejecter reject: @escaping RCTPromiseRejectBlock) {

        let int = { (key: String) -> Int in (session[key] as? NSNumber)?.intValue ?? 0 }
        let str = { (key: String) -> String in (session[key] as? String) ?? "" }

        let userId = int("userId")
        let collegeId = int("collegeId")
        let semesterId = int("semesterId")

        // Fail LOUDLY on the three ids that make up the Firestore key. A zero here
        // doesn't error at the Firestore layer — it silently resolves to a document
        // that doesn't exist, which surfaces as "no groups available" and sends the
        // student back to the dashboard with no explanation.
        guard userId > 0 else {
            reject("E_NO_USER", "Course registration: userId is missing or 0.", nil)
            return
        }
        guard collegeId > 0 else {
            reject("E_NO_COLLEGE",
                   "Course registration: collegeId is missing or 0. It must be the student's "
                    + "numeric college id, not the brand's college list.",
                   nil)
            return
        }
        guard semesterId > 0 else {
            reject("E_NO_SEMESTER", "Course registration: semesterId is missing or 0.", nil)
            return
        }

        // The legacy token from /auth/getLegacyToken. RN fetches it fresh on every open,
        // so an empty value here means that exchange did not actually succeed — refuse
        // rather than present a flow built on a half-configured session.
        let accessToken = str("accessToken")
        guard !accessToken.isEmpty else {
            reject("E_NO_TOKEN", "Course registration: legacy access token is empty.", nil)
            return
        }

        CRSession.shared.configure(userId: userId,
                                   collegeId: collegeId,
                                   semesterId: semesterId,
                                   name: str("name"),
                                   departmentName: str("departmentName"),
                                   rollNumber: str("rollNumber"),
                                   accessToken: accessToken,
                                   performanceBand: int("performanceBand"),
                                   academicYearId: int("academicYearId"),
                                   divisionId: int("divisionId"))

        let primaryColor = str("primaryColor")
        if !primaryColor.isEmpty { CRConfig.shared.primaryColorHex = primaryColor }
        let lambdaEnv = str("lambdaEnv")
        if !lambdaEnv.isEmpty { CRConfig.shared.lambdaEnv = lambdaEnv }

        resolve(nil)
    }

    /// Called from the RN logout path so no student identity leaks to the next user.
    @objc(clearSession:rejecter:)
    func clearSession(_ resolve: @escaping RCTPromiseResolveBlock,
                      rejecter reject: @escaping RCTPromiseRejectBlock) {
        CRSession.shared.clear()
        Utils.sharedInstance.clearStatusBarBackground()
        resolve(nil)
    }

    // MARK: - Presentation

    /// Presents the group list — the feature's single entry point, mirroring the
    /// legacy dashboard's `StartCourseReg()`.
    ///
    /// Expected keys:
    ///   endTime              : String  "yyyy-MM-dd HH:mm:ss" — drives the countdown
    ///   enrollmentStatus     : Int     0 = not enrolled (pick a group), >0 = already
    ///                                  enrolled (goes straight to faculty selection)
    ///   restrictedGroupIds   : String  comma-separated group ids to HIDE
    ///   individuallyReopened : Int     1 when this student was re-opened individually
    ///   startTime            : String  optional, carried for completeness
    @objc(open:resolver:rejecter:)
    func open(_ params: NSDictionary,
              resolver resolve: @escaping RCTPromiseResolveBlock,
              rejecter reject: @escaping RCTPromiseRejectBlock) {

        guard CRSession.shared.isConfigured else {
            reject("E_NO_SESSION",
                   "Course registration session not set. Call setSession() before open().",
                   nil)
            return
        }

        // Legacy parity: the dashboard refused to open the flow when divisionID was
        // absent, because the group list is read from .../divisions/{id}/groups and an
        // unset division means the backend hasn't finished grouping this student yet.
        // The legacy app showed a native alert here; we reject instead so the message
        // comes from RN's shared alert host and matches every other popup in the app.
        guard CRSession.shared.divisionId > 0 else {
            reject("E_NO_DIVISION", "Subject grouping is in progress. Please wait!", nil)
            return
        }

        guard let presenter = Self.topViewController() else {
            reject("E_NO_PRESENTER", "Could not find a view controller to present from.", nil)
            return
        }

        // The storyboard lives in the MAIN bundle (see the podspec's `resources`).
        let storyboard = UIStoryboard(name: "CourseRegistration", bundle: nil)
        guard let root = storyboard.instantiateViewController(withIdentifier: "CourseRegGroupVC")
                as? CourseRegGroupVC else {
            reject("E_NO_SCENE", "CourseRegistration.storyboard has no scene 'CourseRegGroupVC'.", nil)
            return
        }

        let str = { (key: String) -> String in (params[key] as? String) ?? "" }
        let int = { (key: String) -> Int in (params[key] as? NSNumber)?.intValue ?? 0 }

        root.endTime = str("endTime")
        root.CREnrollStatus = int("enrollmentStatus")
        root.CRRestrictedGroupIds = str("restrictedGroupIds")

        // ⚠️ BEHAVIOUR FIX vs the legacy app. `StartCourseReg()` never assigned
        // `courseRegistrationData` on CourseRegGroupVC, so it stayed nil all the way
        // down to CourseRegChooseFaultyVC — where `individually_reopened == 1` gates
        // the post-submit call to `update_student_active_status`. In the legacy app
        // that check could therefore never pass from this entry point, so a student
        // re-opened individually enrolled in Firestore but was never migrated back to
        // RDS. We pass it through here because RN has the value.
        root.courseRegistrationData = CourseRegistrationData(
            startTime: str("startTime"),
            endTime: str("endTime"),
            registrationsClosed: nil,
            dataPopulated: nil,
            enrollmentStatus: int("enrollmentStatus"),
            currentServerTime: nil,
            shouldDisplayCourseRegistration: nil,
            performanceBand: CRSession.shared.performanceBand,
            academicYearID: CRSession.shared.academicYearId,
            divisionID: CRSession.shared.divisionId,
            individually_reopened: int("individuallyReopened")
        )

        let nav = CRHostNavigationController(rootViewController: root)
        nav.modalPresentationStyle = .fullScreen
        // The ported screens draw their own headers and hide the bar themselves.
        nav.isNavigationBarHidden = true
        // Animate as a navigation PUSH rather than the default bottom-up modal, so the
        // feature feels like every other screen in the app. `transitioningDelegate` is
        // weak — the nav controller holds the delegate too, or the transition silently
        // falls back to coverVertical.
        nav.transitioningDelegate = CRPushTransitionDelegate.shared
        nav.crTransitionDelegate = CRPushTransitionDelegate.shared

        presenter.present(nav, animated: true) { resolve(nil) }
    }

    // MARK: - Helpers

    /// Walks from the foreground scene's key window down through presented
    /// controllers, so the flow presents above whatever RN currently has up
    /// (including RN modals).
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

/// Hosts the course-registration flow. The ported screens call
/// `navigationController?.popViewController(animated:)` to go back, including from
/// their first screen — in the legacy app that returned to the dashboard. Here there
/// is nothing underneath, so popping past the root dismisses back to React Native.
///
/// `CourseRegChooseFaultyVC` also walks the stack looking for the legacy dashboard VC
/// to pop back to; that walk is replaced by a dismiss in the ported file (see the
/// comment at its `bclose`/`bback`), which lands here.
final class CRHostNavigationController: UINavigationController {

    /// Strong hold for the transitioning delegate — UIKit's `transitioningDelegate` is
    /// weak, so without this the animator is deallocated before the transition runs and
    /// UIKit quietly reverts to the default bottom-up modal.
    var crTransitionDelegate: UIViewControllerTransitioningDelegate?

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

    /// Clears the status-bar fill the ported screens paint onto the app window before
    /// handing control back — otherwise the feature's header colour stays over RN.
    private func dismissFlow(animated: Bool) {
        Utils.sharedInstance.clearStatusBarBackground()
        dismiss(animated: animated, completion: nil)
    }

    /// Ends the whole flow from any screen inside it.
    ///
    /// Called where the legacy code walked the nav stack for `MainDashBoardVC` and
    /// popped back to it (CourseRegChooseFaultyVC's `bclose` / `bback`). The dashboard
    /// is a React Native screen underneath this presented navigation controller, so
    /// returning to it means dismissing — there is no dashboard VC on this stack to
    /// pop to, and the legacy loop would simply have found nothing and done nothing.
    static func dismissFlow(from viewController: UIViewController) {
        Utils.sharedInstance.clearStatusBarBackground()
        // Dismiss the navigation controller itself, not the child — dismissing a
        // pushed child is a no-op, which would leave the student stuck on the screen.
        let flow = viewController.navigationController ?? viewController
        flow.dismiss(animated: true, completion: nil)
    }
}
