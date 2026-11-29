import SwiftUI
import WebKit

struct RootView: View {
    var body: some View {
        TabView {
            FeedView().tabItem { Label("Latest", systemImage: "play.rectangle.on.rectangle") }
            CoursesView().tabItem { Label("Courses", systemImage: "graduationcap") }
            SettingsView().tabItem { Label("Account", systemImage: "person.crop.circle") }
        }
    }
}

// MARK: - Subject filter chips

struct SubjectChips: View {
    @Binding var selection: Set<Subject>

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(Subject.allCases) { subject in
                    let on = selection.contains(subject)
                    Button {
                        if on { if selection.count > 1 { selection.remove(subject) } }
                        else { selection.insert(subject) }
                    } label: {
                        Label(subject.title, systemImage: subject.symbol)
                            .font(.subheadline.weight(.medium))
                            .padding(.horizontal, 12).padding(.vertical, 6)
                            .background(on ? Color.accentColor.opacity(0.2) : Color.secondary.opacity(0.1),
                                        in: Capsule())
                            .foregroundStyle(on ? Color.accentColor : Color.secondary)
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(.horizontal)
            .padding(.vertical, 4)
        }
    }
}

// MARK: - Latest feed

struct FeedView: View {
    @Environment(LibraryStore.self) private var store
    @State private var query = ""

    private var results: [Video] {
        store.filteredVideos.filter {
            query.isEmpty || $0.title.localizedCaseInsensitiveContains(query)
                || $0.channelTitle.localizedCaseInsensitiveContains(query)
        }
    }

    var body: some View {
        @Bindable var store = store
        NavigationStack {
            List {
                Section {
                    SubjectChips(selection: $store.selectedSubjects)
                        .listRowInsets(EdgeInsets())
                    Toggle("Lectures only", isOn: $store.lecturesOnly)
                }
                ForEach(results) { video in
                    NavigationLink(value: video) { VideoRow(video: video) }
                }
            }
            .listStyle(.plain)
            .navigationTitle("Latest")
            .navigationDestination(for: Video.self) { PlayerView(video: $0) }
            .searchable(text: $query, prompt: "Filter titles or channels")
            .refreshable { await store.refresh() }
            .overlay {
                if store.videos.isEmpty {
                    if store.isLoading { ProgressView("Fetching lectures…") }
                    else {
                        ContentUnavailableView("No lectures yet", systemImage: "graduationcap",
                                               description: Text(store.errorMessage ?? "Pull down to refresh."))
                    }
                }
            }
        }
    }
}

struct VideoRow: View {
    let video: Video

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            AsyncImage(url: video.thumbnailURL) { $0.resizable().scaledToFill() }
                placeholder: { Color.secondary.opacity(0.15) }
                .frame(width: 128, height: 72)
                .clipShape(RoundedRectangle(cornerRadius: 8))
            VStack(alignment: .leading, spacing: 4) {
                Text(video.title).font(.subheadline.weight(.semibold)).lineLimit(2)
                Text(video.channelTitle).font(.caption).foregroundStyle(.secondary).lineLimit(1)
                HStack(spacing: 6) {
                    ForEach(Subject.allCases.filter { video.subjects.contains($0) }) {
                        Image(systemName: $0.symbol)
                    }
                    if let date = video.publishedAt {
                        Text(date, format: .relative(presentation: .named))
                    }
                }
                .font(.caption2).foregroundStyle(.secondary)
            }
        }
        .padding(.vertical, 4)
    }
}

// MARK: - Courses

struct CoursesView: View {
    @Environment(LibraryStore.self) private var store

    var body: some View {
        @Bindable var store = store
        NavigationStack {
            List {
                Section { SubjectChips(selection: $store.selectedSubjects).listRowInsets(EdgeInsets()) }
                ForEach(store.filteredCourses) { course in
                    NavigationLink(value: course) {
                        HStack(spacing: 12) {
                            AsyncImage(url: course.thumbnailURL) { $0.resizable().scaledToFill() }
                                placeholder: { Color.secondary.opacity(0.15) }
                                .frame(width: 96, height: 54)
                                .clipShape(RoundedRectangle(cornerRadius: 8))
                            VStack(alignment: .leading, spacing: 2) {
                                Text(course.title).font(.subheadline.weight(.semibold)).lineLimit(2)
                                Text("\(course.channelTitle) · \(course.itemCount) videos")
                                    .font(.caption).foregroundStyle(.secondary)
                            }
                        }
                    }
                }
            }
            .listStyle(.plain)
            .navigationTitle("Courses")
            .navigationDestination(for: Course.self) { CourseDetailView(course: $0) }
            .navigationDestination(for: Video.self) { PlayerView(video: $0) }
            .refreshable { await store.refresh() }
        }
    }
}

