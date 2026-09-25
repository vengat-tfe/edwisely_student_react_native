//
//  ProgressView.swift
//  NativeFeaturesCommon (moved from CourseRegistrationNative — shared by every ported feature)
//
//  Ported from the iOS app's Supporting_Files/ProgressView.swift, narrowed to the two
//  members the ported features call: showProgressView / hideProgressView. (The legacy
//  Feedback screens drove SVProgressHUD through the same two calls; they use this now.)
//
//  PORTED WITH FIXES. The legacy version attached the spinner to
//  `UIApplication.shared.keyWindow`, which is wrong three ways in this app and would
//  produce a loader that "mixes" with the UI — appearing behind the screen, sticking
//  around, or vanishing early:
//
//   1. WRONG WINDOW. `keyWindow` is deprecated and, in a multi-window app (the RN root
//      plus the toast window this port creates), returns whichever window is key at
//      that instant — sometimes a transient toast window that is then torn down,
//      taking the spinner with it. Now resolved from the foreground-active scene.
//   2. ORDER-DEPENDENT. UIKit inserts a presented view controller's view into the same
//      window, so anything pushed AFTER showProgressView() lands on top and buries the
//      spinner. This feature does exactly that — it is a presented navigation
//      controller that pushes screens while Firestore reads are in flight. A dedicated
//      window at `.alert` level is always on top.
//   3. OFF-MAIN-THREAD. Nearly every call site here is a Firestore or Alamofire
//      completion handler. UIKit mutation off the main thread is undefined behaviour;
//      now always dispatched.
//
//  It is also idempotent: show/hide are called nested in this feature (getAllData runs
//  on a 5s timer while a submit is in flight), and stacking windows would leave the
//  screen permanently dimmed.
//

import UIKit

open class ProgressView {

    public static let shared = ProgressView()

    public init() {}

    var containerView = UIView()
    var progressView = UIView()
    var activityIndicator = UIActivityIndicatorView()

    /// Its own window, above ALL view-controller content. See the file header.
    private var overlayWindow: UIWindow?

    open func showProgressView() {
        onMain { [self] in
            guard let scene = Self.activeScene() else { return }

            // Reuse an existing window rather than stacking a second one.
            let window = overlayWindow ?? UIWindow(windowScene: scene)
            overlayWindow = window
            // Give the window a real frame BEFORE anything is measured against it. A
            // freshly created, still-hidden window can report zero bounds, which sized the
            // dimming container to nothing — so it neither dimmed nor, more importantly,
            // swallowed touches, leaving the button underneath tappable while a request
            // was in flight.
            window.frame = scene.coordinateSpace.bounds
            window.windowLevel = .alert
            window.backgroundColor = .clear
            // Blocks interaction while a request is in flight — matching the legacy
            // behaviour, where the dimming container covered the screen.
            window.isUserInteractionEnabled = true
            if window.rootViewController == nil {
                let host = UIViewController()
                host.view.backgroundColor = .clear
                window.rootViewController = host
            }

            // Un-hide BEFORE measuring: the root view only takes the window's size once
            // the window is part of the scene.
            //
            // NOT makeKeyAndVisible — taking key status away from the app window would
            // dismiss the keyboard and break first-responder state on the screen below.
            window.isHidden = false

            guard let host = window.rootViewController?.view else { return }
            host.frame = window.bounds
            host.layoutIfNeeded()

            containerView.removeFromSuperview()
            containerView.frame = host.bounds
            containerView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
            containerView.backgroundColor = UIColor(hex: 0xffffff, alpha: 0.3)

            progressView.frame = CGRect(x: 0, y: 0, width: 80, height: 80)
            progressView.center = CGPoint(x: host.bounds.midX, y: host.bounds.midY)
            progressView.autoresizingMask = [
                .flexibleTopMargin, .flexibleBottomMargin,
                .flexibleLeftMargin, .flexibleRightMargin,
            ]
            progressView.backgroundColor = UIColor(hex: 0x444444, alpha: 0.7)
            progressView.clipsToBounds = true
            progressView.layer.cornerRadius = 10

            activityIndicator.frame = CGRect(x: 0, y: 0, width: 40, height: 40)
            activityIndicator.style = .large
            activityIndicator.color = .white
            activityIndicator.center = CGPoint(x: progressView.bounds.midX,
                                               y: progressView.bounds.midY)

            progressView.addSubview(activityIndicator)
            containerView.addSubview(progressView)
            host.addSubview(containerView)

            activityIndicator.startAnimating()
        }
    }

    open func hideProgressView() {
        onMain { [self] in
            activityIndicator.stopAnimating()
            containerView.removeFromSuperview()
            overlayWindow?.isHidden = true
            // Release it so the window doesn't outlive the scene (e.g. after logout).
            overlayWindow = nil
        }
    }

    private static func activeScene() -> UIWindowScene? {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        return scenes.first(where: { $0.activationState == .foregroundActive }) ?? scenes.first
    }

    private func onMain(_ work: @escaping () -> Void) {
        if Thread.isMainThread { work() } else { DispatchQueue.main.async(execute: work) }
    }
}
