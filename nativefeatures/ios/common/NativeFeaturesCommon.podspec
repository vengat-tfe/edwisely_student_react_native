
require 'json'

Pod::Spec.new do |s|
  s.name             = 'NativeFeaturesCommon'
  s.version          = '1.0.0'
  s.summary          = 'Shared UIKit/networking helpers for the features ported from the native iOS student app.'
  s.description      = <<-DESC
    The pieces every ported legacy feature needs and that used to be duplicated per
    feature: the blocking ProgressView, the OK alerts, the toast + status-bar Utils,
    the UIColor hex initialisers, and the Alamofire 4 WebServices base. Course
    registration and Feedbacks both depend on this pod, so there is exactly one copy.
  DESC
  s.homepage         = 'https://edwisely.com'
  s.license          = { :type => 'Proprietary' }
  s.author           = { 'Edwisely' => 'info@techfidelite.in' }
  s.platform         = :ios, '15.1'
  s.source           = { :path => '.' }
  s.swift_version    = '5.0'

  # Everything the feature pods call is `public` — they import this module
  # (`import NativeFeaturesCommon`). Anything feature-specific (endpoints, the student
  # session, per-feature constants) stays in the feature's own pod.
  s.source_files = 'Sources/**/*.{swift,h,m,mm}'

  # Alamofire is pinned to v4: the ported call sites use `DataResponse<Any>` and
  # `Alamofire.SessionManager`, which do not exist in Alamofire 5. Every feature pod
  # pins the same range, so CocoaPods resolves ONE Alamofire.
  s.dependency 'Alamofire', '~> 4.5'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    # The ported code predates Swift 6 concurrency checking.
    'SWIFT_VERSION' => '5.0',
  }
end
