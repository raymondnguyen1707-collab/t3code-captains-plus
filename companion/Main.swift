import AppKit

let port = UInt16(ProcessInfo.processInfo.environment["T3_COMPANION_PORT"] ?? "") ?? 18990
/// A copy started by a test must not take the shortcut or move the user's windows.
let isInstalled = port == 18990

private struct Done: Decodable { let day: String, id: String, isDone: Bool }
private struct Pause: Decodable { let isPaused: Bool }
private struct NoteText: Decodable { let path: String, text: String, base: String }
private struct NewNote: Decodable { let folder: String, title: String }

@Sendable private func route(_ request: Request) async -> Reply {
  let day = request.query["day"] ?? dayName()
  guard isDayName(day) else { return .error("day", status: 400) }
  let decoder = JSONDecoder()
  do {
    switch (request.method, request.path) {
  case ("GET", "/health"): return .json(["ok": true, "translation": await translationState()])
  case ("GET", "/page"): return await readPage(request.query["url"] ?? "")
  case ("POST", "/translate"): return await translate(request.body)
  case ("POST", "/translate/setup"):
    await showTranslationSetup()
    return .json(["ok": true])
    case ("GET", "/day"):
      let blocks = try JSONSerialization.jsonObject(with: JSONEncoder().encode(await Store.shared.routine()))
      return .json(["routine": blocks, "done": await Store.shared.done(day), "plan": await Store.shared.plan(day) ?? NSNull(), "assistant": await Store.shared.json("assistant.json") ?? NSNull()])
    case ("GET", "/lark"): return Reply(body: await Lark.shared.day(day, fresh: request.query["fresh"] == "1"))
    case ("POST", "/routine"):
      let blocks = try decoder.decode([Block].self, from: request.body)
      guard blocks.count <= 60, blocks.allSatisfy(isValid), Set(blocks.map(\.id)).count == blocks.count else {
        return .error("routine", status: 400)
      }
      try await Store.shared.saveRoutine(blocks)
      return .json(["ok": true])
    case ("POST", "/done"):
      let change = try decoder.decode(Done.self, from: request.body)
      guard isDayName(change.day), change.id.count <= 200 else { return .error("done", status: 400) }
      return .json(["done": try await Store.shared.setDone(change.day, change.id, change.isDone)])
    case ("GET", "/ring"):
      return await Caller.shared.next(after: Int(request.query["after"] ?? "") ?? -1)
    case ("POST", "/ring"):
      let site = request.query["site"]
      await Caller.shared.ring(distraction: site.map { ($0, Int(request.query["minutes"] ?? "") ?? 0) })
      return .json(["ok": true])
    case ("GET", "/activity"): return await Monitor.shared.report(day)
    case ("POST", "/voice/state"):
      let state = try decoder.decode(Overlay.State.self, from: request.body)
      return .json(["ok": true, "isShown": await Overlay.shared.show(state)])
    case ("POST", "/hands"):
      let state = try decoder.decode(Overlay.Hands.self, from: request.body)
      return .json(await Overlay.shared.hands(state))
    case ("POST", "/hands/open"):
      return .json(await Hands.open(try decoder.decode(Hands.Request.self, from: request.body).request))
    case ("POST", "/hands/page"):
      guard Hands.page(try decoder.decode(Hands.Request.self, from: request.body).request) else { return .error("page", status: 400) }
      return .json(["ok": true])
    case ("POST", "/hands/quit"):
      return .json(await Hands.quit(try decoder.decode(Hands.Request.self, from: request.body).request))
    case ("POST", "/hands/do"):
      return .json(await Hands.work(try decoder.decode(Hands.Request.self, from: request.body).request))
    case ("POST", "/hands/stop"): return .json(await Hands.stop())
    case ("GET", "/gemini"): return Gemini.state()
    case ("POST", "/gemini/key"): return try await Gemini.save(try decoder.decode(Gemini.Key.self, from: request.body).key)
    case ("POST", "/gemini/forget"): return try Gemini.forget()
    case ("POST", "/gemini/token"): return await Gemini.token()
    case ("POST", "/voice/show"):
      await Caller.shared.showT3()
      return .json(["ok": true])
    case ("POST", "/activity/pause"):
      try await Store.shared.setPaused(decoder.decode(Pause.self, from: request.body).isPaused)
      return .json(["ok": true])
    case ("POST", "/activity/permission"):
      await Monitor.shared.askPermission()
      return .json(["ok": true])
    case ("POST", "/activity/forget"):
      try await Store.shared.deleteActivity(day)
      return .json(["ok": true])
    case ("GET", "/brain/graph"):
      return await Brain.shared.graph(archive: request.query["archive"] == "1", since: request.query["since"])
    case ("GET", "/brain/note"): return try await Brain.shared.read(request.query["path"] ?? "")
    case ("POST", "/brain/note"):
      let note = try decoder.decode(NoteText.self, from: request.body)
      return try await Brain.shared.save(note.path, note.text, base: note.base)
    case ("POST", "/brain/create"):
      let note = try decoder.decode(NewNote.self, from: request.body)
      return try await Brain.shared.create(folder: note.folder, title: note.title)
    case ("GET", "/brain/search"):
      return await Brain.shared.search(request.query["q"] ?? "", archive: request.query["archive"] == "1")
    case ("GET", "/brain/picture"):
      return await Brain.shared.picture(request.query["path"] ?? "", from: request.query["from"] ?? "")
    default: return .error("path", status: 404)
    }
  } catch is DecodingError {
    return .error("body", status: 400)
  } catch {
    return .error(error.localizedDescription, status: 500)
  }
}

@main struct Companion {
  @MainActor static func main() throws {
    let app = NSApplication.shared
    app.setActivationPolicy(.accessory)
    try HttpServer(port: port, handle: route).start()
    NSLog("companion: listening on \(port)")
    Monitor.shared.start()
    PhoneBrain.start()
    if isInstalled { Caller.shared.listen() }
    Overlay.shared.front(NSWorkspace.shared.frontmostApplication)
    NSWorkspace.shared.notificationCenter.addObserver(
      forName: NSWorkspace.didActivateApplicationNotification, object: nil, queue: .main
    ) { note in
      let app = note.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication
      let id = app?.processIdentifier
      Task { @MainActor in
        let active = id.flatMap(NSRunningApplication.init(processIdentifier:))
        Caller.shared.follow(active)
        Overlay.shared.front(active)
      }
    }
    app.run()
  }
}
