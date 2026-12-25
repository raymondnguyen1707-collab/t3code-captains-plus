import AppKit
import WebKit

/// The orb of voice mode, at the top center of the screen while T3 is behind. It also stands for
/// the helper that uses the mouse and keyboard, so there is one orb for both. It takes no clicks
/// and no keyboard, so his work goes on underneath.
@MainActor final class Overlay {
  static let shared = Overlay()

  struct State: Decodable {
    let phase: String
    let level: Double
    let caption: String
  }
  /// What the helper that uses the mouse and keyboard is doing.
  struct Hands: Decodable {
    let isActing: Bool
    let caption: String
  }

  private static let size = NSSize(width: 440, height: 260)
  /// Where the helper puts its stop button, from the top of the panel: right under the orb.
  /// The page leaves room for it.
  private static let stopTop = 80.0
  /// The helper reports twice a second, and is gone when it stops.
  private static let handsPatience: Duration = .seconds(2)
  /// A window that stopped reporting is gone, and so is its orb.
  private static let patience: Duration = .seconds(90)

  /// A test copy draws the orb even with T3 in front, and saves a picture of it here.
  private let picture = isInstalled ? nil : ProcessInfo.processInfo.environment["T3_COMPANION_ORB_SHOT"]
  private var panel: NSPanel?
  private var web: WKWebView?
  private var isOpen = false
  private var voice = State(phase: "off", level: 0, caption: "")
  private var hands: Hands?
  private var isT3Front = false
  private var forget: Task<Void, Never>?
  private var forgetHands: Task<Void, Never>?
  private var isVisible: Bool {
    if picture != nil { return isOpen || hands != nil }
    return isT3Front ? hands != nil && !isOpen : isOpen || hands != nil
  }

  /// Says whether the orb is drawn here, so that the T3 window behind it hides its own.
  func show(_ state: State) -> Bool {
    voice = state
    isOpen = state.phase != "off"
    forget?.cancel()
    if isOpen {
      forget = Task {
        try? await Task.sleep(for: Overlay.patience)
        guard !Task.isCancelled else { return }
        isOpen = false
        update()
      }
    }
    update()
    return isVisible
  }

  /// Says where the helper's stop button goes: from the top of the main screen, or nowhere while
  /// the T3 window in front shows voice mode with a stop of its own.
  func hands(_ state: Hands) -> [String: Any] {
    hands = state.isActing ? state : nil
    forgetHands?.cancel()
    if hands != nil {
      forgetHands = Task {
        try? await Task.sleep(for: Overlay.handsPatience)
        guard !Task.isCancelled else { return }
        hands = nil
        update()
      }
    }
    update()
    guard isVisible, let screen = NSScreen.screens.first else { return ["isShown": false, "stopTop": 0] }
    return ["isShown": true, "stopTop": screen.frame.maxY - screen.visibleFrame.maxY + Overlay.stopTop]
  }

  private func draw() {
    let spoken = isOpen ? voice.caption : ""
    guard isVisible,
      let data = try? JSONSerialization.data(withJSONObject: [
        "phase": isOpen ? voice.phase : "thinking", "level": min(1, max(0, voice.level)),
        "caption": String((spoken.isEmpty ? hands?.caption ?? "" : spoken).prefix(400)),
        "isActing": hands != nil,
      ]), let json = String(data: data, encoding: .utf8)
    else { return }
    web?.evaluateJavaScript("window.voice && window.voice(\(json))")
    if let picture { save(to: picture) }
  }

  private func save(to path: String) {
    web?.takeSnapshot(with: nil) { image, _ in
      guard let tiff = image?.tiffRepresentation,
        let png = NSBitmapImageRep(data: tiff)?.representation(using: .png, properties: [:])
      else { return }
      try? png.write(to: URL(fileURLWithPath: path))
    }
  }

  func front(_ app: NSRunningApplication?) {
    isT3Front = app?.bundleIdentifier?.hasPrefix("com.t3tools.") == true
    update()
  }

  private func update() {
    guard isVisible else {
      panel?.orderOut(nil)
      return
    }
    let panel = self.panel ?? make()
    // The helper works on the main screen only, and its stop button is there.
    let place = hands != nil ? NSScreen.screens.first : panel.isVisible ? panel.screen : NSScreen.main
    if let screen = place?.visibleFrame {
      let origin = NSPoint(
        x: screen.midX - Overlay.size.width / 2, y: screen.maxY - Overlay.size.height)
      if panel.frame.origin != origin { panel.setFrameOrigin(origin) }
    }
    if !panel.isVisible { panel.orderFrontRegardless() }
    draw()
  }

  private func make() -> NSPanel {
    let panel = NSPanel(
      contentRect: NSRect(origin: .zero, size: Overlay.size),
      styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
    panel.isOpaque = false
    panel.backgroundColor = .clear
    panel.hasShadow = false
    panel.level = .statusBar
    panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary]
    panel.ignoresMouseEvents = true
    panel.hidesOnDeactivate = false
    let web = WKWebView(frame: NSRect(origin: .zero, size: Overlay.size))
    web.setValue(false, forKey: "drawsBackground")
    panel.contentView = web
    let script = Bundle.main.url(forResource: "orb", withExtension: "js")
      .flatMap { try? String(contentsOf: $0, encoding: .utf8) } ?? ""
    web.loadHTMLString(
      """
      <!doctype html><meta charset="utf-8"><style>
      html,body{margin:0;background:transparent;overflow:hidden;font:14px -apple-system,sans-serif;color:#fff}
      main{display:flex;flex-direction:column;align-items:center}
      canvas{width:112px;height:112px;margin-top:-10px}
      section{margin-top:-20px;max-width:400px;padding:6px 16px;border-radius:20px;text-align:center;
        background:rgba(2,4,10,.86);border:1px solid rgba(255,255,255,.14)}
      #label{font-size:11px;font-weight:600;letter-spacing:.16em;text-transform:uppercase}
      #caption{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;line-height:1.4}
      #caption:not(:empty){margin-top:4px}
      .acting section{margin-top:12px}
      .acting section:not(:has(#caption:not(:empty))){display:none}
      .acting #label{display:none}
      .acting #caption{margin-top:0}
      </style><main><canvas id="orb"></canvas><section><div id="label"></div><div id="caption"></div></section></main>
      <script>\(script)</script>
      """, baseURL: nil)
    self.panel = panel
    self.web = web
    return panel
  }
}
