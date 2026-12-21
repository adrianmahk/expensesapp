// Native (Capacitor iOS) integration. Everything here is a no-op on the
// web/PWA build: Capacitor.isNativePlatform() is false in a browser, and
// the Capgo updater is only loaded dynamically on native.
import { Capacitor, registerPlugin } from '@capacitor/core';

export const isNative = (): boolean => Capacitor.isNativePlatform();

declare const __APP_VERSION__: string;
export const APP_VERSION: string =
  typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0';

const OTA_LATEST_URL = 'https://adrianmahk.github.io/expensesapp/ota/latest.json';

/** Numeric dotted-version compare: returns >0 if a is newer than b. */
function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map(n => parseInt(n, 10) || 0);
  const pb = b.split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d;
  }
  return 0;
}

let otaChecking = false;

/**
 * Manual Capgo OTA: fetch ota/latest.json from GitHub Pages, and if it
 * names a newer bundle, download it (sha256 checksum verified by the
 * plugin) and stage it with next() so it applies on the next app start.
 * Failures are silent — the current bundle keeps running.
 */
async function checkForOtaUpdate(): Promise<void> {
  if (!isNative() || otaChecking) return;
  otaChecking = true;
  try {
    const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
    const current = await CapacitorUpdater.current().catch(() => null);
    const currentVersion = current?.bundle?.version || APP_VERSION;
    const res = await fetch(OTA_LATEST_URL, { cache: 'no-store' });
    if (!res.ok) return;
    const latest = await res.json();
    if (!latest?.version || !latest?.url || !latest?.checksum) return;
    if (compareVersions(String(latest.version), currentVersion) <= 0) return;
    const bundle = await CapacitorUpdater.download({
      url: String(latest.url),
      version: String(latest.version),
      checksum: String(latest.checksum),
    });
    await CapacitorUpdater.next({ id: bundle.id });
  } catch (err) {
    console.warn('OTA update check failed', err);
  } finally {
    otaChecking = false;
  }
}

/** Manual update check (Settings 檢查更新): unlike the background check,
 *  which stages with next() for the next launch, this applies NOW —
 *  download then set(), which reloads the WebView into the new bundle.
 *  Also applies an already-staged bundle if one is waiting.
 *  onProgress gets 'checking' | 'downloading' | 'applying'.
 *  Resolves 'up-to-date' / 'error'; on success the JS context is
 *  destroyed by the reload, so it may never resolve. */
export async function manualOtaUpdate(
  onProgress?: (stage: string) => void,
): Promise<'up-to-date' | 'error'> {
  if (!isNative()) return 'error';
  try {
    onProgress?.('checking');
    const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
    const current = await CapacitorUpdater.current().catch(() => null);
    const currentVersion = current?.bundle?.version || APP_VERSION;
    const res = await fetch(OTA_LATEST_URL, { cache: 'no-store' });
    if (!res.ok) return 'error';
    const latest = await res.json();
    if (!latest?.version || !latest?.url || !latest?.checksum) return 'error';
    if (compareVersions(String(latest.version), currentVersion) <= 0) {
      // Maybe a newer bundle was already staged by the background check.
      const pending = await CapacitorUpdater.getNextBundle().catch(() => null);
      if (pending && compareVersions(pending.version, currentVersion) > 0) {
        onProgress?.('applying');
        await CapacitorUpdater.set({ id: pending.id });
      }
      return 'up-to-date';
    }
    onProgress?.('downloading');
    const bundle = await CapacitorUpdater.download({
      url: String(latest.url),
      version: String(latest.version),
      checksum: String(latest.checksum),
    });
    onProgress?.('applying');
    await CapacitorUpdater.set({ id: bundle.id }); // reloads immediately
    return 'up-to-date'; // unreachable in practice
  } catch (err) {
    console.warn('Manual OTA update failed', err);
    return 'error';
  }
}

/**
 * Call once after the app has rendered. Confirms the current bundle works
 * (prevents Capgo rollback), then checks for an OTA update now and each
 * time the app returns to the foreground.
 */
