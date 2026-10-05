require 'json'

Pod::Spec.new do |s|
  s.name             = 'CourseRegistrationNative'
  s.version          = '1.0.0'
  s.summary          = 'Course registration feature ported from the native iOS student app.'
  s.description      = <<-DESC
    The UIKit course-registration feature (group list, subject/section selection,
    faculty choice with live slot counters, and the Firestore enrolment transaction)
    lifted from the legacy iOS student app and exposed to React Native through a
    single bridge module. The student session (ids, roll number, academic year,
    division, performance band) is pushed in from JS via CRSession — this pod never
    logs in on its own.
  DESC
  s.homepage         = 'https://edwisely.com'
  s.license          = { :type => 'Proprietary' }
  s.author           = { 'Edwisely' => 'info@techfidelite.in' }
  s.platform         = :ios, '15.1'
  s.source           = { :path => '.' }
  s.swift_version    = '5.0'

  # ── Sources ────────────────────────────────────────────────────────────────
  # Sources/CourseRegistration  the ported feature files (verbatim from the iOS app,
  #                             except three commented PORT EDITs in
  #                             CourseRegChooseFaultyVC — see that file's header)
  # Sources/Shared              course-registration-only glue: its three Lambda
  #                             endpoints, constants, and the CRSession RN seam.
  #                             (WebServices/Utils/ProgressView/alerts moved to the
  #                             NativeFeaturesCommon pod — see nativefeatures/ios/common.)
  # Sources/Support             CourseRegistrationData, borrowed from the legacy
  #                             dashboard response model
  # Sources/Bridge              the RN bridge (the only RN-aware code)
  s.source_files = 'Sources/**/*.{swift,h,m,mm}'

  # ── Resources ──────────────────────────────────────────────────────────────
  # IMPORTANT: `resources`, NOT `resource_bundles`. Every ported file loads its UI
  # with `bundle: nil` (UIStoryboard(name:"CourseRegistration", bundle:nil),
  # UINib(nibName:"CourseRegGroupTableVC", bundle:nil)), which resolves against the
  # MAIN app bundle. A resource_bundle would put them in a nested .bundle and every
  # screen would fail to load at runtime.
  #
  # CRSuccess.gif is loaded by path — Bundle.main.path(forResource:"CRSuccess",
  # ofType:"gif") in configureGif() — so it must ship as a loose resource here rather
  # than as an asset-catalog entry.
  #
  # ⚠️ DO NOT add Assets/CourseRegistrationAssets.xcassets here. CocoaPods compiles any
  # .xcassets in `resources` into <App>.app/Assets.car — which the app target ALSO
  # produces from its own Images.xcassets, giving:
  #     "Multiple commands produce .../EdwiselyStudent.app/Assets.car"
  # Instead, plugins/withNativeFeatures.js merges those imagesets INTO the app's
  # Images.xcassets at prebuild. That keeps one Assets.car producer and preserves
  # main-bundle UIImage(named:) lookup, which the ported code and the storyboard/xibs
  # depend on.
  s.resources = [
    'Resources/CourseRegistration.storyboard',
    'Resources/CRSuccess.gif',
    'Resources/Fonts/**/*.{ttf,otf}',
    'Sources/**/*.xib',
  ]

  # ── Dependencies ───────────────────────────────────────────────────────────
  # The shared helpers (ProgressView, alerts, toast/status bar, UIColor hex,
  # WebServices) — one copy for every ported feature. Local pod, linked by
  # plugins/withNativeFeatures.js ahead of the feature pods.
  s.dependency 'NativeFeaturesCommon'
  # Alamofire is pinned to v4 because the ported call sites use `DataResponse<Any>`
  # and `Alamofire.SessionManager`, which do not exist in Alamofire 5. (The faculty
  # app's attendance port pins the same version, and they resolve identically.)
  s.dependency 'Alamofire', '~> 4.5'
  # Success animation in CourseRegChooseFaultyVC (`sd_setImage(with: gifURL)`).
  s.dependency 'SDWebImage'
  # The feature reads and writes Firestore directly (group/subject/section trees and
  # the enrolment transaction). Pinned to the version @react-native-firebase/firestore
  # already resolves in this app so CocoaPods gets ONE FirebaseFirestore in the graph —
  # a second, different version is a hard resolution failure.
  s.dependency 'FirebaseFirestore', '~> 12.15.0'

  # React Native bridge (RCT_EXTERN_MODULE lives in Sources/Bridge).
  s.dependency 'React-Core'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    # The ported code predates Swift 6 concurrency checking; keep it in Swift 5
    # language mode so it builds without a concurrency audit.
    'SWIFT_VERSION' => '5.0',
  }
end
