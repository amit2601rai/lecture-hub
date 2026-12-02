import Foundation
import Observation

/// Owns all content: fetches, filters, caches. Views read from it.
@MainActor
@Observable
final class LibraryStore {
    let auth: AuthService

    private(set) var videos: [Video] = []
    private(set) var courses: [Course] = []
    private(set) var channels: [ChannelRef] = []
    private(set) var isLoading = false
    private(set) var lastRefresh: Date?
    var errorMessage: String?

    var selectedSubjects: Set<Subject> {
        didSet { UserDefaults.standard.set(selectedSubjects.map(\.rawValue), forKey: "subjects") }
    }
    var lecturesOnly = false

    /// Refresh at most this often on launch; pull-to-refresh always works.
    private let staleAfter: TimeInterval = 6 * 3600

    init(auth: AuthService) {
        self.auth = auth
        let defaults = UserDefaults.standard
        let saved = (defaults.stringArray(forKey: "subjects") ?? []).compactMap(Subject.init)
        // Subjects added in a later version start switched on.
        let known = Set((defaults.stringArray(forKey: "knownSubjects") ?? ["physics", "maths", "computerScience", "space"]).compactMap(Subject.init))
        let added = Set(Subject.allCases).subtracting(known)
        selectedSubjects = saved.isEmpty ? Set(Subject.allCases) : Set(saved).union(added)
        defaults.set(Subject.allCases.map(\.rawValue), forKey: "knownSubjects")
    }

    var filteredVideos: [Video] {
        videos.filter { !$0.subjects.isDisjoint(with: selectedSubjects) && (!lecturesOnly || $0.isLecture) }
    }

    var filteredCourses: [Course] {
        courses.filter { !$0.subjects.isDisjoint(with: selectedSubjects) }
    }

    // MARK: - Lifecycle

    func start() async {
        await auth.restore()
        loadCache()
        if videos.isEmpty || (lastRefresh.map { Date().timeIntervalSince($0) > staleAfter } ?? true) {
            await refresh()
        }
    }

