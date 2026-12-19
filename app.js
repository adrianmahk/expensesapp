'use strict';
/* 記帳 PWA — plain JS, no build step. Local-first; Firebase optional. */

/* ---------------- Currencies ---------------- */
// rate = units per 1 USD (seed fallback; refreshed daily from open.er-api.com)
// step = slider step in major units. decimals: JPY only is integer-only.
const CURRENCIES = {
  HKD: { label: 'HK$', step: 0.10, decimals: 2, rate: 7.80 },
  JPY: { label: 'JPY ¥', step: 5, decimals: 0, rate: 155 },
  NTD: { label: 'NT$', step: 1, decimals: 2, rate: 32.3, api: 'TWD' },
  CNY: { label: 'CNY ¥', step: 0.10, decimals: 2, rate: 7.25 },
  USD: { label: 'US$', step: 0.10, decimals: 2, rate: 1 },
  GBP: { label: 'GBP £', step: 0.10, decimals: 2, rate: 0.79 },
  EUR: { label: 'EUR €', step: 0.10, decimals: 2, rate: 0.92 },
  AUD: { label: 'A$', step: 0.10, decimals: 2, rate: 1.52 },
  CAD: { label: 'C$', step: 0.10, decimals: 2, rate: 1.36 },
  SGD: { label: 'S$', step: 0.10, decimals: 2, rate: 1.34 },
  KRW: { label: 'KRW ₩', step: 100, decimals: 2, rate: 1380 },
  THB: { label: 'THB ฿', step: 0.10, decimals: 2, rate: 36.0 },
  MYR: { label: 'RM', step: 0.10, decimals: 2, rate: 4.70 },
  PHP: { label: 'PHP ₱', step: 0.10, decimals: 2, rate: 58.5 },
  IDR: { label: 'Rp', step: 100, decimals: 2, rate: 16200 },
  VND: { label: '₫', step: 1000, decimals: 2, rate: 25400 },
  INR: { label: '₹', step: 0.10, decimals: 2, rate: 83.5 },
  CHF: { label: 'CHF', step: 0.10, decimals: 2, rate: 0.88 },
  NZD: { label: 'NZ$', step: 0.10, decimals: 2, rate: 1.67 },
  SEK: { label: 'SEK kr', step: 0.10, decimals: 2, rate: 10.5 },
  NOK: { label: 'NOK kr', step: 0.10, decimals: 2, rate: 10.7 },
  DKK: { label: 'DKK kr', step: 0.10, decimals: 2, rate: 6.9 },
  PLN: { label: 'PLN zł', step: 0.10, decimals: 2, rate: 4.0 },
  TRY: { label: 'TRY ₺', step: 0.10, decimals: 2, rate: 34.5 },
  AED: { label: 'AED', step: 0.10, decimals: 2, rate: 3.67 },
  SAR: { label: 'SAR', step: 0.10, decimals: 2, rate: 3.75 },
  ZAR: { label: 'ZAR R', step: 0.10, decimals: 2, rate: 18.2 },
  BRL: { label: 'R$', step: 0.10, decimals: 2, rate: 5.4 },
  MXN: { label: 'Mex$', step: 0.10, decimals: 2, rate: 17.1 }
};
const CURRENCY_CODES = Object.keys(CURRENCIES);
const DEFAULT_ENABLED = ['HKD', 'JPY', 'NTD', 'CNY', 'USD', 'GBP'];

