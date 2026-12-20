import UIKit
import Capacitor

// AppDelegate's configurationForConnecting sets this as the scene delegate
// class. With an explicit UISceneDelegate, iOS delivers open-URL contexts
// HERE, not to SwiftUI's .onOpenURL — an empty delegate silently drops the
// Google Sign-In app-switch callback (sheet closes, JS promise never
// resolves). Forward everything: Google SDK first, then Capacitor's proxy
// (which posts .capacitorOpenURL for plugins).
class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    func scene(
        _ scene: UIScene,
        willConnectTo session: UISceneSession,
        options connectionOptions: UIScene.ConnectionOptions
    ) {
        for context in connectionOptions.urlContexts {
            GoogleSignInURLHandler.handle(context.url)
        }
        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        for context in URLContexts {
            GoogleSignInURLHandler.handle(context.url)
        }
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}
