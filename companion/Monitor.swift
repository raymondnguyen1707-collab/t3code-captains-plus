import AppKit
import SwiftUI

private let chromium = [
  "com.citrolabs.ego.lite", "com.google.Chrome", "com.brave.Browser", "com.microsoft.edgemac",
  "company.thebrowser.Browser", "com.vivaldi.Vivaldi",
]
private let browsers = chromium + ["com.apple.Safari"]
private func number(_ name: String, _ fallback: Double) -> Double {
  ProcessInfo.processInfo.environment[name].flatMap(Double.init) ?? fallback
}

/// Watches the front app and, in a browser, the tab's site and title. Everything stays on this Mac.
@MainActor final class Monitor {
  static let shared = Monitor()
  private static let tick: Double = 10
  private static let idle: Double = 5 * 60
  private let limit = number("T3_COMPANION_LIMIT", 30 * 60)
  private let again = number("T3_COMPANION_AGAIN", 10 * 60)

  private var streak = Streak()
  private var current: Store.Segment?
  private var lastAt = Date()
  private var isBusy = false
  private var videoKinds: [String: Kind] = [:]

  func start() {
    let timer = Timer(timeInterval: Monitor.tick, repeats: true) { _ in
      Task { @MainActor in await Monitor.shared.step() }
    }
    RunLoop.main.add(timer, forMode: .common)
  }

  private var isLocked: Bool {
    (CGSessionCopyCurrentDictionary() as? [String: Any])?["CGSSessionScreenIsLocked"] as? Bool == true
      || CGDisplayIsAsleep(CGMainDisplayID()) != 0
  }

  private func step() async {
    guard !isBusy else { return }
    isBusy = true
    defer { isBusy = false }
    let now = Date()
    let elapsed = now.timeIntervalSince(lastAt)
    lastAt = now
    let settings = await Store.shared.settings()
    // A longer gap means the Mac slept.
    guard elapsed < 60, !settings.isPaused, !isLocked, let app = NSWorkspace.shared.frontmostApplication else {
      return await close()
    }
    let id = app.bundleIdentifier ?? ""
    let name = app.localizedName ?? id
    var site: String?
    var title: String?
    var kind = Kind.work
    if browsers.contains(id), permission(id, ask: false) == noErr, let tab = await readTab(id) {
      if tab.isPrivate {
        site = "cửa sổ ẩn danh"
      } else if let url = URL(string: tab.url), url.scheme?.hasPrefix("http") == true {
        site = url.host()?.lowercased().replacingOccurrences(of: "www.", with: "")
        title = String(tab.title.prefix(200))
        kind = await self.kind(url, title: tab.title)
      }
    } else if let bundle = app.bundleURL.flatMap(Bundle.init(url:)),
      (bundle.infoDictionary?["LSApplicationCategoryType"] as? String)?.contains("games") == true
    {
      kind = .distraction
    }
    let sinceInput = CGEventSource.secondsSinceLastEventType(
      .combinedSessionState, eventType: CGEventType(rawValue: ~0)!)
    // Nobody touches the mouse during a video, so only other moments go idle.
    if sinceInput > Monitor.idle, kind == .work { kind = .away }
    await note(Store.Segment(from: now.addingTimeInterval(-elapsed), to: now, app: name, site: site, title: title, kind: kind))

    guard isWorkTime(await Store.shared.routine(), at: now) else { return streak.reset() }
    if streak.add(elapsed, kind, limit: limit, again: again) {
      showReminder(site: site ?? name, host: site, minutes: Int(streak.seconds / 60))
    }
  }

  private func kind(_ url: URL, title: String) async -> Kind {
    let found = siteKind(url, lesson: await Store.shared.lesson(dayName()), allowed: await Store.shared.allowedSites())
    guard case .video(let id) = found else {
      if case .plain(let kind) = found { return kind }
      return .work
    }
    if let known = videoKinds[id] { return known }
    let page = await pageText("https://www.youtube.com/watch?v=\(id)")
    let isMusic = page?.contains("\"category\":\"Music\"")
    // Unreachable: decide by nothing, ask again next time.
    guard let isMusic, page?.contains("\"category\":\"") == true else { return .work }
    if videoKinds.count > 500 { videoKinds.removeAll() }
    videoKinds[id] = isMusic ? .music : .distraction
    return videoKinds[id]!
  }

  private func note(_ next: Store.Segment) async {
    if var last = current, last.app == next.app, last.site == next.site, last.kind == next.kind,
      dayName(last.from) == dayName(next.to), last.to.timeIntervalSince(last.from) < 300
    {
      last.to = next.to
      last.title = next.title
      current = last
      return
    }
    await close()
    current = next
  }
  private func close() async {
    guard let last = current else { return }
    current = nil
    do { try await Store.shared.append(last) } catch { NSLog("companion: activity not saved: \(error)") }
  }

  // MARK: browser