/* ---------------- i18n ---------------- */
const I18N = {
  yue: {
    appName: '記帳', tabEntry: '記帳', tabToday: '今日', tabHistory: '歷史',
    settings: '設定', back: '返回', descPlaceholder: '描述（例如：午餐）',
    saveTo: '記低佢去「{account}」', saveUncat: '記低佢（未分類）',
    accounts: '帳戶', addAccount: '＋ 新增帳戶', accountName: '帳戶名',
    add: '加', cancel: '取消', uncategorized: '未分類',
    sliderHint: '打字・逐位箭頭・揀下面帳戶，或拖金額去帳戶', clearAmount: '清除金額',
    rateUpdated: '匯率 {date}更新', enterAmount: '入咗金額先', amount: '金額', editAmount: '改銀碼',
    saved: '記低咗', accountExists: '已經有呢個帳戶',
    prevDay: '‹ 前一日', nextDay: '後一日 ›', backToday: '返今日',
    dayTotal: '全日總數', byAccount: '每個帳戶', noRecords: '冇紀錄',
    filters: '篩選', filterAccount: '帳戶', filterCurrency: '貨幣',
    searchDesc: '搜尋描述', clearFilter: '清除篩選',
    summaryCount: '共 {n} 筆', addDesc: '＋ 加描述', addCategory: '＋ 加分類', delete: '刪除',
    save: '儲存', chooseAccount: '揀帳戶', confirmDeleteEntry: '刪走呢筆紀錄？',
    language: '語言', currency: '貨幣', cloud: '雲端儲存',
    exportData: '匯出數據', importData: '匯入數據',
    mainCurrency: '主貨幣', enabledCurrencies: '啟用貨幣',
    searchCurrency: '搜尋貨幣', cannotRemoveMain: '主貨幣唔可以移除，要先轉第二隻做主',
    setMain: '設為主貨幣',
    cloudLocal: '本地模式（資料存喺呢部機）',
    cloudNotConfigured: '未設定 Firebase。跟 README 填好 config.js 之後，就可以登入用雲端儲存。而家本地模式照常運作。',
    pasteConfig: '或者喺度貼上 firebaseConfig JSON 試用（只存喺呢部機）：',
    saveConfig: '儲存設定並重新載入', invalidConfig: '設定格式唔啱',
    googleLogin: '用 Google 登入', email: '電郵', password: '密碼',
    login: '登入', register: '註冊', logout: '登出',
    loggedInAs: '已登入：{email}',
    syncLocal: '本地', syncing: '同步緊…', synced: '已同步',
    offline: '離線', syncError: '同步出錯',
    importCloud: '從雲端匯入', uploadLocal: '上傳本地去雲端',
    cloudImported: '已匯入雲端設定同數據', cloudUploaded: '已上傳去雲端',
    exportJson: '匯出 JSON（全部數據）', exportCsv: '匯出 CSV（紀錄）',
    importFile: '揀檔案匯入（JSON / CSV）',
    importPreview: '匯入預覽', importCounts: '{accounts} 個帳戶、{entries} 筆紀錄',
    dateRange: '日期範圍：{from} 至 {to}', noDateRange: '冇紀錄日期',
    merge: '合併（去重）', replace: '取代全部',
    importSettingsToo: '同時匯入語言同貨幣設定',
    confirmReplace: '取代會刪走而家全部數據，肯定？',
    invalidFile: '檔案格式唔啱，冇改任何數據',
    imported: '匯入完成：加咗 {entries} 筆紀錄、{accounts} 個帳戶',
    renameAccount: '改帳戶名', deleteAccount: '刪除帳戶',
    deleteAccountNote: '刪走帳戶之後，舊紀錄會保留個名。肯定？',
    obWelcome: '歡迎用記帳', obLangTitle: '揀語言', obLangLead: '揀完即刻轉俾你睇，之後可以喺設定再改。',
    obCurrencyTitle: '揀貨幣', obCurrencyLead: '揀主貨幣（★）同要啟用嘅貨幣，之後可以喺設定再改。',
    obCloudTitle: '雲端儲存', obCloudLead: '登入 Firebase 之後，數據會同步去雲端，換機都睇得返。如果雲端本身已經有存檔，會匯入雲端嘅語言同貨幣設定，唔會覆蓋佢。',
    next: '下一步', skipLocal: '略過，用本地模式', finish: '完成',
    conflictTitle: '本地同雲端都有數據',
    conflictBody: '呢部機有本地數據，雲端亦有存檔。想點處理？揀「用雲端」唔會覆蓋雲端；「上傳本地」先會覆蓋雲端存檔。',
    useCloud: '用雲端（匯入）', mergeBoth: '合併兩邊', uploadOverwrite: '上傳本地（覆蓋雲端）',
    loginFailed: '登入失敗：{msg}', popupHint: '如果 Google 登入彈窗開唔到（iOS 主畫面 app 常見），改用電郵登入。',
    updateReady: '有新版，重新開 app 就會更新',
    shareAccount: '分享呢個帳戶', sharedAccount: '共享帳戶', shareNeedsLogin: '分享帳戶要先登入 Firebase（雲端儲存）先得，本地模式唔可以分享。',
    shareConfirmTitle: '分享「{account}」？', shareConfirmBody: '呢個帳戶同入面現有紀錄會搬去雲端共享帳本。之後你可以用邀請碼邀請其他人加入，成員都可以入帳、改描述同刪紀錄。',
    shareNow: '開始分享', sharedBadge: '共享', members: '成員', owner: '擁有者', you: '你',
    generateInvite: '產生邀請碼', inviteCode: '邀請碼', copyCode: '複製邀請碼', copyLink: '複製邀請連結',
    shareInvite: '分享邀請', copied: '複製咗', inviteValidNote: '邀請碼 7 日內有效，只可以用一次。任何人有個碼都可以加入，記得私下 send 俾對方。',
    outstandingInvites: '未用邀請碼', revoke: '撤銷', inviteRevoked: '邀請碼已撤銷', expiresOn: '{date} 到期',
    joinWithCode: '用邀請碼加入', joinCodePlaceholder: '輸入邀請碼', join: '加入', joining: '加入緊…',
    joinConfirmTitle: '加入共享帳戶？', joinConfirmBody: '你將會加入「{account}」，入面嘅紀錄會出現喺你個帳戶清單，你亦可以喺入面入帳。',
    joinedShared: '已加入共享帳戶', inviteInvalid: '邀請碼唔正確、已過期、已用咗或者已撤銷',
    invitePending: '你有一個邀請碼等緊加入。登入之後就會俾你確認加入。',
    leaveAccount: '離開共享帳戶', leaveConfirm: '離開之後呢個帳戶會喺你嗰度消失，但入面紀錄會保留俾其他成員。肯定？',
    deleteSharedTitle: '刪除共享帳戶？', deleteSharedBody: '你係擁有者，刪除會令所有成員都冇咗呢個帳戶同入面全部紀錄，冇得復原。肯定？',
    removeMember: '移除', removeMemberConfirm: '移除 {name}？佢之後唔可以再睇或者入帳去呢個共享帳戶。',
    memberRemoved: '已移除成員', leftShared: '已離開共享帳戶', sharedDeleted: '共享帳戶已刪除',
    recordedBy: '{name} 記', renameOwnerOnly: '只有擁有者可以改共享帳戶名',
    createShared: '建立做共享帳戶（要登入）', manageSharing: '管理分享／成員',
    noSharedAccounts: '未有共享帳戶。長撳一個帳戶 tile 可以分享佢。',
    shareFailed: '分享失敗：{msg}', joinFailed: '加入失敗：{msg}',
    inviteMessage: '邀請你加入記帳共享帳戶「{account}」，邀請碼：{code}，連結：{link}',
    today: '今日', records: '紀錄'
  },
  zh: {
    appName: '記帳', tabEntry: '記帳', tabToday: '今日', tabHistory: '歷史',
    settings: '設定', back: '返回', descPlaceholder: '描述（例如：午餐）',
    saveTo: '記錄到「{account}」', saveUncat: '記錄（未分類）',
    accounts: '帳戶', addAccount: '＋ 新增帳戶', accountName: '帳戶名稱',
    add: '新增', cancel: '取消', uncategorized: '未分類',
    sliderHint: '打字・逐位箭頭・選擇下方帳戶，或把金額拖到帳戶', clearAmount: '清除金額',
    rateUpdated: '匯率 {date}更新', enterAmount: '請先輸入金額', amount: '金額', editAmount: '修改金額',
    saved: '已記錄', accountExists: '此帳戶已存在',
    prevDay: '‹ 前一天', nextDay: '後一天 ›', backToday: '回到今天',
    dayTotal: '全日總額', byAccount: '各帳戶', noRecords: '沒有紀錄',
    filters: '篩選', filterAccount: '帳戶', filterCurrency: '貨幣',
    searchDesc: '搜尋描述', clearFilter: '清除篩選',
    summaryCount: '共 {n} 筆', addDesc: '＋ 新增描述', addCategory: '＋ 加入分類', delete: '刪除',
    save: '儲存', chooseAccount: '選擇帳戶', confirmDeleteEntry: '刪除這筆紀錄？',
    language: '語言', currency: '貨幣', cloud: '雲端儲存',
    exportData: '匯出數據', importData: '匯入數據',
    mainCurrency: '主貨幣', enabledCurrencies: '啟用貨幣',
    searchCurrency: '搜尋貨幣', cannotRemoveMain: '主貨幣不能移除，請先改設其他貨幣為主貨幣',
    setMain: '設為主貨幣',
    cloudLocal: '本地模式（資料儲存在此裝置）',
    cloudNotConfigured: '尚未設定 Firebase。按 README 填好 config.js 後即可登入使用雲端儲存；目前本地模式照常運作。',
    pasteConfig: '或在此貼上 firebaseConfig JSON 試用（只儲存在此裝置）：',
    saveConfig: '儲存設定並重新載入', invalidConfig: '設定格式不正確',
    googleLogin: '使用 Google 登入', email: '電郵', password: '密碼',
    login: '登入', register: '註冊', logout: '登出',
    loggedInAs: '已登入：{email}',
    syncLocal: '本地', syncing: '同步中…', synced: '已同步',
    offline: '離線', syncError: '同步錯誤',
    importCloud: '從雲端匯入', uploadLocal: '上傳本地至雲端',
    cloudImported: '已匯入雲端設定與數據', cloudUploaded: '已上傳至雲端',
    exportJson: '匯出 JSON（全部數據）', exportCsv: '匯出 CSV（紀錄）',
    importFile: '選擇檔案匯入（JSON / CSV）',
    importPreview: '匯入預覽', importCounts: '{accounts} 個帳戶、{entries} 筆紀錄',
    dateRange: '日期範圍：{from} 至 {to}', noDateRange: '沒有紀錄日期',
    merge: '合併（去重）', replace: '取代全部',
    importSettingsToo: '同時匯入語言與貨幣設定',
    confirmReplace: '取代會刪除目前全部數據，確定嗎？',
    invalidFile: '檔案格式不正確，沒有更改任何數據',
    imported: '匯入完成：新增 {entries} 筆紀錄、{accounts} 個帳戶',
    renameAccount: '更改帳戶名稱', deleteAccount: '刪除帳戶',
    deleteAccountNote: '刪除帳戶後，舊紀錄會保留名稱。確定嗎？',
    obWelcome: '歡迎使用記帳', obLangTitle: '選擇語言', obLangLead: '選擇後即時切換，之後可在設定中更改。',
    obCurrencyTitle: '選擇貨幣', obCurrencyLead: '選擇主貨幣（★）與要啟用的貨幣，之後可在設定中更改。',
    obCloudTitle: '雲端儲存', obCloudLead: '登入 Firebase 後，數據會同步至雲端，換裝置也能查看。若雲端已有存檔，會匯入雲端的語言與貨幣設定，不會覆蓋它。',
    next: '下一步', skipLocal: '略過，使用本地模式', finish: '完成',
    conflictTitle: '本地與雲端都有數據',
    conflictBody: '此裝置有本地數據，雲端也有存檔。要如何處理？「使用雲端」不會覆蓋雲端；只有「上傳本地」才會覆蓋雲端存檔。',
    useCloud: '使用雲端（匯入）', mergeBoth: '合併兩邊', uploadOverwrite: '上傳本地（覆蓋雲端）',
    loginFailed: '登入失敗：{msg}', popupHint: '若 Google 登入彈窗無法開啟（iOS 主畫面 app 常見），請改用電郵登入。',
    updateReady: '有新版本，重新開啟 app 即可更新',
    shareAccount: '分享此帳戶', sharedAccount: '共享帳戶', shareNeedsLogin: '分享帳戶需先登入 Firebase（雲端儲存），本地模式不能分享。',
    shareConfirmTitle: '分享「{account}」？', shareConfirmBody: '此帳戶與現有紀錄會移至雲端共享帳本。之後可用邀請碼邀請其他人加入，成員都可記帳、修改描述與刪除紀錄。',
    shareNow: '開始分享', sharedBadge: '共享', members: '成員', owner: '擁有者', you: '你',
    generateInvite: '產生邀請碼', inviteCode: '邀請碼', copyCode: '複製邀請碼', copyLink: '複製邀請連結',
    shareInvite: '分享邀請', copied: '已複製', inviteValidNote: '邀請碼 7 天內有效，只能使用一次。任何持有此碼的人都可加入，請私下傳送。',
    outstandingInvites: '未使用的邀請碼', revoke: '撤銷', inviteRevoked: '邀請碼已撤銷', expiresOn: '{date} 到期',
    joinWithCode: '使用邀請碼加入', joinCodePlaceholder: '輸入邀請碼', join: '加入', joining: '加入中…',
    joinConfirmTitle: '加入共享帳戶？', joinConfirmBody: '你將加入「{account}」，其中的紀錄會出現在你的帳戶清單，你也可以在其中記帳。',
    joinedShared: '已加入共享帳戶', inviteInvalid: '邀請碼不正確、已過期、已使用或已撤銷',
    invitePending: '你有一個邀請碼等待加入。登入後會讓你確認加入。',
    leaveAccount: '離開共享帳戶', leaveConfirm: '離開後此帳戶會從你這邊消失，但紀錄會保留給其他成員。確定嗎？',
    deleteSharedTitle: '刪除共享帳戶？', deleteSharedBody: '你是擁有者，刪除會令所有成員失去此帳戶與全部紀錄，無法復原。確定嗎？',
    removeMember: '移除', removeMemberConfirm: '移除 {name}？對方之後不能再查看或記帳到此共享帳戶。',
    memberRemoved: '已移除成員', leftShared: '已離開共享帳戶', sharedDeleted: '共享帳戶已刪除',
    recordedBy: '{name} 記錄', renameOwnerOnly: '只有擁有者可更改共享帳戶名稱',
    createShared: '建立為共享帳戶（需登入）', manageSharing: '管理分享／成員',
    noSharedAccounts: '尚無共享帳戶。長按帳戶 tile 即可分享。',
    shareFailed: '分享失敗：{msg}', joinFailed: '加入失敗：{msg}',
    inviteMessage: '邀請你加入記帳共享帳戶「{account}」，邀請碼：{code}，連結：{link}',
    today: '今天', records: '紀錄'
  },
  en: {
    appName: 'Expenses', tabEntry: 'Add', tabToday: 'Today', tabHistory: 'History',
    settings: 'Settings', back: 'Back', descPlaceholder: 'Description (e.g. lunch)',
    saveTo: 'Save to “{account}”', saveUncat: 'Save (uncategorized)',
    accounts: 'Accounts', addAccount: '＋ New account', accountName: 'Account name',
    add: 'Add', cancel: 'Cancel', uncategorized: 'Uncategorized',
    sliderHint: 'Type, use digit arrows, pick an account below, or drag the amount onto one', clearAmount: 'Clear amount',
    rateUpdated: 'Rates updated {date}', enterAmount: 'Enter an amount first', amount: 'Amount', editAmount: 'Edit amount',
    saved: 'Saved', accountExists: 'That account already exists',
    prevDay: '‹ Prev day', nextDay: 'Next day ›', backToday: 'Back to today',
    dayTotal: 'Day total', byAccount: 'By account', noRecords: 'No records',
    filters: 'Filters', filterAccount: 'Account', filterCurrency: 'Currency',
    searchDesc: 'Search descriptions', clearFilter: 'Clear filters',
    summaryCount: '{n} records', addDesc: '＋ Add description', addCategory: '＋ Categorize', delete: 'Delete',
    save: 'Save', chooseAccount: 'Choose account', confirmDeleteEntry: 'Delete this record?',
    language: 'Language', currency: 'Currency', cloud: 'Cloud storage',
    exportData: 'Export data', importData: 'Import data',
    mainCurrency: 'Main currency', enabledCurrencies: 'Enabled currencies',
    searchCurrency: 'Search currencies', cannotRemoveMain: 'The main currency cannot be removed. Set another main currency first.',
    setMain: 'Set as main currency',
    cloudLocal: 'Local mode (data stays on this device)',
    cloudNotConfigured: 'Firebase is not configured yet. Fill in config.js following the README to enable cloud save. Local mode works fully meanwhile.',
    pasteConfig: 'Or paste a firebaseConfig JSON here to try it (stored only on this device):',
    saveConfig: 'Save config and reload', invalidConfig: 'Invalid config format',
    googleLogin: 'Sign in with Google', email: 'Email', password: 'Password',
    login: 'Sign in', register: 'Register', logout: 'Sign out',
    loggedInAs: 'Signed in: {email}',
    syncLocal: 'Local', syncing: 'Syncing…', synced: 'Synced',
    offline: 'Offline', syncError: 'Sync error',
    importCloud: 'Import from cloud', uploadLocal: 'Upload local to cloud',
    cloudImported: 'Cloud settings and data imported', cloudUploaded: 'Uploaded to cloud',
    exportJson: 'Export JSON (all data)', exportCsv: 'Export CSV (records)',
    importFile: 'Choose a file to import (JSON / CSV)',
    importPreview: 'Import preview', importCounts: '{accounts} accounts, {entries} records',
    dateRange: 'Date range: {from} to {to}', noDateRange: 'No record dates',
    merge: 'Merge (dedupe)', replace: 'Replace all',
    importSettingsToo: 'Also import language & currency settings',
    confirmReplace: 'Replace will delete all current data. Are you sure?',
    invalidFile: 'Invalid file format. Nothing was changed.',
    imported: 'Import done: added {entries} records, {accounts} accounts',
    renameAccount: 'Rename account', deleteAccount: 'Delete account',
    deleteAccountNote: 'Past records will keep the account name. Are you sure?',
    obWelcome: 'Welcome to Expenses', obLangTitle: 'Choose language', obLangLead: 'The interface switches immediately. You can change it later in Settings.',
    obCurrencyTitle: 'Choose currencies', obCurrencyLead: 'Pick the main currency (★) and which currencies are enabled. Change anytime in Settings.',
    obCloudTitle: 'Cloud storage', obCloudLead: 'Sign in with Firebase to sync data to the cloud. If a cloud save already exists, its language and currency settings are imported — never overwritten.',
    next: 'Next', skipLocal: 'Skip, use local mode', finish: 'Finish',
    conflictTitle: 'Both local and cloud have data',
    conflictBody: 'This device has local data and the cloud has a save. “Use cloud” never overwrites the cloud; only “Upload local” replaces the cloud save.',
    useCloud: 'Use cloud (import)', mergeBoth: 'Merge both', uploadOverwrite: 'Upload local (overwrite cloud)',
    loginFailed: 'Sign-in failed: {msg}', popupHint: 'If the Google popup cannot open (common in iOS home-screen apps), use email sign-in instead.',
    updateReady: 'A new version is ready — reopen the app to update',
    shareAccount: 'Share this account', sharedAccount: 'Shared account', shareNeedsLogin: 'Sharing requires Firebase sign-in (cloud storage). It is not available in local mode.',
    shareConfirmTitle: 'Share “{account}”?', shareConfirmBody: 'This account and its existing records move to a cloud shared ledger. You can then invite people with an invite code; members can add records, edit descriptions and delete records.',
    shareNow: 'Start sharing', sharedBadge: 'Shared', members: 'Members', owner: 'Owner', you: 'You',
    generateInvite: 'Generate invite code', inviteCode: 'Invite code', copyCode: 'Copy code', copyLink: 'Copy invite link',
    shareInvite: 'Share invite', copied: 'Copied', inviteValidNote: 'The code is valid for 7 days and can be used once. Anyone with the code can join, so send it privately.',
    outstandingInvites: 'Unused invite codes', revoke: 'Revoke', inviteRevoked: 'Invite code revoked', expiresOn: 'Expires {date}',
    joinWithCode: 'Join with invite code', joinCodePlaceholder: 'Enter invite code', join: 'Join', joining: 'Joining…',
    joinConfirmTitle: 'Join shared account?', joinConfirmBody: 'You will join “{account}”. Its records will appear in your account list and you can add records to it.',
    joinedShared: 'Joined shared account', inviteInvalid: 'That code is wrong, expired, already used or revoked',
    invitePending: 'You have an invite code waiting. Sign in and you will be asked to confirm joining.',
    leaveAccount: 'Leave shared account', leaveConfirm: 'The account will disappear for you, but its records stay for other members. Are you sure?',
    deleteSharedTitle: 'Delete shared account?', deleteSharedBody: 'You are the owner. Deleting removes this account and all its records for every member, permanently. Are you sure?',
    removeMember: 'Remove', removeMemberConfirm: 'Remove {name}? They will no longer see or add to this shared account.',
    memberRemoved: 'Member removed', leftShared: 'Left shared account', sharedDeleted: 'Shared account deleted',
    recordedBy: 'by {name}', renameOwnerOnly: 'Only the owner can rename a shared account',
    createShared: 'Create as shared account (sign-in required)', manageSharing: 'Manage sharing / members',
    noSharedAccounts: 'No shared accounts yet. Long-press an account tile to share it.',
    shareFailed: 'Sharing failed: {msg}', joinFailed: 'Joining failed: {msg}',
    inviteMessage: 'Join my shared expense account “{account}”. Invite code: {code}. Link: {link}',
    today: 'Today', records: 'Records'
  },
  ja: {
    appName: '家計簿', tabEntry: '記録', tabToday: '今日', tabHistory: '履歴',
    settings: '設定', back: '戻る', descPlaceholder: 'メモ（例：ランチ）',
    saveTo: '「{account}」に記録', saveUncat: '記録（未分類）',
    accounts: '口座', addAccount: '＋ 口座を追加', accountName: '口座名',
    add: '追加', cancel: 'キャンセル', uncategorized: '未分類',
    sliderHint: '入力・桁ごとの矢印・下の口座を選ぶ、または金額をドラッグ', clearAmount: '金額をクリア',
    rateUpdated: 'レート {date}更新', enterAmount: '金額を入力してください', amount: '金額', editAmount: '金額を編集',
    saved: '記録しました', accountExists: 'その口座は既にあります',
    prevDay: '‹ 前日', nextDay: '翌日 ›', backToday: '今日に戻る',
    dayTotal: '1日の合計', byAccount: '口座別', noRecords: '記録がありません',
    filters: 'フィルター', filterAccount: '口座', filterCurrency: '通貨',
    searchDesc: 'メモを検索', clearFilter: 'フィルターをクリア',
    summaryCount: '{n} 件', addDesc: '＋ メモを追加', addCategory: '＋ 分類する', delete: '削除',
    save: '保存', chooseAccount: '口座を選択', confirmDeleteEntry: 'この記録を削除しますか？',
    language: '言語', currency: '通貨', cloud: 'クラウド保存',
    exportData: 'データをエクスポート', importData: 'データをインポート',
    mainCurrency: 'メイン通貨', enabledCurrencies: '有効な通貨',
    searchCurrency: '通貨を検索', cannotRemoveMain: 'メイン通貨は削除できません。先に別の通貨をメインにしてください。',
    setMain: 'メイン通貨にする',
    cloudLocal: 'ローカルモード（データはこの端末のみ）',
    cloudNotConfigured: 'Firebase は未設定です。README に沿って config.js を入力するとクラウド保存が使えます。ローカルモードはそのまま使えます。',
    pasteConfig: 'または firebaseConfig JSON をここに貼って試す（この端末のみに保存）：',
    saveConfig: '設定を保存して再読み込み', invalidConfig: '設定の形式が正しくありません',
    googleLogin: 'Google でログイン', email: 'メールアドレス', password: 'パスワード',
    login: 'ログイン', register: '登録', logout: 'ログアウト',
    loggedInAs: 'ログイン中：{email}',
    syncLocal: 'ローカル', syncing: '同期中…', synced: '同期済み',
    offline: 'オフライン', syncError: '同期エラー',
    importCloud: 'クラウドからインポート', uploadLocal: 'ローカルをクラウドへアップロード',
    cloudImported: 'クラウドの設定とデータをインポートしました', cloudUploaded: 'クラウドへアップロードしました',
    exportJson: 'JSON をエクスポート（全データ）', exportCsv: 'CSV をエクスポート（記録）',
    importFile: 'インポートするファイルを選択（JSON / CSV）',
    importPreview: 'インポートのプレビュー', importCounts: '口座 {accounts} 件、記録 {entries} 件',
    dateRange: '日付範囲：{from} 〜 {to}', noDateRange: '記録の日付がありません',
    merge: 'マージ（重複除去）', replace: 'すべて置き換え',
    importSettingsToo: '言語と通貨の設定もインポート',
    confirmReplace: '置き換えると現在のデータはすべて削除されます。よろしいですか？',
    invalidFile: 'ファイル形式が正しくありません。何も変更されていません。',
    imported: 'インポート完了：記録 {entries} 件、口座 {accounts} 件を追加',
    renameAccount: '口座名を変更', deleteAccount: '口座を削除',
    deleteAccountNote: '過去の記録には口座名が残ります。よろしいですか？',
    obWelcome: '家計簿へようこそ', obLangTitle: '言語を選択', obLangLead: 'すぐに切り替わります。後で設定から変更できます。',
    obCurrencyTitle: '通貨を選択', obCurrencyLead: 'メイン通貨（★）と有効にする通貨を選んでください。後で設定から変更できます。',
    obCloudTitle: 'クラウド保存', obCloudLead: 'Firebase にログインするとデータがクラウドに同期されます。既にクラウドセーブがある場合は、その言語と通貨の設定をインポートし、上書きはしません。',
    next: '次へ', skipLocal: 'スキップしてローカルで使う', finish: '完了',
    conflictTitle: 'ローカルとクラウドの両方にデータがあります',
    conflictBody: 'この端末にもクラウドにもデータがあります。「クラウドを使う」はクラウドを上書きしません。上書きするのは「ローカルをアップロード」だけです。',
    useCloud: 'クラウドを使う（インポート）', mergeBoth: '両方をマージ', uploadOverwrite: 'ローカルをアップロード（クラウドを上書き）',
    loginFailed: 'ログイン失敗：{msg}', popupHint: 'Google のポップアップが開けない場合（iOS ホーム画面アプリでよくあります）はメールログインを使ってください。',
    updateReady: '新しいバージョンがあります。アプリを開き直してください',
    shareAccount: 'この口座を共有', sharedAccount: '共有口座', shareNeedsLogin: '共有には Firebase ログイン（クラウド保存）が必要です。ローカルモードでは共有できません。',
    shareConfirmTitle: '「{account}」を共有しますか？', shareConfirmBody: 'この口座と既存の記録はクラウドの共有帳簿へ移ります。招待コードで他の人を招待でき、メンバーは記録の追加・メモ編集・削除ができます。',
    shareNow: '共有を開始', sharedBadge: '共有', members: 'メンバー', owner: '所有者', you: 'あなた',
    generateInvite: '招待コードを発行', inviteCode: '招待コード', copyCode: 'コードをコピー', copyLink: '招待リンクをコピー',
    shareInvite: '招待を共有', copied: 'コピーしました', inviteValidNote: 'コードは7日間有効で、1回だけ使えます。コードを持つ人は誰でも参加できるので、個別に送ってください。',
    outstandingInvites: '未使用の招待コード', revoke: '取り消し', inviteRevoked: '招待コードを取り消しました', expiresOn: '{date} まで有効',
    joinWithCode: '招待コードで参加', joinCodePlaceholder: '招待コードを入力', join: '参加', joining: '参加中…',
    joinConfirmTitle: '共有口座に参加しますか？', joinConfirmBody: '「{account}」に参加します。記録があなたの口座一覧に表示され、記録も追加できます。',
    joinedShared: '共有口座に参加しました', inviteInvalid: 'コードが違うか、期限切れ・使用済み・取り消し済みです',
    invitePending: '招待コードが待っています。ログイン後に参加確認が表示されます。',
    leaveAccount: '共有口座を退出', leaveConfirm: 'この口座はあなたからは消えますが、記録は他のメンバーに残ります。よろしいですか？',
    deleteSharedTitle: '共有口座を削除しますか？', deleteSharedBody: 'あなたは所有者です。削除すると全メンバーからこの口座と全記録が完全に消えます。よろしいですか？',
    removeMember: '削除', removeMemberConfirm: '{name} を削除しますか？その後はこの共有口座を見たり記録したりできなくなります。',
    memberRemoved: 'メンバーを削除しました', leftShared: '共有口座を退出しました', sharedDeleted: '共有口座を削除しました',
    recordedBy: '{name} が記録', renameOwnerOnly: '共有口座名を変更できるのは所有者だけです',
    createShared: '共有口座として作成（ログイン必要）', manageSharing: '共有／メンバー管理',
    noSharedAccounts: '共有口座はまだありません。口座タイルを長押しすると共有できます。',
    shareFailed: '共有に失敗しました：{msg}', joinFailed: '参加に失敗しました：{msg}',
    inviteMessage: '家計簿の共有口座「{account}」に招待します。招待コード：{code}、リンク：{link}',
    today: '今日', records: '記録'
  }
};
const LANGUAGES = [
  { code: 'yue', name: '廣東話', locale: 'yue-Hant-HK' },
  { code: 'zh', name: '繁體中文', locale: 'zh-Hant' },
  { code: 'en', name: 'English', locale: 'en' },
  { code: 'ja', name: '日本語', locale: 'ja' }
];

/* ---------------- State ---------------- */
const LS_STATE = 'expensePwaStateV1';
const LS_META = 'expensePwaMetaV1';
const LS_CONFIG = 'expensePwaFirebaseConfig';
const LS_DEVICE = 'expensePwaDeviceId';
const LS_PENDING_INVITE = 'expensePwaPendingInvite';

