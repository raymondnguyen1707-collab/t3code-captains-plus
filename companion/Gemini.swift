import Foundation

/// The user's own Gemini key. It stays in the data folder: the window only gets a token that opens
/// one session and dies by itself.
enum Gemini {
  struct Key: Decodable { let key: String }
  private static let endpoint = URL(string: "https://generativelanguage.googleapis.com/v1beta/auth_tokens")!
  private static var file: URL { dataFolder.appending(path: "gemini-key") }
  private static func saved() -> String? {
    (try? String(contentsOf: file, encoding: .utf8)).flatMap { $0.isEmpty ? nil : $0 }
  }

  static func state() -> Reply { .json(["hasKey": saved() != nil]) }

  static func forget() throws -> Reply {
    if FileManager.default.fileExists(atPath: file.path) { try FileManager.default.removeItem(at: file) }
    return state()
  }

  /// Kept only when Google takes it.
  static func save(_ typed: String) async throws -> Reply {
    let key = typed.trimmingCharacters(in: .whitespacesAndNewlines)
    guard key.wholeMatch(of: #/[A-Za-z0-9._-]{20,300}/#) != nil else { return .error("key", status: 400) }
    let answer = await mint(key)
    guard answer.status == 200 else { return answer }
    try Data(key.utf8).write(to: file, options: .atomic)
    try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: file.path)
    return state()
  }

  static func token() async -> Reply {
    guard let key = saved() else { return .json(["token": NSNull()]) }
    return await mint(key)
  }

  private static func mint(_ key: String) async -> Reply {
    var request = URLRequest(url: endpoint, timeoutInterval: 8)
    request.httpMethod = "POST"
    request.setValue(key, forHTTPHeaderField: "x-goog-api-key")
    request.setValue("application/json", forHTTPHeaderField: "content-type")
    request.httpBody = Data(#"{"uses":1}"#.utf8)
    guard let (data, response) = try? await URLSession.shared.data(for: request),
      let status = (response as? HTTPURLResponse)?.statusCode
    else { return .error("offline", status: 502) }
    guard status == 200, let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
      let token = json["name"] as? String
    else { return .error([400, 401, 403].contains(status) ? "key" : "google \(status)", status: 502) }
    return .json(["token": token])
  }
}
