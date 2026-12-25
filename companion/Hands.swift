import AppKit

/// Uses this Mac for the user: opens an app by its name at once, and hands anything that needs eyes
/// and a mouse to OpenDive. Voice mode calls this straight, without a turn of the assistant.
enum Hands {
  struct Request: Decodable { let request: String }
  private static let helper = "/Applications/OpenDive.app/Contents/MacOS/OpenDive"
  private static let longest = 600

  /// "Text Edit", "textedit" and "TextEdit" are one name. Vietnamese marks do not count.
  static func plain(_ name: String) -> String {
    name.replacingOccurrences(of: "đ", with: "d").replacingOccurrences(of: "Đ", with: "d")
      .folding(options: [.diacriticInsensitive, .caseInsensitive], locale: nil)
      .filter { $0.isLetter || $0.isNumber }
  }

  /// The installed app with exactly this name, or nil. A name that is only close opens nothing.
  static func app(named name: String) -> URL? {
    let wanted = plain(name)
    guard !wanted.isEmpty else { return nil }
    let files = FileManager.default
    let folders = [
      "/Applications", "/Applications/Utilities", "/System/Applications", "/System/Applications/Utilities",
      "/System/Library/CoreServices", files.homeDirectoryForCurrentUser.path + "/Applications",
    ]
    for folder in folders {
      let names = (try? files.contentsOfDirectory(atPath: folder)) ?? []
      for file in names where file.hasSuffix(".app") {
        let path = folder + "/" + file
        if plain(String(file.dropLast(4))) == wanted || plain(files.displayName(atPath: path)) == wanted {
          return URL(fileURLWithPath: path)
        }
      }
    }
    return nil
  }

  static func open(_ name: String) async -> [String: Any] {
    guard name.count <= 60, let url = app(named: name),
      (try? await NSWorkspace.shared.openApplication(at: url, configuration: .init())) != nil
    else { return ["name": NSNull()] }
    return ["name": String(url.lastPathComponent.dropLast(4))]
  }

  /// Runs one request to its end. During a run, another request is added to it.
  static func work(_ request: String) async -> [String: Any] {
    let text = request.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !text.isEmpty, text.count <= longest else { return ["isDone": false, "text": "Yêu cầu trống hoặc quá dài."] }
    return await run(["do", text])
  }

  static func stop() async -> [String: Any] { await run(["stop"]) }

  private static func run(_ arguments: [String]) async -> [String: Any] {
    await withCheckedContinuation { done in
      // The run lasts minutes, so it gets a thread of its own and holds none of Swift's.
      Thread.detachNewThread {
        let process = Process()
        let pipe = Pipe()
        process.executableURL = URL(fileURLWithPath: helper)
        process.arguments = arguments
        process.standardOutput = pipe
        process.standardError = FileHandle.nullDevice
        do { try process.run() } catch {
          done.resume(returning: ["isDone": false, "text": "Chưa cài OpenDive trên máy này."])
          return
        }
        let output = String(decoding: pipe.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self)
        process.waitUntilExit()
        // "XONG: …" or "CHƯA XONG: …"
        let text = output.firstRange(of: ": ").map { String(output[$0.upperBound...]) } ?? output
        done.resume(returning: [
          "isDone": process.terminationStatus == 0,
          "text": text.trimmingCharacters(in: .whitespacesAndNewlines),
        ])
      }
    }
  }
}