function uid() {
  return (crypto.randomUUID ? crypto.randomUUID() :
    'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10));
}
const deviceId = (() => {
  let d = localStorage.getItem(LS_DEVICE);
  if (!d) { d = uid(); localStorage.setItem(LS_DEVICE, d); }
  return d;
})();

function defaultState() {
  return {
    version: 1,
    accounts: [],
    entries: [],
    settings: {
      language: 'yue',
      mainCurrency: 'HKD',
      enabledCurrencies: [...DEFAULT_ENABLED],
      onboarded: false,
      cloudProvider: 'local'
    },
    fx: { date: null, rates: null }
  };
}
function sanitizeState(raw) {
  const s = defaultState();
  if (!raw || typeof raw !== 'object') return s;
  if (Array.isArray(raw.accounts)) {
    s.accounts = raw.accounts.filter(a => a && a.id && typeof a.name === 'string')
      .map(a => ({ id: String(a.id), name: a.name, createdAt: a.createdAt || null }));
  }
  if (Array.isArray(raw.entries)) {
    s.entries = raw.entries.filter(e => e && e.id && CURRENCIES[e.currency] &&
      typeof e.amount === 'number' && isFinite(e.amount) && e.amount >= 0 &&
      /^\d{4}-\d{2}-\d{2}$/.test(e.date || ''))
      .map(e => ({
        id: String(e.id), amount: e.amount, currency: e.currency,
        accountId: e.accountId ? String(e.accountId) : null,
        accountName: typeof e.accountName === 'string' ? e.accountName : null,
        description: typeof e.description === 'string' ? e.description : '',
        date: e.date, createdAt: e.createdAt || null, updatedAt: e.updatedAt || null,
        createdByUid: e.createdByUid ? String(e.createdByUid) : null,
        createdByName: typeof e.createdByName === 'string' ? e.createdByName : null
      }));
  }
  if (raw.settings && typeof raw.settings === 'object') {
    const st = raw.settings;
    if (I18N[st.language]) s.settings.language = st.language;
    if (CURRENCIES[st.mainCurrency]) s.settings.mainCurrency = st.mainCurrency;
    if (Array.isArray(st.enabledCurrencies)) {
      const list = st.enabledCurrencies.filter(c => CURRENCIES[c]);
      if (list.length) s.settings.enabledCurrencies = [...new Set(list)];
    }
    if (!s.settings.enabledCurrencies.includes(s.settings.mainCurrency)) {
      s.settings.enabledCurrencies.unshift(s.settings.mainCurrency);
    }
    s.settings.onboarded = !!st.onboarded;
    if (st.cloudProvider === 'firebase' || st.cloudProvider === 'local') {
      s.settings.cloudProvider = st.cloudProvider;
    }
  }
  if (raw.fx && typeof raw.fx === 'object') s.fx = raw.fx;
  return s;
}
let state = (() => {
  try { return sanitizeState(JSON.parse(localStorage.getItem(LS_STATE))); }
  catch { return defaultState(); }
})();
let meta = (() => {
  try { return JSON.parse(localStorage.getItem(LS_META)) || {}; } catch { return {}; }
})();
function saveMeta() { localStorage.setItem(LS_META, JSON.stringify(meta)); }
function persistLocal() { localStorage.setItem(LS_STATE, JSON.stringify(state)); }
function stateHash(s) {
  const str = JSON.stringify({ a: s.accounts, e: s.entries, s: s.settings });
  let h = 0;
  for (let i = 0; i < str.length; i++) h = ((h << 5) - h + str.charCodeAt(i)) | 0;
  return String(h);
}
function saveState() {
  persistLocal();
  scheduleCloudSave();
}

/* Transient UI state */
const ui = {
  tab: 'entry',
  page: 'main', // main | settings
  selectedCurrency: state.settings.mainCurrency,
  selectedAccountId: null,
  amountMinor: 0,
  description: '',
  addAccountOpen: false,
  selectedDate: todayHK(),
  filters: { accounts: new Set(), currencies: new Set(), query: '' },
  editingEntryId: null,
  editingAmountId: null,
  modal: null,
  onboardingStep: 0,
  currencySearch: '',
  authEmail: '',
  authPassword: '',
  configText: '',
  importPreview: null,
  importSettingsToo: false,
  syncStatus: 'local', // local | syncing | synced | offline | error
  cloudUser: null,
  conflict: null, // {cloudState, updatedAtMs}
  loginIntent: false,
  suppressClickUntil: 0,
  joinCode: '',
  invites: [],          // outstanding invites for the ledger in the share modal
  latestInvite: null,   // {code, ledgerId} most recently generated
  createSharedChecked: false,
  pendingInvite: localStorage.getItem(LS_PENDING_INVITE) || null
};

/* ---------------- Helpers ---------------- */
function t(key, vars) {
  const lang = I18N[state.settings.language] || I18N.yue;
  let str = lang[key] || I18N.yue[key] || key;
  if (vars) for (const k in vars) str = str.replace('{' + k + '}', vars[k]);
  return str;
}
function locale() {
  const l = LANGUAGES.find(x => x.code === state.settings.language);
  return l ? l.locale : 'zh-Hant';
}
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function todayHK() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Hong_Kong', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date());
  const get = type => parts.find(p => p.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}
function addDays(dateStr, n) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}
function formatDate(dateStr, withWeekday) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const opts = { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' };
  if (withWeekday) opts.weekday = 'short';
  try { return new Intl.DateTimeFormat(locale(), opts).format(dt); }
  catch { return dateStr; }
}
function currencyName(code) {
  try {
    const dn = new Intl.DisplayNames([locale()], { type: 'currency' });
    return dn.of(code === 'NTD' ? 'TWD' : code) || code;
  } catch { return code; }
}
function formatMoney(amount, code) {
  const metaC = CURRENCIES[code];
  const num = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: metaC.decimals,
    maximumFractionDigits: metaC.decimals
  }).format(amount);
  const label = metaC.label;
  return /[A-Za-z]$/.test(label) ? `${label} ${num}` : `${label}${num}`;
}
function totalsByCurrency(entries) {
  const map = new Map();
  for (const e of entries) map.set(e.currency, (map.get(e.currency) || 0) + e.amount);
  return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}
/* ---------------- Shared accounts (ledgers) ----------------
   Personal data: users/{uid}/state/app. A shared account is a ledger doc
   ledgers/{ledgerId} with memberUids + entries. In the UI a shared account
   key is 'shared:{ledgerId}' so it can sit beside personal account ids. */
let sharedLedgers = [];
function sharedKey(ledgerId) { return 'shared:' + ledgerId; }
function isSharedKey(key) { return typeof key === 'string' && key.startsWith('shared:'); }
function ledgerIdFromKey(key) { return isSharedKey(key) ? key.slice(7) : null; }
function findLedger(ledgerId) { return sharedLedgers.find(l => l.id === ledgerId) || null; }
function myDisplayName() {
  if (ui.cloudUser) return ui.cloudUser.displayName || ui.cloudUser.email || t('you');
  return t('you');
}
function allAccounts() {
  const personal = state.accounts.map(a => ({ id: a.id, name: a.name, shared: false }));
  const shared = sharedLedgers.map(l => ({
    id: sharedKey(l.id), name: l.name, shared: true, ledgerId: l.id,
    ownerUid: l.ownerUid, memberCount: (l.memberUids || []).length
  }));
  return [...personal, ...shared];
}
function findAccount(key) { return allAccounts().find(a => a.id === key) || null; }
function sanitizeLedger(raw, id) {
  if (!raw || typeof raw !== 'object') return null;
  const entries = Array.isArray(raw.entries) ? raw.entries
    .filter(e => e && e.id && CURRENCIES[e.currency] &&
      typeof e.amount === 'number' && isFinite(e.amount) && e.amount >= 0 &&
      /^\d{4}-\d{2}-\d{2}$/.test(e.date || ''))
    .map(e => ({
      id: String(e.id), amount: e.amount, currency: e.currency,
      accountId: id, accountName: typeof raw.name === 'string' ? raw.name : null,
      description: typeof e.description === 'string' ? e.description : '',
      date: e.date, createdAt: e.createdAt || null, updatedAt: e.updatedAt || null,
      createdByUid: e.createdByUid ? String(e.createdByUid) : null,
      createdByName: typeof e.createdByName === 'string' ? e.createdByName : null
    })) : [];
  return {
    id,
    name: typeof raw.name === 'string' && raw.name ? raw.name : 'Shared',
    ownerUid: raw.ownerUid || null,
    memberUids: Array.isArray(raw.memberUids) ? raw.memberUids.map(String) : [],
    members: (raw.members && typeof raw.members === 'object') ? raw.members : {},
    entries,
    createdAt: raw.createdAt || null,
    updatedAtMs: raw.updatedAtMs || null
  };
}
function allEntries() {
  const shared = [];
  for (const ledger of sharedLedgers) {
    for (const e of ledger.entries) {
      shared.push({ ...e, accountId: sharedKey(ledger.id), accountName: ledger.name,
        sharedLedgerId: ledger.id });
    }
  }
  return [...state.entries, ...shared];
}
/* Locate an entry in whichever store holds it. */
function locateEntry(entryId) {
  const personal = state.entries.find(e => e.id === entryId);
  if (personal) return { entry: personal, ledger: null };
  for (const ledger of sharedLedgers) {
    const entry = ledger.entries.find(e => e.id === entryId);
    if (entry) return { entry, ledger };
  }
  return null;
}
function accountDisplayName(entry) {
  if (entry.sharedLedgerId) {
    const ledger = findLedger(entry.sharedLedgerId);
    return ledger ? ledger.name : (entry.accountName || t('sharedAccount'));
  }
  if (!entry.accountId) return t('uncategorized');
  if (isSharedKey(entry.accountId)) {
    const ledger = findLedger(ledgerIdFromKey(entry.accountId));
    return ledger ? ledger.name : (entry.accountName || t('sharedAccount'));
  }
  const acc = state.accounts.find(a => a.id === entry.accountId);
  return acc ? acc.name : (entry.accountName || t('uncategorized'));
}
let toastTimer = null;
function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}

/* ---------------- FX rates ---------------- */
function ratePerUSD(code) {
  const saved = state.fx && state.fx.rates && state.fx.rates[code];
  return (typeof saved === 'number' && saved > 0) ? saved : CURRENCIES[code].rate;
}
function convertAmount(amount, from, to) {
  if (from === to) return amount;
  return amount / ratePerUSD(from) * ratePerUSD(to);
}
async function refreshRatesIfNeeded() {
  const today = todayHK();
  if (state.fx && state.fx.date === today && state.fx.rates) return;
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/USD');
    if (!res.ok) return;
    const data = await res.json();
    if (!data || !data.rates) return;
    const rates = {};
    for (const code of CURRENCY_CODES) {
      const apiCode = CURRENCIES[code].api || code;
      if (typeof data.rates[apiCode] === 'number') rates[code] = data.rates[apiCode];
    }
    state.fx = { date: today, rates };
    persistLocal();
    if (ui.page === 'main' && ui.tab === 'entry') render();
  } catch { /* offline: keep cache/seed */ }
}
function rateLineText() {
  const sel = ui.selectedCurrency, main = state.settings.mainCurrency;
  const datePart = state.fx && state.fx.date ? t('rateUpdated', { date: state.fx.date.slice(5).replace('-', '/').replace(/^0/, '').replace('/0', '/') }) : '';
  if (sel === main) return datePart;
  const perMain = convertAmount(1, main, sel);
  let ratePart;
  if (perMain >= 1) {
    ratePart = `1 ${CURRENCIES[main].label} ≈ ${formatMoney(perMain, sel)}`;
  } else {
    ratePart = `1 ${CURRENCIES[sel].label} ≈ ${formatMoney(convertAmount(1, sel, main), main)}`;
  }
  return datePart ? `${ratePart} · ${datePart}` : ratePart;
}

/* ---------------- Amount handling ---------------- */
function minorFactor(code) { return CURRENCIES[code].decimals === 0 ? 1 : 100; }
function amountMajor() { return ui.amountMinor / minorFactor(ui.selectedCurrency); }
function setAmountMajor(major, code) {
  const c = code || ui.selectedCurrency;
  const rounded = CURRENCIES[c].decimals === 0 ? Math.round(major) : Math.round(major * 100) / 100;
  ui.amountMinor = Math.max(0, Math.round(rounded * minorFactor(c)));
}
function digitModel() {
  const code = ui.selectedCurrency;
  const decimals = CURRENCIES[code].decimals;
  const minInt = decimals === 0 ? 4 : 3;
  const minorStr = String(ui.amountMinor);
  const intPartRaw = decimals === 0 ? minorStr : minorStr.slice(0, -2) || '0';
  const decPart = decimals === 0 ? '' : minorStr.padStart(3, '0').slice(-2);
  const intPart = intPartRaw.padStart(minInt, '0');
  const totalDigits = intPart.length + decPart.length;
  const digits = [];
  const all = intPart + decPart;
  let seenNonZero = false;
  for (let i = 0; i < all.length; i++) {
    const d = Number(all[i]);
    const isInt = i < intPart.length;
    if (d !== 0) seenNonZero = true;
    digits.push({
      digit: d,
      place: Math.pow(10, totalDigits - 1 - i),
      leading: !seenNonZero,
      isDecimalStart: i === intPart.length
    });
  }
  return { digits, intLength: intPart.length, decimals };
}
function renderDigits() {
  const { digits, decimals } = digitModel();
  // Match the Muse version: digit size steps down as the number grows,
  // and long currency prefixes (e.g. JPY ¥) shrink everything a little.
  const longPrefix = CURRENCIES[ui.selectedCurrency].label.length > 3;
  const n = digits.length;
  let size = n <= 4 ? 48 : n === 5 ? 46 : n === 6 ? 42 : n === 7 ? 38 : n === 8 ? 32 : 28;
  if (longPrefix) size -= 4;
  const colW = Math.max(21, Math.round(size * 0.75));
  let html = '';
  digits.forEach((d, i) => {
    if (decimals > 0 && d.isDecimalStart) {
      html += `<div class="decimal-point" style="font-size:${size}px">.</div>`;
    }
    html += `<div class="digit-col">
      <button type="button" class="digit-arrow" data-action="digit-up" data-place="${d.place}" aria-label="▲">⌃</button>
      <div class="digit${d.leading ? ' leading' : ''}" style="font-size:${size}px;width:${colW}px">${d.digit}</div>
      <button type="button" class="digit-arrow" data-action="digit-down" data-place="${d.place}" aria-label="▼">⌄</button>
    </div>`;
  });
  return html;
}
function updateAmountUI() {
  const display = document.getElementById('amountDigits');
  if (display) display.innerHTML = renderDigits();
  const clear = document.getElementById('clearAmountBtn');
  if (clear) clear.classList.toggle('show', ui.amountMinor > 0);
  const input = document.getElementById('amountInput');
  if (input && document.activeElement !== input) {
    input.value = ui.amountMinor === 0 ? '' : String(amountMajor());
  }
}

/* ---------------- Rendering ---------------- */
const appEl = document.getElementById('app');

function syncLabel() {
  if (!ui.cloudUser) return t('syncLocal');
  return { syncing: t('syncing'), synced: t('synced'), offline: t('offline'),
    error: t('syncError'), local: t('syncLocal') }[ui.syncStatus] || t('syncLocal');
}
function topbarHTML(title) {
  return `<div class="topbar">
    <button type="button" class="icon-btn" data-action="open-settings" aria-label="${esc(t('settings'))}">⚙</button>
  </div>`;
}
function tabbarHTML() {
  const tabs = [
    ['entry', t('tabEntry')], ['today', t('tabToday')], ['history', t('tabHistory')]
  ];
  return `<nav class="tabbar"><div class="tabbar-inner">${tabs.map(([key, label]) =>
    `<button type="button" class="tab-btn${ui.tab === key ? ' selected' : ''}" data-action="tab" data-tab="${key}">${esc(label)}</button>`).join('')}
  </div></nav>`;
}

