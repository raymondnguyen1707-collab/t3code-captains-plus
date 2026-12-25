import Foundation

// The shared build's counterpart of `Paths.swift` and `PhoneBrain.swift`: nothing personal.
private let environment = ProcessInfo.processInfo.environment

/// The Obsidian vault the installer was given. Without one, Brain stays empty.
private let vault = environment["T3_COMPANION_VAULT"].flatMap { $0.isEmpty ? nil : $0 }
let brainRoot = vault ?? dataFolder.appending(path: "no-vault").path
let brainFolders = [("", "")]
let larkCli = environment["T3_COMPANION_LARK"].flatMap { $0.isEmpty ? nil : $0 } ?? "/opt/homebrew/bin/lark-cli"
let toolPath = environment["PATH"] ?? "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin"

/// Ctrl+D is taken from other apps only once there is an assistant to answer it.
let wantsHotKey = FileManager.default.fileExists(atPath: dataFolder.appending(path: "assistant.json").path)

private let everyWorkday = [1, 2, 3, 4, 5]
let defaultRoutine: [Block] = [
  Block(id: "plan", title: "Lên kế hoạch ngày", kind: "plan", days: everyWorkday, start: "09:00", end: "09:15"),
  Block(id: "focus-am", title: "Làm việc sâu", kind: "focus", days: everyWorkday, start: "09:15", end: "12:00"),
  Block(id: "lunch", title: "Nghỉ trưa", kind: "break", days: everyWorkday, start: "12:00", end: "13:00"),
  Block(id: "work-pm", title: "Họp và trả lời", kind: "work", days: everyWorkday, start: "13:00", end: "15:00"),
  Block(id: "focus-pm", title: "Làm việc sâu", kind: "focus", days: everyWorkday, start: "15:00", end: "17:45"),
  Block(id: "review", title: "Tổng kết ngày", kind: "review", days: everyWorkday, start: "17:45", end: "18:00"),
]

/// The full helper also lays the vault out for an iPhone app, which is not shared.
enum PhoneBrain {
  static func start() {}
  static func place(_ graph: Data, root: String) -> Data? { nil }
}