  private func permission(_ bundle: String, ask: Bool) -> OSStatus {
    let target = NSAppleEventDescriptor(bundleIdentifier: bundle)
    return AEDeterminePermissionToAutomateTarget(
      target.aeDesc, AEEventClass(typeWildCard), AEEventID(typeWildCard), ask)
  }
  private struct Tab { let url: String, title: String, isPrivate: Bool }
  private func readTab(_ bundle: String) async -> Tab? {
    let read =
      bundle == "com.apple.Safari"
      ? "set t to current tab of front window\nreturn (URL of t) & linefeed & (name of t) & linefeed & \"normal\""
      : "set t to active tab of front window\nreturn (URL of t) & linefeed & (title of t) & linefeed & (mode of front window)"
    let script = "with timeout of 3 seconds\ntell application id \"\(bundle)\"\n\(read)\nend tell\nend timeout"
    guard let data = await run("/usr/bin/osascript", ["-e", script], timeout: 5) else { return nil }
    let lines = String(decoding: data, as: UTF8.self).split(separator: "\n", omittingEmptySubsequences: false)
    guard lines.count >= 3 else { return nil }
    return Tab(url: String(lines[0]), title: String(lines[1]), isPrivate: lines[2] == "incognito")
  }

  /// The browsers that are open, and whether macOS lets us read their tabs.
  private var browserStates: [[String: Any]] {
    NSWorkspace.shared.runningApplications.filter { browsers.contains($0.bundleIdentifier ?? "") }.map {
      let status = permission($0.bundleIdentifier!, ask: false)
      return [
        "id": $0.bundleIdentifier!, "name": $0.localizedName ?? "",
        "state": status == noErr ? "granted" : status == OSStatus(errAEEventNotPermitted) ? "denied" : "ask",
      ]
    }
  }
  /// macOS shows its own question for each open browser.
  func askPermission() {
    for app in NSWorkspace.shared.runningApplications where browsers.contains(app.bundleIdentifier ?? "") {
      let bundle = app.bundleIdentifier!
      DispatchQueue.global().async {
        let target = NSAppleEventDescriptor(bundleIdentifier: bundle)
        _ = AEDeterminePermissionToAutomateTarget(
          target.aeDesc, AEEventClass(typeWildCard), AEEventID(typeWildCard), true)
      }
    }
  }

  func report(_ day: String) async -> Reply {
    var segments = await Store.shared.segments(day)
    if let current, dayName(current.from) == day { segments.append(current) }
    var totals: [String: Double] = [:]
    var places: [String: (kind: Kind, seconds: Double)] = [:]
    for segment in segments {
      let seconds = segment.to.timeIntervalSince(segment.from)
      totals[segment.kind.rawValue, default: 0] += seconds
      guard segment.kind != .away else { continue }
      let key = "\(segment.kind.rawValue)|\(segment.site ?? segment.app)"
      places[key] = (segment.kind, (places[key]?.seconds ?? 0) + seconds)
    }
    let top = places.sorted { $0.value.seconds > $1.value.seconds }.prefix(8).map {
      ["name": String($0.key.split(separator: "|", maxSplits: 1)[1]), "kind": $0.value.kind.rawValue, "seconds": $0.value.seconds.rounded()] as [String: Any]
    }
    return .json([
      "isPaused": await Store.shared.settings().isPaused, "browsers": browserStates,
      "totals": totals.mapValues { $0.rounded() }, "top": Array(top),
      "streakSeconds": day == dayName() ? streak.seconds.rounded() : 0, "limitSeconds": limit,
    ])
  }

  // MARK: reminder

  private var panel: NSPanel?
  func showReminder(site: String, host: String?, minutes: Int) {
    panel?.close()
    let view = ReminderView(
      site: site, minutes: minutes, canAllow: host != nil,
      onBack: { [weak self] in
        self?.panel?.close()
        Caller.shared.ring(distraction: (site, max(1, minutes)))
      },
      onLater: { [weak self] in self?.panel?.close() },
      onAllow: { [weak self] in
        self?.panel?.close()
        self?.streak.reset()
        if let host { Task { try? await Store.shared.allowToday(host) } }
      })
    let next = NSPanel(contentViewController: NSHostingController(rootView: view))
    next.styleMask = [.titled, .nonactivatingPanel, .fullSizeContentView]
    next.titlebarAppearsTransparent = true
    next.titleVisibility = .hidden
    next.isMovableByWindowBackground = true
    next.level = .statusBar
    next.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
    next.isReleasedWhenClosed = false
    next.hidesOnDeactivate = false
    if let screen = NSScreen.main?.visibleFrame {
      next.layoutIfNeeded()
      next.setFrameOrigin(NSPoint(x: screen.midX - next.frame.width / 2, y: screen.maxY - next.frame.height - 24))
    }
    panel = next
    next.orderFrontRegardless()
    NSSound(named: "Glass")?.play()
  }
}

private struct ReminderView: View {
  let site: String
  let minutes: Int
  let canAllow: Bool
  let onBack: () -> Void
  let onLater: () -> Void
  let onAllow: () -> Void
  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      Text("Anh đã sao nhãng \(max(1, minutes)) phút").font(.title2.bold())
      Text("Đang mở \(site) trong giờ làm việc. Mình quay lại việc chính nhé.")
        .foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
      HStack {
        Button("Quay lại làm việc", action: onBack).buttonStyle(.borderedProminent).keyboardShortcut(.defaultAction)
        Button("Nhắc lại sau 10 phút", action: onLater)
        if canAllow { Button("Đây là việc", action: onAllow).help("Hôm nay không tính trang này là sao nhãng") }
      }
    }
    .padding(20).frame(width: 440, alignment: .leading)
  }
}