function entryHTML() {
  const enabled = state.settings.enabledCurrencies;
  const pills = enabled.map(code =>
    `<button type="button" class="pill${ui.selectedCurrency === code ? ' selected' : ''}"
      data-action="select-currency" data-code="${code}">${code === state.settings.mainCurrency ? '★ ' : ''}${esc(code)}</button>`
  ).join('');
  const today = todayHK();
  const entriesAll = allEntries();
  const tiles = allAccounts().map(acc => {
    const todays = entriesAll.filter(e => e.accountId === acc.id && e.date === today);
    const totals = totalsByCurrency(todays);
    const todayText = totals.length
      ? totals.map(([c, amt]) => formatMoney(amt, c)).join(' · ')
      : formatMoney(0, state.settings.mainCurrency);
    return `<button type="button" class="account-tile${ui.selectedAccountId === acc.id ? ' selected' : ''}"
      data-action="select-account" data-id="${acc.id}" data-account-tile="${acc.id}">
      <span class="name">${acc.shared ? '👥 ' : ''}${esc(acc.name)}</span><span class="today">${esc(todayText)}</span></button>`;
  }).join('');
  const selectedAcc = findAccount(ui.selectedAccountId);
  const saveLabel = selectedAcc ? t('saveTo', { account: selectedAcc.name }) : t('saveUncat');
  return `${topbarHTML(t('appName'))}
  <div class="pills">${pills}</div>
  <div class="rate-line">${esc(rateLineText())}</div>
  <div class="amount-wrap">
    <div class="amount-display" id="amountDisplay" data-drag-source="amount">
      <div class="amount-currency"${CURRENCIES[ui.selectedCurrency].label.length > 3 ? ' style="font-size:22px"' : ''}>${esc(CURRENCIES[ui.selectedCurrency].label)}</div>
      <div class="row" id="amountDigits" style="align-items:flex-start">${renderDigits()}</div>
      <input id="amountInput" class="hidden-amount-input" type="text"
        inputmode="${CURRENCIES[ui.selectedCurrency].decimals === 0 ? 'numeric' : 'decimal'}"
        autocomplete="off" aria-label="${esc(t('amount'))}"
        value="${ui.amountMinor === 0 ? '' : amountMajor()}">
    </div>
    <div class="clear-slot">
      <button type="button" id="clearAmountBtn" class="clear-btn${ui.amountMinor > 0 ? ' show' : ''}"
        data-action="clear-amount" aria-label="${esc(t('clearAmount'))}">×</button>
    </div>
    <div class="slider-pill" id="sliderPill" role="slider" aria-label="${esc(t('sliderHint'))}">
      <span>⌃</span><span>⌄</span>
    </div>
  </div>
  <div class="delta-line" id="deltaLine"></div>
  <div class="slider-hint">${esc(t('sliderHint'))}</div>
  <input id="descInput" class="desc-input" type="text" placeholder="${esc(t('descPlaceholder'))}"
    value="${esc(ui.description)}" autocomplete="off">
  <button type="button" class="save-btn" id="saveBtn" data-action="save-entry" data-drag-source="save">${esc(saveLabel)}</button>
  <div class="section-label">${esc(t('accounts'))}</div>
  <div class="account-grid">
    ${tiles}
    <button type="button" class="account-tile add" data-action="toggle-add-account">${esc(t('addAccount'))}</button>
  </div>
  ${ui.addAccountOpen ? `<form class="add-account-form" id="addAccountForm">
    <input id="newAccountName" type="text" placeholder="${esc(t('accountName'))}" autocomplete="off">
    <button type="submit" class="btn primary">${esc(t('add'))}</button>
    <button type="button" class="btn" data-action="toggle-add-account">${esc(t('cancel'))}</button>
    <label class="row small" style="flex-basis:100%">
      <input type="checkbox" id="createSharedCheck" ${ui.createSharedChecked ? 'checked' : ''}>
      ${esc(t('createShared'))}</label>
  </form>` : ''}
  ${tabbarHTML()}`;
}

/* Shared filter/list view for 今日 and 歷史 */
function filterAccountOptions() {
  const opts = allAccounts().map(a => ({ key: a.id, label: (a.shared ? '👥 ' : '') + a.name }));
  const known = new Set(allAccounts().map(a => a.id));
  const orphans = new Map();
  for (const e of allEntries()) {
    if (e.accountId && !known.has(e.accountId) && e.accountName) orphans.set(e.accountId, e.accountName);
  }
  for (const [id, name] of orphans) opts.push({ key: id, label: name });
  opts.push({ key: '__none__', label: t('uncategorized') });
  return opts;
}
function filterCurrencyOptions() {
  const present = new Set(allEntries().map(e => e.currency));
  return CURRENCY_CODES.filter(c => present.has(c) || state.settings.enabledCurrencies.includes(c));
}
function applyFilters(entries) {
  const f = ui.filters;
  return entries.filter(e => {
    if (f.accounts.size) {
      const key = e.accountId || '__none__';
      if (!f.accounts.has(key)) return false;
    }
    if (f.currencies.size && !f.currencies.has(e.currency)) return false;
    if (f.query && !e.description.toLowerCase().includes(f.query.toLowerCase())) return false;
    return true;
  });
}
function entryTimeText(e) {
  if (!e.createdAt) return e.date;
  const d = new Date(e.createdAt);
  if (isNaN(d)) return e.date;
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Hong_Kong', hour: '2-digit', minute: '2-digit', hour12: false
  }).format(d);
  return `${e.date} ${time}`;
}
function entryRowHTML(e) {
  const editing = ui.editingEntryId === e.id;
  const desc = editing
    ? `<form class="desc-edit" data-desc-form="${e.id}">
        <input type="text" value="${esc(e.description)}" placeholder="${esc(t('descPlaceholder'))}" autocomplete="off">
        <button type="submit" class="btn primary">${esc(t('save'))}</button>
        <button type="button" class="btn" data-action="cancel-desc">${esc(t('cancel'))}</button>
      </form>`
    : (e.description
      ? `<div class="entry-desc" data-action="edit-desc" data-id="${e.id}">${esc(e.description)}</div>`
      : `<div class="entry-desc empty" data-action="edit-desc" data-id="${e.id}">${esc(t('addDesc'))}</div>`);
  return `<div class="entry-row">
    <div class="entry-main">${desc}
      <div class="entry-meta">
        <button type="button" class="account-label" data-action="reassign" data-id="${e.id}" title="${esc(t('chooseAccount'))}">${esc(e.accountId ? accountDisplayName(e) + ' ▾' : t('addCategory'))}</button>
        <span class="muted small">${esc(entryTimeText(e))}${e.sharedLedgerId && e.createdByName
          ? ' · 👥 ' + esc(t('recordedBy', { name: e.createdByName })) : ''}</span>
      </div>
    </div>
    ${editing ? '' : ui.editingAmountId === e.id
      ? `<form class="amount-edit" data-amount-form="${e.id}">
          <span class="muted small">${esc(CURRENCIES[e.currency].label)}</span>
          <input type="text" inputmode="${CURRENCIES[e.currency].decimals ? 'decimal' : 'numeric'}"
            value="${e.amount}" autocomplete="off" aria-label="${esc(t('amount'))}">
          <button type="submit" class="btn primary">${esc(t('save'))}</button>
          <button type="button" class="btn" data-action="cancel-amount">${esc(t('cancel'))}</button>
        </form>`
      : `<button type="button" class="entry-amount" data-action="edit-amount" data-id="${e.id}"
          title="${esc(t('editAmount'))}">${esc(formatMoney(e.amount, e.currency))}</button>`}
    ${editing ? '' : `<button type="button" class="entry-delete" data-action="delete-entry" data-id="${e.id}" aria-label="${esc(t('delete'))}">🗑</button>`}
  </div>`;
}
function listAreaHTML(scopeEntries, grouped) {
  const filtered = applyFilters(scopeEntries);
  const totals = totalsByCurrency(filtered);
  let html = `<div class="row between" style="margin-top:10px">
      <span class="muted small">${esc(t('summaryCount', { n: filtered.length }))}</span>
    </div>
    <div class="totals">${totals.map(([c, amt]) =>
      `<span class="total-chip">${esc(formatMoney(amt, c))}</span>`).join('')}</div>`;
  if (!filtered.length) return html + `<div class="empty-state">${esc(t('noRecords'))}</div>`;
  if (!grouped) {
    return html + [...filtered].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .map(entryRowHTML).join('');
  }
  const byDay = new Map();
  for (const e of filtered) {
    if (!byDay.has(e.date)) byDay.set(e.date, []);
    byDay.get(e.date).push(e);
  }
  const days = [...byDay.keys()].sort().reverse();
  for (const day of days) {
    const dayEntries = byDay.get(day);
    const sub = totalsByCurrency(dayEntries).map(([c, amt]) => formatMoney(amt, c)).join(' · ');
    html += `<div class="day-group-title"><span>${esc(formatDate(day, true))}</span>
      <span class="subtotals">${esc(sub)}</span></div>`;
    html += [...dayEntries].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .map(entryRowHTML).join('');
  }
  return html;
}
function filtersHTML() {
  const f = ui.filters;
  const accChips = filterAccountOptions().map(o =>
    `<button type="button" class="chip${f.accounts.has(o.key) ? ' selected' : ''}"
      data-action="filter-account" data-key="${esc(o.key)}">${esc(o.label)}</button>`).join('');
  const curChips = filterCurrencyOptions().map(c =>
    `<button type="button" class="chip${f.currencies.has(c) ? ' selected' : ''}"
      data-action="filter-currency" data-key="${c}">${esc(CURRENCIES[c].label)}</button>`).join('');
  const hasFilter = f.accounts.size || f.currencies.size || f.query;
  return `<div class="card">
    <div class="row between"><h2 style="margin:0">${esc(t('filters'))}</h2>
      ${hasFilter ? `<button type="button" class="link-btn" data-action="clear-filters">${esc(t('clearFilter'))}</button>` : ''}
    </div>
    <div class="filter-group"><div class="filter-label">${esc(t('filterAccount'))}</div>
      <div class="chips">${accChips}</div></div>
    <div class="filter-group"><div class="filter-label">${esc(t('filterCurrency'))}</div>
      <div class="chips">${curChips}</div></div>
    <input id="filterSearch" class="search-input" type="search"
      placeholder="${esc(t('searchDesc'))}" value="${esc(f.query)}" autocomplete="off">
  </div>`;
}
function todayHTML() {
  const day = ui.selectedDate;
  const dayEntries = allEntries().filter(e => e.date === day);
  const totals = totalsByCurrency(dayEntries);
  const byAcc = new Map();
  for (const e of dayEntries) {
    const key = e.accountId || '__none__';
    if (!byAcc.has(key)) byAcc.set(key, { name: accountDisplayName(e), entries: [] });
    byAcc.get(key).entries.push(e);
  }
  const breakdown = [...byAcc.values()].map(g =>
    `<div class="breakdown-row"><span>${esc(g.name)}</span>
      <span>${esc(totalsByCurrency(g.entries).map(([c, amt]) => formatMoney(amt, c)).join(' · '))}</span></div>`
  ).join('');
  return `${topbarHTML(t('tabToday'))}
  <div class="day-nav">
    <button type="button" class="nav-btn" data-action="day-prev" aria-label="${esc(t('prevDay'))}">‹</button>
    <div class="day-title">${esc(day === todayHK() ? t('today') + ' · ' : '')}${esc(formatDate(day, true))}</div>
    <button type="button" class="nav-btn" data-action="day-next" aria-label="${esc(t('nextDay'))}">›</button>
  </div>
  <div class="row between">
    <input type="date" class="date-pick" id="datePick" value="${day}">
    ${day !== todayHK() ? `<button type="button" class="link-btn" data-action="day-today">${esc(t('backToday'))}</button>` : '<span></span>'}
  </div>
  <div class="card"><h2>${esc(t('dayTotal'))}</h2>
    <div class="totals">${totals.length ? totals.map(([c, amt]) =>
      `<span class="total-chip">${esc(formatMoney(amt, c))}</span>`).join('')
      : `<span class="muted">${esc(t('noRecords'))}</span>`}</div>
    ${breakdown ? `<h3>${esc(t('byAccount'))}</h3>${breakdown}` : ''}
  </div>
  ${filtersHTML()}
  <div id="listArea">${listAreaHTML(dayEntries, false)}</div>
  ${tabbarHTML()}`;
}
function historyHTML() {
  return `${topbarHTML(t('tabHistory'))}
  <h1 class="page-title">${esc(t('tabHistory'))}</h1>
  ${filtersHTML()}
  <div id="listArea">${listAreaHTML(allEntries(), true)}</div>
  ${tabbarHTML()}`;
}
function refreshListArea() {
  const el = document.getElementById('listArea');
  if (!el) return;
  el.innerHTML = ui.tab === 'today'
    ? listAreaHTML(allEntries().filter(e => e.date === ui.selectedDate), false)
    : listAreaHTML(allEntries(), true);
  bindDynamic();
}

function currencyRowsHTML() {
  const q = ui.currencySearch.trim().toLowerCase();
  return CURRENCY_CODES
    .filter(code => !q || code.toLowerCase().includes(q) ||
      CURRENCIES[code].label.toLowerCase().includes(q) ||
      currencyName(code).toLowerCase().includes(q))
    .map(code => {
      const enabled = state.settings.enabledCurrencies.includes(code);
      const isMain = state.settings.mainCurrency === code;
      return `<div class="option-row">
        <button type="button" class="row" style="border:0;background:transparent;text-align:left;flex:1;padding:0"
          data-action="toggle-currency" data-code="${code}">
          <span class="check">${enabled ? '✓' : ''}</span>
          <span><strong>${esc(CURRENCIES[code].label)}</strong>
            <span class="muted small"> ${esc(code)} · ${esc(currencyName(code))}</span></span>
        </button>
        <button type="button" class="star-btn${isMain ? ' main' : ''}" data-action="set-main"
          data-code="${code}" aria-label="${esc(t('setMain'))}">${isMain ? '★' : '☆'}</button>
      </div>`;
    }).join('');
}
function cloudSectionHTML() {
  const configured = !!getFirebaseConfig();
  let html = `<div class="card"><h2>${esc(t('cloud'))}</h2>`;
  if (!configured) {
    html += `<p class="muted small" style="line-height:1.55">${esc(t('cloudNotConfigured'))}</p>
      <p class="small">${esc(t('pasteConfig'))}</p>
      <textarea id="configText" class="text-area" placeholder='{"apiKey":"...","authDomain":"...","projectId":"...","appId":"..."}'>${esc(ui.configText)}</textarea>
      <button type="button" class="btn block" data-action="save-config">${esc(t('saveConfig'))}</button>`;
  } else if (ui.cloudUser) {
    const dot = ui.syncStatus === 'synced' ? 'ok' : ui.syncStatus === 'error' ? 'err' :
      ui.syncStatus === 'syncing' ? 'busy' : '';
    html += `<p><span class="status-dot ${dot}"></span>${esc(t('loggedInAs', { email: ui.cloudUser.email || ui.cloudUser.uid }))}</p>
      <p class="muted small">${esc(syncLabel())}</p>
      <button type="button" class="btn block" data-action="import-cloud">${esc(t('importCloud'))}</button>
      <button type="button" class="btn block" data-action="upload-local">${esc(t('uploadLocal'))}</button>
      <button type="button" class="btn block" data-action="logout">${esc(t('logout'))}</button>`;
  } else {
    html += `<p class="muted small">${esc(t('cloudLocal'))}</p>
      <button type="button" class="btn primary block" data-action="google-login">${esc(t('googleLogin'))}</button>
      <p class="muted small">${esc(t('popupHint'))}</p>
      <input id="authEmail" class="text-input" type="email" placeholder="${esc(t('email'))}"
        value="${esc(ui.authEmail)}" autocomplete="email">
      <input id="authPassword" class="text-input" type="password" placeholder="${esc(t('password'))}"
        value="${esc(ui.authPassword)}" autocomplete="current-password">
      <div class="row">
        <button type="button" class="btn primary" style="flex:1" data-action="email-login">${esc(t('login'))}</button>
        <button type="button" class="btn" style="flex:1" data-action="email-register">${esc(t('register'))}</button>
      </div>`;
  }
  return html + '</div>';
}
function sharedSectionHTML() {
  let html = `<div class="card"><h2>👥 ${esc(t('sharedAccount'))}</h2>`;
  if (!ui.cloudUser) {
    html += `<p class="muted small" style="line-height:1.55">${esc(t('shareNeedsLogin'))}</p>`;
  } else {
    if (sharedLedgers.length) {
      html += sharedLedgers.map(l => `<div class="option-row">
          <span>👥 ${esc(l.name)} <span class="muted small">· ${esc(t('members'))} ${(l.memberUids || []).length}</span></span>
          <button type="button" class="link-btn" data-action="manage-sharing" data-id="${l.id}">${esc(t('manageSharing'))}</button>
        </div>`).join('');
    } else {
      html += `<p class="muted small">${esc(t('noSharedAccounts'))}</p>`;
    }
  }
  html += `<h3>${esc(t('joinWithCode'))}</h3>
    <div class="row">
      <input id="joinCodeInput" class="text-input" type="text" style="flex:1;margin:0;text-transform:uppercase"
        placeholder="${esc(t('joinCodePlaceholder'))}" value="${esc(ui.joinCode)}" autocomplete="off">
      <button type="button" class="btn primary" data-action="join-code">${esc(t('join'))}</button>
    </div></div>`;
  return html;
}
function settingsHTML() {
  const langRows = LANGUAGES.map(l =>
    `<button type="button" class="option-row" data-action="set-language" data-code="${l.code}">
      <span>${esc(l.name)}</span>
      <span class="check">${state.settings.language === l.code ? '✓' : ''}</span>
    </button>`).join('');
  return `<div class="topbar">
      <div class="row">
        <button type="button" class="icon-btn" data-action="close-settings" aria-label="${esc(t('back'))}">‹</button>
        <h1>${esc(t('settings'))}</h1>
      </div><span class="sync">${esc(syncLabel())}</span>
    </div>
  <div class="card"><h2>${esc(t('language'))}</h2>${langRows}</div>
  <div class="card"><h2>${esc(t('currency'))}</h2>
    <p class="muted small">${esc(t('mainCurrency'))}：★ ${esc(CURRENCIES[state.settings.mainCurrency].label)} · ${esc(t('enabledCurrencies'))}</p>
    <input id="currencySearch" class="search-input" type="search"
      placeholder="${esc(t('searchCurrency'))}" value="${esc(ui.currencySearch)}" autocomplete="off">
    <div id="currencyRows">${currencyRowsHTML()}</div>
  </div>
  ${cloudSectionHTML()}
  ${sharedSectionHTML()}
  <div class="card"><h2>${esc(t('exportData'))}</h2>
    <button type="button" class="btn block" data-action="export-json">${esc(t('exportJson'))}</button>
    <button type="button" class="btn block" data-action="export-csv">${esc(t('exportCsv'))}</button>
  </div>
  <div class="card"><h2>${esc(t('importData'))}</h2>
    <label class="btn block" style="text-align:center;display:block">${esc(t('importFile'))}
      <input id="importFile" type="file" accept=".json,.csv,application/json,text/csv" class="hidden">
    </label>
  </div>`;
}

