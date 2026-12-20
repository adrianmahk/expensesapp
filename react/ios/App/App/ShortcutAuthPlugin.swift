import Foundation
import Capacitor
import Security

/// Stores the Firebase auth material the 「記一筆支出」 App Intent needs to
/// write an entry in the background. The web layer calls setAuth after a
/// verified login; the intent (same app process/target) reads it back.
///
/// Security: the refresh token is a long-lived credential that can mint
/// ID tokens for this Firebase account, i.e. read/write access to the
/// user's own Firestore data under the security rules. It is kept in the
/// iOS Keychain (this-device-only, after-first-unlock), never in
/// UserDefaults or files, and cleared on logout.
enum ShortcutAuthStore {
    private static let service = "hk.adrianma.expenses.shortcutauth"
    private static let account = "firebase-auth"

    struct Auth: Codable {
        var uid: String
        var refreshToken: String
        var apiKey: String
        var projectId: String
        var displayName: String?
    }

    static func save(_ auth: Auth) throws {
        let data = try JSONEncoder().encode(auth)
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
        ]
        SecItemDelete(query as CFDictionary)
        var add = query
        add[kSecValueData as String] = data
        add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        let status = SecItemAdd(add as CFDictionary, nil)
        guard status == errSecSuccess else {
            throw NSError(domain: "ShortcutAuthStore", code: Int(status))
        }
    }

    static func load() -> Auth? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne,
        ]
        var item: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &item) == errSecSuccess,
              let data = item as? Data else { return nil }
        return try? JSONDecoder().decode(Auth.self, from: data)
    }

    static func clear() {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
        ]
        SecItemDelete(query as CFDictionary)
    }
}

@objc(ShortcutAuthPlugin)
public class ShortcutAuthPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ShortcutAuthPlugin"
    public let jsName = "ShortcutAuth"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setAuth", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearAuth", returnType: CAPPluginReturnPromise),
    ]

    @objc public func setAuth(_ call: CAPPluginCall) {
        guard let uid = call.getString("uid"),
              let refreshToken = call.getString("refreshToken"),
              let apiKey = call.getString("apiKey"),
              let projectId = call.getString("projectId") else {
            call.reject("Missing uid/refreshToken/apiKey/projectId")
            return
        }
        do {
            try ShortcutAuthStore.save(.init(
                uid: uid,
                refreshToken: refreshToken,
                apiKey: apiKey,
                projectId: projectId,
                displayName: call.getString("displayName")
            ))
            call.resolve()
        } catch {
            call.reject("Keychain save failed: \(error)")
        }
    }

    @objc public func clearAuth(_ call: CAPPluginCall) {
        ShortcutAuthStore.clear()
        call.resolve()
    }
}
