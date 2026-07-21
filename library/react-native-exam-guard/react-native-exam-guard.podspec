require "json"

package = JSON.parse(File.read(File.join(__dir__, "package.json")))

Pod::Spec.new do |s|
  s.name         = "react-native-exam-guard"
  s.version      = package["version"]
  s.summary      = package["description"]
  s.homepage     = "https://github.com/edwisely-ai/react-native-exam-guard"
  s.license      = package["license"]
  s.authors      = { "Edwisely" => "dev@edwisely.com" }
  s.platforms    = { :ios => "13.0" }
  s.source       = { :git => "https://github.com/edwisely-ai/react-native-exam-guard.git", :tag => "#{s.version}" }
  s.source_files = "ios/**/*.{h,m,mm}"
  s.dependency "React-Core"
  s.frameworks = "UIKit", "AVFoundation", "CoreBluetooth", "CallKit", "LocalAuthentication"
end