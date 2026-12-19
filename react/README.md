# 記帳 React PWA

React + Vite + TypeScript + Tailwind 版本，取代手寫 vanilla JS PWA，
介面跟 Muse 版（Space「記帳 APP」）同一套設計。

## 開發

```bash
npm ci
npm run dev
npm run build   # output: dist/
```

## 部署（GitHub Pages）

Repo 根目錄嘅 `pages-workflow.yml` 係新 workflow 內容：
將佢貼去 `.github/workflows/pages.yml` 取代舊嗰份，
GitHub Actions 就會 build `react/` 並將 `react/dist` deploy 上 Pages。
（Muse 冇權限 push workflow 檔，要 repo owner 自己貼。）

## 數據相容

- Firestore 路徑同舊版一樣：`users/{uid}/state/app`、`ledgers/{id}`、`invites/{code}`
- localStorage keys 同舊版一樣（`expensePwaStateV1` 等），
  現有用戶升級後數據同登入狀態保留
- Firebase web config 喺 `src/firebaseConfig.ts`（公開識別碼，唔係密碼；
  保安靠 `firestore.rules` + Auth + authorized domains）
- Import 識讀舊 PWA JSON/CSV 同 Muse 版匯出（amountCents 格式）
