// Firebase 設定 — 將 null 換成你喺 Firebase Console 攞到嘅 firebaseConfig。
// 未填之前，app 會以本地模式（localStorage）完整運作。
//
// 例子：
// window.FIREBASE_CONFIG = {
//   apiKey: "AIza...",
//   authDomain: "your-project.firebaseapp.com",
//   projectId: "your-project",
//   storageBucket: "your-project.firebasestorage.app",
//   messagingSenderId: "1234567890",
//   appId: "1:1234567890:web:abcdef"
// };
//
// 注意：apiKey 唔係密碼，可以公開放喺 GitHub；真正嘅保安係靠
// Firestore Security Rules（見 firestore.rules）同 Authentication。
// 千祈唔好將 service account 私鑰（private key JSON）放上 GitHub。
window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyBYXe07K7XcmoFNxL5p5xMP4EC7Oh_rMLg",
  authDomain: "expensesapp-c7848.firebaseapp.com",
  projectId: "expensesapp-c7848",
  storageBucket: "expensesapp-c7848.firebasestorage.app",
  messagingSenderId: "587870730177",
  appId: "1:587870730177:web:ad86b14e2597bdbfebe140"
};
