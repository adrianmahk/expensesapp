# iOS app（Capacitor + Capgo OTA）

同一個 repo、一份 React source，三條出路：

| 渠道 | 點出 | 幾時行 |
|---|---|---|
| PWA | `pages.yml` Action → GitHub Pages | 每次 push 自動 |
| iOS OTA 更新 | 同一個 Action 順手 zip bundle 放 `/ota/`，app 開啟自己拎 | 每次 push 自動 |
| iOS app 本體 | `ios.yml` Action（macOS runner）build | 手動觸發，改原生 code 先需要 |

## 結構

- `capacitor.config.ts` — appId `hk.adrianma.expenses`（要同 Apple Developer
  註冊嘅 App ID 一致，改咗等於新 app，簽名前決定好）、Capgo manual mode
- `ios/` — Capacitor iOS project（SPM，唔使 CocoaPods），最低 iOS 16
- `src/native.ts` — native 專用邏輯，web/PWA 全部 no-op：
  - OTA：開 app／返前景時 fetch `ota/latest.json`，有新版就下載
    （sha256 checksum 由 Capgo 插件驗證）並 stage，下次開 app 生效
  - Service worker 喺 native 唔註冊（PWA 先用，唔同 OTA 打交）
  - Google 登入用原生 sheet（@capacitor-firebase/authentication，
    skipNativeAuth：原生攞 token，Firebase JS SDK signInWithCredential，
    uid 同 web Google 登入完全一樣）；電郵/密碼照用
- `ios/App/App/AddExpenseIntent.swift` — 「記一筆支出」App Intent：
  捷徑/Siri 背景寫入 Firestore `users/{uid}/entries/{uuid}`，唔開 app。
  參數：金額（必填）、描述、帳戶名（對得返帳戶 tile 就入嗰格，
  對唔到就留名未分類）、貨幣（預設 HKD）
- `ios/App/App/ShortcutAuthPlugin.swift` — web 層登入（已驗證）後將
  Firebase refresh token 存入 iOS Keychain 俾 Intent 用；登出即清

## 安全注意

Refresh token 等於長期登入憑證：持有者可以換 ID token，以你身份讀寫
你自己嘅 Firestore 數據（受 security rules 限制，入唔到其他人嘅）。
佢只存喺部機嘅 Keychain（this-device-only、解鎖後先用到），唔上傳、
唔入 repo。登出 app 即刻清除；想即時作廢就去 Firebase Console
停用/刪除嗰個用戶，或者改密碼後重新登入。

## Adrian 要做嘅步驟

1. **貼兩個 workflow**（Muse 冇權限 push `.github/workflows/`）：
   - `react/pages-workflow.yml` → 取代 `.github/workflows/pages.yml`
   - `react/ios-workflow.yml` → 新增 `.github/workflows/ios.yml`
2. 貼完 pages workflow 後 push 一次（或手動 run），確認
   `https://adrianmahk.github.io/expensesapp/ota/latest.json` 開得到
3. 去 Actions 手動 run 一次 **Build iOS app**。Build 完之後 IPA 會
   發布去固定 Release，直接下載（唔經 artifact zip，之前 artifact
   下載成日截斷損壞）：
   `https://github.com/adrianmahk/expensesapp/releases/download/ios-latest/expenses-unsigned.ipa`
   （Actions artifact `expenses-unsigned-ipa` 仍然保留做後備；
   IPA zip root 係 `Payload/App.app/Info.plist`，SideStore 認呢個格式；
   直接俾 .app 會出 "Archive missing valid Payload/*.app/Info.plist"）
4. **用 SideStore 裝**：將 .ipa 傳去 iPhone，SideStore → My Apps → ＋
   揀個 .ipa，佢會用你免費 Apple ID 重新簽名安裝。
   - 免費簽名 **7 日到期**，到期前喺 SideStore refresh（要同一 Wi-Fi
     連住部電腦/用 VPN 方式），唔 refresh 就開唔到，要重裝
   - 免費 Apple ID 同時最多 3 個 sideload app、7 日內最多整 10 個 App ID
   - 裝好開 app，用 Google 或者電郵/密碼登入（同一帳戶同一數據）；
     登入後「記一筆支出」應該出現喺「捷徑」app 搜尋到，
     Siri 講「用記帳記一筆支出」都得
5. 想唔使 7 日 refresh、長期用：加入 Apple Developer Program（US$99/年），
   之後：
   - 喺 developer.apple.com 註冊 App ID `hk.adrianma.expenses`
   - 整 Distribution certificate 同 App Store provisioning profile
     （profile 名要係 `hk.adrianma.expenses AppStore`，或者改 workflow）
   - 喺 App Store Connect 整 app record + API key（.p8）
   - 將以下 secrets 加入 repo（Settings → Secrets and variables → Actions）：
     `APPLE_TEAM_ID`、`IOS_CERTIFICATE_P12_BASE64`、
     `IOS_CERTIFICATE_PASSWORD`、`IOS_PROVISIONING_PROFILE_BASE64`、
     `APP_STORE_CONNECT_KEY_ID`、`APP_STORE_CONNECT_ISSUER_ID`、
     `APP_STORE_CONNECT_KEY_P8_BASE64`
   - 取消 `ios-workflow.yml` 入面 testflight job 嘅註解再貼上 GitHub，
     run 完去 TestFlight 裝

## 未驗證（老實講）

- 未喺真機行過：OTA 下載/切換、App Intent 背景寫入、Keychain 讀寫、
  WKWebView 入面嘅登入同同步，全部要等簽名 build 裝到手機先驗證到
- App icon 由現有 512px PWA icon 放大到 1024，正式上架前最好換張
  原生解像度嘅
- Google 原生登入已接（插件 v9 + Google trait + 真
  GoogleService-Info.plist，bundle id hk.adrianma.expenses 已核對；
  URL scheme 由 workflow 每次 build 自動由 plist 抽 REVERSED_CLIENT_ID
  注入 Info.plist），但未喺真機試過登入流程

## Google 登入設定（已完成，留底）

- Firebase Console 已加 iOS app（bundle id `hk.adrianma.expenses`），
  `GoogleService-Info.plist` 已放喺 `ios/App/App/` 並入 repo
  （同 web config 一樣唔係秘密）
- `capacitor.config.ts`：FirebaseAuthentication `skipNativeAuth: true`、
  providers `["google.com"]`；SPM package trait `Google` 連入
  GoogleSignIn SDK（swift-tools 6.1）
- Info.plist 已有 REVERSED_CLIENT_ID URL scheme + GIDClientID；
  workflow 每次 build 會再由 plist 自動同步，換 plist 唔使改其他嘢
- Firebase JS SDK 由 v10 升到 v13（插件 v9 peer 要求），web build 已驗證
- 注意 Xcode 版本：firebase-ios-sdk 13.3 要求 Xcode 26.2+（Swift 6.2），
  macos-15 runner 預設 Xcode 16.4 會喺 SwiftPM resolve 階段失敗
  （xcodebuild exit 74）；workflow 已加一步 `xcode-select` 揀
  Xcode 26.3，唔好刪
