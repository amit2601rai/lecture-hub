import SwiftUI
import GoogleSignIn

/// Google Sign-In, used only to read the user's YouTube subscriptions (read-only scope).
@MainActor
@Observable
final class AuthService {
    static let youtubeReadOnly = "https://www.googleapis.com/auth/youtube.readonly"

    private(set) var user: GIDGoogleUser?
    var isSignedIn: Bool { user != nil }
    var email: String? { user?.profile?.email }

    func restore() async {
        user = try? await GIDSignIn.sharedInstance.restorePreviousSignIn()
    }

    func signIn() async throws {
        guard let root = UIApplication.shared.connectedScenes
            .compactMap({ ($0 as? UIWindowScene)?.keyWindow?.rootViewController })
            .first else { return }
        let result = try await GIDSignIn.sharedInstance.signIn(
            withPresenting: root, hint: nil, additionalScopes: [Self.youtubeReadOnly])
        user = result.user
    }

    func signOut() {
        GIDSignIn.sharedInstance.signOut()
        user = nil
    }

    /// Fresh access token, or nil when signed out / scope not granted.
    func accessToken() async throws -> String? {
        guard let user, user.grantedScopes?.contains(Self.youtubeReadOnly) == true else { return nil }
        let refreshed = try await user.refreshTokensIfNeeded()
        return refreshed.accessToken.tokenString
    }
}
