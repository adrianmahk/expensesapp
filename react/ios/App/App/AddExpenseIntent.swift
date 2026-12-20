import Foundation
import AppIntents

/// 「記一筆支出」 — background Shortcut/Siri action. Writes one entry
/// document to Firestore REST at users/{uid}/entries/{uuid}, matching the
/// web app's entry schema, without opening the app.
///
/// Auth: exchanges the Firebase refresh token stored in the Keychain by
/// the web layer (after a verified login) for an ID token. If there is no
/// stored auth (never logged in on native, logged out, or token revoked),
/// the intent asks the user to open the app and log in first.
struct AddExpenseIntent: AppIntent {
    static var title: LocalizedStringResource = "記一筆支出"
    static var description = IntentDescription(
        "將一筆支出記入記帳 app，唔使開 app。")
    static var openAppWhenRun: Bool = false

    @Parameter(title: "金額")
    var amount: Double

    @Parameter(title: "描述", default: "")
    var expenseDescription: String

    @Parameter(title: "帳戶", default: "")
    var accountName: String

    @Parameter(title: "貨幣", default: "HKD")
    var currency: String

    static var parameterSummary: some ParameterSummary {
        Summary("記低 \(\.$amount) \(\.$currency) \(\.$expenseDescription)") {
            \.$accountName
        }
    }

    func perform() async throws -> some IntentResult & ProvidesDialog {
        guard amount > 0 else {
            return .result(dialog: "金額要大過零。")
        }
        guard let auth = ShortcutAuthStore.load() else {
            return .result(dialog: "未登入。請先開記帳 app 登入一次，之後先可以用捷徑記帳。")
        }
        do {
            let idToken = try await Self.exchangeRefreshToken(auth)
            let accountId = accountName.isEmpty
                ? nil
                : await Self.resolveAccountId(auth: auth, idToken: idToken, name: accountName)
            try await Self.writeEntry(
                auth: auth, idToken: idToken,
                amount: amount,
                currency: currency.uppercased(),
                description: expenseDescription,
                accountId: accountId,
                accountName: accountName.isEmpty ? nil : accountName)
            let label = expenseDescription.isEmpty ? "" : "（\(expenseDescription)）"
            return .result(dialog: "記低咗：\(currency.uppercased()) \(Self.formatAmount(amount))\(label)")
        } catch {
            return .result(dialog: "記帳失敗，請開記帳 app 登入再試。")
        }
    }

    // MARK: - Firebase REST

    private static func exchangeRefreshToken(_ auth: ShortcutAuthStore.Auth) async throws -> String {
        var components = URLComponents(string: "https://securetoken.googleapis.com/v1/token")!
        components.queryItems = [URLQueryItem(name: "key", value: auth.apiKey)]
        var request = URLRequest(url: components.url!)
        request.httpMethod = "POST"
        request.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        let body = "grant_type=refresh_token&refresh_token=\(formEncode(auth.refreshToken))"
        request.httpBody = body.data(using: .utf8)
        let (data, response) = try await URLSession.shared.data(for: request)
        guard (response as? HTTPURLResponse)?.statusCode == 200,
              let json = try JSONSerialization.jsonObject(with: data) as? [String: Any],
              let idToken = json["id_token"] as? String else {
            throw URLError(.userAuthenticationRequired)
        }
        return idToken
    }

    /// Best-effort: look up the account tile id by name in users/{uid}/state/app.
    /// If not found, the entry keeps accountName with a null accountId, which
    /// the web app displays as an orphan account name (reclassifiable later).
    private static func resolveAccountId(
        auth: ShortcutAuthStore.Auth, idToken: String, name: String
    ) async -> String? {
        let url = firestoreURL(auth, path: "users/\(auth.uid)/state/app")
        var request = URLRequest(url: url)
        request.setValue("Bearer \(idToken)", forHTTPHeaderField: "Authorization")
        guard let (data, response) = try? await URLSession.shared.data(for: request),
              (response as? HTTPURLResponse)?.statusCode == 200,
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let fields = json["fields"] as? [String: Any],
              let accounts = (fields["accounts"] as? [String: Any])?["arrayValue"] as? [String: Any],
              let values = accounts["values"] as? [[String: Any]] else { return nil }
        for value in values {
            guard let map = (value["mapValue"] as? [String: Any])?["fields"] as? [String: Any],
                  let accName = (map["name"] as? [String: Any])?["stringValue"] as? String,
                  accName.lowercased() == name.lowercased(),
                  let accId = (map["id"] as? [String: Any])?["stringValue"] as? String
            else { continue }
            return accId
        }
        return nil
    }

    private static func writeEntry(
        auth: ShortcutAuthStore.Auth, idToken: String,
        amount: Double, currency: String, description: String,
        accountId: String?, accountName: String?
    ) async throws {
        let entryId = UUID().uuidString.lowercased()
        let now = Date()
        let iso = ISO8601DateFormatter()
        iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let nowText = iso.string(from: now)
        let dateFormatter = DateFormatter()
        dateFormatter.locale = Locale(identifier: "en_US_POSIX")
        dateFormatter.timeZone = TimeZone(identifier: "Asia/Hong_Kong")
        dateFormatter.dateFormat = "yyyy-MM-dd"

        func stringOrNull(_ value: String?) -> [String: Any] {
            value.map { ["stringValue": $0] } ?? ["nullValue": NSNull()]
        }
        let fields: [String: Any] = [
            "amount": ["doubleValue": amount],
            "currency": ["stringValue": currency],
            "description": ["stringValue": description],
            "accountId": stringOrNull(accountId),
            "accountName": stringOrNull(accountName),
            "date": ["stringValue": dateFormatter.string(from: now)],
            "createdAt": ["stringValue": nowText],
            "updatedAt": ["stringValue": nowText],
            "createdByUid": ["stringValue": auth.uid],
            "createdByName": stringOrNull(auth.displayName),
            "updatedAtMs": ["integerValue": String(Int(now.timeIntervalSince1970 * 1000))],
        ]
        let url = firestoreURL(auth, path: "users/\(auth.uid)/entries/\(entryId)")
        var request = URLRequest(url: url)
        request.httpMethod = "PATCH"
        request.setValue("Bearer \(idToken)", forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONSerialization.data(withJSONObject: ["fields": fields])
        let (_, response) = try await URLSession.shared.data(for: request)
        guard (response as? HTTPURLResponse)?.statusCode == 200 else {
            throw URLError(.badServerResponse)
        }
    }

    private static func firestoreURL(_ auth: ShortcutAuthStore.Auth, path: String) -> URL {
        URL(string:
            "https://firestore.googleapis.com/v1/projects/\(auth.projectId)/databases/(default)/documents/\(path)")!
    }

    private static func formEncode(_ value: String) -> String {
        var allowed = CharacterSet.alphanumerics
        allowed.insert(charactersIn: "-._~")
        return value.addingPercentEncoding(withAllowedCharacters: allowed) ?? value
    }

    private static func formatAmount(_ value: Double) -> String {
        value.truncatingRemainder(dividingBy: 1) == 0
            ? String(Int(value))
            : String(format: "%.2f", value)
    }
}

struct ExpenseAppShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: AddExpenseIntent(),
            phrases: [
                "用\(.applicationName)記一筆支出",
                "喺\(.applicationName)記低一筆數",
                "用\(.applicationName)記帳",
            ],
            shortTitle: "記一筆支出",
            systemImageName: "dollarsign.circle"
        )
    }
}
