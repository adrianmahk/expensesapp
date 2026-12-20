/// <reference types="@capacitor-firebase/authentication" />
import type { CapacitorConfig } from '@capacitor/cli';

// appId becomes the Apple Developer App ID / bundle identifier.
// It must match the App ID registered in the Apple Developer account
// before signing/TestFlight; changing it later means a new app record.
const config: CapacitorConfig = {
  appId: 'hk.adrianma.expenses',
  appName: '記帳',
  webDir: 'dist',
  experimental: {
    ios: {
      spm: {
        // Required by @capacitor-firebase/authentication package traits.
        swiftToolsVersion: '6.1',
        packageTraits: {
          // Link the GoogleSignIn SDK (not included by default).
          '@capacitor-firebase/authentication': ['Google'],
        },
      },
    },
  },
  plugins: {
    CapacitorUpdater: {
      // Manual OTA: the app itself checks ota/latest.json on GitHub Pages
      // (see src/native.ts). No Capgo cloud account involved.
      autoUpdate: 'off',
    },
    FirebaseAuthentication: {
      // Native Google sheet returns tokens; the Firebase JS SDK does the
      // actual sign-in (signInWithCredential) so uid/data/Keychain logic
      // is identical to web and email login.
      skipNativeAuth: true,
      providers: ['google.com'],
    },
  },
};

export default config;