    func refresh() async {
        guard !isLoading else { return }
        isLoading = true
        errorMessage = nil
        defer { isLoading = false }

        do {
            let api = try await makeAPI()

            // 1. Curated university channels (resolved once, then cached).
            var refs = await resolveCurated(api)

            // 2. The user's own subscriptions, if signed in.
            if case .bearer = api.credential {
                let subIDs = try await api.mySubscriptionChannelIDs()
                let known = Set(refs.map(\.id))
                let dtos = try await api.channels(ids: subIDs.filter { !known.contains($0) })
                refs += dtos.compactMap { dto in
                    guard let uploads = dto.contentDetails?.relatedPlaylists.uploads else { return nil }
                    return ChannelRef(id: dto.id, handle: nil, title: dto.snippet?.title ?? "",
                                      uploadsPlaylistId: uploads, hint: nil, source: .subscription)
                }
            }

            // 3. Pull latest uploads + playlists per channel, 6 channels at a time.
            var newVideos: [Video] = []
            var newCourses: [Course] = []
            for batch in refs.chunked(6) {
                await withTaskGroup(of: ([Video], [Course]).self) { group in
                    for ref in batch { group.addTask { await Self.fetch(ref, api: api) } }
                    for await (v, c) in group {
                        newVideos += v
                        newCourses += c
                    }
                }
            }

            // 4. De-duplicate and sort newest first.
            //    Merge with previously seen videos so older lectures don't drop off.
            let followed = Set(refs.map(\.title))
            var seen = Set<String>()
            videos = (newVideos + videos.filter { followed.contains($0.channelTitle) })
                .filter { seen.insert($0.id).inserted }
                .sorted { ($0.publishedAt ?? .distantPast) > ($1.publishedAt ?? .distantPast) }
                .prefix(3000).map { $0 }
            seen.removeAll()
            courses = newCourses
                .filter { seen.insert($0.id).inserted }
                .sorted { $0.itemCount > $1.itemCount }
            channels = refs
            lastRefresh = Date()
            saveCache()
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    /// Lessons of one course, in playlist order (up to 200).
    func lessons(for course: Course) async throws -> [Video] {
        let api = try await makeAPI()
        let items = try await api.playlistItems(course.id, maxPages: 4)
        return items.compactMap { Self.makeVideo($0, subjects: course.subjects, channelTitle: course.channelTitle) }
    }

    // MARK: - Fetching

    private func makeAPI() async throws -> YouTubeAPI {
        if let token = try? await auth.accessToken() { return YouTubeAPI(credential: .bearer(token)) }
        if let key = Bundle.main.object(forInfoDictionaryKey: "YouTubeAPIKey") as? String, !key.isEmpty {
            return YouTubeAPI(credential: .apiKey(key))
        }
        throw YouTubeAPIError.missingCredential
    }

    private func resolveCurated(_ api: YouTubeAPI) async -> [ChannelRef] {
        let cached = Dictionary(channels.compactMap { c in c.handle.map { ($0, c) } },
                                uniquingKeysWith: { a, _ in a })
        var out: [ChannelRef] = []
        for entry in CuratedChannels.all {
            if let hit = cached[entry.handle] { out.append(hit); continue }
            guard let dto = try? await api.channel(forHandle: entry.handle),
                  let uploads = dto.contentDetails?.relatedPlaylists.uploads else {
                print("⚠️ Could not resolve \(entry.handle)")
                continue
            }
            out.append(ChannelRef(id: dto.id, handle: entry.handle, title: dto.snippet?.title ?? entry.handle,
                                  uploadsPlaylistId: uploads, hint: entry.hint, source: .curated))
        }
        return out
    }

    nonisolated private static func fetch(_ ref: ChannelRef, api: YouTubeAPI) async -> ([Video], [Course]) {
        var vids: [Video] = []
        var crs: [Course] = []

        if let items = try? await api.playlistItems(ref.uploadsPlaylistId) {
            for item in items {
                let subjects = TopicClassifier.classify(
                    title: item.snippet.title, description: item.snippet.description ?? "", hint: ref.hint)
                if !subjects.isEmpty, let v = makeVideo(item, subjects: subjects, channelTitle: ref.title) {
                    vids.append(v)
                }
            }
        }

        if let lists = try? await api.playlists(channelId: ref.id) {
            for p in lists where (p.contentDetails?.itemCount ?? 0) >= 3 {
                let subjects = TopicClassifier.classify(
                    title: p.snippet.title, description: p.snippet.description ?? "", hint: ref.hint)
                guard !subjects.isEmpty else { continue }
                crs.append(Course(id: p.id, title: p.snippet.title, channelTitle: ref.title,
                                  itemCount: p.contentDetails?.itemCount ?? 0,
                                  thumbnailURL: p.snippet.thumbnails?.best, subjects: subjects))
            }
        }
        return (vids, crs)
    }

    nonisolated private static func makeVideo(_ item: PlaylistItemDTO, subjects: Set<Subject>,
                                              channelTitle: String) -> Video? {
        guard let id = item.snippet.resourceId.videoId else { return nil }
        let title = item.snippet.title
        if title == "Private video" || title == "Deleted video" { return nil }
        return Video(id: id, title: title, channelTitle: channelTitle,
                     publishedAt: parseYouTubeDate(item.snippet.publishedAt),
                     thumbnailURL: item.snippet.thumbnails?.best, subjects: subjects,
                     isLecture: TopicClassifier.looksLikeLecture(title))
    }

    // MARK: - Disk cache (saves quota and makes launch instant)

    private struct Snapshot: Codable {
        var videos: [Video]
        var courses: [Course]
        var channels: [ChannelRef]
        var savedAt: Date
    }

    private var cacheURL: URL {
        FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("library-v1.json")
    }

    private func loadCache() {
        guard let data = try? Data(contentsOf: cacheURL),
              let snap = try? JSONDecoder().decode(Snapshot.self, from: data) else { return }
        videos = snap.videos
        courses = snap.courses
        channels = snap.channels
        lastRefresh = snap.savedAt
    }

    private func saveCache() {
        let snap = Snapshot(videos: videos, courses: courses, channels: channels, savedAt: lastRefresh ?? Date())
        if let data = try? JSONEncoder().encode(snap) { try? data.write(to: cacheURL, options: .atomic) }
    }
}
