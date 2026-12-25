import AppKit
import WebKit

/// The orb of voice mode, floating over whatever he works in while T3 is behind. It takes no
/// clicks and no keyboard, so his work goes on underneath.
@MainActor final class Overlay {
  static let shared = Overlay()

  struct State: Decodable {
    let phase: String
    let level: Double
    let caption: String
  }

  private static let size = NSSize(width: 440, height: 300)
  /// A window that stopped reporting is gone, and so is its orb.
  private static let patience: Duration = .seconds(90)

  /// A test copy draws the orb even with T3 in front, and saves a picture of it here.
  private let picture = isInstalled ? nil : ProcessInfo.processInfo.environment["T3_COMPANION_ORB_SHOT"]
  private var panel: NSPanel?
  private var web: WKWebView?
  private var isOpen = false
  private var isT3Front = false
  private var forget: Task<Void, Never>?

  func show(_ state: State) {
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
    guard isOpen, !isT3Front || picture != nil,
      let data = try? JSONSerialization.data(withJSONObject: [
        "phase": state.phase, "level": min(1, max(0, state.level)),
        "caption": String(state.caption.prefix(400)),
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
    guard isOpen, !isT3Front || picture != nil else {
      panel?.orderOut(nil)
      return
    }
    let panel = self.panel ?? make()
    guard !panel.isVisible else { return }
    if let screen = NSScreen.main?.visibleFrame {
      panel.setFrameOrigin(NSPoint(x: screen.midX - Overlay.size.width / 2, y: screen.minY + 12))
    }
    panel.orderFrontRegardless()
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
      canvas{width:208px;height:208px}
      section{margin-top:-30px;max-width:400px;padding:9px 18px;border-radius:20px;text-align:center;
        background:rgba(2,4,10,.86);border:1px solid rgba(255,255,255,.14)}
      #label{font-size:11px;font-weight:600;letter-spacing:.16em;text-transform:uppercase}
      #caption{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;line-height:1.4}
      #caption:not(:empty){margin-top:4px}
      </style><main><canvas id="orb"></canvas><section><div id="label"></div><div id="caption"></div></section></main>
      <script>\(script)</script>
      """, baseURL: nil)
    self.panel = panel
    self.web = web
    return panel
  }
}