function onboardingHTML() {
  const step = ui.onboardingStep;
  const progress = [0, 1, 2].map(i =>
    `<span class="${i <= step ? 'done' : ''}"></span>`).join('');
  let body = '';
  if (step === 0) {
    body = `<h1>${esc(t('obWelcome'))}</h1>
      <p class="lead"><strong>${esc(t('obLangTitle'))}</strong><br>${esc(t('obLangLead'))}</p>
      ${LANGUAGES.map(l => `<button type="button"
        class="big-option${state.settings.language === l.code ? ' selected' : ''}"
        data-action="ob-language" data-code="${l.code}"><span>${esc(l.name)}</span>
        <span>${state.settings.language === l.code ? '✓' : ''}</span></button>`).join('')}
      <div class="overlay-actions">
        <button type="button" class="btn primary" data-action="ob-next">${esc(t('next'))}</button>
      </div>`;
  } else if (step === 1) {
    body = `<h1>${esc(t('obCurrencyTitle'))}</h1>
      <p class="lead">${esc(t('obCurrencyLead'))}</p>
      <div class="card" style="margin:0">
        <input id="currencySearch" class="search-input" type="search"
          placeholder="${esc(t('searchCurrency'))}" value="${esc(ui.currencySearch)}" autocomplete="off">
        <div id="currencyRows">${currencyRowsHTML()}</div>
      </div>
      <div class="overlay-actions">
        <button type="button" class="btn" data-action="ob-back">${esc(t('back'))}</button>
        <button type="button" class="btn primary" data-action="ob-next">${esc(t('next'))}</button>
      </div>`;
  } else {
    const configured = !!getFirebaseConfig();
    body = `<h1>${esc(t('obCloudTitle'))}</h1>
      <p class="lead">${esc(t('obCloudLead'))}</p>
      ${ui.pendingInvite ? `<div class="notice">👥 ${esc(t('invitePending'))}</div>` : ''}
      ${configured ? `
        <button type="button" class="btn primary block" data-action="google-login">${esc(t('googleLogin'))}</button>
        <p class="muted small">${esc(t('popupHint'))}</p>
        <input id="authEmail" class="text-input" type="email" placeholder="${esc(t('email'))}"
          value="${esc(ui.authEmail)}" autocomplete="email">
        <input id="authPassword" class="text-input" type="password" placeholder="${esc(t('password'))}"
          value="${esc(ui.authPassword)}" autocomplete="current-password">
        <div class="row">
          <button type="button" class="btn primary" style="flex:1" data-action="email-login">${esc(t('login'))}</button>
          <button type="button" class="btn" style="flex:1" data-action="email-register">${esc(t('register'))}</button>
        </div>`
      : `<div class="notice">${esc(t('cloudNotConfigured'))}</div>`}
      <div class="overlay-actions">
        <button type="button" class="btn" data-action="ob-back">${esc(t('back'))}</button>
        <button type="button" class="btn primary" data-action="ob-skip-local">${esc(t('skipLocal'))}</button>
      </div>`;
  }
  return `<div class="overlay"><div class="overlay-inner">
    <div class="progress">${progress}</div>${body}</div></div>`;
}

function modalHTML() {
  if (ui.conflict) {
    return `<div class="modal-backdrop"><div class="modal">
      <h2>${esc(t('conflictTitle'))}</h2>
      <p class="muted" style="line-height:1.55">${esc(t('conflictBody'))}</p>
      <div class="actions">
        <button type="button" class="btn primary" data-action="conflict-cloud">${esc(t('useCloud'))}</button>
        <button type="button" class="btn" data-action="conflict-merge">${esc(t('mergeBoth'))}</button>
        <button type="button" class="btn danger" data-action="conflict-upload">${esc(t('uploadOverwrite'))}</button>
      </div></div></div>`;
  }
  const m = ui.modal;
  if (!m) return '';
  if (m.type === 'account-menu') {
    if (isSharedKey(m.accountId)) {
      const ledger = findLedger(ledgerIdFromKey(m.accountId));
      if (!ledger) return '';
      const isOwner = ui.cloudUser && ledger.ownerUid === ui.cloudUser.uid;
      return `<div class="modal-backdrop" data-action="close-modal"><div class="modal" data-stop="1">
        <h2>👥 ${esc(ledger.name)}</h2>
        <p class="muted small">${esc(t('sharedAccount'))} · ${esc(t('members'))} ${(ledger.memberUids || []).length}</p>
        ${isOwner ? `<form id="renameForm">
          <label class="small muted">${esc(t('renameAccount'))}</label>
          <input id="renameInput" class="text-input" type="text" value="${esc(ledger.name)}" autocomplete="off">
          <div class="actions"><button type="submit" class="btn primary">${esc(t('save'))}</button></div>
        </form>` : `<p class="muted small">${esc(t('renameOwnerOnly'))}</p>`}
        <div class="actions">
          <button type="button" class="btn" data-action="manage-sharing" data-id="${ledger.id}">${esc(t('manageSharing'))}</button>
          ${isOwner
            ? `<button type="button" class="btn danger" data-action="delete-shared" data-id="${ledger.id}">${esc(t('deleteAccount'))}</button>`
            : `<button type="button" class="btn danger" data-action="leave-shared" data-id="${ledger.id}">${esc(t('leaveAccount'))}</button>`}
          <button type="button" class="btn" data-action="close-modal">${esc(t('cancel'))}</button>
        </div></div></div>`;
    }
    const acc = state.accounts.find(a => a.id === m.accountId);
    if (!acc) return '';
    return `<div class="modal-backdrop" data-action="close-modal"><div class="modal" data-stop="1">
      <h2>${esc(acc.name)}</h2>
      <form id="renameForm">
        <label class="small muted">${esc(t('renameAccount'))}</label>
        <input id="renameInput" class="text-input" type="text" value="${esc(acc.name)}" autocomplete="off">
        <div class="actions">
          <button type="submit" class="btn primary">${esc(t('save'))}</button>
          <button type="button" class="btn" data-action="share-account" data-id="${acc.id}">👥 ${esc(t('shareAccount'))}</button>
          <button type="button" class="btn danger" data-action="delete-account" data-id="${acc.id}">${esc(t('deleteAccount'))}</button>
          <button type="button" class="btn" data-action="close-modal">${esc(t('cancel'))}</button>
        </div>
      </form></div></div>`;
  }
  if (m.type === 'share') {
    const ledger = findLedger(m.ledgerId);
    if (!ledger) return '';
    const isOwner = ui.cloudUser && ledger.ownerUid === ui.cloudUser.uid;
    const memberRows = (ledger.memberUids || []).map(memberUid => {
      const info = ledger.members[memberUid] || {};
      const name = info.displayName || info.email || memberUid;
      const isSelf = ui.cloudUser && memberUid === ui.cloudUser.uid;
      return `<div class="option-row"><span>${esc(name)}${isSelf ? ' (' + esc(t('you')) + ')' : ''}
          ${memberUid === ledger.ownerUid ? `<span class="muted small">· ${esc(t('owner'))}</span>` : ''}</span>
        ${isOwner && !isSelf ? `<button type="button" class="link-btn" data-action="remove-member"
          data-ledger="${ledger.id}" data-uid="${esc(memberUid)}" data-name="${esc(name)}">${esc(t('removeMember'))}</button>` : ''}
      </div>`;
    }).join('');
    const latest = ui.latestInvite && ui.latestInvite.ledgerId === ledger.id ? ui.latestInvite : null;
    const inviteRows = ui.invites.filter(inv => inv.ledgerId === ledger.id).map(inv =>
      `<div class="option-row"><span><strong>${esc(inv.code)}</strong>
        <span class="muted small">· ${esc(t('expiresOn', { date: inv.expiresDate || '' }))}</span></span>
        <button type="button" class="link-btn" data-action="revoke-invite" data-code="${esc(inv.code)}">${esc(t('revoke'))}</button>
      </div>`).join('');
    return `<div class="modal-backdrop" data-action="close-modal"><div class="modal" data-stop="1">
      <h2>👥 ${esc(ledger.name)}</h2>
      <h3>${esc(t('members'))}</h3>${memberRows}
      ${isOwner ? `<h3>${esc(t('inviteCode'))}</h3>
        <p class="muted small" style="line-height:1.55">${esc(t('inviteValidNote'))}</p>
        ${latest ? `<div class="invite-code">${esc(latest.code)}</div>
          <div class="actions">
            <button type="button" class="btn" data-action="copy-invite-code" data-code="${esc(latest.code)}">${esc(t('copyCode'))}</button>
            <button type="button" class="btn" data-action="copy-invite-link" data-code="${esc(latest.code)}">${esc(t('copyLink'))}</button>
            <button type="button" class="btn primary" data-action="share-invite" data-code="${esc(latest.code)}" data-name="${esc(ledger.name)}">${esc(t('shareInvite'))}</button>
          </div>` : ''}
        <button type="button" class="btn primary block" data-action="generate-invite" data-id="${ledger.id}">${esc(t('generateInvite'))}</button>
        ${inviteRows ? `<h3>${esc(t('outstandingInvites'))}</h3>${inviteRows}` : ''}` : ''}
      <div class="actions">
        ${!isOwner ? `<button type="button" class="btn danger" data-action="leave-shared" data-id="${ledger.id}">${esc(t('leaveAccount'))}</button>` : ''}
        <button type="button" class="btn" data-action="close-modal">${esc(t('cancel'))}</button>
      </div></div></div>`;
  }
  if (m.type === 'join') {
    return `<div class="modal-backdrop" data-action="close-modal"><div class="modal" data-stop="1">
      <h2>👥 ${esc(t('joinConfirmTitle'))}</h2>
      <p class="muted" style="line-height:1.55">${esc(t('joinConfirmBody', { account: m.ledgerName || t('sharedAccount') }))}</p>
      <div class="invite-code">${esc(m.code)}</div>
      <div class="actions">
        <button type="button" class="btn primary" data-action="confirm-join" data-code="${esc(m.code)}">${esc(t('join'))}</button>
        <button type="button" class="btn" data-action="dismiss-join">${esc(t('cancel'))}</button>
      </div></div></div>`;
  }
  if (m.type === 'confirm') {
    return `<div class="modal-backdrop" data-action="close-modal"><div class="modal" data-stop="1">
      <h2>${esc(m.title)}</h2>
      ${m.body ? `<p class="muted" style="line-height:1.55">${esc(m.body)}</p>` : ''}
      <div class="actions">
        <button type="button" class="btn danger" data-action="confirm-yes">${esc(m.confirmLabel || t('delete'))}</button>
        <button type="button" class="btn" data-action="close-modal">${esc(t('cancel'))}</button>
      </div></div></div>`;
  }
  if (m.type === 'reassign') {
    const located = locateEntry(m.entryId);
    if (!located) return '';
    const currentKey = located.ledger ? sharedKey(located.ledger.id) : located.entry.accountId;
    const rows = allAccounts().map(a =>
      `<button type="button" class="option-row" data-action="reassign-to" data-account="${a.id}">
        <span>${a.shared ? '👥 ' : ''}${esc(a.name)}</span><span class="check">${currentKey === a.id ? '✓' : ''}</span></button>`).join('');
    return `<div class="modal-backdrop" data-action="close-modal"><div class="modal" data-stop="1">
      <h2>${esc(t('chooseAccount'))}</h2>${rows}
      <button type="button" class="option-row" data-action="reassign-to" data-account="">
        <span>${esc(t('uncategorized'))}</span><span class="check">${!currentKey ? '✓' : ''}</span></button>
      <div class="actions"><button type="button" class="btn" data-action="close-modal">${esc(t('cancel'))}</button></div>
    </div></div>`;
  }
  if (m.type === 'import') {
    const p = ui.importPreview;
    if (!p) return '';
    const dates = p.data.entries.map(e => e.date).sort();
    const range = dates.length
      ? t('dateRange', { from: dates[0], to: dates[dates.length - 1] }) : t('noDateRange');
    return `<div class="modal-backdrop" data-action="close-modal"><div class="modal" data-stop="1">
      <h2>${esc(t('importPreview'))}</h2>
      <p>${esc(t('importCounts', { accounts: p.data.accounts.length, entries: p.data.entries.length }))}</p>
      <p class="muted small">${esc(range)}</p>
      ${p.hasSettings ? `<label class="row small" style="margin:10px 0">
        <input type="checkbox" id="importSettingsToo" ${ui.importSettingsToo ? 'checked' : ''}>
        ${esc(t('importSettingsToo'))}</label>` : ''}
      <div class="actions">
        <button type="button" class="btn primary" data-action="import-merge">${esc(t('merge'))}</button>
        <button type="button" class="btn danger" data-action="import-replace">${esc(t('replace'))}</button>
        <button type="button" class="btn" data-action="close-modal">${esc(t('cancel'))}</button>
      </div></div></div>`;
  }
  return '';
}

function render() {
  document.documentElement.lang =
    { yue: 'zh-Hant-HK', zh: 'zh-Hant', en: 'en', ja: 'ja' }[state.settings.language] || 'zh-Hant';
  document.title = t('appName');
  if (!state.settings.onboarded) {
    appEl.innerHTML = onboardingHTML() + modalHTML();
  } else if (ui.page === 'settings') {
    appEl.innerHTML = settingsHTML() + modalHTML();
  } else if (ui.tab === 'today') {
    appEl.innerHTML = todayHTML() + modalHTML();
  } else if (ui.tab === 'history') {
    appEl.innerHTML = historyHTML() + modalHTML();
  } else {
    appEl.innerHTML = entryHTML() + modalHTML();
  }
  bindDynamic();
  const rename = document.getElementById('renameInput');
  if (rename) { rename.focus(); rename.select(); }
  const newAcc = document.getElementById('newAccountName');
  if (newAcc) newAcc.focus();
  const editInput = document.querySelector('[data-desc-form] input');
  if (editInput) { editInput.focus(); editInput.select(); }
}

/* ---------------- Business logic ---------------- */
function saveEntry(accountId) {
  if (ui.amountMinor <= 0) { toast(t('enterAmount')); return false; }
  const acc = accountId ? findAccount(accountId) : null;
  const now = new Date().toISOString();
  const entry = {
    id: uid(),
    amount: amountMajor(),
    currency: ui.selectedCurrency,
    accountId: acc ? acc.id : null,
    accountName: acc ? acc.name : null,
    description: ui.description.trim(),
    date: todayHK(),
    createdAt: now, updatedAt: now,
    createdByUid: ui.cloudUser ? ui.cloudUser.uid : null,
    createdByName: ui.cloudUser ? myDisplayName() : null
  };
  if (acc && acc.shared) {
    const ledger = findLedger(acc.ledgerId);
    if (!ledger) return false;
    ledger.entries.push({ ...entry, accountId: ledger.id });
    saveLedger(ledger);
  } else {
    state.entries.push(entry);
    saveState();
  }
  ui.amountMinor = 0;
  ui.description = '';
  if (acc) ui.selectedAccountId = acc.id;
  toast(t('saved'));
  render();
  return true;
}
function addAccount(name) {
  const trimmed = name.trim();
  if (!trimmed) return null;
  const existing = allAccounts().find(a => a.name.toLowerCase() === trimmed.toLowerCase());
  if (existing) { toast(t('accountExists')); return existing; }
  const acc = { id: uid(), name: trimmed, createdAt: new Date().toISOString() };
  state.accounts.push(acc);
  saveState();
  return acc;
}
function toggleCurrency(code) {
  const enabled = state.settings.enabledCurrencies;
  if (enabled.includes(code)) {
    if (code === state.settings.mainCurrency) { toast(t('cannotRemoveMain')); return; }
    state.settings.enabledCurrencies = enabled.filter(c => c !== code);
    if (ui.selectedCurrency === code) ui.selectedCurrency = state.settings.mainCurrency;
  } else {
    enabled.push(code);
  }
  saveState();
}
function setMainCurrency(code) {
  state.settings.mainCurrency = code;
  if (!state.settings.enabledCurrencies.includes(code)) {
    state.settings.enabledCurrencies.push(code);
  }
  saveState();
}
function selectCurrency(code) {
  if (code === ui.selectedCurrency) return;
  const major = amountMajor();
  const converted = major > 0 ? convertAmount(major, ui.selectedCurrency, code) : 0;
  ui.selectedCurrency = code;
  setAmountMajor(converted, code);
  render();
}

