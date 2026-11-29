import Foundation

/// Thin async/await client for the YouTube Data API v3.
///
/// Quota rule of thumb: every list call here costs 1 unit; `search.list` is far more
/// expensive and rate-limited, so this client deliberately never uses it. Instead it
/// reads each channel's hidden "uploads" playlist, which lists all its videos newest-first.
struct YouTubeAPI {
    enum Credential {
        case apiKey(String)     // public data only (curated channels)
        case bearer(String)     // OAuth token: public data + the user's subscriptions
    }

    let credential: Credential
    private let base = URL(string: "https://www.googleapis.com/youtube/v3/")!

    // MARK: - Endpoints

    func channel(forHandle handle: String) async throws -> ChannelDTO? {
        let page: Page<ChannelDTO> = try await get("channels", [
            "part": "snippet,contentDetails", "forHandle": handle,
        ])
        return page.items?.first
    }

    func channels(ids: [String]) async throws -> [ChannelDTO] {
        var out: [ChannelDTO] = []
        for chunk in ids.chunked(50) {     // 50 ids per call = 1 unit for 50 channels
            let page: Page<ChannelDTO> = try await get("channels", [
                "part": "snippet,contentDetails", "id": chunk.joined(separator: ","), "maxResults": "50",
            ])
            out += page.items ?? []
        }
        return out
    }

    /// Requires `.bearer` with the youtube.readonly scope.
    func mySubscriptionChannelIDs(maxPages: Int = 10) async throws -> [String] {
        var ids: [String] = []
        var token: String?
        var pages = 0
        repeat {
            var params = ["part": "snippet", "mine": "true", "maxResults": "50"]
            if let token { params["pageToken"] = token }
            let page: Page<SubscriptionDTO> = try await get("subscriptions", params)
            ids += (page.items ?? []).compactMap { $0.snippet.resourceId.channelId }
            token = page.nextPageToken
            pages += 1
        } while token != nil && pages < maxPages
        return ids
    }

    func playlistItems(_ playlistId: String, maxPages: Int = 1) async throws -> [PlaylistItemDTO] {
        var out: [PlaylistItemDTO] = []
        var token: String?
        var pages = 0
        repeat {
            var params = ["part": "snippet", "playlistId": playlistId, "maxResults": "50"]
            if let token { params["pageToken"] = token }
            let page: Page<PlaylistItemDTO> = try await get("playlistItems", params)
            out += page.items ?? []
            token = page.nextPageToken
            pages += 1
        } while token != nil && pages < maxPages
        return out
    }

    func playlists(channelId: String) async throws -> [PlaylistDTO] {
        let page: Page<PlaylistDTO> = try await get("playlists", [
            "part": "snippet,contentDetails", "channelId": channelId, "maxResults": "50",
        ])
        return page.items ?? []
    }

    // MARK: - Transport

    private func get<T: Decodable>(_ path: String, _ params: [String: String]) async throws -> T {
        var comps = URLComponents(url: base.appendingPathComponent(path), resolvingAgainstBaseURL: false)!
        var items = params.map { URLQueryItem(name: $0.key, value: $0.value) }
        var request: URLRequest

        switch credential {
        case .apiKey(let key):
            items.append(URLQueryItem(name: "key", value: key))
            comps.queryItems = items
            request = URLRequest(url: comps.url!)
            // Needed when the key is restricted to your iOS bundle ID in Google Cloud.
            request.setValue(Bundle.main.bundleIdentifier, forHTTPHeaderField: "X-Ios-Bundle-Identifier")
        case .bearer(let token):
            comps.queryItems = items
            request = URLRequest(url: comps.url!)
            request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        }

        let (data, response) = try await URLSession.shared.data(for: request)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(status) else {
            throw YouTubeAPIError.http(status, String(decoding: data, as: UTF8.self))
        }
        return try JSONDecoder().decode(T.self, from: data)
    }
}

enum YouTubeAPIError: LocalizedError {
    case http(Int, String)
    case missingCredential

    var errorDescription: String? {
        switch self {
        case .http(let code, let body): return "YouTube API error \(code): \(body.prefix(200))"
        case .missingCredential: return "Add a YouTubeAPIKey to Info.plist or sign in with Google."
        }
    }
}

// MARK: - Wire format (only the fields we use)

struct Page<Item: Decodable>: Decodable {
    let items: [Item]?
    let nextPageToken: String?
}

struct Thumb: Decodable { let url: String }
typealias Thumbs = [String: Thumb]

extension Dictionary where Key == String, Value == Thumb {
    var best: URL? { (self["medium"] ?? self["high"] ?? self["default"]).flatMap { URL(string: $0.url) } }
}

struct ChannelDTO: Decodable {
    let id: String
    let snippet: Snippet?
    let contentDetails: ContentDetails?
    struct Snippet: Decodable { let title: String }
    struct ContentDetails: Decodable { let relatedPlaylists: Related }
    struct Related: Decodable { let uploads: String? }
}

struct SubscriptionDTO: Decodable {
    let snippet: Snippet
    struct Snippet: Decodable { let title: String; let resourceId: ResourceId }
    struct ResourceId: Decodable { let channelId: String? }
}

struct PlaylistItemDTO: Decodable {
    let snippet: Snippet
    struct Snippet: Decodable {
        let title: String
        let description: String?
        let publishedAt: String?
        let thumbnails: Thumbs?
        let resourceId: ResourceId
    }
    struct ResourceId: Decodable { let videoId: String? }
}

struct PlaylistDTO: Decodable {
    let id: String
    let snippet: Snippet
    let contentDetails: ContentDetails?
    struct Snippet: Decodable { let title: String; let description: String?; let thumbnails: Thumbs? }
    struct ContentDetails: Decodable { let itemCount: Int? }
}
