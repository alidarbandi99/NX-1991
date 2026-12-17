# Adds a UI-test target to the disposable generated project only.
require 'xcodeproj'
project_path, source_path = ARGV
project = Xcodeproj::Project.open(project_path)
app = project.targets.find { |target| target.name == 'App' }
abort 'Generated App target missing' unless app
test = project.new_target(:ui_test_bundle, 'AgrinestNavigationUITests', :ios, '15.0')
test.add_dependency(app)
group = project.main_group.new_group('AgrinestNavigationUITests')
source = group.new_file(source_path)
test.source_build_phase.add_file_reference(source)
test.build_configurations.each do |config|
  # Explicit product identity fixes the empty -Runner.app/PlugIns/.xctest
  # output path that collided with the linker output on Xcode 26.
  config.build_settings['PRODUCT_NAME'] = test.name
  config.build_settings['PRODUCT_MODULE_NAME'] = test.name
  config.build_settings['WRAPPER_EXTENSION'] = 'xctest'
  config.build_settings['MACH_O_TYPE'] = 'mh_bundle'
  config.build_settings['SKIP_INSTALL'] = 'YES'
  config.build_settings['SDKROOT'] = 'iphoneos'
  config.build_settings['PRODUCT_BUNDLE_IDENTIFIER'] = 'org.agrinest.horticalc.navigationuitests'
  config.build_settings['GENERATE_INFOPLIST_FILE'] = 'YES'
  config.build_settings['SWIFT_VERSION'] = '5.0'
  config.build_settings['TARGETED_DEVICE_FAMILY'] = '1,2'
  config.build_settings['TEST_TARGET_NAME'] = app.name
end
abort 'UI-test product reference missing' unless test.product_reference
test.product_reference.path = "#{test.name}.xctest"
project.save
scheme = Xcodeproj::XCScheme.new
scheme.add_build_target(app)
scheme.add_build_target(test, false)
scheme.add_test_target(test)
scheme.set_launch_target(app)
scheme.save_as(project_path, 'AgrinestNavigationUITests', true)
