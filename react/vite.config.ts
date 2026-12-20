import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
// base './' so the build works at adrianmahk.github.io/expensesapp/ (project site)
// and inside the Capacitor WKWebView / Capgo OTA bundle (relative asset paths).
// __APP_VERSION__ is set by CI (1.0.<run number>) so the native app can tell
// whether ota/latest.json names a newer bundle; local builds use 1.0.0.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  define: {
    __APP_VERSION__: JSON.stringify(process.env.APP_VERSION || '1.0.0'),
  },
});
