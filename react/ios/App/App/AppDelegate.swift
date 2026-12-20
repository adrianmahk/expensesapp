import UIKit
import Capacitor

class AppDelegate: NSObject, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        return true
    }

    func application(
        _ application: UIApplication,
        configurationForConnecting connectingSceneSession: UISceneSession,
        options: UIScene.ConnectionOptions
    ) -> UISceneConfiguration {
        let configuration = UISceneConfiguration(name: nil, sessionRole: connectingSceneSession.role)
        configuration.delegateClass = SceneDelegate.self
        return configuration
    }

    func application(
        _ application: UIApplication,
        supportedInterfaceOrientationsFor window: UIWindow?
    ) -> UIInterfaceOrientationMask {
        ApplicationDelegateProxy.shared.application(application, supportedInterfaceOrientationsFor: window)
    }

    func application(
        _ app: UIApplication,
        open url: URL,
        options: [UIApplication.OpenURLOptionsKey: Any] = [:]
    ) -> Bool {
        if GoogleSignInURLHandler.handle(url) { return true }
        return ApplicationDelegateProxy.shared.application(app, open: url, options: options)
    }
}

/// Forwards callback URLs to GIDSignIn.sharedInstance.handle(_:) without
/// importing GoogleSignIn into the app target (the SDK is linked through the
/// Capacitor plugin's SPM trait, so `import GoogleSignIn` is not guaranteed
/// to resolve here). Dynamic dispatch keeps this compiling either way and
/// no-ops if the SDK is absent.
enum GoogleSignInURLHandler {
    @discardableResult
    static func handle(_ url: URL) -> Bool {
        guard let cls = NSClassFromString("GIDSignIn") as? NSObject.Type,
              let instance = cls.perform(NSSelectorFromString("sharedInstance"))?
                  .takeUnretainedValue() as? NSObject,
              instance.responds(to: NSSelectorFromString("handleURL:"))
        else { return false }
        let result = instance.perform(NSSelectorFromString("handleURL:"), with: url)
        return result?.takeUnretainedValue() as? Bool ?? false
    }
}
