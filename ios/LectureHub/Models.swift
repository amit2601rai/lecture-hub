import Foundation

/// The subjects the app is allowed to show. Everything else is filtered out.
/// `.systems` = distributed systems, databases, batch & stream processing.
enum Subject: String, CaseIterable, Codable, Identifiable, Hashable {
    case physics, maths, computerScience, systems, space

    var id: String { rawValue }

    var title: String {
        switch self {
        case .physics: return "Physics"
        case .maths: return "Maths"
        case .computerScience: return "CS"
        case .systems: return "Systems"
        case .space: return "Space"
        }
    }

    /// SF Symbols name.
    var symbol: String {
        switch self {
        case .physics: return "atom"
        case .maths: return "function"
        case .computerScience: return "cpu"
        case .systems: return "server.rack"
        case .space: return "moon.stars"
        }
    }
}

/// A single YouTube video that passed the topic filter.
struct Video: Identifiable, Codable, Hashable {
    let id: String              // YouTube videoId
    let title: String
    let channelTitle: String
    let publishedAt: Date?
    let thumbnailURL: URL?
    let subjects: Set<Subject>
    let isLecture: Bool
}

/// A YouTube playlist that looks like a course series (e.g. "MIT 8.04 Quantum Physics I").
struct Course: Identifiable, Codable, Hashable {
    let id: String              // YouTube playlistId
    let title: String
    let channelTitle: String
    let itemCount: Int
    let thumbnailURL: URL?
    let subjects: Set<Subject>
}

/// A channel we pull content from: either from the curated university list or the user's subscriptions.
struct ChannelRef: Codable, Hashable, Identifiable {
    enum Source: String, Codable { case curated, subscription }

    let id: String              // YouTube channelId (UC...)
    let handle: String?         // "@mitocw" for curated channels
    let title: String
    let uploadsPlaylistId: String
    let hint: Subject?          // nudges the classifier for single-subject channels
    let source: Source
}

extension Array {
    func chunked(_ size: Int) -> [[Element]] {
        stride(from: 0, to: count, by: size).map { Array(self[$0..<Swift.min($0 + size, count)]) }
    }
}

/// YouTube returns ISO-8601 timestamps, sometimes with fractional seconds.
func parseYouTubeDate(_ string: String?) -> Date? {
    guard let string else { return nil }
    let f = ISO8601DateFormatter()
    if let d = f.date(from: string) { return d }
    f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    return f.date(from: string)
}
