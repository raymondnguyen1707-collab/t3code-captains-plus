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

  /// Words that say what an app is and are not part of its name.
  private static let kinds: Set = ["trinh", "duyet", "browser"]
  private static func words(_ name: String) -> [String] {
    name.split(whereSeparator: { !$0.isLetter && !$0.isNumber }).map { plain(String($0)) }
  }

  /// The installed app with this name. "Ego" and "ego browser" are ego lite when no other app he
  /// installed starts with that word, and "trình duyệt" is the default browser. Any other name that
  /// is only close opens nothing.
  static func app(named name: String) -> URL? {
    if let exact = app(exactly: plain(name)) { return exact }
    let said = words(name).filter { !kinds.contains($0) }
    if said.isEmpty { return words(name).isEmpty ? nil : NSWorkspace.shared.urlForApplication(toOpen: URL(string: "https://t3.codes")!) }
    if let exact = app(exactly: said.joined()) { return exact }
    guard said.joined().count >= 3 else { return nil }
    let files = FileManager.default
    let close = ["/Applications", files.homeDirectoryForCurrentUser.path + "/Applications"].flatMap { folder in
      ((try? files.contentsOfDirectory(atPath: folder)) ?? [])
        .filter { $0.hasSuffix(".app") && words(String($0.dropLast(4))).starts(with: said) }
        .map { URL(fileURLWithPath: folder + "/" + $0) }
    }
    return close.count == 1 ? close[0] : nil
  }

  private static func app(exactly wanted: String) -> URL? {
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

  /// Opens a web page in the default browser.
  static func page(_ address: String) -> Bool {
    guard address.count <= 2_000, let url = URL(string: address), url.scheme == "https" else { return false }
    return NSWorkspace.shared.open(url)
  }

  /// Closing these ends the conversation itself, or the desktop.
  private static let kept: Set = ["com.t3tools.t3code", "com.apple.finder"]

  /// Asks the running app with exactly this name to quit, as its own menu does. It is never forced,
  /// so an app with unsaved work asks him first and stays open.
  static func quit(_ name: String) async -> [String: Any] {
    let none: [String: Any] = ["name": NSNull(), "isClosed": false]
    let wanted = plain(name)
    guard name.count <= 60, !wanted.isEmpty,
      let app = NSWorkspace.shared.runningApplications.first(where: {
        $0.activationPolicy == .regular && !kept.contains($0.bundleIdentifier ?? "")
          && [$0.localizedName, $0.bundleURL?.deletingPathExtension().lastPathComponent]
            .contains { $0.map(plain) == wanted }
      })
    else { return none }
    let title = app.localizedName ?? name
    guard app.terminate() else { return ["name": title, "isClosed": false] }
    for _ in 0..<30 where !app.isTerminated { try? await Task.sleep(for: .milliseconds(50)) }
    return ["name": title, "isClosed": app.isTerminated]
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
