Pod::Spec.new do |s|
  s.name = 'CaptainsScreenTime'
  s.version = '1.0.0'
  s.summary = 'Reads the owner\'s own Screen Time on this iPhone.'
  s.author = 'Captains'
  s.homepage = 'https://github.com/pingdotgg/t3code'
  s.platform = :ios, '18.0'
  s.source = { :path => '.' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '*.swift'
  s.weak_frameworks = 'FamilyControls', 'DeviceActivity', 'ManagedSettings'
end
