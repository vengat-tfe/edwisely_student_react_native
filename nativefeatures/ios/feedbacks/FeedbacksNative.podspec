
require 'json'

Pod::Spec.new do |s|
  s.name             = 'FeedbacksNative'
  s.version          = '1.0.0'
  s.summary          = 'Unit, Subjective (semester) and General feedback, ported from the native iOS student app.'
  s.description      = <<-DESC
    The UIKit feedback flows lifted from the legacy iOS student app and exposed to
    React Native through one bridge module:
      - Unit feedback      faculty star ratings per unit   (SubjectFeedbackListVC → SubjectFeedbackVC)
      - Subjective         semester feedback questionnaire (semesterFeedbackListVC → semesterFeedbackQuestionVC)
      - General            classroom survey                (SurvayPaginationVC → SurvayContentVC)
    plus the points "Congrats" sheet shown after a submit when the points module is on.
    The legacy token is pushed in from JS (FBSession) — this pod never logs in.
  DESC
  s.homepage         = 'https://edwisely.com'
  s.license          = { :type => 'Proprietary' }
  s.author           = { 'Edwisely' => 'info@techfidelite.in' }
  s.platform         = :ios, '15.1'
  s.source           = { :path => '.' }
  s.swift_version    = '5.0'

  # ── Sources ────────────────────────────────────────────────────────────────
  # Sources/UnitFeedback, SemesterFeedback, GeneralFeedback, Points
  #                    the ported screens + cells + models (verbatim except the
  #                    commented PORT EDITs)
  # Sources/Shared     feedback-only glue: endpoints, constants, FBSession (the RN
  #                    seam), and the legacy Utils/UIKit helpers these screens call.
  #                    Alerts / ProgressView / toast / WebServices come from
  #                    NativeFeaturesCommon — NOT re-implemented here.
  # Sources/Bridge     the RN bridge (the only RN-aware code)
  s.source_files = 'Sources/**/*.{swift,h,m,mm}'

  # ── Resources ──────────────────────────────────────────────────────────────
  # `resources`, NOT `resource_bundles` — the ported code loads its UI with
  # `bundle: nil` (UIStoryboard(name:"Feedbacks", bundle:nil), UINib(... bundle:nil)),
  # which resolves against the MAIN app bundle. Same reasoning as course registration.
  #
  # Resources/Lottie/*.json ships loose into the main bundle because the storyboard's
  # LottieAnimationView resolves `animationName` against Bundle.main.
  #
  # ⚠️ Assets/FeedbacksAssets.xcassets is NOT listed here — plugins/withNativeFeatures.js
  # merges it into the app's Images.xcassets at prebuild (one Assets.car producer).
  s.resources = [
    'Resources/Feedbacks.storyboard',
    'Resources/Lottie/*.json',
    'Resources/Fonts/**/*.{ttf,otf}',
    'Sources/**/*.xib',
  ]

  # ── Dependencies ───────────────────────────────────────────────────────────
  # Shared ProgressView / alerts / toast / UIColor hex / WebServices / push transition.
  s.dependency 'NativeFeaturesCommon'
  # Alamofire 4 — the ported call sites use `DataResponse<T>` (Alamofire 5 has none).
  s.dependency 'Alamofire', '~> 4.5'
  # Star rating (Unit + Subjective question cell). Legacy app: 25.0.1.
  s.dependency 'Cosmos', '~> 25.0'
  # 0–10 slider for Subjective questions with rating_scale > 5. Legacy app: 0.1.1.
  s.dependency 'SteppableSlider', '~> 0.1.1'
  # Bottom sheet hosting the points "Congrats" screen. Legacy app: 2.7.1.
  s.dependency 'FittedSheets', '~> 2.7'
  # "Thanks for submitting" animation on the Unit feedback screen. Legacy app: 4.5.1.
  s.dependency 'lottie-ios', '~> 4.5'

  # React Native bridge (RCT_EXTERN_MODULE lives in Sources/Bridge).
  s.dependency 'React-Core'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_VERSION' => '5.0',
  }
end
