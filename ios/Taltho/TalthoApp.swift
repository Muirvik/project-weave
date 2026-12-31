// SwiftUI entry point for the Taltho iPhone and iPad app.

import SwiftUI

@main
struct TalthoApp: App {
    @StateObject private var store = AppStore()

    var body: some Scene {
        WindowGroup {
            Group {
                if store.connection == .signedOut {
                    SignInView()
                } else {
                    RootTabView()
                }
            }
            .environmentObject(store)
            .environment(\.movingFaces, store.settings.preferences.moving_faces)
            .preferredColorScheme(store.theme.colorScheme)
            .onOpenURL { url in
                if url.absoluteString.contains("#pair=") {
                    store.pendingPairingLink = url.absoluteString
                }
            }
        }
    }
}