struct CourseDetailView: View {
    let course: Course
    @Environment(LibraryStore.self) private var store
    @State private var lessons: [Video] = []
    @State private var error: String?

    var body: some View {
        List {
            ForEach(Array(lessons.enumerated()), id: \.offset) { index, video in
                NavigationLink(value: video) {
                    HStack {
                        Text("\(index + 1)").monospacedDigit().foregroundStyle(.secondary).frame(width: 28)
                        VideoRow(video: video)
                    }
                }
            }
        }
        .listStyle(.plain)
        .navigationTitle(course.title)
        .navigationBarTitleDisplayMode(.inline)
        .overlay {
            if lessons.isEmpty {
                if let error {
                    ContentUnavailableView("Couldn't load course", systemImage: "exclamationmark.triangle",
                                           description: Text(error))
                } else { ProgressView() }
            }
        }
        .task {
            do { lessons = try await store.lessons(for: course) }
            catch { self.error = error.localizedDescription }
        }
    }
}

// MARK: - Player (official YouTube embed, as the API terms require)

struct PlayerView: View {
    let video: Video

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                YouTubeEmbedView(videoID: video.id)
                    .aspectRatio(16 / 9, contentMode: .fit)
                    .clipShape(RoundedRectangle(cornerRadius: 12))
                Text(video.title).font(.title3.bold())
                Text(video.channelTitle).foregroundStyle(.secondary)
                Link(destination: URL(string: "https://www.youtube.com/watch?v=\(video.id)")!) {
                    Label("Open in YouTube", systemImage: "arrow.up.right.square")
                }
            }
            .padding()
        }
        .navigationBarTitleDisplayMode(.inline)
    }
}

struct YouTubeEmbedView: UIViewRepresentable {
    let videoID: String
    /// Any https origin you control. YouTube rejects embeds with no referrer/origin (error 153).
    static let origin = "https://lecturehub.example"

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        let web = WKWebView(frame: .zero, configuration: config)
        web.scrollView.isScrollEnabled = false
        web.isOpaque = false
        web.backgroundColor = .black
        return web
    }

    func updateUIView(_ web: WKWebView, context: Context) {
        let html = """
        <!doctype html><html><head>
        <meta name="viewport" content="width=device-width,initial-scale=1">
        <style>html,body{margin:0;height:100%;background:#000}
        iframe{position:absolute;inset:0;width:100%;height:100%;border:0}</style>
        </head><body>
        <iframe src="https://www.youtube.com/embed/\(videoID)?playsinline=1&rel=0&origin=\(Self.origin)"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen
          referrerpolicy="strict-origin-when-cross-origin"></iframe>
        </body></html>
        """
        web.loadHTMLString(html, baseURL: URL(string: Self.origin))
    }
}

// MARK: - Account / settings

struct SettingsView: View {
    @Environment(LibraryStore.self) private var store

    var body: some View {
        NavigationStack {
            Form {
                Section("YouTube account") {
                    if store.auth.isSignedIn {
                        LabeledContent("Signed in", value: store.auth.email ?? "")
                        Button("Sign out", role: .destructive) {
                            store.auth.signOut()
                            Task { await store.refresh() }
                        }
                    } else {
                        Button("Sign in with Google") {
                            Task {
                                do { try await store.auth.signIn(); await store.refresh() }
                                catch { store.errorMessage = error.localizedDescription }
                            }
                        }
                        Text("Sign in to also pull Physics/Maths/CS/Space videos from channels you subscribe to.")
                            .font(.footnote).foregroundStyle(.secondary)
                    }
                }
                Section("Library") {
                    LabeledContent("Channels", value: "\(store.channels.count)")
                    LabeledContent("Videos", value: "\(store.videos.count)")
                    LabeledContent("Courses", value: "\(store.courses.count)")
                    if let last = store.lastRefresh {
                        LabeledContent("Updated") { Text(last, format: .relative(presentation: .named)) }
                    }
                    Button(store.isLoading ? "Refreshing…" : "Refresh now") { Task { await store.refresh() } }
                        .disabled(store.isLoading)
                }
                if let err = store.errorMessage {
                    Section("Last error") { Text(err).font(.footnote).foregroundStyle(.red) }
                }
            }
            .navigationTitle("Account")
        }
    }
}
