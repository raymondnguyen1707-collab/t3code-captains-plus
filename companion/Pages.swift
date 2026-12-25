import Foundation

private let maxPageBytes = 3_000_000

/// Public web pages only: no local names, no addresses, no other schemes.
func publicUrl(_ text: String) -> URL? {
  guard let url = URL(string: text), let scheme = url.scheme?.lowercased(),
    scheme == "https" || scheme == "http", let host = url.host()?.lowercased()
  else { return nil }
  let isAddress = host.contains(":") || host.allSatisfy { $0.isNumber || $0 == "." }
  let isLocal =
    !host.contains(".") || [".local", ".localhost", ".internal", ".ts.net"].contains { host.hasSuffix($0) }
  return isAddress || isLocal ? nil : url
}

private final class RedirectGuard: NSObject, URLSessionTaskDelegate {
  func urlSession(
    _ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
    newRequest request: URLRequest
  ) async -> URLRequest? {
    request.url.flatMap { publicUrl($0.absoluteString) } == nil ? nil : request
  }
}

private let web: URLSession = {
  let settings = URLSessionConfiguration.ephemeral
  settings.timeoutIntervalForRequest = 15
  settings.timeoutIntervalForResource = 25
  settings.httpAdditionalHeaders = [
    "User-Agent":
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15",
    "Accept": "text/html,application/xhtml+xml",
    "Accept-Language": "en-US,en;q=0.9",
  ]
  return URLSession(configuration: settings, delegate: RedirectGuard(), delegateQueue: nil)
}()

/// A page's text, or nil when it cannot be read.
func pageText(_ text: String) async -> String? {
  guard let url = publicUrl(text), let (data, response) = try? await web.data(from: url),
    (response as? HTTPURLResponse)?.statusCode == 200
  else { return nil }
  return String(decoding: data, as: UTF8.self)
}

func readPage(_ text: String) async -> Reply {
  guard let url = publicUrl(text) else { return .error("url", status: 400) }
  do {
    let (bytes, response) = try await web.bytes(from: url)
    guard let http = response as? HTTPURLResponse, http.statusCode == 200 else {
      return .error("status \((response as? HTTPURLResponse)?.statusCode ?? 0)", status: 502)
    }
    guard http.mimeType?.contains("html") == true else { return .error("not a page", status: 415) }
    var data = Data()
    for try await byte in bytes {
      data.append(byte)
      if data.count >= maxPageBytes { break }
    }
    let html = String(data: data, encoding: .utf8) ?? String(data: data, encoding: .isoLatin1) ?? ""
    return .json(["url": (http.url ?? url).absoluteString, "html": html])
  } catch {
    return .error(error.localizedDescription, status: 502)
  }
}
