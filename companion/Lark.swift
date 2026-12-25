import Foundation

/// Runs a program and returns its output, or nil when it fails or takes too long.
func run(_ path: String, _ arguments: [String], timeout: Double) async -> Data? {
  await withCheckedContinuation { continuation in
    DispatchQueue.global().async {
      let process = Process()
      process.executableURL = URL(fileURLWithPath: path)
      process.arguments = arguments
      var environment = ProcessInfo.processInfo.environment
      environment["PATH"] = toolPath
      process.environment = environment
      let output = Pipe()
      process.standardOutput = output
      process.standardError = FileHandle.nullDevice
      process.standardInput = FileHandle.nullDevice
      guard (try? process.run()) != nil else { return continuation.resume(returning: nil) }
      let stop = DispatchWorkItem { process.terminate() }
      DispatchQueue.global().asyncAfter(deadline: .now() + timeout, execute: stop)
      let data = output.fileHandleForReading.readDataToEndOfFile()
      process.waitUntilExit()
      stop.cancel()
      continuation.resume(returning: process.terminationStatus == 0 ? data : nil)
    }
  }
}

/// Read-only: today's calendar events and open tasks, through the lark-cli login on this Mac.
actor Lark {
  static let shared = Lark()
  private static let cli = larkCli
  private static let freshFor: Double = 5 * 60
  private var kept: [String: (at: Date, value: [String: Any])] = [:]

  private func ask(_ arguments: [String]) async -> [String: Any]? {
    guard let data = await run(Lark.cli, arguments + ["--format", "json"], timeout: 25),
      let answer = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
      answer["ok"] as? Bool == true
    else { return nil }
    return answer
  }

  func day(_ day: String, fresh: Bool) async -> Data {
    if !fresh, let known = kept[day], -known.at.timeIntervalSinceNow < Lark.freshFor {
      return (try? JSONSerialization.data(withJSONObject: known.value)) ?? Data()
    }
    async let agenda = ask(["calendar", "+agenda", "--start", day])
    async let mine = ask(["task", "+get-my-tasks", "--complete=false"])
    let (events, tasks) = await (agenda, mine)
    let list = (events?["data"] as? [[String: Any]] ?? []).compactMap { event -> [String: Any]? in
      guard event["self_rsvp_status"] as? String != "decline" else { return nil }
      let time = { (key: String) in (event[key] as? [String: Any]).flatMap { $0["datetime"] ?? $0["date"] } }
      guard let start = time("start_time") as? String, let end = time("end_time") as? String else { return nil }
      return [
        "id": event["event_id"] as? String ?? start, "title": event["summary"] as? String ?? "(không tên)",
        "start": start, "end": end,
        "link": event["app_link"] as? String ?? NSNull(),
        "meeting": (event["vchat"] as? [String: Any])?["meeting_url"] as? String ?? NSNull(),
      ]
    }
    let todo = ((tasks?["data"] as? [String: Any])?["items"] as? [[String: Any]] ?? []).map { task in
      [
        "id": task["guid"] as? String ?? UUID().uuidString, "title": task["summary"] as? String ?? "(không tên)",
        "due": task["due_at"] as? String ?? NSNull(), "link": task["url"] as? String ?? NSNull(),
      ] as [String: Any]
    }
    let value: [String: Any] = [
      "events": list, "tasks": todo, "calendarOk": events != nil, "tasksOk": tasks != nil,
    ]
    if events != nil && tasks != nil { kept[day] = (Date(), value) }
    let data = (try? JSONSerialization.data(withJSONObject: value)) ?? Data()
    if events != nil { await Store.shared.keepLark(day, data) }
    return data
  }
}
