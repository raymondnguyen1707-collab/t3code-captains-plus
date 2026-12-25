import AppKit
import SwiftUI
import Translation

private let english = Locale.Language(identifier: "en")
private let vietnamese = Locale.Language(identifier: "vi")

func translationState() async -> String {
  guard #available(macOS 26.0, *) else { return "unsupported" }
  return switch await LanguageAvailability().status(from: english, to: vietnamese) {
  case .installed: "ready"
  case .supported: "needs-download"
  default: "unsupported"
  }
}

func translate(_ body: Data) async -> Reply {
  guard let texts = (try? JSONSerialization.jsonObject(with: body) as? [String: Any])?["texts"] as? [String],
    texts.count <= 200
  else { return .error("texts", status: 400) }
  guard #available(macOS 26.0, *), await translationState() == "ready" else { return .error("needs-download", status: 409) }
  do {
    let session = TranslationSession(installedSource: english, target: vietnamese)
    let asked = texts.enumerated().filter { !$1.isEmpty }
      .map { TranslationSession.Request(sourceText: $1, clientIdentifier: String($0)) }
    var answers = texts
    for answer in try await session.translations(from: asked) {
      if let index = answer.clientIdentifier.flatMap(Int.init) { answers[index] = answer.targetText }
    }
    return .json(["texts": answers])
  } catch {
    return .error("\(error)", status: 500)
  }
}

/// macOS only offers the language download from a window of the app that needs it.
@available(macOS 15.0, *)
private struct SetupView: View {
  let onDone: () -> Void
  @State private var note = "Bấm Tải về trong hộp thoại của macOS. Chỉ cần làm một lần."
  var body: some View {
    VStack(spacing: 12) {
      Text("Tải gói dịch Anh sang Việt").font(.headline)
      Text(note).multilineTextAlignment(.center).foregroundStyle(.secondary)
      Button("Đóng", action: onDone)
    }
    .padding(24).frame(width: 380)
    .translationTask(source: english, target: vietnamese) { session in
      do {
        try await session.prepareTranslation()
        let state = await translationState()
        note = state == "ready" ? "Xong. Tin trong T3 sẽ được dịch." : "macOS đang tải gói dịch."
      } catch { note = "Chưa tải được: \(error.localizedDescription)" }
    }
  }
}

@MainActor private var setupWindow: NSWindow?

@MainActor func showTranslationSetup() {
  guard #available(macOS 26.0, *) else { return }
  setupWindow?.close()
  let window = NSWindow(
    contentViewController: NSHostingController(rootView: SetupView { setupWindow?.close() }))
  window.title = "T3 Companion"
  window.styleMask = [.titled, .closable]
  window.isReleasedWhenClosed = false
  window.center()
  setupWindow = window
  NSApp.activate(ignoringOtherApps: true)
  window.makeKeyAndOrderFront(nil)
}
