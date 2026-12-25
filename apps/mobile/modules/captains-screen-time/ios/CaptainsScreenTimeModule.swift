import DeviceActivity
import ExpoModulesCore
import FamilyControls
import ManagedSettings

/// Screen Time of this iPhone, with real app names.
///
/// iOS 26.4 or later, and the entitlement com.apple.developer.family-controls.app-and-website-usage.
/// Apple allows it in every region for a development profile, and only in the EU for customers, so
/// this works in an app its owner signs and installs himself, not in one from the App Store.
/// Only one app on a phone can hold the access at a time.
public final class CaptainsScreenTimeModule: Module {
  public func definition() -> ModuleDefinition {
    Name("CaptainsScreenTime")

    /// "ready", "ask", "denied" or "unsupported".
    AsyncFunction("status") { () async -> String in
      await Self.status()
    }

    AsyncFunction("requestAccess") { () async throws -> String in
      guard #available(iOS 26.4, *) else { return "unsupported" }
      try await AuthorizationCenter.shared.requestAuthorization(for: .individual)
      return await Self.status()
    }

    /// Seconds of use of one local day, given by its first and last instant in milliseconds.
    AsyncFunction("readDay") { (from: Double, to: Double) async throws -> [String: Any]? in
      guard #available(iOS 26.4, *) else { return nil }
      return try await Self.read(
        DateInterval(
          start: Date(timeIntervalSince1970: from / 1000), end: Date(timeIntervalSince1970: to / 1000)))
    }
  }

  @MainActor private static func status() -> String {
    guard #available(iOS 26.4, *) else { return "unsupported" }
    switch AuthorizationCenter.shared.authorizationStatus {
    case .approvedWithDataAccess: return "ready"
    case .denied: return "denied"
    default: return "ask"
    }
  }

  @available(iOS 26.4, *)
  private static func read(_ day: DateInterval) async throws -> [String: Any]? {
    var total = 0.0
    var hours: [String: Double] = [:]
    var apps: [String: (name: String, seconds: Double, hours: [String: Double])] = [:]
    var isKnown = false

    let filter = DeviceActivityFilter(segment: .hourly(during: day), devices: .init([.iPhone]))
    for try await data in DeviceActivityData.activityData(filteredBy: filter, using: .live) {
      for await segment in data.activitySegments {
        isKnown = true
        let hour = String(Calendar.current.component(.hour, from: segment.dateInterval.start))
        total += segment.totalActivityDuration
        hours[hour, default: 0] += segment.totalActivityDuration
        for await category in segment.categories {
          for await activity in category.applications {
            guard let id = activity.application.bundleIdentifier else { continue }
            var app = apps[id] ?? (activity.application.localizedDisplayName ?? id, 0, [:])
            app.seconds += activity.totalActivityDuration
            app.hours[hour, default: 0] += activity.totalActivityDuration
            apps[id] = app
          }
        }
      }
    }
    guard isKnown else { return nil }
    return [
      "totalSeconds": total.rounded(),
      "hours": hours.mapValues { $0.rounded() },
      "apps": apps.map { id, app in
        ["id": id, "name": app.name, "seconds": app.seconds.rounded(), "hours": app.hours.mapValues { $0.rounded() }]
          as [String: Any]
      },
    ]
  }
}
