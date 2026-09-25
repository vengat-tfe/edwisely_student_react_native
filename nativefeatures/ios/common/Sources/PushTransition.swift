//
//  PushTransition.swift
//  NativeFeaturesCommon (moved from CourseRegistrationNative — shared by every ported feature)
//
//  Makes a modally-presented ported flow (course registration, Feedbacks) animate like a NAVIGATION PUSH
//  (slide in from the trailing edge, parallax the presenter out) instead of the
//  default `coverVertical` slide-up.
//
//  WHY: each ported flow has to be *presented* — React Native's root is not a
//  UINavigationController, so there is no stack to push onto — but every other feature
//  in the app is an RN screen pushed onto a native stack. Left as a modal it read as a
//  bottom-up sheet and felt like a different app. UIKit ships no built-in
//  "slide from right" modal transition (UIModalTransitionStyle only offers
//  coverVertical / flipHorizontal / crossDissolve / partialCurl), so it's a custom
//  animator.
//
//  Timings match UINavigationController's push: 0.35s, easeOut, presenter shifted 30%
//  of its width — so it is visually indistinguishable from a real push.
//

import UIKit

public final class NFPushTransitionDelegate: NSObject, UIViewControllerTransitioningDelegate {

    /// Held by the presented controller (`transitioningDelegate` is weak), so the
    /// bridge keeps a strong reference on the nav controller it creates.
    public static let shared = NFPushTransitionDelegate()

    public func animationController(
        forPresented presented: UIViewController,
        presenting: UIViewController,
        source: UIViewController
    ) -> UIViewControllerAnimatedTransitioning? {
        NFPushAnimator(isPresenting: true)
    }

    public func animationController(
        forDismissed dismissed: UIViewController
    ) -> UIViewControllerAnimatedTransitioning? {
        NFPushAnimator(isPresenting: false)
    }
}

final class NFPushAnimator: NSObject, UIViewControllerAnimatedTransitioning {

    private let isPresenting: Bool
    private let duration: TimeInterval = 0.35
    /// How far the outgoing screen drifts, as a fraction of its width — UIKit's own
    /// push uses roughly a third.
    private let parallax: CGFloat = 0.3

    init(isPresenting: Bool) {
        self.isPresenting = isPresenting
        super.init()
    }

    func transitionDuration(using context: UIViewControllerContextTransitioning?) -> TimeInterval {
        duration
    }

    func animateTransition(using context: UIViewControllerContextTransitioning) {
        let container = context.containerView

        guard
            let fromVC = context.viewController(forKey: .from),
            let toVC = context.viewController(forKey: .to)
        else {
            context.completeTransition(false)
            return
        }

        let width = container.bounds.width

        if isPresenting {
            container.addSubview(toVC.view)
            toVC.view.frame = container.bounds
            toVC.view.transform = CGAffineTransform(translationX: width, y: 0)

            UIView.animate(
                withDuration: duration,
                delay: 0,
                options: [.curveEaseOut],
                animations: {
                    toVC.view.transform = .identity
                    fromVC.view.transform = CGAffineTransform(translationX: -width * self.parallax, y: 0)
                },
                completion: { _ in
                    // ALWAYS reset the presenter's transform: it stays in the hierarchy
                    // underneath, and a leftover transform would shift the whole RN app.
                    fromVC.view.transform = .identity
                    context.completeTransition(!context.transitionWasCancelled)
                }
            )
        } else {
            container.insertSubview(toVC.view, belowSubview: fromVC.view)
            toVC.view.frame = container.bounds
            toVC.view.transform = CGAffineTransform(translationX: -width * parallax, y: 0)

            UIView.animate(
                withDuration: duration,
                delay: 0,
                options: [.curveEaseOut],
                animations: {
                    fromVC.view.transform = CGAffineTransform(translationX: width, y: 0)
                    toVC.view.transform = .identity
                },
                completion: { _ in
                    fromVC.view.transform = .identity
                    toVC.view.transform = .identity
                    context.completeTransition(!context.transitionWasCancelled)
                }
            )
        }
    }
}
