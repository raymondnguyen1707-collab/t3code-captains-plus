Pod::Spec.new do |s|
  s.name = 'CaptainsScene'
  s.version = '1.0.0'
  s.summary = 'Draws the thread bots and the Brain in 3D.'
  s.author = 'Captains'
  s.homepage = 'https://github.com/pingdotgg/t3code'
  s.platform = :ios, '18.0'
  s.source = { :path => '.' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '*.swift'
  s.frameworks = 'SceneKit'
end