export function initNative(): void {
  if (!isNative()) return;
  document.documentElement.classList.add('native-app');
  import('@capgo/capacitor-updater')
    .then(({ CapacitorUpdater }) => CapacitorUpdater.notifyAppReady())
    .catch(err => console.warn('notifyAppReady failed', err));
  void checkForOtaUpdate();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void checkForOtaUpdate();
  });
}

/* ---------- Shortcut (App Intent) auth bridge ---------- */

// Implemented in Swift (ios/App/App/ShortcutAuthPlugin.swift): stores the
// Firebase refresh token in the iOS Keychain so the 「記一筆支出」 App
// Intent can write to Firestore in the background without opening the app.
interface ShortcutAuthPlugin {
  setAuth(options: {
    uid: string;
    refreshToken: string;
    apiKey: string;
    projectId: string;
    displayName?: string;
  }): Promise<void>;
  clearAuth(): Promise<void>;
}

const ShortcutAuth = registerPlugin<ShortcutAuthPlugin>('ShortcutAuth');

export function storeShortcutAuth(auth: {
  uid: string;
  refreshToken: string;
  apiKey: string;
  projectId: string;
  displayName?: string;
}): void {
  if (!isNative() || !auth.refreshToken) return;
  ShortcutAuth.setAuth(auth).catch(err =>
    console.warn('ShortcutAuth setAuth failed', err));
}

export function clearShortcutAuth(): void {
  if (!isNative()) return;
  ShortcutAuth.clearAuth().catch(err =>
    console.warn('ShortcutAuth clearAuth failed', err));
}

/* ---------- Native Google sign-in ---------- */

/**
 * Opens the native Google sign-in sheet (GoogleSignIn SDK via
 * @capacitor-firebase/authentication, skipNativeAuth) and returns the
 * tokens. The caller signs into the Firebase JS SDK with
 * GoogleAuthProvider.credential(idToken, accessToken), so the resulting
 * user/uid is exactly the same as web Google login.
 * Throws with a descriptive message if GoogleService-Info.plist in the
 * app bundle is still the placeholder (no real CLIENT_ID).
 */
const GOOGLE_STAGE_KEY = 'google-login-stage';

/** Diagnostic breadcrumb shown in Settings, so a screenshot tells where
 *  native Google sign-in stopped. */
export function recordGoogleStage(stage: string): void {
  try {
    localStorage.setItem(GOOGLE_STAGE_KEY,
      `${new Date().toISOString()} ${stage}`);
  } catch { /* storage unavailable */ }
}

export function lastGoogleStage(): string {
  try { return localStorage.getItem(GOOGLE_STAGE_KEY) || ''; }
  catch { return ''; }
}

export async function nativeGoogleSignIn(): Promise<{ idToken: string; accessToken: string | null }> {
  recordGoogleStage('starting');
  const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
  recordGoogleStage('plugin-loaded, sheet opening');
  let result;
  try {
    result = await Promise.race([
      FirebaseAuthentication.signInWithGoogle({ skipNativeAuth: true }),
      new Promise<never>((_, reject) => setTimeout(
        () => reject(new Error('Google sign-in timed out waiting for callback')), 120_000)),
    ]);
  } catch (err: any) {
    recordGoogleStage(`error: ${err?.code || err?.message || err}`);
    throw err;
  }
  recordGoogleStage('plugin-resolved');
  const idToken = result.credential?.idToken;
  if (!idToken) {
    recordGoogleStage('error: no idToken in result');
    throw new Error('Google sign-in returned no idToken');
  }
  return { idToken, accessToken: result.credential?.accessToken ?? null };
}

/** Clears the native Google session so the account picker shows next time. */
export function nativeGoogleSignOut(): void {
  if (!isNative()) return;
  import('@capacitor-firebase/authentication')
    .then(({ FirebaseAuthentication }) => FirebaseAuthentication.signOut())
    .catch(() => { /* best effort */ });
}
