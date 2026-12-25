import AppKit
import Carbon.HIToolbox

/// Tells the T3 window that the user calls the assistant, from any app.
@MainActor final class Caller {
  static let shared = Caller()
  private static let patience: Duration = .seconds(25)

  private var count = 0
  private var rangAt: Date?
  private var distraction: (site: String, minutes: Int)?
  private var waiting: [UUID: CheckedContinuation<Void, Never>] = [:]
  private var hotKey: EventHotKeyRef?
  /// Where Ctrl+D ends the input of a shell or edits code, so it stays theirs.
  private static let keepsCtrlD: Set<String> = [
    "com.apple.Terminal", "com.googlecode.iterm2", "dev.warp.Warp-Stable", "com.mitchellh.ghostty",
    "net.kovidgoyal.kitty", "com.github.wez.wezterm", "org.alacritty", "com.microsoft.VSCode",
    "com.todesktop.230313mzl4w4u92", "dev.zed.Zed",
  ]

  /// Ctrl+D. macOS needs no permission for this kind of shortcut, and it hears no other key.
  func listen() {
    var pressed = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
    InstallEventHandler(
      GetApplicationEventTarget(),
      { _, _, _ in
        Task { @MainActor in Caller.shared.ring() }
        return noErr
      }, 1, &pressed, nil, nil)
    follow(NSWorkspace.shared.frontmostApplication)
  }

  /// The key is held only while he is in neither T3, which hears it itself, nor a terminal.
  func follow(_ app: NSRunningApplication?) {
    guard isInstalled, wantsHotKey else { return }
    let id = app?.bundleIdentifier ?? ""
    let isWanted = !id.hasPrefix("com.t3tools.") && !Caller.keepsCtrlD.contains(id)
    if isWanted, hotKey == nil {
      let key = EventHotKeyID(signature: OSType(0x5433_4341), id: 1)
      let status = RegisterEventHotKey(
        UInt32(kVK_ANSI_D), UInt32(controlKey), key, GetApplicationEventTarget(), 0, &hotKey)
      if status != noErr { NSLog("companion: Ctrl+D is taken (\(status))") }
    } else if !isWanted, let held = hotKey {
      UnregisterEventHotKey(held)
      hotKey = nil
    }
  }

  func ring(distraction: (site: String, minutes: Int)? = nil) {
    // A call keeps him where he is; only the reminder about a distraction brings T3 up.
    if distraction != nil { showT3() }
    count += 1
    rangAt = Date()
    self.distraction = distraction
    waiting.values.forEach { $0.resume() }
    waiting.removeAll()
  }

  /// Opening the app is the one way to bring it forward that works from the background.
  func showT3() {
    let running = NSWorkspace.shared.runningApplications.filter {
      $0.bundleIdentifier?.hasPrefix("com.t3tools.") == true && $0.activationPolicy == .regular
    }
    guard isInstalled, let app = running.first(where: \.isActive) ?? running.first, let url = app.bundleURL
    else { return }
    NSWorkspace.shared.openApplication(at: url, configuration: NSWorkspace.OpenConfiguration())
  }

  /// Waits for a ring after the one the window knows, for a while.
  func next(after known: Int) async -> Reply {
    if known == count {
      let id = UUID()
      Task {
        try? await Task.sleep(for: Caller.patience)
        waiting.removeValue(forKey: id)?.resume()
      }
      await withCheckedContinuation { waiting[id] = $0 }
    }
    var answer: [String: Any] = ["n": count, "secondsAgo": NSNull(), "distraction": NSNull()]
    if let rangAt { answer["secondsAgo"] = Date().timeIntervalSince(rangAt) }
    if let distraction { answer["distraction"] = ["site": distraction.site, "minutes": distraction.minutes] }
    return .json(answer)
  }
}
