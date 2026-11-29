import SwiftUI
import GoogleSignIn

@main
struct LectureHubApp: App {
    @State private var store = LibraryStore(auth: AuthService())

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(store)
                .onOpenURL { GIDSignIn.sharedInstance.handle($0) }   // OAuth redirect back into the app
                .task { await store.start() }
        }
    }
}
