import CryptoKit
import Foundation

/// The vault as it is on disk. Nothing here is stored: the cache lives in memory and follows file dates.
/// Paths are relative to the vault. Skills and agents live beside it, so theirs start with `@skills/` or `@agents/`.
actor Brain {
  static let shared = Brain()

  private static let workspace: URL = {
    URL(fileURLWithPath: realPath(brainRoot) ?? brainRoot)
  }()
  /// The path with every link followed, as the folder walk reports it.
  private static func realPath(_ path: String) -> String? {
    guard let real = realpath(path, nil) else { return nil }
    defer { free(real) }
    return String(cString: real)
  }
  private static let folders = brainFolders
  private static let archive = "99_Archive/"
  private static let skipped: Set<String> = [
    "node_modules", "_flat", "_flat_parked", "20_Areas", "__pycache__",
  ]
  private static let pictures = [
    "png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg", "gif": "image/gif", "webp": "image/webp",
  ]

  private struct Entry {
    let date: Date
    let size: Int
    let title: String
    /// Wiki links as written, and Markdown links as paths from the workspace.
    let wiki: [String]
    let files: [String]
    var folded: Data?
  }
  private var entries: [String: Entry] = [:]
  private var order: [String] = []
  private var version = ""

  // MARK: Reading

  private static func url(_ path: String) -> URL {
    for (prefix, folder) in folders where !prefix.isEmpty && path.hasPrefix(prefix) {
      return workspace.appendingPathComponent(folder).appendingPathComponent(String(path.dropFirst(prefix.count)))
    }
    return workspace.appendingPathComponent(folders[0].1).appendingPathComponent(path)
  }

  /// Reads the notes that changed since the last call. The archive is large, so it is read on request.
  private func refresh(archive: Bool) {
    let keys: [URLResourceKey] = [.isRegularFileKey, .isDirectoryKey, .contentModificationDateKey, .fileSizeKey]
    var seen: [String] = []
    for (prefix, folder) in Self.folders {
      let root = Self.workspace.appendingPathComponent(folder)
      guard
        let walk = FileManager.default.enumerator(
          at: root, includingPropertiesForKeys: keys, options: [.skipsHiddenFiles, .skipsPackageDescendants])
      else { continue }
      let start = root.path.count + 1
      for case let url as URL in walk {
        guard var values = try? url.resourceValues(forKeys: Set(keys)) else { continue }
        let name = url.lastPathComponent
        if values.isDirectory == true {
          if Self.skipped.contains(name) || (prefix.isEmpty && !archive && name == "99_Archive") {
            walk.skipDescendants()
          }
          continue
        }
        guard name.hasSuffix(".md") else { continue }
        // Beside a skill lie its references. Only the skill itself is a node.
        if prefix == "@skills/", name != "SKILL.md", walk.level > 1 { continue }
        // A skill can be a link to the playbook in its own folder. Any other link would repeat a note.
        if values.isRegularFile != true {
          guard prefix == "@skills/", let real = Self.realPath(url.path),
            real.hasPrefix(url.deletingLastPathComponent().path + "/"),
            let target = try? URL(fileURLWithPath: real).resourceValues(forKeys: Set(keys))
          else { continue }
          values = target
        }
        let path = prefix + String(url.path.dropFirst(start)).precomposedStringWithCanonicalMapping
        let date = values.contentModificationDate ?? .distantPast
        seen.append(path)
        if let known = entries[path], known.date == date, known.size == values.fileSize { continue }
        guard let data = try? Data(contentsOf: url) else { continue }
        entries[path] = Self.parse(path, String(decoding: data, as: UTF8.self), date, values.fileSize ?? data.count)
      }
    }
    seen.sort()
    order = seen
    // Archived notes stay cached while they are hidden. Everything else that is gone is forgotten.
    let alive = Set(seen)
    entries = entries.filter { alive.contains($0.key) || (!archive && $0.key.hasPrefix(Self.archive)) }
    var hash = SHA256()
    for path in order {
      hash.update(data: Data("\(path)|\(entries[path]!.date.timeIntervalSince1970)|\(entries[path]!.size)\n".utf8))
    }
    version = hash.finalize().prefix(8).map { String(format: "%02x", $0) }.joined()
  }

  private static func parse(_ path: String, _ text: String, _ date: Date, _ size: Int) -> Entry {
    var title: String?
    var wiki: [String] = []
    var files: [String] = []
    var isCode = false
    let folder = (Self.url(path).path as NSString).deletingLastPathComponent
    var lines = text.split(separator: "\n", omittingEmptySubsequences: false)[...]
    if lines.first?.hasPrefix("---") == true, let end = lines.dropFirst().firstIndex(where: { $0.hasPrefix("---") }) {
      for line in lines[..<end] {
        if line.hasPrefix("name:"), path.hasPrefix("@skills/") {
          title = line.dropFirst(5).trimmingCharacters(in: CharacterSet(charactersIn: " \"'\r"))
        }
        links(line, folder, &wiki, &files)
      }
      lines = lines[(end + 1)...]
    }
    for line in lines {
      if line.utf8.starts(with: "```".utf8) { isCode.toggle() }
      if isCode { continue }
      if title == nil, line.hasPrefix("# ") {
        title = line.dropFirst(2).trimmingCharacters(in: .whitespacesAndNewlines)
      }
      links(line, folder, &wiki, &files)
    }
    let name = ((path as NSString).lastPathComponent as NSString).deletingPathExtension
    let shown = title.flatMap { $0.isEmpty ? nil : String($0.prefix(160)) } ?? name
    return Entry(date: date, size: size, title: shown, wiki: wiki, files: files, folded: nil)
  }

  private static func links(_ line: Substring, _ folder: String, _ wiki: inout [String], _ files: inout [String]) {
    guard line.utf8.contains(UInt8(ascii: "[")) else { return }
    var rest = line
    while let open = rest.range(of: "[["), let close = rest[open.upperBound...].range(of: "]]") {
      let target = rest[open.upperBound..<close.lowerBound].prefix { $0 != "|" && $0 != "#" && $0 != "\\" }
      if !target.isEmpty { wiki.append(target.trimmingCharacters(in: .whitespaces)) }
      rest = rest[close.upperBound...]
    }
    rest = line
    while let open = rest.range(of: "](") {
      rest = rest[open.upperBound...]
      let isAngled = rest.first == "<"
      if isAngled { rest = rest.dropFirst() }
      let raw = rest.prefix { isAngled ? $0 != ">" : $0 != ")" && $0 != " " }.prefix { $0 != "#" }
      guard raw.hasSuffix(".md"), !raw.contains("://") else { continue }
      let target = String(raw).removingPercentEncoding ?? String(raw)
      var parts: [Substring] = []
      for part in (target.hasPrefix("/") ? target : folder + "/" + target).split(separator: "/") where part != "." {
        if part == ".." { _ = parts.popLast() } else { parts.append(part) }
      }
      files.append(("/" + parts.joined(separator: "/")).precomposedStringWithCanonicalMapping)
    }
  }

  // MARK: Answers

  /// Nil while nothing changed since that version.
  func forPhone(since: String) -> (String, Data)? {
    let graph = graph(archive: false, since: since).body
    guard since != version, let placed = PhoneBrain.place(graph, root: Self.workspace.path) else { return nil }
    return (version, placed)
  }

  func graph(archive: Bool, since: String?) -> Reply {
    refresh(archive: archive)
    if since == version { return .json(["version": version, "nodes": [], "links": [], "isSame": true]) }
    var index: [String: Int32] = [:]
    var files: [String: Int32] = [:]
    var names: [String: Int32] = [:]
    for (i, path) in order.enumerated() {
      let bare = String(path.dropLast(3)).lowercased()
      index[bare] = Int32(i)
      let file = Self.url(path).path
      files[file.precomposedStringWithCanonicalMapping] = Int32(i)
      if path.hasPrefix("@skills/"), let real = Self.realPath(file) { files[real] = Int32(i) }
      // As in Obsidian, a bare name means the note with the shortest path. A live note goes first.
      let name = (bare as NSString).lastPathComponent
      let rank = { (path: String) in path.count + (path.hasPrefix(Self.archive) ? 10_000 : 0) }
      if let other = names[name], rank(order[Int(other)]) <= rank(path) { continue }
      names[name] = Int32(i)
    }
    var tails: [String: Int32] = [:]
    for (i, path) in order.enumerated() {
      let parts = path.dropLast(3).lowercased().split(separator: "/")
      for start in parts.indices.dropFirst() where parts.count - start >= 2 {
        let tail = parts[start...].joined(separator: "/")
        if tails[tail] == nil { tails[tail] = Int32(i) }
      }
    }
    var links: [Int32] = []
    for (i, path) in order.enumerated() {
      let entry = entries[path]!
      var found = Set<Int32>()
      let folder = (path as NSString).deletingLastPathComponent.lowercased()
      for raw in entry.wiki {
        var target = raw.precomposedStringWithCanonicalMapping.lowercased()
        if target.hasSuffix(".md") { target.removeLast(3) }
        let isPath = target.contains("/")
        let hit =
          index[target] ?? (isPath ? index[folder + "/" + target] ?? tails[target] : names[target])
        if let hit { found.insert(hit) }
      }
      for file in entry.files { if let hit = files[file] { found.insert(hit) } }
      found.remove(Int32(i))
      for hit in found.sorted() { links += [Int32(i), hit] }
    }
    let nodes = order.map { path -> [Any] in
      let entry = entries[path]!
      return [path, entry.title, Int(entry.date.timeIntervalSince1970), entry.size]
    }
    return .json(["version": version, "nodes": nodes, "links": links, "isSame": false])
  }

  /// Only a note the walk found can be read or changed, so a path cannot lead out of these folders.
  private func known(_ path: String) -> URL? {
    if entries[path] == nil { refresh(archive: path.hasPrefix(Self.archive)) }
    guard entries[path] != nil else { return nil }
    // Saving replaces the file, which must not cut a skill's link to its playbook.
    return Self.realPath(Self.url(path).path).map(URL.init(fileURLWithPath:))
  }

  private static func note(_ path: String, _ data: Data) -> [String: Any] {
    let hash = SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
    return ["path": path, "text": String(decoding: data, as: UTF8.self), "hash": hash]
  }

  func read(_ path: String) throws -> Reply {
    guard let url = known(path) else { return .error("note", status: 404) }
    return .json(Self.note(path, try Data(contentsOf: url)))
  }

  /// Saves over the version the window read. If the file has changed since, it answers with the newer text instead.
  func save(_ path: String, _ text: String, base: String) throws -> Reply {
    guard let url = known(path) else { return .error("note", status: 404) }
    let before = try Data(contentsOf: url)
    guard String(data: before, encoding: .utf8) != nil else { return .error("encoding", status: 409) }
    var answer = Self.note(path, before)
    if answer["hash"] as? String != base {
      answer["isSaved"] = false
      return .json(answer)
    }
    // A text field turns every line end into \n.
    let isWindows = before.range(of: Data("\r\n".utf8)) != nil
    let after = Data((isWindows ? text.replacingOccurrences(of: "\r\n", with: "\n").replacingOccurrences(of: "\n", with: "\r\n") : text).utf8)
    let mode = try FileManager.default.attributesOfItem(atPath: url.path)[.posixPermissions]
    try after.write(to: url, options: .atomic)
    if let mode { try? FileManager.default.setAttributes([.posixPermissions: mode], ofItemAtPath: url.path) }
    answer = Self.note(path, after)
    answer["isSaved"] = true
    return .json(answer)
  }

  func create(folder: String, title: String) throws -> Reply {
    let name = title.trimmingCharacters(in: .whitespacesAndNewlines)
    let isPlain = !name.isEmpty && name.count <= 120 && !name.hasPrefix(".") && name.rangeOfCharacter(from: CharacterSet(charactersIn: "/\\:|#^[]\n\r")) == nil
    // A folder counts once it holds a note, which keeps out hidden folders and links that lead elsewhere.
    refresh(archive: false)
    guard isPlain, !folder.hasPrefix("@"), !folder.isEmpty, order.contains(where: { $0.hasPrefix(folder + "/") }) else {
      return .error("name", status: 400)
    }
    let path = "\(folder)/\(name.replacingOccurrences(of: " ", with: "-")).md"
    let data = Data("# \(name)\n\n".utf8)
    do {
      try data.write(to: Self.url(path), options: .withoutOverwriting)
    } catch CocoaError.fileWriteFileExists { return .error("exists", status: 409) }
    refresh(archive: false)
    return .json(Self.note(path.precomposedStringWithCanonicalMapping, data))
  }

  private static func fold(_ text: String) -> String {
    text.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: nil).replacingOccurrences(of: "đ", with: "d")
  }

  /// Finds notes that hold every word, in any order, with or without Vietnamese marks.
  func search(_ query: String, archive: Bool) -> Reply {
    refresh(archive: archive)
    let phrase = Data(Self.fold(query).trimmingCharacters(in: .whitespaces).utf8)
    let words = Self.fold(query).split(whereSeparator: \.isWhitespace).prefix(8).map { Data($0.utf8) }
    guard !words.isEmpty else { return .json(["hits": []]) }
    var hits: [(path: String, score: Int, at: Int)] = []
    for path in order {
      if entries[path]!.folded == nil {
        guard let data = try? Data(contentsOf: Self.url(path)) else { continue }
        entries[path]!.folded = Data(Self.fold(String(decoding: data, as: UTF8.self)).utf8)
      }
      let entry = entries[path]!
      let body = entry.folded!
      let title = Data(Self.fold(entry.title + " " + path).utf8)
      var score = 0
      var at = -1
      for word in words {
        let inTitle = title.range(of: word) != nil
        let inBody = body.range(of: word)
        if !inTitle && inBody == nil { score = -1; break }
        score += inTitle ? 10 : 1
        if at < 0, let inBody { at = inBody.lowerBound }
      }
      if score > 0, words.count > 1 {
        if title.range(of: phrase) != nil { score += 60 }
        if let whole = body.range(of: phrase) {
          score += 30
          at = whole.lowerBound
        }
      }
      if score > 0 { hits.append((path, score, at)) }
    }
    hits.sort { ($0.score, entries[$0.path]!.date) > ($1.score, entries[$1.path]!.date) }
    let shown = hits.prefix(60).map { hit -> [String: Any] in
      ["path": hit.path, "line": hit.at < 0 ? "" : line(hit.path, at: hit.at)]
    }
    return .json(["hits": shown, "total": hits.count])
  }

  /// The original text of the line that holds a match. Folding keeps the line count.
  private func line(_ path: String, at offset: Int) -> String {
    let number = entries[path]!.folded!.prefix(offset).reduce(0) { $0 + ($1 == 10 ? 1 : 0) }
    guard let data = try? Data(contentsOf: Self.url(path)) else { return "" }
    let lines = data.split(separator: 10, maxSplits: number + 1, omittingEmptySubsequences: false)
    guard number < lines.count else { return "" }
    return String(String(decoding: lines[number], as: UTF8.self).trimmingCharacters(in: .whitespaces).prefix(220))
  }

  /// A picture that a note shows. It must lie in the workspace, outside hidden folders.
  func picture(_ path: String, from note: String) -> Reply {
    guard let source = known(note) else { return .error("note", status: 404) }
    let near = source.deletingLastPathComponent().appendingPathComponent(path)
    let root = Self.workspace.path + "/"
    for url in [near, Self.url(path)] {
      guard let real = Self.realPath(url.path).map(URL.init(fileURLWithPath:)), real.path.hasPrefix(root), !real.path.dropFirst(root.count).split(separator: "/").contains(where: { $0.hasPrefix(".") }),
        let type = Self.pictures[real.pathExtension.lowercased()],
        let data = try? Data(contentsOf: real), data.count < 20_000_000
      else { continue }
      return Reply(type: type, body: data)
    }
    return .error("picture", status: 404)
  }
}