/* ---------------- Export / Import ---------------- */
function download(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
function exportJSON() {
  // Shared accounts are exported marked shared:true for backup. Importing
  // treats them as personal accounts/entries — sharing is NOT recreated.
  const accounts = [
    ...state.accounts,
    ...sharedLedgers.map(l => ({ id: sharedKey(l.id), name: l.name, shared: true, ledgerId: l.id }))
  ];
  const entries = allEntries().map(e => e.sharedLedgerId
    ? { ...e, shared: true, ledgerId: e.sharedLedgerId } : e);
  const payload = {
    app: 'expense-pwa', version: 1, exportedAt: new Date().toISOString(),
    accounts, entries, settings: state.settings
  };
  download(`expense-backup-${todayHK()}.json`, JSON.stringify(payload, null, 2), 'application/json');
}
function csvEscape(v) {
  const s = String(v == null ? '' : v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function exportCSV() {
  const rows = [['id', 'date', 'amount', 'currency', 'account', 'description', 'createdAt', 'shared', 'recordedBy']];
  for (const e of [...allEntries()].sort((a, b) => a.date.localeCompare(b.date))) {
    rows.push([e.id, e.date, e.amount, e.currency,
      e.accountId ? accountDisplayName(e) : '', e.description, e.createdAt || '',
      e.sharedLedgerId ? 'yes' : '', e.createdByName || '']);
  }
  download(`expense-records-${todayHK()}.csv`,
    rows.map(r => r.map(csvEscape).join(',')).join('\n'), 'text/csv;charset=utf-8');
}
function parseCSV(text) {
  const rows = [];
  let row = [], field = '', inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some(c => c !== '')) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some(c => c !== '')) rows.push(row);
  return rows;
}
function parseImportFile(text, filename) {
  if (/\.csv$/i.test(filename) || (!/^\s*\{/.test(text) && text.includes(','))) {
    const rows = parseCSV(text);
    if (rows.length < 1) throw new Error('empty');
    const header = rows[0].map(h => h.trim().toLowerCase());
    const idx = name => header.indexOf(name);
    if (idx('date') < 0 || idx('amount') < 0 || idx('currency') < 0) throw new Error('header');
    const accountNames = new Map();
    const entries = [];
    for (const r of rows.slice(1)) {
      const amount = Number(r[idx('amount')]);
      const currency = (r[idx('currency')] || '').trim().toUpperCase();
      const date = (r[idx('date')] || '').trim();
      if (!CURRENCIES[currency] || !isFinite(amount) || amount < 0 ||
          !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('row');
      const accName = idx('account') >= 0 ? (r[idx('account')] || '').trim() : '';
      let accountId = null;
      if (accName) {
        if (!accountNames.has(accName.toLowerCase())) {
          accountNames.set(accName.toLowerCase(),
            { id: uid(), name: accName, createdAt: new Date().toISOString() });
        }
        accountId = accountNames.get(accName.toLowerCase()).id;
      }
      entries.push({
        id: (idx('id') >= 0 && r[idx('id')]) ? r[idx('id')] : uid(),
        amount, currency, accountId, accountName: accName || null,
        description: idx('description') >= 0 ? (r[idx('description')] || '') : '',
        date, createdAt: idx('createdat') >= 0 ? r[idx('createdat')] : null, updatedAt: null
      });
    }
    return { data: sanitizeState({ accounts: [...accountNames.values()], entries }),
      hasSettings: false };
  }
  const raw = JSON.parse(text);
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.entries)) throw new Error('json');
  // Accept the Muse Space export format too: entries carry amountCents and
  // createdAt (no amount/date), and language/mainCurrency/enabledCurrencies
  // sit at the top level instead of under settings.
  const langMap = { 'zh-hant': 'zh', 'zh-tw': 'zh', 'zh-hk': 'yue', yue: 'yue', zh: 'zh', en: 'en', ja: 'ja' };
  const hkDate = (iso) => {
    const d = new Date(iso);
    if (isNaN(d)) return null;
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Hong_Kong' }).format(d);
  };
  const normalized = {
    accounts: Array.isArray(raw.accounts) ? raw.accounts : [],
    entries: raw.entries.map(e => (e && typeof e === 'object') ? {
      ...e,
      amount: typeof e.amount === 'number' ? e.amount
        : (typeof e.amountCents === 'number' ? e.amountCents / 100 : e.amount),
      date: e.date || (e.createdAt ? hkDate(e.createdAt) : null)
    } : e),
    settings: (raw.settings && typeof raw.settings === 'object') ? raw.settings : {
      language: langMap[String(raw.language || '').toLowerCase()] || undefined,
      mainCurrency: raw.mainCurrency,
      enabledCurrencies: raw.enabledCurrencies
    }
  };
  const data = sanitizeState(normalized);
  if (raw.entries.length && data.entries.length === 0) throw new Error('entries');
  return { data, hasSettings: !!(normalized.settings &&
    (normalized.settings.language || normalized.settings.mainCurrency ||
     Array.isArray(normalized.settings.enabledCurrencies))) };
}
function mergeData(incoming, includeSettings) {
  let addedAccounts = 0, addedEntries = 0;
  const idMap = new Map();
  for (const acc of incoming.accounts) {
    const byId = state.accounts.find(a => a.id === acc.id);
    const byName = state.accounts.find(a => a.name.toLowerCase() === acc.name.toLowerCase());
    if (byId) idMap.set(acc.id, byId.id);
    else if (byName) idMap.set(acc.id, byName.id);
    else { state.accounts.push(acc); idMap.set(acc.id, acc.id); addedAccounts++; }
  }
  const existingIds = new Set(allEntries().map(e => e.id));
  for (const e of incoming.entries) {
    if (existingIds.has(e.id)) continue;
    const copy = { ...e };
    if (copy.accountId && idMap.has(copy.accountId)) copy.accountId = idMap.get(copy.accountId);
    state.entries.push(copy);
    addedEntries++;
  }
  if (includeSettings) {
    state.settings.language = incoming.settings.language;
    state.settings.mainCurrency = incoming.settings.mainCurrency;
    state.settings.enabledCurrencies = incoming.settings.enabledCurrencies;
    ui.selectedCurrency = state.settings.mainCurrency;
  }
  return { addedAccounts, addedEntries };
}
function doImport(mode) {
  const p = ui.importPreview;
  if (!p) return;
  let result;
  if (mode === 'replace') {
    const keepOnboarded = state.settings.onboarded;
    const keepSettings = state.settings;
    const fx = state.fx;
    state = sanitizeState(p.data);
    if (!p.hasSettings) state.settings = keepSettings; // CSV: records only
    state.settings.onboarded = keepOnboarded || state.settings.onboarded;
    state.fx = fx;
    ui.selectedCurrency = state.settings.mainCurrency;
    ui.selectedAccountId = null;
    result = { addedAccounts: state.accounts.length, addedEntries: state.entries.length };
  } else {
    result = mergeData(p.data, ui.importSettingsToo && p.hasSettings);
  }
  ui.importPreview = null;
  ui.modal = null;
  saveState();
  toast(t('imported', { entries: result.addedEntries, accounts: result.addedAccounts }));
  render();
}

/* ---------------- Firebase (optional cloud save) ----------------
   Cloud rule: if a cloud save already exists, IMPORT its language +
   currency settings and data. Never overwrite it with defaults or
   onboarding choices. Overwrite only on explicit user choice. */
let fb = { app: null, auth: null, db: null, unsubscribe: null, saveTimer: null, ready: false, ledgerUnsubscribe: null };

function getFirebaseConfig() {
  if (window.FIREBASE_CONFIG && window.FIREBASE_CONFIG.apiKey) return window.FIREBASE_CONFIG;
  try {
    const saved = JSON.parse(localStorage.getItem(LS_CONFIG));
    if (saved && saved.apiKey) return saved;
  } catch { /* ignore */ }
  return null;
}
function parseConfigText(text) {
  const trimmed = text.trim();
  try { return JSON.parse(trimmed); } catch { /* try JS-object style */ }
  const match = trimmed.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('no object');
  const jsonish = match[0]
    .replace(/([{,]\s*)([A-Za-z_$][\w$]*)\s*:/g, '$1"$2":')
    .replace(/'([^']*)'/g, '"$1"')
    .replace(/,\s*}/g, '}');
  return JSON.parse(jsonish);
}
function initFirebase() {
  const config = getFirebaseConfig();
  if (!config || typeof firebase === 'undefined') return false;
  if (fb.ready) return true;
  try {
    fb.app = firebase.apps.length ? firebase.app() : firebase.initializeApp(config);
    fb.auth = firebase.auth();
    fb.db = firebase.firestore();
    fb.db.enablePersistence({ synchronizeTabs: true }).catch(() => { /* multi-tab etc. */ });
    fb.ready = true;
    fb.auth.onAuthStateChanged(user => {
      ui.cloudUser = user ? { uid: user.uid, email: user.email, displayName: user.displayName } : null;
      if (user) {
        state.settings.cloudProvider = 'firebase';
        persistLocal();
        subscribeLedgers(user.uid);
        handleCloudLogin(user.uid);
      } else {
        if (fb.unsubscribe) { fb.unsubscribe(); fb.unsubscribe = null; }
        if (fb.ledgerUnsubscribe) { fb.ledgerUnsubscribe(); fb.ledgerUnsubscribe = null; }
        sharedLedgers = [];
        ui.invites = [];
        ui.latestInvite = null;
        if (isSharedKey(ui.selectedAccountId)) ui.selectedAccountId = null;
        ui.syncStatus = 'local';
        ui.conflict = null;
        render();
      }
    });
    return true;
  } catch (err) {
    console.warn('Firebase init failed', err);
    return false;
  }
}
function cloudDocRef(uidValue) {
  return fb.db.collection('users').doc(uidValue).collection('state').doc('app');
}
function cloudPayload() {
  return {
    accounts: state.accounts,
    entries: state.entries,
    settings: state.settings,
    deviceId,
    updatedAtMs: Date.now(),
    updatedAt: firebase.firestore.FieldValue.serverTimestamp()
  };
}
function scheduleCloudSave() {
  if (!fb.ready || !ui.cloudUser || ui.conflict) return;
  if (state.settings.cloudProvider !== 'firebase') return;
  clearTimeout(fb.saveTimer);
  fb.saveTimer = setTimeout(() => pushToCloud(false), 800);
}
async function pushToCloud(explicit) {
  if (!fb.ready || !ui.cloudUser) return;
  ui.syncStatus = navigator.onLine ? 'syncing' : 'offline';
  renderSyncOnly();
  try {
    await cloudDocRef(ui.cloudUser.uid).set(cloudPayload());
    meta.uid = ui.cloudUser.uid;
    meta.lastLocalHash = stateHash(state);
    meta.lastCloudUpdatedAtMs = Date.now();
    saveMeta();
    ui.syncStatus = 'synced';
  } catch (err) {
    console.warn('Cloud save failed', err);
    ui.syncStatus = navigator.onLine ? 'error' : 'offline';
    if (explicit) toast(t('syncError'));
  }
  renderSyncOnly();
}
function renderSyncOnly() {
  const el = document.querySelector('.topbar .sync');
  if (el) el.textContent = syncLabel();
}
function localHasData() {
  return state.accounts.length > 0 || state.entries.length > 0;
}
function importCloudState(cloudState, updatedAtMs) {
  const fx = state.fx;
  state = sanitizeState(cloudState);
  state.settings.onboarded = true;
  state.settings.cloudProvider = 'firebase';
  state.fx = fx;
  ui.selectedCurrency = state.settings.mainCurrency;
  ui.selectedAccountId = null;
  ui.amountMinor = 0;
  ui.description = '';
  persistLocal();
  meta.uid = ui.cloudUser ? ui.cloudUser.uid : meta.uid;
  meta.lastLocalHash = stateHash(state);
  if (updatedAtMs) meta.lastCloudUpdatedAtMs = updatedAtMs;
  saveMeta();
  ui.syncStatus = 'synced';
  render();
}
async function handleCloudLogin(uidValue) {
  ui.syncStatus = 'syncing';
  render();
  let snap;
  try {
    snap = await cloudDocRef(uidValue).get();
  } catch (err) {
    console.warn('Cloud fetch failed', err);
    ui.syncStatus = navigator.onLine ? 'error' : 'offline';
    render();
    subscribeCloud(uidValue);
    return;
  }
  if (!snap.exists) {
    if (!state.settings.onboarded && !ui.loginIntent) {
      // Existing signed-in session but onboarding not finished: do not
      // create a cloud save from defaults yet. Wait for the user to
      // finish onboarding / explicitly sign in.
      ui.syncStatus = 'local';
      render();
      subscribeCloud(uidValue);
      return;
    }
    // No cloud save yet: create it from local (after onboarding choices).
    state.settings.onboarded = true;
    persistLocal();
    await pushToCloud(false);
    render();
    subscribeCloud(uidValue);
    return;
  }
  const data = snap.data();
  const cloudState = sanitizeState(data);
  const sameDeviceKnown = meta.uid === uidValue &&
    meta.lastCloudUpdatedAtMs === data.updatedAtMs;
  const localDiverged = meta.lastLocalHash && meta.lastLocalHash !== stateHash(state);
  if (!state.settings.onboarded || !localHasData()) {
    // Fresh device / onboarding: import cloud settings + data, never overwrite.
    importCloudState(cloudState, data.updatedAtMs);
    toast(t('cloudImported'));
  } else if (sameDeviceKnown && !localDiverged) {
    ui.syncStatus = 'synced';
    render();
  } else if (localDiverged || meta.uid !== uidValue) {
    // Both sides have data: ask. Default choices never overwrite cloud.
    ui.conflict = { cloudState, updatedAtMs: data.updatedAtMs };
    ui.syncStatus = 'synced';
    render();
  } else {
    importCloudState(cloudState, data.updatedAtMs);
  }
  subscribeCloud(uidValue);
}
function subscribeCloud(uidValue) {
  maybePromptPendingInvite();
  if (fb.unsubscribe) fb.unsubscribe();
  fb.unsubscribe = cloudDocRef(uidValue).onSnapshot(snap => {
    if (!snap.exists || ui.conflict) return;
    const data = snap.data();
    if (data.deviceId === deviceId) {
      meta.lastCloudUpdatedAtMs = data.updatedAtMs;
      meta.lastLocalHash = stateHash(state);
      saveMeta();
      if (ui.syncStatus !== 'synced') { ui.syncStatus = 'synced'; renderSyncOnly(); }
      return;
    }
    if (data.updatedAtMs && data.updatedAtMs === meta.lastCloudUpdatedAtMs) return;
    const localDiverged = meta.lastLocalHash && meta.lastLocalHash !== stateHash(state);
    if (localDiverged && localHasData()) {
      ui.conflict = { cloudState: sanitizeState(data), updatedAtMs: data.updatedAtMs };
      render();
    } else {
      importCloudState(sanitizeState(data), data.updatedAtMs);
    }
  }, err => {
    console.warn('Cloud listen failed', err);
    ui.syncStatus = navigator.onLine ? 'error' : 'offline';
    renderSyncOnly();
  });
}
async function resolveConflict(choice) {
  const conflict = ui.conflict;
  ui.conflict = null;
  if (!conflict) { render(); return; }
  if (choice === 'cloud') {
    importCloudState(conflict.cloudState, conflict.updatedAtMs);
    toast(t('cloudImported'));
  } else if (choice === 'merge') {
    // Merge data; cloud language/currency settings win (import, not overwrite).
    mergeData(conflict.cloudState, true);
    state.settings.onboarded = true;
    state.settings.cloudProvider = 'firebase';
    persistLocal();
    render();
    await pushToCloud(true);
    toast(t('cloudUploaded'));
  } else if (choice === 'upload') {
    state.settings.onboarded = true;
    state.settings.cloudProvider = 'firebase';
    persistLocal();
    render();
    await pushToCloud(true);
    toast(t('cloudUploaded'));
  }
  maybePromptPendingInvite();
}
function authError(err) {
  toast(t('loginFailed', { msg: (err && (err.code || err.message)) || '' }));
}
async function googleLogin() {
  ui.loginIntent = true;
  if (!initFirebase()) return;
  try {
    const provider = new firebase.auth.GoogleAuthProvider();
    await fb.auth.signInWithPopup(provider);
  } catch (err) { authError(err); }
}
async function emailAuth(register) {
  ui.loginIntent = true;
  if (!initFirebase()) return;
  const email = ui.authEmail.trim(), password = ui.authPassword;
  if (!email || !password) { authError({ message: 'email/password' }); return; }
  try {
    if (register) await fb.auth.createUserWithEmailAndPassword(email, password);
    else await fb.auth.signInWithEmailAndPassword(email, password);
  } catch (err) { authError(err); }
}

