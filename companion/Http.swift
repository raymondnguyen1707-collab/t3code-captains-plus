import Foundation
import Network

/// The T3 window's origin. Pages on any other origin cannot read an answer or pass the preflight.
let allowedOrigins: Set<String> = Set(
  ["t3code://app"]
    + (ProcessInfo.processInfo.environment["T3_COMPANION_TEST_ORIGINS"] ?? "")
    .split(separator: ",").map(String.init))
/// The longest note is close to 1 MB.
let maxRequestBytes = 8_000_000

struct Request {
  let method: String
  let path: String
  let query: [String: String]
  let headers: [String: String]
  let body: Data
}

struct Reply {
  var status = 200
  var type = "application/json; charset=utf-8"
  var body = Data()

  static func json(_ value: Any, status: Int = 200) -> Reply {
    let body = (try? JSONSerialization.data(withJSONObject: value)) ?? Data("{}".utf8)
    return Reply(status: status, body: body)
  }
  static func error(_ text: String, status: Int) -> Reply { json(["error": text], status: status) }
}

private func parse(_ data: Data) -> Request? {
  guard let end = data.range(of: Data("\r\n\r\n".utf8)),
    let head = String(data: data[..<end.lowerBound], encoding: .utf8)
  else { return nil }
  let lines = head.components(separatedBy: "\r\n")
  let first = lines[0].split(separator: " ")
  guard first.count == 3, let url = URLComponents(string: "http://127.0.0.1" + first[1]) else {
    return nil
  }
  var headers: [String: String] = [:]
  for line in lines.dropFirst() {
    guard let colon = line.firstIndex(of: ":") else { continue }
    headers[line[..<colon].lowercased()] =
      line[line.index(after: colon)...].trimmingCharacters(in: .whitespaces)
  }
  let body = data[end.upperBound...]
  let length = Int(headers["content-length"] ?? "0") ?? 0
  guard length >= 0, body.count >= length else { return nil }
  let query = Dictionary(
    (url.queryItems ?? []).map { ($0.name, $0.value ?? "") }, uniquingKeysWith: { $1 })
  return Request(
    method: String(first[0]), path: url.path, query: query, headers: headers,
    body: Data(body.prefix(length)))
}

final class HttpServer: @unchecked Sendable {
  private let listener: NWListener
  private let port: UInt16
  private let handle: @Sendable (Request) async -> Reply

  init(port: UInt16, handle: @escaping @Sendable (Request) async -> Reply) throws {
    let options = NWParameters.tcp
    options.allowLocalEndpointReuse = true
    options.requiredLocalEndpoint = .hostPort(host: "127.0.0.1", port: .init(rawValue: port)!)
    listener = try NWListener(using: options)
    self.port = port
    self.handle = handle
  }

  func start() {
    listener.stateUpdateHandler = { state in
      if case .failed(let error) = state {
        NSLog("companion: listener failed: \(error)")
        exit(1)
      }
    }
    listener.newConnectionHandler = { connection in
      connection.start(queue: .global())
      self.read(connection, Data())
    }
    listener.start(queue: .global())
  }

  private func read(_ connection: NWConnection, _ before: Data) {
    connection.receive(minimumIncompleteLength: 1, maximumLength: 65_536) { data, _, done, error in
      let all = before + (data ?? Data())
      if let request = parse(all) {
        Task { self.send(connection, request, await self.answer(request)) }
      } else if done || error != nil || all.count > maxRequestBytes {
        connection.cancel()
      } else {
        self.read(connection, all)
      }
    }
  }

  private func answer(_ request: Request) async -> Reply {
    // A rebinding site reaches this port under its own name, so the name must be ours.
    guard request.headers["host"] == "127.0.0.1:\(port)" else { return .error("host", status: 403) }
    // The T3 window's Origin header is removed on the way here, so only a wrong one is refused.
    if let origin = request.headers["origin"], !allowedOrigins.contains(origin) {
      return .error("origin", status: 403)
    }
    if request.method == "OPTIONS" { return Reply(status: 204) }
    // Not a simple header, so a web page cannot send it without a preflight that it will not pass.
    guard request.headers["x-t3-companion"] == "1" else { return .error("header", status: 403) }
    return await handle(request)
  }

  private func send(_ connection: NWConnection, _ request: Request, _ reply: Reply) {
    let origin = request.headers["origin"].flatMap { allowedOrigins.contains($0) ? $0 : nil }
    let head = [
      "HTTP/1.1 \(reply.status) \(reply.status < 400 ? "OK" : "Error")",
      "Content-Type: \(reply.type)",
      "Content-Length: \(reply.body.count)",
      "Access-Control-Allow-Origin: \(origin ?? "t3code://app")",
      "Access-Control-Allow-Headers: content-type, x-t3-companion",
      "Access-Control-Allow-Methods: GET, POST",
      "Access-Control-Allow-Private-Network: true",
      "Access-Control-Max-Age: 600",
      "Cache-Control: no-store",
      "X-Content-Type-Options: nosniff",
      "Connection: close",
    ].joined(separator: "\r\n")
    connection.send(
      content: Data((head + "\r\n\r\n").utf8) + reply.body,
      completion: .contentProcessed { _ in connection.cancel() })
  }
}
