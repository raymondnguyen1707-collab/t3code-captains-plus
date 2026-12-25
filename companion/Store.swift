import Foundation

let dataFolder: URL = {
  let folder =
    ProcessInfo.processInfo.environment["T3_COMPANION_DATA"].map { URL(fileURLWithPath: $0) }
    ?? URL.applicationSupportDirectory.appending(path: "T3 Companion")
  for name in ["", "plans", "done", "activity", "lark", "phone"] {
    try? FileManager.default.createDirectory(
      at: folder.appending(path: name), withIntermediateDirectories: true,
      attributes: [.posixPermissions: 0o700])
  }
  return folder
}()

func dayName(_ date: Date = Date()) -> String {
  let parts = Calendar(identifier: .gregorian).dateComponents([.year, .month, .day], from: date)
  return String(format: "%04d-%02d-%02d", parts.year!, parts.month!, parts.day!)
}
func isDayName(_ text: String) -> Bool {
  text.wholeMatch(of: #/\d{4}-\d{2}-\d{2}/#) != nil
}

/// Files the T3 window, the monitor and the assistant share. The assistant writes only `plans`.
actor Store {
  static let shared = Store()

  private func read<T: Decodable>(_ path: String, _ type: T.Type) -> T? {
    (try? Data(contentsOf: dataFolder.appending(path: path))).flatMap {
      try? JSONDecoder().decode(type, from: $0)
    }
  }
  private func write<T: Encodable>(_ path: String, _ value: T) throws {
    let encoder = JSONEncoder()
    encoder.outputFormatting = [.prettyPrinted, .sortedKeys, .withoutEscapingSlashes]
    let file = dataFolder.appending(path: path)
    try encoder.encode(value).write(to: file, options: .atomic)
    try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: file.path)
  }

  func routine() -> [Block] {
    guard let blocks = read("routine.json", [Block].self), blocks.allSatisfy(isValid) else {
      return defaultRoutine
    }
    return blocks
  }
  func saveRoutine(_ blocks: [Block]) throws { try write("routine.json", blocks) }

  func done(_ day: String) -> [String] { read("done/\(day).json", [String].self) ?? [] }
  func setDone(_ day: String, _ id: String, _ isDone: Bool) throws -> [String] {
    var ids = done(day).filter { $0 != id }
    if isDone { ids.append(id) }
    try write("done/\(day).json", ids)
    return ids
  }

  /// Passed on as written; the window checks its shape.
  func json(_ path: String) -> Any? {
    (try? Data(contentsOf: dataFolder.appending(path: path))).flatMap {
      try? JSONSerialization.jsonObject(with: $0)
    }
  }
  func plan(_ day: String) -> Any? { json("plans/\(day).json") }
  func lesson(_ day: String) -> URL? {
    let learning = (plan(day) as? [String: Any])?["learning"] as? [String: Any]
    return (learning?["url"] as? String).flatMap(URL.init(string:))
  }

  struct Settings: Codable {
    var isPaused = false
    var allowedDay = ""
    var allowedSites: [String] = []
  }
  func settings() -> Settings { read("settings.json", Settings.self) ?? Settings() }
  func setPaused(_ isPaused: Bool) throws {
    var next = settings()
    next.isPaused = isPaused
    try write("settings.json", next)
  }
  func allowedSites() -> Set<String> {
    let current = settings()
    return current.allowedDay == dayName() ? Set(current.allowedSites) : []
  }
  func allowToday(_ host: String) throws {
    var next = settings()
    next.allowedSites = allowedSites().union([host]).sorted()
    next.allowedDay = dayName()
    try write("settings.json", next)
  }

  struct Segment: Codable, Sendable {
    var from: Date
    var to: Date
    var app: String
    var site: String?
    var title: String?
    var kind: Kind
  }
  private static let keptDays = 30
  func append(_ segment: Segment) throws {
    let encoder = JSONEncoder()
    encoder.dateEncodingStrategy = .iso8601
    let file = dataFolder.appending(path: "activity/\(dayName(segment.from)).jsonl")
    if !FileManager.default.fileExists(atPath: file.path) {
      FileManager.default.createFile(atPath: file.path, contents: nil, attributes: [.posixPermissions: 0o600])
      forgetOldActivity()
    }
    let handle = try FileHandle(forWritingTo: file)
    defer { try? handle.close() }
    try handle.seekToEnd()
    try handle.write(contentsOf: encoder.encode(segment) + Data("\n".utf8))
  }
  func segments(_ day: String) -> [Segment] {
    let decoder = JSONDecoder()
    decoder.dateDecodingStrategy = .iso8601
    let text = (try? String(contentsOf: dataFolder.appending(path: "activity/\(day).jsonl"), encoding: .utf8)) ?? ""
    return text.split(separator: "\n").compactMap { try? decoder.decode(Segment.self, from: Data($0.utf8)) }
  }
  /// Today's calendar for the phone, which reads files through the T3 server. Only the latest day is kept.
  func keepLark(_ day: String, _ data: Data) {
    guard isDayName(day), day == dayName() else { return }
    let folder = dataFolder.appending(path: "lark")
    for name in (try? FileManager.default.contentsOfDirectory(atPath: folder.path)) ?? []
    where name != "\(day).json" { try? FileManager.default.removeItem(at: folder.appending(path: name)) }
    let file = folder.appending(path: "\(day).json")
    try? data.write(to: file, options: .atomic)
    try? FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: file.path)
  }
  func keepBrain(_ data: Data) -> Bool {
    let folder = dataFolder.appending(path: "brain")
    let file = folder.appending(path: "graph.json")
    try? FileManager.default.createDirectory(
      at: folder, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
    guard (try? data.write(to: file, options: .atomic)) != nil else { return false }
    try? FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: file.path)
    return true
  }
  func deleteActivity(_ day: String) throws {
    let file = dataFolder.appending(path: "activity/\(day).jsonl")
    if FileManager.default.fileExists(atPath: file.path) { try FileManager.default.removeItem(at: file) }
  }
  private func forgetOldActivity() {
    let oldest = dayName(Date(timeIntervalSinceNow: -Double(Store.keptDays) * 86_400))
    let folder = dataFolder.appending(path: "activity")
    for name in (try? FileManager.default.contentsOfDirectory(atPath: folder.path)) ?? []
    where name.hasSuffix(".jsonl") && isDayName(String(name.dropLast(6))) && name < oldest {
      try? FileManager.default.removeItem(at: folder.appending(path: name))
    }
  }
}