/* ---------------- Shared accounts: Firebase ---------------- */
function subscribeLedgers(uidValue) {
  if (fb.ledgerUnsubscribe) fb.ledgerUnsubscribe();
  fb.ledgerUnsubscribe = fb.db.collection('ledgers')
    .where('memberUids', 'array-contains', uidValue)
    .onSnapshot(snap => {
      sharedLedgers = snap.docs
        .map(doc => sanitizeLedger(doc.data(), doc.id))
        .filter(Boolean)
        .sort((a, b) => a.name.localeCompare(b.name));
      if (isSharedKey(ui.selectedAccountId) &&
          !findLedger(ledgerIdFromKey(ui.selectedAccountId))) {
        ui.selectedAccountId = null;
      }
      render();
    }, err => console.warn('Ledgers listen failed', err));
}
function saveLedger(ledger) {
  if (!fb.ready || !ui.cloudUser) return Promise.resolve();
  ledger.updatedAtMs = Date.now();
  return fb.db.collection('ledgers').doc(ledger.id).update({
    name: ledger.name,
    entries: ledger.entries,
    updatedAtMs: ledger.updatedAtMs,
    updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
    lastModifiedBy: ui.cloudUser.uid
  }).catch(err => { console.warn('Ledger save failed', err); toast(t('syncError')); });
}
function memberInfo() {
  return {
    displayName: ui.cloudUser.displayName || null,
    email: ui.cloudUser.email || null,
    joinedAt: new Date().toISOString()
  };
}
async function createLedgerDoc(name, entries) {
  const ref = fb.db.collection('ledgers').doc();
  const now = new Date().toISOString();
  const ledger = {
    id: ref.id, name, ownerUid: ui.cloudUser.uid,
    memberUids: [ui.cloudUser.uid],
    members: { [ui.cloudUser.uid]: memberInfo() },
    entries, createdAt: now, updatedAtMs: Date.now()
  };
  await ref.set({
    name: ledger.name, ownerUid: ledger.ownerUid,
    memberUids: ledger.memberUids, members: ledger.members,
    entries: ledger.entries, createdAt: now,
    updatedAtMs: ledger.updatedAtMs,
    updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
    lastModifiedBy: ui.cloudUser.uid
  });
  return ledger;
}
/* Convert a personal account into a shared ledger, moving its entries. */
async function convertAccountToShared(accountId) {
  const acc = state.accounts.find(a => a.id === accountId);
  if (!acc || !ui.cloudUser) return;
  const moved = state.entries
    .filter(e => e.accountId === acc.id)
    .map(e => ({ ...e, accountId: null, accountName: acc.name,
      createdByUid: e.createdByUid || ui.cloudUser.uid,
      createdByName: e.createdByName || myDisplayName() }));
  try {
    const ledger = await createLedgerDoc(acc.name,
      moved.map(e => ({ ...e })));
    // Ledger created: now remove the personal copy. Entries keep their ids;
    // inside the ledger their accountId points at the ledger itself.
    ledger.entries = ledger.entries.map(e => ({ ...e, accountId: ledger.id }));
    sharedLedgers = [...sharedLedgers.filter(l => l.id !== ledger.id), ledger];
    state.accounts = state.accounts.filter(a => a.id !== acc.id);
    state.entries = state.entries.filter(e => e.accountId !== acc.id);
    if (ui.selectedAccountId === acc.id) ui.selectedAccountId = sharedKey(ledger.id);
    saveState();
    saveLedger(ledger);
    ui.modal = { type: 'share', ledgerId: ledger.id };
    loadInvites(ledger.id);
    render();
  } catch (err) {
    toast(t('shareFailed', { msg: (err && (err.code || err.message)) || '' }));
  }
}
async function createSharedAccount(name) {
  const trimmed = name.trim();
  if (!trimmed || !ui.cloudUser) return null;
  const existing = allAccounts().find(a => a.name.toLowerCase() === trimmed.toLowerCase());
  if (existing) { toast(t('accountExists')); return existing; }
  try {
    const ledger = await createLedgerDoc(trimmed, []);
    sharedLedgers = [...sharedLedgers, ledger];
    return findAccount(sharedKey(ledger.id));
  } catch (err) {
    toast(t('shareFailed', { msg: (err && (err.code || err.message)) || '' }));
    return null;
  }
}
/* Invite codes: 10 chars, unambiguous alphabet, grouped XXXX-XXXX-XX. */
const INVITE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function generateInviteCode() {
  const bytes = new Uint8Array(10);
  crypto.getRandomValues(bytes);
  const chars = [...bytes].map(b => INVITE_ALPHABET[b % INVITE_ALPHABET.length]);
  return chars.slice(0, 4).join('') + '-' + chars.slice(4, 8).join('') + '-' + chars.slice(8).join('');
}
function normalizeInviteCode(raw) {
  const clean = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length !== 10) return null;
  return clean.slice(0, 4) + '-' + clean.slice(4, 8) + '-' + clean.slice(8);
}
function inviteLink(code) {
  const url = new URL(location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('invite', code);
  return url.toString();
}
async function generateInvite(ledgerId) {
  const ledger = findLedger(ledgerId);
  if (!ledger || !ui.cloudUser) return;
  const code = generateInviteCode();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  try {
    await fb.db.collection('invites').doc(code).set({
      ledgerId, ledgerName: ledger.name,
      createdBy: ui.cloudUser.uid,
      createdAt: new Date().toISOString(),
      expiresAt: firebase.firestore.Timestamp.fromDate(expiresAt),
      usedBy: null, revoked: false
    });
    ui.latestInvite = { code, ledgerId };
    await loadInvites(ledgerId);
    render();
  } catch (err) {
    toast(t('shareFailed', { msg: (err && (err.code || err.message)) || '' }));
  }
}
async function loadInvites(ledgerId) {
  if (!fb.ready || !ui.cloudUser) return;
  try {
    const snap = await fb.db.collection('invites')
      .where('createdBy', '==', ui.cloudUser.uid).get();
    ui.invites = snap.docs.map(doc => {
      const d = doc.data();
      return { code: doc.id, ledgerId: d.ledgerId, usedBy: d.usedBy, revoked: d.revoked,
        expiresDate: d.expiresAt && d.expiresAt.toDate
          ? d.expiresAt.toDate().toISOString().slice(0, 10) : '' };
    }).filter(inv => inv.ledgerId === ledgerId && !inv.usedBy && !inv.revoked);
  } catch (err) { console.warn('Load invites failed', err); }
}
async function revokeInvite(code) {
  try {
    await fb.db.collection('invites').doc(code).update({ revoked: true });
    ui.invites = ui.invites.filter(inv => inv.code !== code);
    if (ui.latestInvite && ui.latestInvite.code === code) ui.latestInvite = null;
    toast(t('inviteRevoked'));
    render();
  } catch (err) {
    toast(t('shareFailed', { msg: (err && (err.code || err.message)) || '' }));
  }
}
function validateInviteData(data) {
  if (!data) return false;
  if (data.revoked || data.usedBy) return false;
  const exp = data.expiresAt && data.expiresAt.toDate ? data.expiresAt.toDate() : null;
  if (!exp || exp.getTime() <= Date.now()) return false;
  return true;
}
/* Step 1 of joining: look the code up and ask for confirmation. */
async function beginJoin(rawCode) {
  const code = normalizeInviteCode(rawCode);
  if (!code) { toast(t('inviteInvalid')); return; }
  if (!ui.cloudUser) {
    setPendingInvite(code);
    toast(t('invitePending'));
    ui.page = 'settings';
    render();
    return;
  }
  try {
    const snap = await fb.db.collection('invites').doc(code).get();
    if (!snap.exists || !validateInviteData(snap.data())) {
      if (ui.pendingInvite === code) clearPendingInvite();
      toast(t('inviteInvalid'));
      return;
    }
    const data = snap.data();
    if (findLedger(data.ledgerId)) { toast(t('joinedShared')); clearPendingInvite(); return; }
    ui.modal = { type: 'join', code, ledgerName: data.ledgerName, ledgerId: data.ledgerId };
    render();
  } catch (err) {
    toast(t('joinFailed', { msg: (err && (err.code || err.message)) || '' }));
  }
}
/* Step 2: atomic join — add self to the ledger + mark invite used.
   Rules verify the invite via lastInviteCode on the ledger write. */
async function confirmJoin(code) {
  if (!ui.cloudUser) return;
  const uidValue = ui.cloudUser.uid;
  try {
    await fb.db.runTransaction(async (tx) => {
      const inviteRef = fb.db.collection('invites').doc(code);
      const inviteSnap = await tx.get(inviteRef);
      if (!inviteSnap.exists || !validateInviteData(inviteSnap.data())) {
        throw new Error('invite-invalid');
      }
      const ledgerId = inviteSnap.data().ledgerId;
      const ledgerRef = fb.db.collection('ledgers').doc(ledgerId);
      tx.update(ledgerRef, {
        memberUids: firebase.firestore.FieldValue.arrayUnion(uidValue),
        ['members.' + uidValue]: memberInfo(),
        lastInviteCode: code,
        updatedAtMs: Date.now(),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      tx.update(inviteRef, { usedBy: uidValue, usedAt: new Date().toISOString() });
    });
    clearPendingInvite();
    ui.modal = null;
    ui.joinCode = '';
    toast(t('joinedShared'));
    render();
  } catch (err) {
    if (err && err.message === 'invite-invalid') toast(t('inviteInvalid'));
    else toast(t('joinFailed', { msg: (err && (err.code || err.message)) || '' }));
  }
}
function setPendingInvite(code) {
  ui.pendingInvite = code;
  localStorage.setItem(LS_PENDING_INVITE, code);
}
function clearPendingInvite() {
  ui.pendingInvite = null;
  localStorage.removeItem(LS_PENDING_INVITE);
}
/* After login + onboarding, surface a pending invite for confirmation. */
function maybePromptPendingInvite() {
  if (ui.pendingInvite && ui.cloudUser && state.settings.onboarded && !ui.conflict && !ui.modal) {
    beginJoin(ui.pendingInvite);
  }
}
async function removeMember(ledgerId, memberUid) {
  const ledger = findLedger(ledgerId);
  if (!ledger) return;
  ledger.memberUids = ledger.memberUids.filter(u => u !== memberUid);
  delete ledger.members[memberUid];
  try {
    await fb.db.collection('ledgers').doc(ledgerId).update({
      memberUids: ledger.memberUids,
      ['members.' + memberUid]: firebase.firestore.FieldValue.delete(),
      updatedAtMs: Date.now(),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    toast(t('memberRemoved'));
  } catch (err) {
    toast(t('shareFailed', { msg: (err && (err.code || err.message)) || '' }));
  }
  render();
}
async function leaveShared(ledgerId) {
  const ledger = findLedger(ledgerId);
  if (!ledger || !ui.cloudUser) return;
  const uidValue = ui.cloudUser.uid;
  try {
    await fb.db.collection('ledgers').doc(ledgerId).update({
      memberUids: firebase.firestore.FieldValue.arrayRemove(uidValue),
      ['members.' + uidValue]: firebase.firestore.FieldValue.delete(),
      updatedAtMs: Date.now(),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    sharedLedgers = sharedLedgers.filter(l => l.id !== ledgerId);
    if (ui.selectedAccountId === sharedKey(ledgerId)) ui.selectedAccountId = null;
    ui.modal = null;
    toast(t('leftShared'));
  } catch (err) {
    toast(t('shareFailed', { msg: (err && (err.code || err.message)) || '' }));
  }
  render();
}
async function deleteShared(ledgerId) {
  try {
    // Best effort: remove outstanding invites for this ledger too.
    const snap = await fb.db.collection('invites')
      .where('createdBy', '==', ui.cloudUser.uid).get().catch(() => null);
    if (snap) {
      const batch = fb.db.batch();
      snap.docs.filter(d => d.data().ledgerId === ledgerId)
        .forEach(d => batch.delete(d.ref));
      await batch.commit().catch(() => {});
    }
    await fb.db.collection('ledgers').doc(ledgerId).delete();
    sharedLedgers = sharedLedgers.filter(l => l.id !== ledgerId);
    if (ui.selectedAccountId === sharedKey(ledgerId)) ui.selectedAccountId = null;
    ui.modal = null;
    toast(t('sharedDeleted'));
  } catch (err) {
    toast(t('shareFailed', { msg: (err && (err.code || err.message)) || '' }));
  }
  render();
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast(t('copied')); }
  catch {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta);
    ta.select(); document.execCommand('copy'); ta.remove();
    toast(t('copied'));
  }
}

/* ---------------- Events ---------------- */
document.addEventListener('click', async (event) => {
  if (Date.now() < ui.suppressClickUntil) return;
  const stopEl = event.target.closest('[data-stop]');
  const el = event.target.closest('[data-action]');
  if (!el) return;
  if (stopEl && el.classList.contains('modal-backdrop')) return;
  const action = el.dataset.action;

  switch (action) {
    case 'tab':
      ui.tab = el.dataset.tab; ui.page = 'main'; ui.editingEntryId = null; render(); break;
    case 'open-settings': ui.page = 'settings'; render(); break;
    case 'close-settings': ui.page = 'main'; render(); break;
    case 'select-currency': selectCurrency(el.dataset.code); break;
    case 'digit-up': case 'digit-down': {
      const place = Number(el.dataset.place);
      const digit = Math.floor(ui.amountMinor / place) % 10;
      const next = action === 'digit-up' ? (digit + 1) % 10 : (digit + 9) % 10;
      ui.amountMinor = Math.max(0, ui.amountMinor + (next - digit) * place);
      updateAmountUI();
      break;
    }
    case 'clear-amount': ui.amountMinor = 0; updateAmountUI(); break;
    case 'save-entry': saveEntry(ui.selectedAccountId); break;
    case 'select-account':
      ui.selectedAccountId = ui.selectedAccountId === el.dataset.id ? null : el.dataset.id;
      render(); break;
    case 'toggle-add-account': ui.addAccountOpen = !ui.addAccountOpen; render(); break;
    case 'day-prev': ui.selectedDate = addDays(ui.selectedDate, -1); render(); break;
    case 'day-next': ui.selectedDate = addDays(ui.selectedDate, 1); render(); break;
    case 'day-today': ui.selectedDate = todayHK(); render(); break;
    case 'filter-account': {
      const key = el.dataset.key;
      ui.filters.accounts.has(key) ? ui.filters.accounts.delete(key) : ui.filters.accounts.add(key);
      render(); break;
    }
    case 'filter-currency': {
      const key = el.dataset.key;
      ui.filters.currencies.has(key) ? ui.filters.currencies.delete(key) : ui.filters.currencies.add(key);
      render(); break;
    }
    case 'clear-filters':
      ui.filters = { accounts: new Set(), currencies: new Set(), query: '' }; render(); break;
    case 'edit-desc': ui.editingEntryId = el.dataset.id; ui.editingAmountId = null; render(); break;
    case 'cancel-desc': ui.editingEntryId = null; render(); break;
    case 'edit-amount': ui.editingAmountId = el.dataset.id; ui.editingEntryId = null; render(); break;
    case 'cancel-amount': ui.editingAmountId = null; render(); break;
    case 'delete-entry':
      ui.modal = { type: 'confirm', title: t('confirmDeleteEntry'), confirmLabel: t('delete'),
        onConfirm: () => {
          const located = locateEntry(el.dataset.id);
          if (located && located.ledger) {
            located.ledger.entries = located.ledger.entries.filter(e => e.id !== el.dataset.id);
            saveLedger(located.ledger);
          } else {
            state.entries = state.entries.filter(e => e.id !== el.dataset.id);
            saveState();
          }
          render();
        } };
      render(); break;
    case 'reassign': ui.modal = { type: 'reassign', entryId: el.dataset.id }; render(); break;
    case 'reassign-to': {
      const located = locateEntry(ui.modal.entryId);
      if (located) {
        const targetKey = el.dataset.account || null;
        const target = targetKey ? findAccount(targetKey) : null;
        const sourceKey = located.ledger ? sharedKey(located.ledger.id) : located.entry.accountId;
        if (sourceKey !== targetKey) {
          const moved = { ...located.entry, updatedAt: new Date().toISOString() };
          if (located.ledger) {
            located.ledger.entries = located.ledger.entries.filter(e => e.id !== moved.id);
            saveLedger(located.ledger);
          } else {
            state.entries = state.entries.filter(e => e.id !== moved.id);
          }
          if (target && target.shared) {
            const ledger = findLedger(target.ledgerId);
            moved.accountId = ledger.id;
            moved.accountName = ledger.name;
            if (!moved.createdByUid && ui.cloudUser) {
              moved.createdByUid = ui.cloudUser.uid;
              moved.createdByName = myDisplayName();
            }
            ledger.entries.push(moved);
            saveLedger(ledger);
          } else {
            moved.accountId = target ? target.id : null;
            moved.accountName = target ? target.name : null;
            state.entries.push(moved);
          }
          saveState();
        }
      }
      ui.modal = null; render(); break;
    }
    case 'share-account': {
      const acc = state.accounts.find(a => a.id === el.dataset.id);
      if (!acc) break;
      if (!ui.cloudUser) {
        ui.modal = { type: 'confirm', title: t('shareAccount'), body: t('shareNeedsLogin'),
          confirmLabel: t('cloud'), onConfirm: () => { ui.page = 'settings'; render(); } };
        render(); break;
      }
      ui.modal = { type: 'confirm', title: t('shareConfirmTitle', { account: acc.name }),
        body: t('shareConfirmBody'), confirmLabel: t('shareNow'),
        onConfirm: () => convertAccountToShared(acc.id) };
      render(); break;
    }
    case 'manage-sharing':
      ui.modal = { type: 'share', ledgerId: el.dataset.id };
      ui.latestInvite = null;
      loadInvites(el.dataset.id).then(render);
      render(); break;
    case 'generate-invite': generateInvite(el.dataset.id); break;
    case 'revoke-invite': revokeInvite(el.dataset.code); break;
    case 'copy-invite-code': copyText(el.dataset.code); break;
    case 'copy-invite-link': copyText(inviteLink(el.dataset.code)); break;
    case 'share-invite': {
      const link = inviteLink(el.dataset.code);
      const text = t('inviteMessage', { account: el.dataset.name, code: el.dataset.code, link });
      if (navigator.share) navigator.share({ title: t('appName'), text, url: link }).catch(() => {});
      else copyText(text);
      break;
    }
    case 'join-code': beginJoin(ui.joinCode); break;
    case 'confirm-join': confirmJoin(el.dataset.code); break;
    case 'dismiss-join': clearPendingInvite(); ui.modal = null; render(); break;
    case 'remove-member': {
      const ledgerId = el.dataset.ledger, memberUid = el.dataset.uid;
      ui.modal = { type: 'confirm', title: t('removeMember'),
        body: t('removeMemberConfirm', { name: el.dataset.name }),
        confirmLabel: t('removeMember'),
        onConfirm: () => {
          removeMember(ledgerId, memberUid).then(() => {
            ui.modal = { type: 'share', ledgerId }; render();
          });
        } };
      render(); break;
    }
    case 'leave-shared': {
      const ledgerId = el.dataset.id;
      ui.modal = { type: 'confirm', title: t('leaveAccount'), body: t('leaveConfirm'),
        confirmLabel: t('leaveAccount'), onConfirm: () => leaveShared(ledgerId) };
      render(); break;
    }
    case 'delete-shared': {
      const ledgerId = el.dataset.id;
      ui.modal = { type: 'confirm', title: t('deleteSharedTitle'), body: t('deleteSharedBody'),
        confirmLabel: t('delete'), onConfirm: () => deleteShared(ledgerId) };
      render(); break;
    }
    case 'close-modal': ui.modal = null; ui.importPreview = null; render(); break;
    case 'confirm-yes': {
      const fn = ui.modal && ui.modal.onConfirm;
      ui.modal = null;
      if (fn) fn(); else render();
      break;
    }
    case 'delete-account': {
      const accId = el.dataset.id;
      ui.modal = { type: 'confirm', title: t('deleteAccount'), body: t('deleteAccountNote'),
        confirmLabel: t('delete'),
        onConfirm: () => {
          state.accounts = state.accounts.filter(a => a.id !== accId);
          if (ui.selectedAccountId === accId) ui.selectedAccountId = null;
          saveState(); render();
        } };
      render(); break;
    }
    case 'set-language':
      state.settings.language = el.dataset.code; saveState(); render(); break;
    case 'toggle-currency': toggleCurrency(el.dataset.code); render(); break;
    case 'set-main': setMainCurrency(el.dataset.code); render(); break;
    case 'export-json': exportJSON(); break;
    case 'export-csv': exportCSV(); break;
    case 'import-merge': doImport('merge'); break;
    case 'import-replace':
      ui.modal = { type: 'confirm', title: t('confirmReplace'), confirmLabel: t('replace'),
        onConfirm: () => doImport('replace') };
      render(); break;
    case 'save-config': {
      try {
        const config = parseConfigText(ui.configText);
        if (!config.apiKey || !config.projectId) throw new Error('missing');
        localStorage.setItem(LS_CONFIG, JSON.stringify(config));
        location.reload();
      } catch { toast(t('invalidConfig')); }
      break;
    }
    case 'google-login': googleLogin(); break;
    case 'email-login': emailAuth(false); break;
    case 'email-register': emailAuth(true); break;
    case 'logout': if (fb.auth) await fb.auth.signOut(); break;
    case 'import-cloud':
      if (ui.cloudUser) {
        meta.lastLocalHash = stateHash(state); // treat as not diverged: import wins
        const snap = await cloudDocRef(ui.cloudUser.uid).get().catch(() => null);
        if (snap && snap.exists) {
          importCloudState(sanitizeState(snap.data()), snap.data().updatedAtMs);
          toast(t('cloudImported'));
        }
      }
      break;
    case 'upload-local': await pushToCloud(true); toast(t('cloudUploaded')); break;
    case 'conflict-cloud': resolveConflict('cloud'); break;
    case 'conflict-merge': resolveConflict('merge'); break;
    case 'conflict-upload': resolveConflict('upload'); break;
    case 'ob-language':
      state.settings.language = el.dataset.code; persistLocal(); render(); break;
    case 'ob-next': ui.onboardingStep = Math.min(2, ui.onboardingStep + 1); render(); break;
    case 'ob-back': ui.onboardingStep = Math.max(0, ui.onboardingStep - 1); render(); break;
    case 'ob-skip-local':
      state.settings.onboarded = true;
      state.settings.cloudProvider = ui.cloudUser ? 'firebase' : 'local';
      saveState(); render(); maybePromptPendingInvite(); break;
  }
});

document.addEventListener('focusin', (event) => {
  if (event.target.id === 'amountInput') event.target.select();
});
document.addEventListener('input', (event) => {
  const id = event.target.id;
  if (id === 'descInput') ui.description = event.target.value;
  else if (id === 'amountInput') {
    const value = parseFloat(event.target.value);
    setAmountMajor(isFinite(value) ? value : 0);
    const display = document.getElementById('amountDigits');
    if (display) display.innerHTML = renderDigits();
    const clear = document.getElementById('clearAmountBtn');
    if (clear) clear.classList.toggle('show', ui.amountMinor > 0);
  }
  else if (id === 'filterSearch') { ui.filters.query = event.target.value; refreshListArea(); }
  else if (id === 'currencySearch') {
    ui.currencySearch = event.target.value;
    const rows = document.getElementById('currencyRows');
    if (rows) rows.innerHTML = currencyRowsHTML();
  }
  else if (id === 'authEmail') ui.authEmail = event.target.value;
  else if (id === 'authPassword') ui.authPassword = event.target.value;
  else if (id === 'configText') ui.configText = event.target.value;
  else if (id === 'importSettingsToo') ui.importSettingsToo = event.target.checked;
  else if (id === 'joinCodeInput') ui.joinCode = event.target.value;
  else if (id === 'createSharedCheck') ui.createSharedChecked = event.target.checked;
});
document.addEventListener('change', async (event) => {
  if (event.target.id === 'datePick' && event.target.value) {
    ui.selectedDate = event.target.value; render();
  }
  if (event.target.id === 'importFile' && event.target.files[0]) {
    const file = event.target.files[0];
    try {
      const text = await file.text();
      ui.importPreview = parseImportFile(text, file.name);
      ui.importSettingsToo = false;
      ui.modal = { type: 'import' };
      render();
    } catch {
      ui.importPreview = null;
      toast(t('invalidFile'));
    }
    event.target.value = '';
  }
});
document.addEventListener('submit', (event) => {
  event.preventDefault();
  if (event.target.id === 'addAccountForm') {
    const input = document.getElementById('newAccountName');
    if (ui.createSharedChecked) {
      if (!ui.cloudUser) { toast(t('shareNeedsLogin')); return; }
      createSharedAccount(input.value).then(acc => {
        if (acc) {
          ui.addAccountOpen = false; ui.createSharedChecked = false;
          ui.selectedAccountId = acc.id; render();
        }
      });
    } else {
      const acc = addAccount(input.value);
      if (acc) { ui.addAccountOpen = false; ui.selectedAccountId = acc.id; render(); }
    }
  }
  if (event.target.id === 'renameForm') {
    const accountId = ui.modal && ui.modal.accountId;
    const name = document.getElementById('renameInput').value.trim();
    if (name && isSharedKey(accountId)) {
      const ledger = findLedger(ledgerIdFromKey(accountId));
      if (ledger) {
        const dup = allAccounts().find(a => a.id !== accountId &&
          a.name.toLowerCase() === name.toLowerCase());
        if (dup) { toast(t('accountExists')); return; }
        ledger.name = name;
        for (const e of ledger.entries) e.accountName = name;
        saveLedger(ledger);
      }
    } else {
      const acc = state.accounts.find(a => a.id === accountId);
      if (acc && name) {
        const dup = allAccounts().find(a => a.id !== acc.id &&
          a.name.toLowerCase() === name.toLowerCase());
        if (dup) { toast(t('accountExists')); return; }
        acc.name = name;
        for (const e of state.entries) if (e.accountId === acc.id) e.accountName = name;
        saveState();
      }
    }
    ui.modal = null; render();
  }
  const descForm = event.target.closest('[data-desc-form]');
  if (descForm) {
    const located = locateEntry(descForm.dataset.descForm);
    if (located) {
      located.entry.description = descForm.querySelector('input').value.trim();
      located.entry.updatedAt = new Date().toISOString();
      if (located.ledger) saveLedger(located.ledger); else saveState();
    }
    ui.editingEntryId = null; render();
  }
  const amountForm = event.target.closest('[data-amount-form]');
  if (amountForm) {
    const located = locateEntry(amountForm.dataset.amountForm);
    const value = Number(amountForm.querySelector('input').value.replace(/,/g, ''));
    if (!located || !isFinite(value) || value <= 0) { toast(t('enterAmount')); return; }
    const factor = Math.pow(10, CURRENCIES[located.entry.currency].decimals);
    located.entry.amount = Math.round(value * factor) / factor;
    located.entry.updatedAt = new Date().toISOString();
    if (located.ledger) saveLedger(located.ledger); else saveState();
    ui.editingAmountId = null; render();
  }
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && (ui.editingEntryId || ui.editingAmountId)) {
    ui.editingEntryId = null; ui.editingAmountId = null; render();
  }
});
window.addEventListener('online', () => {
  if (ui.cloudUser) { ui.syncStatus = 'syncing'; renderSyncOnly(); scheduleCloudSave(); }
});
window.addEventListener('offline', () => {
  if (ui.cloudUser) { ui.syncStatus = 'offline'; renderSyncOnly(); }
});

/* Pointer interactions: slider, drag-to-account, long-press account */
function bindDynamic() {
  bindSlider();
  bindDragSources();
  bindAccountTiles();
}
function bindSlider() {
  const pill = document.getElementById('sliderPill');
  if (!pill || pill.dataset.bound) return;
  pill.dataset.bound = '1';
  let startY = 0, startMinor = 0, startTime = 0, active = false, moved = false;
  pill.addEventListener('pointerdown', (event) => {
    active = true; moved = false;
    startY = event.clientY; startMinor = ui.amountMinor; startTime = Date.now();
    pill.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  pill.addEventListener('pointermove', (event) => {
    if (!active) return;
    // Amount changes ONLY while the finger moves. Holding still = no
    // pointermove events = no change. Gain grows with displacement.
    const disp = startY - event.clientY; // up = positive
    if (Math.abs(disp) > 6) moved = true;
    const stepMinor = Math.round(CURRENCIES[ui.selectedCurrency].step *
      minorFactor(ui.selectedCurrency));
    const beyond = Math.max(0, Math.abs(disp) - 12); // dulled start
    const steps = Math.floor(Math.pow(beyond / 8, 1.8));
    const delta = Math.sign(disp) * steps * stepMinor;
    ui.amountMinor = Math.max(0, startMinor + delta);
    updateAmountUI();
    const deltaLine = document.getElementById('deltaLine');
    if (deltaLine) {
      const diffMajor = (ui.amountMinor - startMinor) / minorFactor(ui.selectedCurrency);
      deltaLine.textContent = diffMajor === 0 ? '' :
        (diffMajor > 0 ? '+' : '−') + formatMoney(Math.abs(diffMajor), ui.selectedCurrency);
    }
  });
  const finish = (event) => {
    if (!active) return;
    active = false;
    const deltaLine = document.getElementById('deltaLine');
    if (deltaLine) deltaLine.textContent = '';
    if (!moved && Date.now() - startTime < 400) {
      // Tap upper/lower half: ±1 unit.
      const rect = pill.getBoundingClientRect();
      const unit = minorFactor(ui.selectedCurrency);
      ui.amountMinor = Math.max(0, ui.amountMinor +
        (event.clientY < rect.top + rect.height / 2 ? unit : -unit));
      updateAmountUI();
    }
  };
  pill.addEventListener('pointerup', finish);
  pill.addEventListener('pointercancel', finish);
}
function bindDragSources() {
  document.querySelectorAll('[data-drag-source]').forEach(source => {
    if (source.dataset.bound) return;
    source.dataset.bound = '1';
    let startX = 0, startY = 0, dragging = false, ghost = null, active = false;
    source.addEventListener('pointerdown', (event) => {
      if (event.target.closest('button')) return; // digit arrows
      active = true; dragging = false;
      startX = event.clientX; startY = event.clientY;
    });
    source.addEventListener('pointermove', (event) => {
      if (!active) return;
      if (!dragging && Math.hypot(event.clientX - startX, event.clientY - startY) > 14) {
        if (ui.amountMinor <= 0) { active = false; return; }
        dragging = true;
        ghost = document.createElement('div');
        ghost.className = 'drag-ghost';
        ghost.textContent = formatMoney(amountMajor(), ui.selectedCurrency) +
          (ui.description.trim() ? ' · ' + ui.description.trim() : '');
        document.body.appendChild(ghost);
        if (navigator.vibrate) navigator.vibrate(10);
      }
      if (dragging && ghost) {
        ghost.style.left = event.clientX + 'px';
        ghost.style.top = event.clientY + 'px';
        document.querySelectorAll('.account-tile.drop-target')
          .forEach(el => el.classList.remove('drop-target'));
        const under = document.elementFromPoint(event.clientX, event.clientY);
        const tile = under && under.closest('[data-account-tile]');
        if (tile) tile.classList.add('drop-target');
        event.preventDefault();
      }
    });
    const finish = (event) => {
      if (!active) return;
      active = false;
      if (dragging) {
        ui.suppressClickUntil = Date.now() + 350;
        const under = document.elementFromPoint(event.clientX, event.clientY);
        const tile = under && under.closest('[data-account-tile]');
        if (ghost) ghost.remove();
        document.querySelectorAll('.account-tile.drop-target')
          .forEach(el => el.classList.remove('drop-target'));
        dragging = false;
        if (tile) saveEntry(tile.dataset.accountTile);
        // Drop outside: cancel, nothing saved.
      } else if (source.dataset.dragSource === 'amount') {
        const input = document.getElementById('amountInput');
        if (input) { input.focus(); input.select(); }
      }
    };
    source.addEventListener('pointerup', finish);
    source.addEventListener('pointercancel', finish);
  });
}
function bindAccountTiles() {
  document.querySelectorAll('[data-account-tile]').forEach(tile => {
    if (tile.dataset.bound) return;
    tile.dataset.bound = '1';
    let timer = null;
    tile.addEventListener('pointerdown', () => {
      timer = setTimeout(() => {
        ui.suppressClickUntil = Date.now() + 400;
        if (navigator.vibrate) navigator.vibrate(15);
        ui.modal = { type: 'account-menu', accountId: tile.dataset.accountTile };
        render();
      }, 550);
    });
    const clear = () => clearTimeout(timer);
    tile.addEventListener('pointerup', clear);
    tile.addEventListener('pointerleave', clear);
    tile.addEventListener('pointercancel', clear);
    tile.addEventListener('contextmenu', (event) => event.preventDefault());
  });
}

/* ---------------- Init ---------------- */
(function captureInviteFromUrl() {
  try {
    const code = normalizeInviteCode(new URLSearchParams(location.search).get('invite'));
    if (code) {
      setPendingInvite(code);
      const url = new URL(location.href);
      url.searchParams.delete('invite');
      history.replaceState(null, '', url.toString());
    }
  } catch { /* ignore */ }
})();
render();
maybePromptPendingInvite();
refreshRatesIfNeeded();
initFirebase();
if ('serviceWorker' in navigator) {
  // New version taking over -> reload once so the user sees it immediately.
  let swReloaded = false;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (swReloaded || !hadController) return;
    swReloaded = true;
    location.reload();
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').then(reg => {
      reg.update().catch(() => {});
      reg.addEventListener('updatefound', () => {
        const worker = reg.installing;
        if (worker) worker.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) {
            toast(t('updateReady'));
          }
        });
      });
    }).catch(err => console.warn('SW registration failed', err));
  });
}
