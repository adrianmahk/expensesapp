import type { CapacitorConfig } from '@capacitor/cli';

// appId becomes the Apple Developer App ID / bundle identifier.
// It must match the App ID registered in the Apple Developer account
// before signing/TestFlight; changing it later means a new app record.
const config: CapacitorConfig = {
  appId: 'hk.adrianma.expenses',
  appName: '記帳',
  webDir: 'dist',
  plugins: {
    CapacitorUpdater: {
      // Manual OTA: the app itself checks ota/latest.json on GitHub Pages
      // (see src/native.ts). No Capgo cloud account involved.
      autoUpdate: 'off',
    },
  },
};

export default config;
