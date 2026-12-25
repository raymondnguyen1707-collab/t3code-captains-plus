import Foundation

/// What a moment at the Mac counts as.
enum Kind: String, Codable, Sendable { case work, music, distraction, learning, away }

struct Block: Codable, Sendable, Equatable {
  var id: String
  var title: String
  /// plan, learn, focus, work, break, review or personal.
  var kind: String
  /// 1 is Monday, 7 is Sunday.
  var days: [Int]
  var start: String
  var end: String

  var isWork: Bool { !["break", "personal"].contains(kind) }
}

func minutes(_ clock: String) -> Int? {
  let parts = clock.split(separator: ":").compactMap { Int($0) }
  guard clock.count == 5, parts.count == 2, (0...23).contains(parts[0]), (0...59).contains(parts[1])
  else { return nil }
  return parts[0] * 60 + parts[1]
}

func isValid(_ block: Block) -> Bool {
  guard let start = minutes(block.start), let end = minutes(block.end) else { return false }
  return start < end && !block.id.isEmpty && !block.title.isEmpty && block.title.count <= 200
    && !block.days.isEmpty && block.days.allSatisfy((1...7).contains)
    && ["plan", "learn", "focus", "work", "break", "review", "personal"].contains(block.kind)
}

private let calendar = Calendar(identifier: .gregorian)
func weekday(_ date: Date) -> Int { (calendar.component(.weekday, from: date) + 5) % 7 + 1 }

/// Reminders follow the user's own blocks, so lunch and evenings stay quiet.
func isWorkTime(_ blocks: [Block], at date: Date) -> Bool {
  let parts = calendar.dateComponents([.hour, .minute], from: date)
  let now = parts.hour! * 60 + parts.minute!
  return blocks.contains {
    $0.isWork && $0.days.contains(weekday(date)) && minutes($0.start)! <= now && now < minutes($0.end)!
  }
}

private func matches(_ host: String, _ sites: [String]) -> Bool {
  sites.contains { host == $0 || host.hasSuffix("." + $0) }
}
private let workSites = [
  "business.facebook.com", "adsmanager.facebook.com", "developers.facebook.com", "ads.tiktok.com",
  "seller-us.tiktok.com", "business.tiktok.com", "ads.x.com", "business.x.com", "studio.youtube.com",
  "ads.pinterest.com", "ads.reddit.com",
]
private let distractingSites = [
  "facebook.com", "instagram.com", "tiktok.com", "x.com", "twitter.com", "threads.com", "threads.net",
  "reddit.com", "pinterest.com", "snapchat.com", "9gag.com", "netflix.com", "twitch.tv", "voz.vn",
  "bilibili.com", "fptplay.vn", "vieon.vn", "tinder.com",
]

enum Site: Equatable, Sendable {
  case plain(Kind)
  /// A YouTube video, which only its own page can tell from music.
  case video(String)
}

func youtubeId(_ url: URL) -> String? {
  guard let host = url.host()?.lowercased() else { return nil }
  let id =
    host == "youtu.be"
    ? url.pathComponents.dropFirst().first
    : matches(host, ["youtube.com"]) && url.path() == "/watch"
      ? URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first { $0.name == "v" }?.value
      : nil
  guard let id, id.count == 11, id.allSatisfy({ $0.isLetter || $0.isNumber || $0 == "-" || $0 == "_" })
  else { return nil }
  return id
}

/// `lesson` is today's lesson link and `allowed` the sites the user called work today.
func siteKind(_ url: URL, lesson: URL?, allowed: Set<String>) -> Site {
  guard let host = url.host()?.lowercased().replacingOccurrences(of: "www.", with: "") else {
    return .plain(.work)
  }
  if let lesson {
    let sameVideo = youtubeId(lesson) != nil && youtubeId(lesson) == youtubeId(url)
    let samePage = youtubeId(lesson) == nil && lesson.host() == url.host() && lesson.path() == url.path()
    if sameVideo || samePage { return .plain(.learning) }
  }
  if allowed.contains(host) || matches(host, workSites) { return .plain(.work) }
  if host == "music.youtube.com" || matches(host, ["spotify.com", "soundcloud.com", "zingmp3.vn", "nhaccuatui.com"]) {
    return .plain(.music)
  }
  if matches(host, ["youtube.com", "youtu.be"]) {
    return youtubeId(url).map(Site.video) ?? .plain(.distraction)
  }
  if matches(host, ["facebook.com"]), url.path().hasPrefix("/ads/") || url.path().hasPrefix("/adsmanager") {
    return .plain(.work)
  }
  return .plain(matches(host, distractingSites) ? .distraction : .work)
}

/// Adds up distraction. A quick look at work does not reset it; five steady minutes do.
struct Streak: Sendable {
  static let settled: Double = 5 * 60
  private(set) var seconds: Double = 0
  private var workSeconds: Double = 0
  private var remindedAt: Double?

  /// Returns true when it is time to remind: at the limit, then at every `again` seconds more.
  mutating func add(_ elapsed: Double, _ kind: Kind, limit: Double, again: Double) -> Bool {
    if kind == .distraction {
      workSeconds = 0
      seconds += elapsed
      guard seconds >= (remindedAt.map { $0 + again } ?? limit) else { return false }
      remindedAt = seconds
      return true
    }
    workSeconds += elapsed
    if workSeconds >= Streak.settled { self = Streak() }
    return false
  }
  mutating func reset() { self = Streak() }
}
