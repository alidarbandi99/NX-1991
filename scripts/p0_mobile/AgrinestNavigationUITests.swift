import XCTest

// Test-only: XCTest drives actual simulator coordinates; never calls JS history.
final class AgrinestNavigationUITests: XCTestCase {
    func testNativeBackEdgeReturnsToDashboard() {
        continueAfterFailure = false
        let app = XCUIApplication(bundleIdentifier: "org.agrinest.horticalc")
        app.launchArguments += ["-AppleLanguages", "(en)", "-AppleLocale", "en_US"]
        app.launch()
        let web = app.webViews.firstMatch
        let home = web.buttons.matching(NSPredicate(format: "label == %@", "My greenhouse")).firstMatch
        let modules = web.buttons.matching(NSPredicate(format: "label == %@", "Modules")).firstMatch
        // Cold startup initializes the bundled scientific runtime before enabling
        // the dashboard. Use the same bounded startup budget as the native smoke
        // probe, not two independent waits on a partially loaded WebView.
        let ready = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in
            web.exists && home.exists && home.isHittable && modules.exists && modules.isHittable
        }, object: nil)
        let startupResult = XCTWaiter.wait(for: [ready], timeout: 300)
        if startupResult != .completed {
            let screenshot = XCTAttachment(screenshot: app.screenshot())
            screenshot.name = "iOS dashboard startup failure"
            screenshot.lifetime = .keepAlways
            add(screenshot)
            let hierarchy = XCTAttachment(string: app.debugDescription)
            hierarchy.name = "iOS accessibility hierarchy at startup failure"
            hierarchy.lifetime = .keepAlways
            add(hierarchy)
        }
        XCTAssertEqual(startupResult, .completed, "Cold startup did not expose a hittable dashboard and Modules button")
        XCTAssertTrue(home.exists && home.isHittable)
        XCTAssertTrue(modules.exists && modules.isHittable)
        modules.tap()
        let moduleHeading = web.buttons.matching(NSPredicate(format: "label CONTAINS %@ AND label CONTAINS %@", "Field Atlas", "Satellite map & parcels")).firstMatch
        XCTAssertTrue(moduleHeading.waitForExistence(timeout: 30))
        XCTAssertTrue(moduleHeading.isHittable)
        XCTAssertFalse(home.exists && home.isHittable)
        // Touch begins within the physical left-edge gesture region.
        let from = app.coordinate(withNormalizedOffset: CGVector(dx: 0.005, dy: 0.5))
        let to = app.coordinate(withNormalizedOffset: CGVector(dx: 0.8, dy: 0.5))
        from.press(forDuration: 0.04, thenDragTo: to)
        let returned = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in
            home.exists && home.isHittable && !moduleHeading.exists
        }, object: nil)
        XCTAssertEqual(XCTWaiter.wait(for: [returned], timeout: 20), .completed, "Native edge swipe did not restore the dashboard")
        let attachment = XCTAttachment(screenshot: app.screenshot())
        attachment.name = "iOS native edge back after return"
        attachment.lifetime = .keepAlways
        add(attachment)
        // The opposite native edge must traverse Forward, not leave the app.
        let right = app.coordinate(withNormalizedOffset: CGVector(dx: 0.995, dy: 0.5))
        let left = app.coordinate(withNormalizedOffset: CGVector(dx: 0.2, dy: 0.5))
        right.press(forDuration: 0.04, thenDragTo: left)
        XCTAssertTrue(moduleHeading.waitForExistence(timeout: 20), "Native forward edge did not restore modules")
        from.press(forDuration: 0.04, thenDragTo: to)
        XCTAssertEqual(XCTWaiter.wait(for: [XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in
            home.exists && home.isHittable && !moduleHeading.exists
        }, object: nil)], timeout: 20), .completed, "Second native edge back did not restore dashboard")
        // Root Back is consumed; it may not exit or reopen a previous page.
        from.press(forDuration: 0.04, thenDragTo: to)
        XCTAssertTrue(home.exists && home.isHittable)
        XCTAssertFalse(moduleHeading.exists)
        XCTAssertEqual(app.state, .runningForeground)
    }
}
