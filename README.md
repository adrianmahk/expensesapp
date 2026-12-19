# 記帳 PWA — GitHub Pages + Firebase 教學

呢個係一個可以放上 **GitHub Pages** 嘅靜態網站（PWA），唔使 build、唔使 server。
未設定 Firebase 之前，app 會以**本地模式**（localStorage）完整運作；
設定好 Firebase 之後，就可以登入，將數據同步去雲端，換機都睇得返。

成個流程大約 15–20 分鐘，分三部分：

1. 整 Firebase project（免費 Spark 計劃）
2. 將設定填入 `config.js`
3. 將檔案放上 GitHub Pages

---

## 第一部分：Firebase

### 1. 建立 Firebase project

1. 去 [Firebase Console](https://console.firebase.google.com/)，用你嘅 Google 帳戶登入。
2. 撳 **「建立專案 / Create a project」**，改個名（例如 `expense-app`），一路下一步。
3. Google Analytics 可以**唔啟用**（記帳 app 唔需要）。
4. 計劃用預設嘅 **Spark（免費）** 就夠，唔使綁信用卡。

### 2. 加入 Web app，攞 firebaseConfig

1. 入到 project 之後，喺主頁撳 **Web 圖示 `</>`**（「新增應用程式 / Add app」→ Web）。
2. 改個暱稱（例如 `expense-pwa`），**唔使**剔 Firebase Hosting（我哋用 GitHub Pages）。
3. 註冊之後，畫面會顯示一段 `firebaseConfig`，大概係咁：

   ```js
   const firebaseConfig = {
     apiKey: "AIza...",
     authDomain: "expense-app.firebaseapp.com",
     projectId: "expense-app",
     storageBucket: "expense-app.firebasestorage.app",
     messagingSenderId: "1234567890",
     appId: "1:1234567890:web:abcdef"
   };
   ```

4. 打開呢個資料夾入面嘅 **`config.js`**，將 `window.FIREBASE_CONFIG = null;`
   換成你嗰段設定（格式跟 `config.js` 入面嘅註解例子）：

   ```js
   window.FIREBASE_CONFIG = {
     apiKey: "AIza...",
     authDomain: "expense-app.firebaseapp.com",
     projectId: "expense-app",
     storageBucket: "expense-app.firebasestorage.app",
     messagingSenderId: "1234567890",
     appId: "1:1234567890:web:abcdef"
   };
   ```

（唔想改檔案嘅話，亦可以喺 app 嘅「設定 → 雲端儲存」貼上 config JSON 試用，
但嗰個只存喺嗰部機；正式用建議填入 `config.js`。）

### 安全說明：點解 firebaseConfig 可以放喺 public repo？

係，**web 版 firebaseConfig（包括 apiKey）本身就係設計俾人公開放喺前端 app 入面嘅**，
放喺 public GitHub repo 冇問題。原因：

- **佢只係用嚟識別你個 project，唔係密碼／secret。** apiKey、projectId、appId
  呢啲資料，任何人開你個網站、睇 page source 或者網絡請求都睇得到——
  就算 repo 係 private 都一樣，因為瀏覽器要攞到呢啲設定先連接到 Firebase。
  （順帶一提：GitHub Pages 用 private repo 需要付費 GitHub 計劃，
  而且都唔會令 config 變得隱藏，所以冇必要。）
- **真正嘅保安唔係靠收藏 config，而係靠三樣嘢：**
  1. **Firestore Security Rules**（下面第 4 步）：每個用戶只可以讀寫
     `users/{自己uid}/...`，未登入或者唔係本人，一律拒絕。
     就算有人攞到你嘅 config，佢都讀唔到你嘅記帳數據。
  2. **Firebase Authentication**：要登入咗、攞到自己 uid，先過到規則嗰關。
  3. **授權網域（Authorized domains）**（下面第 3 步）：限制邊啲網站可以用你個
     project 做登入，唔喺清單入面嘅網域會被拒絕。

想再穩陣啲，可以跟呢個加固清單做（唔係必須，但建議）：

- [ ] **限制 API key**：去 [Google Cloud Console](https://console.cloud.google.com/)
      →「API 和服務」→「憑證」，揀返 Firebase 嗰條 browser key：
      - 「應用程式限制」揀 **HTTP 參照網址（網站）**，只加
        `https://<你嘅GitHub用戶名>.github.io/*`，同埋測試用嘅
        `http://localhost:*/*`。
      - 「API 限制」揀**限制金鑰**，只剔需要嘅 API
        （例如 Identity Toolkit API、Cloud Firestore API、Token Service API）。
      咁就算有人抄走條 key，喺其他網站都用唔到。
- [ ] **只啟用 Google 同電郵/密碼登入**，唔好啟用「匿名（Anonymous）」登入。
- [ ] 之後可以考慮加 **Firebase App Check**，證明請求真係嚟自你個 app
      先俾佢連 Firestore，進一步擋濫用。
- [ ] **留意免費額度同濫用**：因為登入係公開嘅，理論上任何人都可以註冊帳戶
      （佢哋只會睇到自己嘅空數據，睇唔到你嘅）。真正嘅風險只係有人大量註冊／
      灌數據，食你嘅免費額度。Spark 計劃冇綁信用卡，用爆只會當日暫停服務，
      唔會自動收費；得閒去 Firebase Console 睇下用量就得。

> ⚠️ **真正嘅秘密係 service account 私鑰**（喺「專案設定 → 服務帳戶」下載嗰個 JSON，
> 入面有 `private_key`，或者 Admin SDK 憑證）。嗰啲可以繞過所有保安規則，
> **千祈唔好 commit 上 GitHub（public 定 private 都唔好）**。
> 呢個 app 完全唔需要佢哋——前端只需要上面嗰段公開 config。

### 3. 啟用 Authentication（登入）

1. 左邊選單 **「建構 / Build」→「Authentication」→「開始使用」**。
2. 「Sign-in method」分頁入面，啟用兩個供應商：
   - **Google**：撳啟用，揀一個支援電郵，儲存。
   - **電子郵件/密碼（Email/Password）**：撳啟用（只需要第一個開關），儲存。
3. 去「設定 / Settings」→ **「授權網域 / Authorized domains」**，
   撳「新增網域」，加入你嘅 GitHub Pages 網域：
   **`<你嘅GitHub用戶名>.github.io`**
   （唔使加 repo 名，唔使加 `https://`。`localhost` 本身已經喺清單入面。）
   呢步唔做，登入會出現 `auth/unauthorized-domain` 錯誤。

### 4. 建立 Firestore 資料庫 + 貼上保安規則

1. 左邊選單 **「建構 / Build」→「Firestore Database」→「建立資料庫」**。
2. 位置揀近香港嘅（例如 `asia-east2` 香港，或者 `asia-northeast1` 東京），之後唔可以改。
3. 模式揀 **「正式版模式 / Production mode」**（預設拒絕所有讀寫，之後用規則開放）。
4. 建立好之後，去 **「規則 / Rules」** 分頁，將入面嘅內容成段換成呢個資料夾
   **`firestore.rules`** 檔案嘅內容，撳 **「發布 / Publish」**。

   規則嘅意思：
   - 個人數據存喺 `users/{uid}/state/app`，只准本人讀寫。
   - 共享帳戶存喺 `ledgers/{ledgerId}`，只准成員讀寫；加入必須憑有效邀請碼，
     而且加入嗰陣要同時將邀請碼標記為已用，唔可以繞過。
   - 邀請碼存喺 `invites/{code}`，知個碼先讀到嗰一張，唔可以列出人哋嘅邀請碼；
     只准共享帳戶擁有者產生。
   - 其他路徑一律拒絕。

   > 如果你之前已經貼過舊版規則，加咗共享帳戶功能之後要**重新貼一次新版
   > `firestore.rules` 並發布**，唔係分享／加入會出現 `permission-denied`。

---

## 第二部分：GitHub Pages

### 5. 建立 repo 並上載檔案

1. 去 [GitHub](https://github.com/) 登入，撳右上角 **＋ → New repository**。
2. 改個名（例如 `expense-pwa`），揀 **Public**（GitHub Pages 免費版要用 public repo；
   入面只有程式碼同上面講過唔係密碼嘅 apiKey，冇你嘅記帳數據，數據喺 Firebase）。
3. 建立之後，撳 **「uploading an existing file」**，將呢個資料夾入面**所有檔案**
   （`index.html`、`app.js`、`styles.css`、`config.js`、`manifest.webmanifest`、
   `sw.js`、`firestore.rules`、`README.md`、`tools/` 同 `.github/` 資料夾）
   拖入去，確保 `index.html` 喺 **repo 根目錄**，唔好多一層資料夾。
   （`icons/` 入面嘅 PNG 唔使上載：部署時 GitHub Actions 會用
   `tools/make_icons.py` 自動產生，repo 保持純文字檔案。）
4. 撳 **Commit changes**。

> 識用 git 嘅話亦可以：`git init` → `git add .` → commit → push 去新 repo。

### 6. 開啟 GitHub Pages

1. 入 repo → **Settings**（repo 上面嗰排）→ 左邊 **Pages**。
2. 「Build and deployment」→ Source 揀 **GitHub Actions**。
3. 去 repo 上面 **Actions** 分頁，應該會見到「Deploy PWA to GitHub Pages」
   正在行或者已經完成（每次 push 去 `main` 都會自動重新部署，
   部署前會先產生 PWA 圖示）。
4. 等一兩分鐘，返去 Settings → Pages 重新整理，會見到網址：

   ```
   https://<你嘅GitHub用戶名>.github.io/<repo名>/
   ```

   例如：`https://adrianmahk.github.io/expense-pwa/`

---

## 第三部分：第一次使用

### 7. 開 app、完成引導、測試雲端

1. 用手機或電腦開上面個網址。
2. 第一次開會行三步引導：**揀語言 → 揀貨幣 → 雲端儲存**。
   - 喺第三步用 Google 或者電郵登入，就會將數據存去 Firebase。
   - 如果雲端本身已經有存檔（例如之前喺另一部機用過），app 會
     **匯入雲端嘅語言同貨幣設定同數據，唔會覆蓋雲端**。
   - 亦可以略過，用本地模式，之後隨時喺「設定 → 雲端儲存」再登入。
3. 記一筆數，然後去 Firebase Console → Firestore Database → 「資料」分頁，
   應該會見到 `users` → 你嘅 uid → `state` → `app` 文件，入面有你嘅紀錄。
4. 喺另一部機（或者瀏覽器無痕模式）開同一個網址、登入同一個帳戶，
   應該會即刻匯入返啲數據——咁就證明雲端同步成功。

### 8. 加到主畫面（當 app 用）

- **iPhone / iPad（Safari）**：開個網址 → 分享掣 → **「加入主畫面」**。
- **Android（Chrome）**：開個網址 → 右上角 ⋮ → **「安裝應用程式」**／「加到主畫面」。

加咗之後會全屏開，有自己嘅圖示，離線都開得到（數據會喺有網嗰陣自動同步）。

> iOS 小提示：喺主畫面 app 入面，Google 登入彈窗有時開唔到。
> 如果遇到，改用**電郵/密碼登入**，或者先喺 Safari 登入一次再開主畫面 app。

---

## 共享帳戶（用邀請碼 share 一個記帳帳戶）

除咗自己嘅個人帳戶，你可以將 app 入面**某一個帳戶**分享俾其他人，
大家一齊喺入面記帳（例如同伴侶嘅共同開支、同屋企人嘅買餸錢）。
個人帳戶同設定唔受影響，仍然只有你自己睇到。

### 分享一個帳戶

1. 先登入 Firebase（設定 → 雲端儲存）。本地模式唔可以分享。
2. 喺記帳頁**長撳**想分享嘅帳戶 tile → **「分享呢個帳戶」**。
   呢個帳戶同入面現有紀錄會搬去雲端共享帳本，tile 會多咗 👥 標記。
   （新增帳戶嗰陣亦可以剔「建立做共享帳戶」直接開一個新嘅。）
3. 撳 **「產生邀請碼」**，會出一個例如 `ABCD-EFGH-JK` 嘅邀請碼。
   你可以複製邀請碼、複製邀請連結（`...?invite=ABCD-EFGH-JK`），
   或者用系統分享直接 send 俾對方。
4. 邀請碼 **7 日內有效、只可以用一次**。想邀請多一個人就再產生一個新碼。
   未用嘅碼可以隨時喺管理頁面**撤銷**。

> ⚠️ 任何人攞住個邀請碼（或者連結）都可以加入，唔使你再批准。
> 所以要私下 send 俾對方，唔好公開貼出嚟。

### 用邀請碼加入

- 對方開邀請連結，登入之後 app 會彈出確認，撳「加入」就得。
  如果佢未登入／未完成第一次引導，個碼會記住，登入完先再俾佢確認。
- 或者喺 **設定 → 共享帳戶 → 用邀請碼加入**，手動輸入個碼。
- 加入之後，共享帳戶會出現喺佢嘅帳戶清單（👥 標記），入面所有紀錄都睇到，
  佢自己嘅個人帳戶同設定唔會被改動。

### 權限一覽

| 動作 | 擁有者（分享嗰個） | 成員（加入嗰啲） |
|---|---|---|
| 喺共享帳戶入帳、拖放入帳 | ✓ | ✓ |
| 改紀錄描述、刪紀錄、搬紀錄去其他帳戶 | ✓ | ✓ |
| 睇到邊個記咗邊筆 | ✓ | ✓ |
| 改共享帳戶名 | ✓ | ✗ |
| 產生／撤銷邀請碼 | ✓ | ✗ |
| 移除成員 | ✓ | ✗ |
| 離開共享帳戶 | — | ✓（紀錄保留俾其他人） |
| 刪除成個共享帳戶 | ✓（所有人都冇咗，冇得復原） | ✗ |

管理入口：長撳共享帳戶 tile，或者「設定 → 共享帳戶 → 管理分享／成員」。

### 匯出／匯入同共享帳戶

匯出 JSON／CSV 會包含共享帳戶嘅紀錄（標明 shared 同邊個記嘅），做備份用。
但匯入嗰陣，呢啲紀錄會當**個人紀錄**入返去，**唔會自動重建分享**——
想再分享要重新行一次分享流程。

---

## 之後點更新 app？

1. 改完檔案之後，記得將 **`sw.js`** 入面嘅 `CACHE_NAME` 版本號加一
   （例如 `expense-pwa-v1` → `expense-pwa-v2`），用戶先會攞到新版。
2. 將改咗嘅檔案重新上載去 GitHub repo（覆蓋舊檔）並 commit。
3. GitHub Pages 大約一分鐘後更新；用戶下次開 app 會見到新版提示。

## 免費額度（Spark 計劃）

記帳呢種用量好細，免費額度綽綽有餘，大概係：

| 項目 | 免費額度 |
|---|---|
| Firestore 儲存 | 1 GiB |
| Firestore 讀取 | 50,000 次/日 |
| Firestore 寫入 | 20,000 次/日 |
| Authentication | Google / 電郵登入免費（每月活躍用戶額度好高） |
| GitHub Pages | 免費（public repo） |

（實際數字以 Firebase 官方定價頁為準；就算用爆都只係當日暫停，唔會自動收費，
因為 Spark 計劃冇綁信用卡。）

## 疑難排解

- **登入出現 `auth/unauthorized-domain`**
  → 未將 `<用戶名>.github.io` 加入 Authentication 嘅「授權網域」（上面第 3 步）。
- **Google 登入彈窗開唔到 / 被封鎖**
  → iOS 主畫面 app 常見。改用電郵/密碼登入，或者喺 Safari 開網站登入。
- **同步出錯、`permission-denied`**
  → Firestore 規則未貼好或者未發布。去 Firestore → 規則，確認內容同
    `firestore.rules` 一樣，撳「發布」，等一分鐘再試。
- **開咗網站但係舊版 / 白畫面**
  → 多數係 service worker cache。確認 `sw.js` 嘅 `CACHE_NAME` 有改版本號；
    或者喺瀏覽器清除網站數據再開。
- **GitHub Pages 顯示 404**
  → 確認 `index.html` 喺 repo 根目錄、Pages Source 係 **GitHub Actions**、
    Actions 分頁嘅部署成功完成，
    同埋等咗一兩分鐘俾佢部署。
- **分享／加入出現 `permission-denied`**
  → 多數係 Firestore 規則仲係舊版。將新版 `firestore.rules` 重新貼去
    Firebase Console → Firestore → 規則 → 發布。
- **邀請碼話唔正確／已過期**
  → 邀請碼 7 日有效、只可以用一次、可以被擁有者撤銷。叫對方再產生一個新碼。
- **想搬數據去第二個帳戶 / 備份**
  → app「設定 → 匯出數據」可以匯出 JSON（全部）或 CSV（紀錄）；
    「匯入數據」可以合併（自動去重）或者取代全部。

## 檔案一覽

| 檔案 | 用途 |
|---|---|
| `index.html` | app 入口 |
| `app.js` | 全部邏輯（記帳、篩選、四語、設定、匯入匯出、Firebase 同步、共享帳戶） |
| `styles.css` | 樣式（支援深色模式，跟系統） |
| `config.js` | **你要填嘅 Firebase 設定**（未填就係本地模式） |
| `manifest.webmanifest` + `icons/` | PWA 安裝資訊同圖示 |
| `sw.js` | Service worker（離線 cache；更新記得改版本號） |
| `firestore.rules` | 貼去 Firebase Console 嘅保安規則 |
