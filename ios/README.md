# LectureHub — university lectures from YouTube, Physics · Maths · CS · Space only

SwiftUI, iOS 17+, Xcode 16+. Use the Swift 5 language mode (Build Settings → Swift Language Version) to avoid Swift 6 strict-concurrency noise from the Google SDK.

## 1. Google Cloud setup (≈10 min)
1. console.cloud.google.com → new project → **APIs & Services → Library** → enable **YouTube Data API v3**.
2. **Credentials → Create API key** → restrict it to *iOS apps* with your bundle ID, and to the YouTube Data API. This is used when the user is not signed in.
3. **OAuth consent screen** → External → add scope `https://www.googleapis.com/auth/youtube.readonly` → add yourself as a *test user*.
4. **Credentials → Create OAuth client ID → iOS** → enter bundle ID. Note the *Client ID* and *iOS URL scheme* (reversed client ID).

## 2. Xcode project
1. File → New → Project → iOS App, SwiftUI, name `LectureHub`. Delete the generated `ContentView.swift` and `LectureHubApp.swift`.
2. Drag in every file from `LectureHub/`.
3. File → Add Package Dependencies → `https://github.com/google/GoogleSignIn-iOS` → add the `GoogleSignIn` product.
4. Target → Info → add keys:
   - `GIDClientID` = your iOS OAuth client ID
   - `YouTubeAPIKey` = your API key
   - URL Types → new → URL Schemes = the reversed client ID (`com.googleusercontent.apps.…`)
5. Run on a device or simulator.

## 3. How it works
- **Sources:** `CuratedChannels.swift` (university/research channels, by handle) + the signed-in user's subscriptions.
- **Fetching:** each channel's *uploads playlist* via `playlistItems.list` (1 unit, 50 newest videos) and its playlists via `playlists.list` (1 unit). `search.list` is never used.
- **Filtering:** `TopicClassifier.swift` keyword scoring on title + description; anything that doesn't score for Physics/Maths/CS/Space is dropped. Tune weights/threshold there.
- **Courses:** playlists with ≥3 videos that classify into a subject.
- **Playback:** the official YouTube embed in a `WKWebView` (required by YouTube's API terms; ads/branding stay intact). If you see *error 152/153*, make sure `YouTubeEmbedView.origin` is a valid https origin.
- **Cache:** JSON in Caches, refreshed on launch if older than 6 h, or on pull-to-refresh.

## 4. Before the App Store
- `youtube.readonly` is a sensitive scope: Google must verify your app before non-test users can sign in (test mode allows up to 100 test users).
- The 10,000 units/day quota is **per Google Cloud project, shared by all users**. Beyond a handful of users, move fetching to a small backend that refreshes curated channels once and serves every client; keep only the per-user subscription call on device.
- App Review checks third-party content apps (guideline 5.2.3): stick to the official player and never download videos.
