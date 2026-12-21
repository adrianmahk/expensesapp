import { useEffect, useReducer, useRef } from 'react';
import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth, initializeAuth, indexedDBLocalPersistence, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signInWithCredential,
  signInWithEmailAndPassword, createUserWithEmailAndPassword, sendEmailVerification, signOut, User,
} from 'firebase/auth';
import {
  getFirestore, doc, collection, query, where, getDoc, getDocs, setDoc, updateDoc,
  deleteDoc, onSnapshot, runTransaction, writeBatch, serverTimestamp, Timestamp,
  arrayUnion, arrayRemove, deleteField, enableIndexedDbPersistence, Firestore,
} from 'firebase/firestore';
import { FIREBASE_CONFIG } from './firebaseConfig';
import { APP_VERSION, clearShortcutAuth, isNative, lastGoogleStage, manualOtaUpdate, nativeGoogleSignIn, nativeGoogleSignOut, recordGoogleStage, storeShortcutAuth } from './native';
import {
  CURRENCIES, CURRENCY_CODES, I18N, LANGUAGES, AccountView, AppState, Entry,
  ImportPreview, Ledger, LS_CONFIG, LS_META, LS_PENDING_INVITE, LS_STATE,
  addDays, buildExportCSV, buildExportJSON, currencyName, deviceId, download,
  entryTimeText, formatMoney, generateInviteCode, localeOf, minorFactor,
  diffEntries, entryHashMap, mergeRemoteEntries, normalizeInviteCode,
  parseConfigText, parseImportFile, sanitizeEntry, sanitizeLedger,
  contentHash, decideSync, isSettled, sanitizeState, settledTotalsByCurrency, stateHash, todayHK, totalsByCurrency, uid,
} from './lib';

/* Muse-version design tokens as Tailwind classes (CSS vars in index.css). */
const C = {
  card: 'bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-4 my-3',
  btn: 'border border-[var(--border)] bg-[var(--surface)] rounded-2xl px-4 py-3.5 font-semibold text-base',
  btnPrimary: 'border border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)] rounded-2xl px-4 py-3.5 font-semibold text-base',
  btnDanger: 'border border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger)] rounded-2xl px-4 py-3.5 font-semibold text-base',
  btnBlock: 'w-full my-1.5',
  input: 'w-full border border-[var(--border)] bg-[var(--surface)] rounded-2xl px-4 py-3 text-base my-1.5 outline-none focus:border-[var(--accent)]',
  muted: 'text-[var(--dim)]',
  small: 'text-sm',
  iconBtn: 'w-11 h-11 rounded-full border border-[var(--border)] bg-[var(--surface)] text-xl leading-none grid place-items-center shrink-0',
  optionRow: 'flex items-center justify-between gap-2.5 py-3 px-0.5 border-b border-[var(--border)] w-full bg-transparent text-left last:border-b-0',
  linkBtn: 'border-0 bg-transparent text-[var(--accent)] font-bold py-1.5 px-0.5',
  chip: 'border border-[var(--border)] bg-[var(--surface)] rounded-full px-3.5 py-1.5 text-sm font-medium text-[var(--dim)]',
  chipSel: 'border border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)] rounded-full px-3.5 py-1.5 text-sm font-medium',
};

interface Ui {
  tab: string; page: string; selectedCurrency: string; selectedAccountId: string | null;
  amountMinor: number; amountText: string | null; description: string; addAccountOpen: boolean; selectedDate: string;
  filters: { accounts: Set<string>; currencies: Set<string>; query: string };
  editingEntryId: string | null; editingAmountId: string | null; editingTimeId: string | null;
  modal: any; onboardingStep: number; currencySearch: string;
  authEmail: string; authPassword: string; configText: string;
  importPreview: ImportPreview | null; importSettingsToo: boolean;
  syncStatus: string; cloudUser: { uid: string; email: string | null; displayName: string | null; emailVerified: boolean } | null;
  conflict: any; loginIntent: boolean; suppressClickUntil: number;
  joinCode: string; invites: any[]; latestInvite: any;
  createSharedChecked: boolean; pendingInvite: string | null; pickerAddOpen: boolean; returnToPicker: boolean;
  deltaText: string; toast: string; updateStage: string;
  draggingAmount: boolean;
  settleSelectMode: boolean; settleSelected: Set<string>;
  toastAction: { label: string; onClick: () => void } | null;
}

export default function App() {
  const [, bump] = useReducer(x => x + 1, 0);
  const stateRef = useRef<AppState>((() => {
    try { return sanitizeState(JSON.parse(localStorage.getItem(LS_STATE) || 'null')); }
    catch { return sanitizeState(null); }
  })());
  const metaRef = useRef<any>((() => {
    try { return JSON.parse(localStorage.getItem(LS_META) || '{}') || {}; } catch { return {}; }
  })());
  const ledgersRef = useRef<Ledger[]>([]);
  const uiRef = useRef<Ui>({
    tab: 'entry', page: 'main',
    selectedCurrency: stateRef.current.settings.mainCurrency,
    selectedAccountId: null, amountMinor: 0, amountText: null, description: '',
    addAccountOpen: false, selectedDate: todayHK(),
    filters: { accounts: new Set(), currencies: new Set(), query: '' },
    editingEntryId: null, editingAmountId: null, editingTimeId: null, modal: null, onboardingStep: 0,
    currencySearch: '', authEmail: '', authPassword: '', configText: '',
    importPreview: null, importSettingsToo: false, syncStatus: 'local',
    cloudUser: null, conflict: null, loginIntent: false, suppressClickUntil: 0,
    joinCode: '', invites: [], latestInvite: null, createSharedChecked: false,
    pendingInvite: localStorage.getItem(LS_PENDING_INVITE) || null, pickerAddOpen: false, returnToPicker: false,
    deltaText: '', toast: '', updateStage: '', draggingAmount: false,
    settleSelectMode: false, settleSelected: new Set(), toastAction: null,
  });
  const fbRef = useRef<{ db: Firestore | null; ready: boolean; saveTimer: any; unsub: any; ledgerUnsub: any;
    entriesUnsub: any; ledgerEntriesUnsubs: Map<string, any>;
    syncedPersonal: Map<string, string>; syncedLedgers: Map<string, Map<string, string>>;
    cloudReady: boolean; migratingLedgers: Set<string> }>({
    db: null, ready: false, saveTimer: null, unsub: null, ledgerUnsub: null,
    entriesUnsub: null, ledgerEntriesUnsubs: new Map(),
    syncedPersonal: new Map(), syncedLedgers: new Map(),
    cloudReady: false, migratingLedgers: new Set(),
  });
  const toastTimer = useRef<any>(null);

  const state = stateRef.current;
  const ui = uiRef.current;
  const ledgers = ledgersRef.current;

  const t = (key: string, vars?: Record<string, any>): string => {
    const lang = I18N[state.settings.language] || I18N.yue;
    let str = lang[key] || I18N.yue[key] || key;
    if (vars) for (const k in vars) str = str.replace('{' + k + '}', String(vars[k]));
    return str;
  };
  const toast = (msg: string, ms = 2400, action?: { label: string; onClick: () => void }) => {
    ui.toast = msg; ui.toastAction = action || null; bump();
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => { ui.toast = ''; ui.toastAction = null; bump(); }, ms);
  };
  const saveMeta = () => localStorage.setItem(LS_META, JSON.stringify(metaRef.current));
  const persistLocal = () => localStorage.setItem(LS_STATE, JSON.stringify(stateRef.current));
  const saveState = () => { persistLocal(); scheduleCloudSave(); bump(); };

  /* ---------- shared accounts helpers ---------- */
  const sharedKey = (id: string) => 'shared:' + id;
  const isSharedKey = (k: any) => typeof k === 'string' && k.startsWith('shared:');
  const ledgerIdFromKey = (k: string) => isSharedKey(k) ? k.slice(7) : null;
  const findLedger = (id: string | null) => ledgersRef.current.find(l => l.id === id) || null;
  const myDisplayName = () => ui.cloudUser
    ? (ui.cloudUser.displayName || ui.cloudUser.email || t('you')) : t('you');
  const needsVerification = () => !!ui.cloudUser && !ui.cloudUser.emailVerified;
  const allAccounts = (): AccountView[] => [
    ...state.accounts.map(a => ({ id: a.id, name: a.name, shared: false })),
    ...ledgers.map(l => ({
      id: sharedKey(l.id), name: l.name, shared: true, ledgerId: l.id,
      ownerUid: l.ownerUid, memberCount: (l.memberUids || []).length,
    })),
  ];
  const findAccount = (key: string | null) => allAccounts().find(a => a.id === key) || null;
  const allEntries = (): Entry[] => {
    const shared: Entry[] = [];
    for (const ledger of ledgers) {
      for (const e of ledger.entries) {
        shared.push({ ...e, accountId: sharedKey(ledger.id), accountName: ledger.name, sharedLedgerId: ledger.id });
      }
    }
    return [...state.entries, ...shared];
  };
  const locateEntry = (entryId: string) => {
    const personal = state.entries.find(e => e.id === entryId);
    if (personal) return { entry: personal, ledger: null as Ledger | null };
    for (const ledger of ledgers) {
      const entry = ledger.entries.find(e => e.id === entryId);
      if (entry) return { entry, ledger };
    }
    return null;
  };
  const accountDisplayName = (entry: Entry): string => {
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
  };

  /* ---------- FX ---------- */
  const ratePerUSD = (code: string) => {
    const saved = state.fx && state.fx.rates && state.fx.rates[code];
    return (typeof saved === 'number' && saved > 0) ? saved : CURRENCIES[code].rate;
  };
  const convertAmount = (amount: number, from: string, to: string) =>
    from === to ? amount : amount / ratePerUSD(from) * ratePerUSD(to);
  const rateLineText = () => {
    const sel = ui.selectedCurrency, main = state.settings.mainCurrency;
    const datePart = state.fx && state.fx.date
      ? t('rateUpdated', { date: state.fx.date.slice(5).replace('-', '/').replace(/^0/, '').replace('/0', '/') }) : '';
    if (sel === main) return datePart;
    const perMain = convertAmount(1, main, sel);
    const ratePart = perMain >= 1
      ? `1 ${CURRENCIES[main].label} ≈ ${formatMoney(perMain, sel)}`
      : `1 ${CURRENCIES[sel].label} ≈ ${formatMoney(convertAmount(1, sel, main), main)}`;
    return datePart ? `${ratePart} · ${datePart}` : ratePart;
  };


  /* ---------- account prefs / stats / sorting ---------- */
  const accPref = (id: string) => (state.settings.accountPrefs || {})[id] || {};
  const isFav = (id: string) => accPref(id).fav !== false;
  const setAccPref = (id: string, patch: { fav?: boolean; order?: number }) => {
    if (!state.settings.accountPrefs) state.settings.accountPrefs = {};
    state.settings.accountPrefs[id] = { ...accPref(id), ...patch };
    persistLocal(); scheduleCloudSave(); bump();
  };
  interface AccStats {
    today: [string, number][]; month: [string, number][]; total: [string, number][];
    todayMain: number; monthMain: number; totalMain: number; last: string;
    /** This month's per-day spend converted to main currency, index 0 = day 1. */
    dailyMain: number[];
    /** Shared heatmap scale: max dailyMain across ALL accounts this month. */
    heatMax: number;
  }
  const accountStats = (entriesAll: Entry[]): Map<string, AccStats> => {
    const today = todayHK(); const monthPrefix = today.slice(0, 7);
    const main = state.settings.mainCurrency;
    const map = new Map<string, AccStats>();
    const blank = (): AccStats => ({ today: [], month: [], total: [], todayMain: 0, monthMain: 0, totalMain: 0, last: '', dailyMain: new Array(31).fill(0), heatMax: 0 });
    const buckets = new Map<string, { today: Entry[]; month: Entry[]; total: Entry[] }>();
    for (const e of entriesAll) {
      if (!e.accountId) continue;
      if (!buckets.has(e.accountId)) buckets.set(e.accountId, { today: [], month: [], total: [] });
      const b = buckets.get(e.accountId)!;
      b.total.push(e);
      if (e.date.startsWith(monthPrefix)) b.month.push(e);
      if (e.date === today) b.today.push(e);
      const st = map.get(e.accountId) || blank();
      if (!isSettled(e)) { // settled （找數） never counts in totals/chart
        const inMain = convertAmount(e.amount, e.currency, main);
        st.totalMain += inMain;
        if (e.date.startsWith(monthPrefix)) {
          st.monthMain += inMain;
          const day = parseInt(e.date.slice(8, 10), 10);
          if (day >= 1 && day <= 31) st.dailyMain[day - 1] += inMain;
        }
        if (e.date === today) st.todayMain += inMain;
      }
      const stamp = e.createdAt || e.date;
      if (stamp > st.last) st.last = stamp;
      map.set(e.accountId, st);
    }
    // One shared scale for every account's heatmap, so colours compare
    // across accounts: the biggest single-day total (main currency).
    let heatMax = 0;
    for (const st of map.values())
      for (const v of st.dailyMain) if (v > heatMax) heatMax = v;
    for (const st of map.values()) st.heatMax = heatMax;
    for (const [id, b] of buckets) {
      const st = map.get(id)!;
      st.today = totalsByCurrency(b.today);
      st.month = totalsByCurrency(b.month);
      st.total = totalsByCurrency(b.total);
    }
    return map;
  };
  const emptyStats = (): AccStats => ({ today: [], month: [], total: [], todayMain: 0, monthMain: 0, totalMain: 0, last: '', dailyMain: new Array(31).fill(0), heatMax: 0 });
  const formatTotals = (totals: [string, number][]): string => {
    if (!totals.length) return formatMoney(0, state.settings.mainCurrency);
    const main = state.settings.mainCurrency;
    const sorted = [...totals].sort((a, b) =>
      (a[0] === main ? -1 : b[0] === main ? 1 : a[0].localeCompare(b[0])));
    return sorted.map(([c, amt]) => formatMoney(amt, c)).join(' · ');
  };
  const sortedAccounts = (list: AccountView[], stats: Map<string, AccStats>): AccountView[] => {
    const mode = state.settings.accountSort || 'custom';
    const idx = new Map(allAccounts().map((a, i) => [a.id, i]));
    const customKey = (a: AccountView) => {
      const o = accPref(a.id).order;
      return typeof o === 'number' ? o : 10000 + (idx.get(a.id) || 0);
    };
    const st = (a: AccountView) => stats.get(a.id) || emptyStats();
    return [...list].sort((a, b) => {
      switch (mode) {
        case 'name': return a.name.localeCompare(b.name);
        case 'today': return st(b).todayMain - st(a).todayMain || customKey(a) - customKey(b);
        case 'month': return st(b).monthMain - st(a).monthMain || customKey(a) - customKey(b);
        case 'total': return st(b).totalMain - st(a).totalMain || customKey(a) - customKey(b);
        case 'recent': return st(b).last.localeCompare(st(a).last) || customKey(a) - customKey(b);
        default: return customKey(a) - customKey(b);
      }
    });
  };
  const moveAccount = (id: string, dir: number, stats: Map<string, AccStats>) => {
    // Reorder within the full custom-ordered list, then persist explicit orders.
    const prevSort = state.settings.accountSort;
    state.settings.accountSort = 'custom';
    const ordered = sortedAccounts(allAccounts(), stats);
    state.settings.accountSort = prevSort;
    const i = ordered.findIndex(a => a.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= ordered.length) return;
    [ordered[i], ordered[j]] = [ordered[j], ordered[i]];
    if (!state.settings.accountPrefs) state.settings.accountPrefs = {};
    ordered.forEach((a, n) => {
      state.settings.accountPrefs[a.id] = { ...accPref(a.id), order: n };
    });
    persistLocal(); scheduleCloudSave(); bump();
  };

  const reorderAccounts = (idsInOrder: string[]) => {
    if (!state.settings.accountPrefs) state.settings.accountPrefs = {};
    idsInOrder.forEach((id, n) => {
      state.settings.accountPrefs[id] = { ...accPref(id), order: n };
    });
    state.settings.accountSort = 'custom';
    persistLocal(); scheduleCloudSave(); bump();
  };

  /* ---------- amount ---------- */
  const amountMajor = () => ui.amountMinor / minorFactor(ui.selectedCurrency);
  const setAmountMajor = (major: number, code?: string) => {
    const c = code || ui.selectedCurrency;
    const rounded = CURRENCIES[c].decimals === 0 ? Math.round(major) : Math.round(major * 100) / 100;
    ui.amountMinor = Math.max(0, Math.round(rounded * minorFactor(c)));
  };
  const digitModel = () => {
    const decimals = CURRENCIES[ui.selectedCurrency].decimals;
    const minInt = decimals === 0 ? 4 : 3;
    const minorStr = String(ui.amountMinor);
    const intPartRaw = decimals === 0 ? minorStr : minorStr.slice(0, -2) || '0';
    const decPart = decimals === 0 ? '' : minorStr.padStart(3, '0').slice(-2);
    const intPart = intPartRaw.padStart(minInt, '0');
    const totalDigits = intPart.length + decPart.length;
    const all = intPart + decPart;
    let seenNonZero = false;
    const digits = [...all].map((ch, i) => {
      const d = Number(ch);
      if (d !== 0) seenNonZero = true;
      return {
        digit: d, place: Math.pow(10, totalDigits - 1 - i),
        leading: !seenNonZero, isDecimalStart: i === intPart.length,
      };
    });
    return { digits, decimals };
  };
  const digitStep = (place: number, dir: number) => {
    // Arrow moves the total by that place value, with carry/borrow
    // (e.g. $10.00 minus the cent place becomes $9.99).
    ui.amountMinor = Math.max(0, ui.amountMinor + dir * place);
    ui.amountText = null;
    bump();
  };
  const selectCurrency = (code: string) => {
    if (code === ui.selectedCurrency) return;
    const major = amountMajor();
    const converted = major > 0 ? convertAmount(major, ui.selectedCurrency, code) : 0;
    ui.selectedCurrency = code;
    setAmountMajor(converted, code);
    bump();
  };

  /* ---------- business logic ---------- */
  const saveEntry = (accountId: string | null): boolean => {
    if (ui.amountMinor <= 0) { toast(t('enterAmount')); return false; }
    const acc = accountId ? findAccount(accountId) : null;
    const now = new Date().toISOString();
    const entry: Entry = {
      id: uid(), amount: amountMajor(), currency: ui.selectedCurrency,
      accountId: acc ? acc.id : null, accountName: acc ? acc.name : null,
      description: ui.description.trim(), date: todayHK(),
      createdAt: now, updatedAt: now,
      createdByUid: ui.cloudUser ? ui.cloudUser.uid : null,
      createdByName: ui.cloudUser ? myDisplayName() : null,
    };
    if (acc && acc.shared) {
      const ledger = findLedger(acc.ledgerId!);
      if (!ledger) return false;
      ledger.entries.push({ ...entry, accountId: ledger.id });
      saveLedger(ledger);
    } else {
      state.entries.push(entry);
      persistLocal(); scheduleCloudSave();
    }
    ui.amountMinor = 0; ui.description = '';
    // Selection state is only changed by single-tapping an account tile.
    // Drag-and-drop saving (and the save button) must not change it.
    toast(t('saved'));
    bump();
    return true;
  };
  const addAccount = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const existing = allAccounts().find(a => a.name.toLowerCase() === trimmed.toLowerCase());
    if (existing) { toast(t('accountExists')); return existing; }
    const acc = { id: uid(), name: trimmed, createdAt: new Date().toISOString() };
    state.accounts.push(acc);
    persistLocal(); scheduleCloudSave();
    return { id: acc.id, name: acc.name, shared: false } as AccountView;
  };
  const toggleCurrency = (code: string) => {
    const enabled = state.settings.enabledCurrencies;
    if (enabled.includes(code)) {
      if (code === state.settings.mainCurrency) { toast(t('cannotRemoveMain')); return; }
      state.settings.enabledCurrencies = enabled.filter(c => c !== code);
      if (ui.selectedCurrency === code) ui.selectedCurrency = state.settings.mainCurrency;
    } else enabled.push(code);
    saveState();
  };
  const setMainCurrency = (code: string) => {
    state.settings.mainCurrency = code;
    if (!state.settings.enabledCurrencies.includes(code)) state.settings.enabledCurrencies.push(code);
    saveState();
  };

  /* ---------- import merge ---------- */
  const mergeData = (incoming: AppState, includeSettings: boolean) => {
    let addedAccounts = 0, addedEntries = 0;
    const idMap = new Map<string, string>();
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
      if (copy.accountId && idMap.has(copy.accountId)) copy.accountId = idMap.get(copy.accountId)!;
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
  };
  const doImport = (mode: string) => {
    const p = ui.importPreview;
    if (!p) return;
    let result;
    if (mode === 'replace') {
      const keepOnboarded = state.settings.onboarded;
      const keepSettings = state.settings;
      const fx = state.fx;
      stateRef.current = sanitizeState(p.data);
      if (!p.hasSettings) stateRef.current.settings = keepSettings;
      stateRef.current.settings.onboarded = keepOnboarded || stateRef.current.settings.onboarded;
      stateRef.current.fx = fx;
      ui.selectedCurrency = stateRef.current.settings.mainCurrency;
      ui.selectedAccountId = null;
      result = { addedAccounts: stateRef.current.accounts.length, addedEntries: stateRef.current.entries.length };
    } else {
      result = mergeData(p.data, ui.importSettingsToo && p.hasSettings);
    }
    ui.importPreview = null; ui.modal = null;
    persistLocal(); scheduleCloudSave();
    toast(t('imported', { entries: result.addedEntries, accounts: result.addedAccounts }));
    bump();
  };

  /* ---------- Firebase ---------- */
  const getFirebaseConfig = (): any => {
    if (FIREBASE_CONFIG && (FIREBASE_CONFIG as any).apiKey) return FIREBASE_CONFIG;
    try {
      const saved = JSON.parse(localStorage.getItem(LS_CONFIG) || 'null');
      if (saved && saved.apiKey) return saved;
    } catch { /* ignore */ }
    return null;
  };
  const cloudDocRef = (uidValue: string) =>
    doc(fbRef.current.db!, 'users', uidValue, 'state', 'app');
  const personalEntriesCol = (uidValue: string) =>
    collection(fbRef.current.db!, 'users', uidValue, 'entries');
  const ledgerEntriesCol = (ledgerId: string) =>
    collection(fbRef.current.db!, 'ledgers', ledgerId, 'entries');
  const entryDocData = (e: Entry) => ({
    amount: e.amount, currency: e.currency, description: e.description,
    accountId: e.accountId, accountName: e.accountName, date: e.date,
    createdAt: e.createdAt, updatedAt: e.updatedAt,
    createdByUid: e.createdByUid, createdByName: e.createdByName,
    settledAt: e.settledAt || null,
    updatedAtMs: Date.now(),
  });
  const batchWriteEntries = async (
    colRef: ReturnType<typeof collection>, upserts: Entry[], deletes: string[]) => {
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [
      ...upserts.map(e => (batch: ReturnType<typeof writeBatch>) =>
        batch.set(doc(colRef, e.id), entryDocData(e), { merge: true })),
      ...deletes.map(id => (batch: ReturnType<typeof writeBatch>) =>
        batch.delete(doc(colRef, id))),
    ];
    for (let i = 0; i < ops.length; i += 450) {
      const batch = writeBatch(fbRef.current.db!);
      ops.slice(i, i + 450).forEach(op => op(batch));
      await batch.commit();
    }
  };
  const scheduleCloudSave = () => {
    const fb = fbRef.current;
    if (!fb.ready || !ui.cloudUser || ui.conflict || needsVerification()) return;
    if (stateRef.current.settings.cloudProvider !== 'firebase') return;
    clearTimeout(fb.saveTimer);
    fb.saveTimer = setTimeout(() => pushToCloud(false), 800);
  };
  const pushToCloud = async (explicit: boolean) => {
    const fb = fbRef.current;
    // Never write before login+migration finished: writing the small state
    // doc early could clear the legacy entries array before it is migrated.
    if (!fb.ready || !fb.cloudReady || !ui.cloudUser || needsVerification()) return;
    ui.syncStatus = navigator.onLine ? 'syncing' : 'offline'; bump();
    try {
      const diff = diffEntries(stateRef.current.entries, fb.syncedPersonal);
      await batchWriteEntries(personalEntriesCol(ui.cloudUser.uid), diff.upserts, diff.deletes);
      fb.syncedPersonal = entryHashMap(stateRef.current.entries);
      const writtenAtMs = Date.now();
      await setDoc(cloudDocRef(ui.cloudUser.uid), {
        accounts: stateRef.current.accounts, entries: [],
        entriesMigrated: true, schemaVersion: 2,
        settings: stateRef.current.settings, deviceId,
        updatedAtMs: writtenAtMs, updatedAt: serverTimestamp(),
      });
      metaRef.current.uid = ui.cloudUser.uid;
      metaRef.current.lastLocalHash = stateHash(stateRef.current);
      metaRef.current.baselineHash = contentHash(stateRef.current);
      metaRef.current.lastCloudUpdatedAtMs = writtenAtMs;
      saveMeta();
      ui.syncStatus = 'synced';
    } catch (err) {
      console.warn('Cloud save failed', err);
      ui.syncStatus = navigator.onLine ? 'error' : 'offline';
      if (explicit) toast(t('syncError'));
    }
    bump();
  };
  const localHasData = () => state.accounts.length > 0 || state.entries.length > 0;
  const importCloudState = (cloudState: AppState, updatedAtMs?: number) => {
    const fx = stateRef.current.fx;
    stateRef.current = sanitizeState(cloudState);
    stateRef.current.settings.onboarded = true;
    stateRef.current.settings.cloudProvider = 'firebase';
    stateRef.current.fx = fx;
    ui.selectedCurrency = stateRef.current.settings.mainCurrency;
    ui.selectedAccountId = null; ui.amountMinor = 0; ui.description = '';
    persistLocal();
    metaRef.current.uid = ui.cloudUser ? ui.cloudUser.uid : metaRef.current.uid;
    metaRef.current.lastLocalHash = stateHash(stateRef.current);
    metaRef.current.baselineHash = contentHash(stateRef.current);
    if (updatedAtMs) metaRef.current.lastCloudUpdatedAtMs = updatedAtMs;
    saveMeta();
    ui.syncStatus = 'synced';
    bump();
  };
  const maybePromptPendingInvite = () => {
    if (ui.pendingInvite && ui.cloudUser && stateRef.current.settings.onboarded && !ui.conflict && !ui.modal) {
      beginJoin(ui.pendingInvite);
    }
  };
  const subscribeEntries = (uidValue: string) => {
    if (fbRef.current.entriesUnsub) fbRef.current.entriesUnsub();
    fbRef.current.entriesUnsub = onSnapshot(personalEntriesCol(uidValue), snap => {
      if (ui.conflict || !fbRef.current.cloudReady) return;
      const remote = snap.docs
        .map(d => sanitizeEntry({ ...d.data(), id: d.id }))
        .filter(Boolean) as Entry[];
      const merged = mergeRemoteEntries(
        stateRef.current.entries, remote, fbRef.current.syncedPersonal);
      fbRef.current.syncedPersonal = entryHashMap(remote);
      const changed = JSON.stringify(merged) !== JSON.stringify(stateRef.current.entries);
      stateRef.current.entries = merged;
      if (changed) { persistLocal(); bump(); }
      // Pending local edits (kept by the merge) still need pushing.
      if (diffEntries(merged, fbRef.current.syncedPersonal).upserts.length ||
          diffEntries(merged, fbRef.current.syncedPersonal).deletes.length) {
        scheduleCloudSave();
      }
    }, err => console.warn('Entries listen failed', err));
  };
  const subscribeCloud = (uidValue: string) => {
    maybePromptPendingInvite();
    if (fbRef.current.unsub) fbRef.current.unsub();
    fbRef.current.unsub = onSnapshot(cloudDocRef(uidValue), snap => {
      if (!snap.exists() || ui.conflict) return;
      const data: any = snap.data();
      if (data.deviceId === deviceId) {
        metaRef.current.lastCloudUpdatedAtMs = data.updatedAtMs;
        metaRef.current.lastLocalHash = stateHash(stateRef.current);
        saveMeta();
        if (ui.syncStatus !== 'synced') { ui.syncStatus = 'synced'; bump(); }
        return;
      }
      if (data.updatedAtMs && data.updatedAtMs === metaRef.current.lastCloudUpdatedAtMs) return;
      // State doc now carries accounts/settings only; entries come from the
      // entries collection subscription. Legacy array (unmigrated other
      // device) is merged in by id so nothing is hidden.
      const cloudState = sanitizeState(data);
      const legacy = cloudState.entries;
      const byId = new Map(stateRef.current.entries.map(e => [e.id, e]));
      legacy.forEach(e => { if (!byId.has(e.id)) byId.set(e.id, e); });
      cloudState.entries = [...byId.values()];
      const baseline = metaRef.current.uid === uidValue
        ? (metaRef.current.baselineHash || null) : null;
      const decision = decideSync(stateRef.current, cloudState, baseline);
      if (decision === 'equal') {
        // Same content (e.g. other device just opened the app): adopt
        // silently, refresh baseline, no prompt and no write-back.
        metaRef.current.uid = uidValue;
        metaRef.current.baselineHash = contentHash(stateRef.current);
        metaRef.current.lastLocalHash = stateHash(stateRef.current);
        metaRef.current.lastCloudUpdatedAtMs = data.updatedAtMs;
        saveMeta();
        if (ui.syncStatus !== 'synced') { ui.syncStatus = 'synced'; bump(); }
      } else if (decision === 'local') {
        scheduleCloudSave();
      } else if (decision === 'conflict' && localHasData()) {
        ui.conflict = { cloudState, updatedAtMs: data.updatedAtMs };
        bump();
      } else {
        importCloudState(cloudState, data.updatedAtMs);
      }
    }, err => {
      console.warn('Cloud listen failed', err);
      ui.syncStatus = navigator.onLine ? 'error' : 'offline'; bump();
    });
    subscribeEntries(uidValue);
  };
  // One-time, idempotent migration: legacy entries[] -> entries collection.
  // Legacy array is cleared only after every entry doc is verified present.
  const migratePersonalEntries = async (uidValue: string, data: any): Promise<Entry[]> => {
    const legacy = sanitizeState(data).entries;
    const colRef = personalEntriesCol(uidValue);
    let docs = (await getDocs(colRef)).docs
      .map(d => sanitizeEntry({ ...d.data(), id: d.id })).filter(Boolean) as Entry[];
    if (legacy.length && !data.entriesMigrated) {
      const have = new Set(docs.map(e => e.id));
      const missing = legacy.filter(e => !have.has(e.id));
      if (missing.length) await batchWriteEntries(colRef, missing, []);
      docs = (await getDocs(colRef)).docs
        .map(d => sanitizeEntry({ ...d.data(), id: d.id })).filter(Boolean) as Entry[];
      const nowHave = new Set(docs.map(e => e.id));
      if (!legacy.every(e => nowHave.has(e.id))) {
        throw new Error('migration-verify-failed');
      }
      await updateDoc(cloudDocRef(uidValue), {
        entries: [], entriesMigrated: true, schemaVersion: 2,
        updatedAtMs: Date.now(), updatedAt: serverTimestamp(), deviceId,
      });
    }
    const byId = new Map(docs.map(e => [e.id, e]));
    legacy.forEach(e => { if (!byId.has(e.id)) byId.set(e.id, e); });
    return [...byId.values()];
  };
  const handleCloudLogin = async (uidValue: string) => {
    ui.syncStatus = 'syncing'; bump();
    fbRef.current.cloudReady = false;
    let snap;
    let cloudEntries: Entry[] = [];
    try {
      snap = await getDoc(cloudDocRef(uidValue));
      if (snap.exists()) {
        cloudEntries = await migratePersonalEntries(uidValue, snap.data());
      } else {
        cloudEntries = (await getDocs(personalEntriesCol(uidValue))).docs
          .map(d => sanitizeEntry({ ...d.data(), id: d.id })).filter(Boolean) as Entry[];
      }
    } catch (err) {
      // Migration/fetch failed: legacy data untouched, cloud writes stay
      // blocked this session so nothing can overwrite the only copy.
      console.warn('Cloud fetch/migration failed', err);
      ui.syncStatus = navigator.onLine ? 'error' : 'offline'; bump();
      return;
    }
    fbRef.current.syncedPersonal = entryHashMap(cloudEntries);
    if (!snap.exists() && cloudEntries.length === 0) {
      if (!stateRef.current.settings.onboarded && !ui.loginIntent) {
        ui.syncStatus = 'local'; bump();
        fbRef.current.cloudReady = true;
        subscribeCloud(uidValue);
        return;
      }
      stateRef.current.settings.onboarded = true;
      persistLocal();
      fbRef.current.cloudReady = true;
      await pushToCloud(false);
      bump();
      subscribeCloud(uidValue);
      return;
    }
    const data: any = snap.exists() ? snap.data() : {};
    const cloudState = sanitizeState(data);
    // Entries always auto-merge by id; the prompt decision is about the
    // remaining content (accounts/settings) vs the last-synced baseline.
    const mergedEntries = mergeRemoteEntries(
      stateRef.current.entries, cloudEntries, fbRef.current.syncedPersonal);
    cloudState.entries = mergedEntries;
    const localForDecision: AppState = { ...stateRef.current, entries: mergedEntries };
    const baseline = metaRef.current.uid === uidValue
      ? (metaRef.current.baselineHash || null) : null;
    const decision = decideSync(localForDecision, cloudState, baseline);
    fbRef.current.cloudReady = true;
    if (!stateRef.current.settings.onboarded || !localHasData()) {
      importCloudState(cloudState, data.updatedAtMs);
      toast(t('cloudImported'));
    } else if (decision === 'equal') {
      // Nothing actually changed on either side: adopt merged entries
      // silently. No import prompt, no write-back unless entries pending.
      stateRef.current.entries = mergedEntries;
      stateRef.current.settings.onboarded = true;
      stateRef.current.settings.cloudProvider = 'firebase';
      persistLocal();
      metaRef.current.uid = uidValue;
      metaRef.current.baselineHash = contentHash(stateRef.current);
      metaRef.current.lastLocalHash = stateHash(stateRef.current);
      metaRef.current.lastCloudUpdatedAtMs = data.updatedAtMs;
      saveMeta();
      ui.syncStatus = 'synced'; bump();
      if (diffEntries(mergedEntries, fbRef.current.syncedPersonal).upserts.length ||
          diffEntries(mergedEntries, fbRef.current.syncedPersonal).deletes.length) {
        scheduleCloudSave();
      }
    } else if (decision === 'local') {
      stateRef.current.entries = mergedEntries;
      persistLocal(); bump();
      scheduleCloudSave();
    } else if (decision === 'conflict') {
      ui.conflict = { cloudState, updatedAtMs: data.updatedAtMs };
      ui.syncStatus = 'synced'; bump();
    } else {
      importCloudState(cloudState, data.updatedAtMs);
    }
    subscribeCloud(uidValue);
  };
  const resolveConflict = async (choice: string) => {
    const conflict = ui.conflict;
    ui.conflict = null;
    if (!conflict) { bump(); return; }
    fbRef.current.cloudReady = true;
    if (choice === 'cloud') {
      importCloudState(conflict.cloudState, conflict.updatedAtMs);
      fbRef.current.syncedPersonal = entryHashMap(conflict.cloudState.entries);
      toast(t('cloudImported'));
    } else if (choice === 'merge') {
      mergeData(conflict.cloudState, true);
      stateRef.current.settings.onboarded = true;
      stateRef.current.settings.cloudProvider = 'firebase';
      persistLocal(); bump();
      await pushToCloud(true);
      toast(t('cloudUploaded'));
    } else {
      stateRef.current.settings.onboarded = true;
      stateRef.current.settings.cloudProvider = 'firebase';
      persistLocal(); bump();
      await pushToCloud(true);
      toast(t('cloudUploaded'));
    }
    maybePromptPendingInvite();
  };
  const migrateLedgerEntries = async (ledger: Ledger, legacy: Entry[]) => {
    if (!legacy.length || fbRef.current.migratingLedgers.has(ledger.id)) return;
    fbRef.current.migratingLedgers.add(ledger.id);
    try {
      const colRef = ledgerEntriesCol(ledger.id);
      const docs = (await getDocs(colRef)).docs
        .map(d => sanitizeEntry({ ...d.data(), id: d.id }, ledger.id, ledger.name))
        .filter(Boolean) as Entry[];
      const have = new Set(docs.map(e => e.id));
      const missing = legacy.filter(e => !have.has(e.id));
      // Deterministic ids + merge: two members migrating at once is harmless.
      if (missing.length) await batchWriteEntries(colRef, missing, []);
      const verify = (await getDocs(colRef)).docs.map(d => d.id);
      if (!legacy.every(e => verify.includes(e.id))) throw new Error('verify');
      await updateDoc(doc(fbRef.current.db!, 'ledgers', ledger.id), {
        entries: [], entriesMigrated: true, schemaVersion: 2,
        updatedAtMs: Date.now(), updatedAt: serverTimestamp(),
        lastModifiedBy: ui.cloudUser ? ui.cloudUser.uid : null,
      });
    } catch (err) {
      // Legacy array left untouched; retried on next login/snapshot.
      console.warn('Ledger migration deferred', ledger.id, err);
    } finally {
      fbRef.current.migratingLedgers.delete(ledger.id);
    }
  };
  const subscribeLedgerEntries = (ledgerId: string) => {
    if (fbRef.current.ledgerEntriesUnsubs.has(ledgerId)) return;
    const unsub = onSnapshot(ledgerEntriesCol(ledgerId), snap => {
      const ledger = findLedger(ledgerId);
      if (!ledger) return;
      const remote = snap.docs
        .map(d => sanitizeEntry({ ...d.data(), id: d.id }, ledgerId, ledger.name))
        .filter(Boolean) as Entry[];
      const synced = fbRef.current.syncedLedgers.get(ledgerId) || new Map();
      const merged = mergeRemoteEntries(ledger.entries, remote, synced);
      fbRef.current.syncedLedgers.set(ledgerId, entryHashMap(remote));
      const changed = JSON.stringify(merged) !== JSON.stringify(ledger.entries);
      ledger.entries = merged;
      if (changed) bump();
      const diff = diffEntries(merged, entryHashMap(remote));
      if (diff.upserts.length || diff.deletes.length) saveLedger(ledger);
    }, err => console.warn('Ledger entries listen failed', err));
    fbRef.current.ledgerEntriesUnsubs.set(ledgerId, unsub);
  };
  const subscribeLedgers = (uidValue: string) => {
    if (fbRef.current.ledgerUnsub) fbRef.current.ledgerUnsub();
    const q = query(collection(fbRef.current.db!, 'ledgers'),
      where('memberUids', 'array-contains', uidValue));
    fbRef.current.ledgerUnsub = onSnapshot(q, snap => {
      const previous = new Map(ledgersRef.current.map(l => [l.id, l]));
      ledgersRef.current = snap.docs.map(d => {
        const data: any = d.data();
        const ledger = sanitizeLedger(data, d.id);
        if (!ledger) return null;
        const prev = previous.get(d.id);
        const legacy = ledger.entries;
        // Keep already-loaded subcollection entries; union legacy by id.
        const byId = new Map((prev ? prev.entries : []).map(e => [e.id, e]));
        legacy.forEach(e => { if (!byId.has(e.id)) byId.set(e.id, e); });
        ledger.entries = [...byId.values()];
        if (legacy.length && !data.entriesMigrated) {
          migrateLedgerEntries(ledger, legacy);
        }
        return ledger;
      }).filter(Boolean) as Ledger[];
      ledgersRef.current.sort((a, b) => a.name.localeCompare(b.name));
      const liveIds = new Set(ledgersRef.current.map(l => l.id));
      for (const [id, unsub] of [...fbRef.current.ledgerEntriesUnsubs]) {
        if (!liveIds.has(id)) { unsub(); fbRef.current.ledgerEntriesUnsubs.delete(id); }
      }
      ledgersRef.current.forEach(l => subscribeLedgerEntries(l.id));
      if (isSharedKey(ui.selectedAccountId) &&
          !findLedger(ledgerIdFromKey(ui.selectedAccountId!))) {
        ui.selectedAccountId = null;
      }
      bump();
    }, err => console.warn('Ledgers listen failed', err));
  };
  const initFirebase = (): boolean => {
    const config = getFirebaseConfig();
    if (!config) return false;
    if (fbRef.current.ready) return true;
    try {
      const app = getApps().length ? getApp() : initializeApp(config);
      // Native WKWebView (capacitor://localhost): default getAuth() loads
      // the authDomain iframe for popup/redirect handling, which can hang
      // forever and stall signInWithCredential. initializeAuth with
      // IndexedDB persistence skips the iframe (per @capacitor-firebase/
      // authentication docs for skipNativeAuth). Web keeps getAuth().
      let auth;
      try {
        auth = isNative()
          ? initializeAuth(app, { persistence: indexedDBLocalPersistence })
          : getAuth(app);
      } catch {
        auth = getAuth(app); // already initialized (HMR / re-init)
      }
      const db = getFirestore(app);
      enableIndexedDbPersistence(db).catch(() => { /* multi-tab etc. */ });
      fbRef.current.db = db;
      fbRef.current.ready = true;
      onAuthStateChanged(auth, (user: User | null) => {
        ui.cloudUser = user
          ? { uid: user.uid, email: user.email, displayName: user.displayName, emailVerified: user.emailVerified } : null;
        if (user && !user.emailVerified) {
          // Email/password account not verified yet: local use only,
          // no cloud sync or shared ledgers until verified.
          ui.syncStatus = 'local';
          bump();
        } else if (user) {
          // Native only: hand the refresh token to the Keychain so the
          // 「記一筆支出」 Shortcut intent can write entries in background.
          const cfg = getFirebaseConfig();
          if (cfg) storeShortcutAuth({
            uid: user.uid, refreshToken: user.refreshToken,
            apiKey: cfg.apiKey, projectId: cfg.projectId,
            displayName: user.displayName || user.email || undefined,
          });
          stateRef.current.settings.cloudProvider = 'firebase';
          persistLocal();
          subscribeLedgers(user.uid);
          handleCloudLogin(user.uid);
        } else {
          clearShortcutAuth();
          if (fbRef.current.unsub) { fbRef.current.unsub(); fbRef.current.unsub = null; }
          if (fbRef.current.entriesUnsub) { fbRef.current.entriesUnsub(); fbRef.current.entriesUnsub = null; }
          if (fbRef.current.ledgerUnsub) { fbRef.current.ledgerUnsub(); fbRef.current.ledgerUnsub = null; }
          fbRef.current.ledgerEntriesUnsubs.forEach(u => u());
          fbRef.current.ledgerEntriesUnsubs.clear();
          fbRef.current.syncedPersonal = new Map();
          fbRef.current.syncedLedgers = new Map();
          fbRef.current.cloudReady = false;
          ledgersRef.current = [];
          ui.invites = []; ui.latestInvite = null;
          if (isSharedKey(ui.selectedAccountId)) ui.selectedAccountId = null;
          ui.syncStatus = 'local'; ui.conflict = null;
          bump();
        }
      });
      return true;
    } catch (err) {
      console.warn('Firebase init failed', err);
      return false;
    }
  };
  const authError = (err: any) => toast(t('loginFailed', { msg: (err && (err.code || err.message)) || '' }), 9000);
  const googleLogin = async () => {
    ui.loginIntent = true;
    if (!initFirebase()) return;
    try {
      if (isNative()) {
        // WKWebView blocks the web popup; use the native Google sheet and
        // sign the tokens into the Firebase JS SDK (same uid as web).
        const { idToken, accessToken } = await nativeGoogleSignIn();
        recordGoogleStage('signing into Firebase');
        const cred = await Promise.race([
          signInWithCredential(getAuth(), GoogleAuthProvider.credential(idToken, accessToken ?? undefined)),
          new Promise<never>((_, reject) => setTimeout(
            () => reject(new Error('Firebase sign-in timed out (30s)')), 30_000)),
        ]);
        recordGoogleStage(`signed in uid=${cred.user.uid.slice(0, 6)}… currentUser=${getAuth().currentUser ? 'yes' : 'no'}`);
        bump();
      } else {
        await signInWithPopup(getAuth(), new GoogleAuthProvider());
      }
    } catch (err: any) {
      if (isNative()) recordGoogleStage(`error: ${err?.code || ''} ${err?.message || err}`.trim());
      const msg = String(err?.message || err?.code || '');
      if (/clientID|GoogleService|PLACEHOLDER/i.test(msg)) {
        toast(state.settings.language === 'en'
          ? 'Google sign-in is not configured yet (missing GoogleService-Info.plist). Use email sign-in for now.'
          : state.settings.language === 'ja'
          ? 'Google ログインは未設定です（GoogleService-Info.plist が必要）。メールでログインしてください。'
          : 'Google 登入未設定完成（缺 GoogleService-Info.plist），暫時用電郵登入。');
      } else if (isNative() || !/cancel/i.test(msg)) {
        // On native, never swallow: a sheet that closes with no login must
        // say why (SDK reports some callback failures as 'canceled').
        authError(err);
      }
    }
  };
  const emailAuth = async (register: boolean) => {
    ui.loginIntent = true;
    if (!initFirebase()) return;
    const email = ui.authEmail.trim(), password = ui.authPassword;
    if (!email || !password) { authError({ message: 'email/password' }); return; }
    try {
      if (register) {
        const cred = await createUserWithEmailAndPassword(getAuth(), email, password);
        await sendEmailVerification(cred.user);
        toast(state.settings.language === 'en' ? 'Verification email sent — please check your inbox'
          : state.settings.language === 'ja' ? '確認メールを送信しました'
          : '驗證電郵已寄出，請去信箱撳連結確認');
      }
      else await signInWithEmailAndPassword(getAuth(), email, password);
    } catch (err) { authError(err); }
  };

  /* ---------- shared accounts ---------- */
  const saveLedger = async (ledger: Ledger) => {
    if (!fbRef.current.ready || !ui.cloudUser || needsVerification()) return;
    ledger.updatedAtMs = Date.now();
    try {
      const synced = fbRef.current.syncedLedgers.get(ledger.id) || new Map();
      const diff = diffEntries(ledger.entries, synced);
      await batchWriteEntries(ledgerEntriesCol(ledger.id), diff.upserts, diff.deletes);
      fbRef.current.syncedLedgers.set(ledger.id, entryHashMap(ledger.entries));
      await updateDoc(doc(fbRef.current.db!, 'ledgers', ledger.id), {
        name: ledger.name,
        updatedAtMs: ledger.updatedAtMs, updatedAt: serverTimestamp(),
        lastModifiedBy: ui.cloudUser.uid,
      });
    } catch (err) {
      console.warn('Ledger save failed', err); toast(t('syncError'));
    }
  };
  const memberInfo = () => ({
    displayName: ui.cloudUser!.displayName || null,
    email: ui.cloudUser!.email || null,
    joinedAt: new Date().toISOString(),
  });
  const createLedgerDoc = async (name: string, entries: Entry[]): Promise<Ledger> => {
    const ref = doc(collection(fbRef.current.db!, 'ledgers'));
    const now = new Date().toISOString();
    const ledger: Ledger = {
      id: ref.id, name, ownerUid: ui.cloudUser!.uid,
      memberUids: [ui.cloudUser!.uid],
      members: { [ui.cloudUser!.uid]: memberInfo() },
      entries, createdAt: now, updatedAtMs: Date.now(),
    };
    await setDoc(ref, {
      name: ledger.name, ownerUid: ledger.ownerUid,
      memberUids: ledger.memberUids, members: ledger.members,
      entries: [], entriesMigrated: true, schemaVersion: 2, createdAt: now,
      updatedAtMs: ledger.updatedAtMs, updatedAt: serverTimestamp(),
      lastModifiedBy: ui.cloudUser!.uid,
    });
    if (entries.length) {
      await batchWriteEntries(ledgerEntriesCol(ref.id),
        entries.map(e => ({ ...e, accountId: ref.id })), []);
    }
    fbRef.current.syncedLedgers.set(ref.id,
      entryHashMap(entries.map(e => ({ ...e, accountId: ref.id }))));
    return ledger;
  };
  const convertAccountToShared = async (accountId: string) => {
    const acc = state.accounts.find(a => a.id === accountId);
    if (!acc || !ui.cloudUser) return;
    const moved = state.entries
      .filter(e => e.accountId === acc.id)
      .map(e => ({
        ...e, accountId: null, accountName: acc.name,
        createdByUid: e.createdByUid || ui.cloudUser!.uid,
        createdByName: e.createdByName || myDisplayName(),
      }));
    try {
      const ledger = await createLedgerDoc(acc.name, moved.map(e => ({ ...e })));
      ledger.entries = ledger.entries.map(e => ({ ...e, accountId: ledger.id }));
      ledgersRef.current = [...ledgersRef.current.filter(l => l.id !== ledger.id), ledger];
      state.accounts = state.accounts.filter(a => a.id !== acc.id);
      state.entries = state.entries.filter(e => e.accountId !== acc.id);
      if (ui.selectedAccountId === acc.id) ui.selectedAccountId = sharedKey(ledger.id);
      persistLocal(); scheduleCloudSave();
      saveLedger(ledger);
      ui.modal = { type: 'share', ledgerId: ledger.id };
      loadInvites(ledger.id);
      bump();
    } catch (err: any) {
      toast(t('shareFailed', { msg: (err && (err.code || err.message)) || '' }));
    }
  };
  const createSharedAccount = async (name: string) => {
    const trimmed = name.trim();
    if (!trimmed || !ui.cloudUser) return null;
    const existing = allAccounts().find(a => a.name.toLowerCase() === trimmed.toLowerCase());
    if (existing) { toast(t('accountExists')); return existing; }
    try {
      const ledger = await createLedgerDoc(trimmed, []);
      ledgersRef.current = [...ledgersRef.current, ledger];
      return findAccount(sharedKey(ledger.id));
    } catch (err: any) {
      toast(t('shareFailed', { msg: (err && (err.code || err.message)) || '' }));
      return null;
    }
  };
  const inviteLink = (code: string) => {
    const url = new URL(location.href);
    url.search = ''; url.hash = '';
    url.searchParams.set('invite', code);
    return url.toString();
  };
  const generateInvite = async (ledgerId: string) => {
    const ledger = findLedger(ledgerId);
    if (!ledger || !ui.cloudUser) return;
    const code = generateInviteCode();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    try {
      await setDoc(doc(fbRef.current.db!, 'invites', code), {
        ledgerId, ledgerName: ledger.name, createdBy: ui.cloudUser.uid,
        createdAt: new Date().toISOString(),
        expiresAt: Timestamp.fromDate(expiresAt),
        usedBy: null, revoked: false,
      });
      ui.latestInvite = { code, ledgerId };
      await loadInvites(ledgerId);
      bump();
    } catch (err: any) {
      toast(t('shareFailed', { msg: (err && (err.code || err.message)) || '' }));
    }
  };
  const loadInvites = async (ledgerId: string) => {
    if (!fbRef.current.ready || !ui.cloudUser) return;
    try {
      const snap = await getDocs(query(collection(fbRef.current.db!, 'invites'),
        where('createdBy', '==', ui.cloudUser.uid)));
      ui.invites = snap.docs.map(d => {
        const data: any = d.data();
        return {
          code: d.id, ledgerId: data.ledgerId, usedBy: data.usedBy, revoked: data.revoked,
          expiresDate: data.expiresAt && data.expiresAt.toDate
            ? data.expiresAt.toDate().toISOString().slice(0, 10) : '',
        };
      }).filter(inv => inv.ledgerId === ledgerId && !inv.usedBy && !inv.revoked);
      bump();
    } catch (err) { console.warn('Load invites failed', err); }
  };
  const revokeInvite = async (code: string) => {
    try {
      await updateDoc(doc(fbRef.current.db!, 'invites', code), { revoked: true });
      ui.invites = ui.invites.filter(inv => inv.code !== code);
      if (ui.latestInvite && ui.latestInvite.code === code) ui.latestInvite = null;
      toast(t('inviteRevoked'));
      bump();
    } catch (err: any) {
      toast(t('shareFailed', { msg: (err && (err.code || err.message)) || '' }));
    }
  };
  const validateInviteData = (data: any) => {
    if (!data || data.revoked || data.usedBy) return false;
    const exp = data.expiresAt && data.expiresAt.toDate ? data.expiresAt.toDate() : null;
    return !!exp && exp.getTime() > Date.now();
  };
  const setPendingInvite = (code: string) => {
    ui.pendingInvite = code;
    localStorage.setItem(LS_PENDING_INVITE, code);
  };
  const clearPendingInvite = () => {
    ui.pendingInvite = null;
    localStorage.removeItem(LS_PENDING_INVITE);
  };
  const beginJoin = async (rawCode: string) => {
    const code = normalizeInviteCode(rawCode);
    if (!code) { toast(t('inviteInvalid')); return; }
    if (!ui.cloudUser) {
      setPendingInvite(code);
      toast(t('invitePending'));
      ui.page = 'settings';
      bump();
      return;
    }
    try {
      const snap = await getDoc(doc(fbRef.current.db!, 'invites', code));
      if (!snap.exists() || !validateInviteData(snap.data())) {
        if (ui.pendingInvite === code) clearPendingInvite();
        toast(t('inviteInvalid'));
        return;
      }
      const data: any = snap.data();
      if (findLedger(data.ledgerId)) { toast(t('joinedShared')); clearPendingInvite(); return; }
      ui.modal = { type: 'join', code, ledgerName: data.ledgerName, ledgerId: data.ledgerId };
      bump();
    } catch (err: any) {
      toast(t('joinFailed', { msg: (err && (err.code || err.message)) || '' }));
    }
  };
  const confirmJoin = async (code: string) => {
    if (!ui.cloudUser) return;
    const uidValue = ui.cloudUser.uid;
    try {
      await runTransaction(fbRef.current.db!, async (tx) => {
        const inviteRef = doc(fbRef.current.db!, 'invites', code);
        const inviteSnap = await tx.get(inviteRef);
        if (!inviteSnap.exists() || !validateInviteData(inviteSnap.data())) {
          throw new Error('invite-invalid');
        }
        const ledgerId = (inviteSnap.data() as any).ledgerId;
        const ledgerRef = doc(fbRef.current.db!, 'ledgers', ledgerId);
        tx.update(ledgerRef, {
          memberUids: arrayUnion(uidValue),
          ['members.' + uidValue]: memberInfo(),
          lastInviteCode: code,
          updatedAtMs: Date.now(), updatedAt: serverTimestamp(),
        });
        tx.update(inviteRef, { usedBy: uidValue, usedAt: new Date().toISOString() });
      });
      clearPendingInvite();
      ui.modal = null; ui.joinCode = '';
      toast(t('joinedShared'));
      bump();
    } catch (err: any) {
      if (err && err.message === 'invite-invalid') toast(t('inviteInvalid'));
      else toast(t('joinFailed', { msg: (err && (err.code || err.message)) || '' }));
    }
  };
  const removeMember = async (ledgerId: string, memberUid: string) => {
    const ledger = findLedger(ledgerId);
    if (!ledger) return;
    ledger.memberUids = ledger.memberUids.filter(u => u !== memberUid);
    delete ledger.members[memberUid];
    try {
      await updateDoc(doc(fbRef.current.db!, 'ledgers', ledgerId), {
        memberUids: ledger.memberUids,
        ['members.' + memberUid]: deleteField(),
        updatedAtMs: Date.now(), updatedAt: serverTimestamp(),
      });
      toast(t('memberRemoved'));
    } catch (err: any) {
      toast(t('shareFailed', { msg: (err && (err.code || err.message)) || '' }));
    }
    bump();
  };
  const leaveShared = async (ledgerId: string) => {
    if (!ui.cloudUser) return;
    const uidValue = ui.cloudUser.uid;
    try {
      await updateDoc(doc(fbRef.current.db!, 'ledgers', ledgerId), {
        memberUids: arrayRemove(uidValue),
        ['members.' + uidValue]: deleteField(),
        updatedAtMs: Date.now(), updatedAt: serverTimestamp(),
      });
      ledgersRef.current = ledgersRef.current.filter(l => l.id !== ledgerId);
      if (ui.selectedAccountId === sharedKey(ledgerId)) ui.selectedAccountId = null;
      ui.modal = null;
      toast(t('leftShared'));
    } catch (err: any) {
      toast(t('shareFailed', { msg: (err && (err.code || err.message)) || '' }));
    }
    bump();
  };
  const deleteShared = async (ledgerId: string) => {
    try {
      const snap = await getDocs(query(collection(fbRef.current.db!, 'invites'),
        where('createdBy', '==', ui.cloudUser!.uid))).catch(() => null);
      if (snap) {
        const batch = writeBatch(fbRef.current.db!);
        snap.docs.filter(d => (d.data() as any).ledgerId === ledgerId)
          .forEach(d => batch.delete(d.ref));
        await batch.commit().catch(() => {});
      }
      const entryDocs = await getDocs(ledgerEntriesCol(ledgerId)).catch(() => null);
      if (entryDocs) {
        for (let i = 0; i < entryDocs.docs.length; i += 450) {
          const batch = writeBatch(fbRef.current.db!);
          entryDocs.docs.slice(i, i + 450).forEach(d => batch.delete(d.ref));
          await batch.commit();
        }
      }
      await deleteDoc(doc(fbRef.current.db!, 'ledgers', ledgerId));
      const unsub = fbRef.current.ledgerEntriesUnsubs.get(ledgerId);
      if (unsub) { unsub(); fbRef.current.ledgerEntriesUnsubs.delete(ledgerId); }
      fbRef.current.syncedLedgers.delete(ledgerId);
      ledgersRef.current = ledgersRef.current.filter(l => l.id !== ledgerId);
      if (ui.selectedAccountId === sharedKey(ledgerId)) ui.selectedAccountId = null;
      ui.modal = null;
      toast(t('sharedDeleted'));
    } catch (err: any) {
      toast(t('shareFailed', { msg: (err && (err.code || err.message)) || '' }));
    }
    bump();
  };
  const copyText = async (text: string) => {
    try { await navigator.clipboard.writeText(text); toast(t('copied')); }
    catch {
      const ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta);
      ta.select(); document.execCommand('copy'); ta.remove();
      toast(t('copied'));
    }
  };
  const syncLabel = () => {
    if (!ui.cloudUser) return t('syncLocal');
    return ({
      syncing: t('syncing'), synced: t('synced'), offline: t('offline'),
      error: t('syncError'), local: t('syncLocal'),
    } as any)[ui.syncStatus] || t('syncLocal');
  };

  /* ---------- init ---------- */
  useEffect(() => {
    document.documentElement.lang =
      ({ yue: 'zh-Hant-HK', zh: 'zh-Hant', en: 'en', ja: 'ja' } as any)[state.settings.language] || 'zh-Hant';
    document.title = t('appName');
  });
  useEffect(() => {
    try {
      const code = normalizeInviteCode(new URLSearchParams(location.search).get('invite'));
      if (code) {
        setPendingInvite(code);
        const url = new URL(location.href);
        url.searchParams.delete('invite');
        history.replaceState(null, '', url.toString());
      }
    } catch { /* ignore */ }
    initFirebase();
    // Daily FX refresh
    (async () => {
      const today = todayHK();
      if (stateRef.current.fx && stateRef.current.fx.date === today && stateRef.current.fx.rates) return;
      try {
        const res = await fetch('https://open.er-api.com/v6/latest/USD');
        if (!res.ok) return;
        const data = await res.json();
        if (!data || !data.rates) return;
        const rates: Record<string, number> = {};
        for (const code of CURRENCY_CODES) {
          const apiCode = CURRENCIES[code].api || code;
          if (typeof data.rates[apiCode] === 'number') rates[code] = data.rates[apiCode];
        }
        stateRef.current.fx = { date: today, rates };
        persistLocal();
        bump();
      } catch { /* offline: keep cache/seed */ }
    })();
    const onOnline = () => {
      if (ui.cloudUser) { ui.syncStatus = 'syncing'; bump(); scheduleCloudSave(); }
    };
    const onOffline = () => { if (ui.cloudUser) { ui.syncStatus = 'offline'; bump(); } };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && (ui.editingEntryId || ui.editingAmountId)) {
        ui.editingEntryId = null; ui.editingAmountId = null; ui.editingTimeId = null; bump();
      }
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('keydown', onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------- pointer: slider + drag ---------- */
  const sliderRef = useRef<any>(null);
  const onSliderDown = (e: React.PointerEvent) => {
    sliderRef.current = {
      startY: e.clientY, startMinor: ui.amountMinor, startTime: Date.now(), moved: false,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    e.preventDefault();
  };
  const onSliderMove = (e: React.PointerEvent) => {
    const s = sliderRef.current;
    if (!s) return;
    const disp = s.startY - e.clientY;
    if (Math.abs(disp) > 6) s.moved = true;
    const stepMinor = Math.round(CURRENCIES[ui.selectedCurrency].step * minorFactor(ui.selectedCurrency));
    const beyond = Math.max(0, Math.abs(disp) - 12); // dulled start
    const steps = Math.floor(Math.pow(beyond / 8, 1.8));
    ui.amountMinor = Math.max(0, s.startMinor + Math.sign(disp) * steps * stepMinor);
    const diffMajor = (ui.amountMinor - s.startMinor) / minorFactor(ui.selectedCurrency);
    ui.deltaText = diffMajor === 0 ? ''
      : (diffMajor > 0 ? '+' : '−') + formatMoney(Math.abs(diffMajor), ui.selectedCurrency);
    bump();
  };
  const onSliderUp = (e: React.PointerEvent) => {
    const s = sliderRef.current;
    if (!s) return;
    sliderRef.current = null;
    ui.deltaText = '';
    if (!s.moved && Date.now() - s.startTime < 400) {
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const unit = minorFactor(ui.selectedCurrency);
      ui.amountMinor = Math.max(0, ui.amountMinor +
        (e.clientY < rect.top + rect.height / 2 ? unit : -unit));
    }
    bump();
  };

  const dragRef = useRef<any>(null);
  const ghostRef = useRef<HTMLDivElement | null>(null);
  const hoverTileRef = useRef<HTMLElement | null>(null);
  const updateDropHover = (x: number, y: number) => {
    const under = document.elementFromPoint(x, y);
    const tile = under && (under as HTMLElement).closest('[data-account-tile]') as HTMLElement;
    // Only touch classes when the hover target actually changes;
    // removing/re-adding every move restarted the colour transition
    // and flashed white before the highlight settled.
    if (hoverTileRef.current !== tile) {
      hoverTileRef.current?.classList.remove('account-drop-hover');
      hoverTileRef.current = tile || null;
      tile?.classList.add('account-drop-hover');
    }
  };
  const endAmountDrag = () => {
    const d = dragRef.current;
    if (d?.raf) cancelAnimationFrame(d.raf);
    if (d?.scrollEl) d.scrollEl.style.scrollSnapType = '';
    dragRef.current = null;
    if (ui.draggingAmount) { ui.draggingAmount = false; bump(); }
    if (ghostRef.current) { ghostRef.current.remove(); ghostRef.current = null; }
    document.querySelectorAll('[data-account-tile]').forEach(el =>
      (el as HTMLElement).classList.remove('account-drop-hover'));
    hoverTileRef.current = null;
  };
  const dragHandlers = (kind: string) => ({
    onPointerDown: (e: React.PointerEvent) => {
      if (kind !== 'save' && (e.target as HTMLElement).closest('button')) return;
      dragRef.current = {
        kind, startX: e.clientX, startY: e.clientY,
        x: e.clientX, y: e.clientY, dragging: false, raf: 0,
        scrollEl: null as HTMLElement | null,
      };
    },
    onPointerMove: (e: React.PointerEvent) => {
      const d = dragRef.current;
      if (!d || d.kind !== kind) return;
      d.x = e.clientX; d.y = e.clientY;
      if (!d.dragging && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > 14) {
        if (ui.amountMinor <= 0) { dragRef.current = null; return; }
        d.dragging = true;
        try {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        } catch { /* noop */ }
        const ghost = document.createElement('div');
        ghost.className = 'fixed z-[90] pointer-events-none bg-[var(--accent)] text-[var(--on-accent)] font-bold rounded-2xl px-4 py-2.5 shadow-xl text-xl tabular-nums whitespace-nowrap';
        ghost.textContent = formatMoney(amountMajor(), ui.selectedCurrency) +
          (ui.description.trim() ? ' · ' + ui.description.trim() : '');
        document.body.appendChild(ghost);
        ghostRef.current = ghost;
        if (navigator.vibrate) navigator.vibrate(10);
        (document.activeElement as HTMLElement)?.blur?.();
        ui.draggingAmount = true;
        bump();
        // Continuous edge auto-scroll: holding the finger near the left
        // or right edge of the account row keeps scrolling (rAF loop,
        // not just on pointermove), speed grows with edge proximity,
        // so every account is reachable in one drag. Snap is disabled
        // during the drag or it fights the programmatic scrollLeft.
        const tick = () => {
          const cur = dragRef.current;
          if (!cur || !cur.dragging) return;
          const row = document.querySelector(
            '[data-account-scroll]:not([data-account-vertical])') as HTMLElement | null;
          if (row) {
            if (cur.scrollEl !== row) {
              if (cur.scrollEl) cur.scrollEl.style.scrollSnapType = '';
              cur.scrollEl = row;
              row.style.scrollSnapType = 'none';
            }
            const r = row.getBoundingClientRect();
            const edge = 64;
            if (cur.y >= r.top - 28 && cur.y <= r.bottom + 28) {
              let speed = 0;
              if (cur.x < r.left + edge) {
                speed = -Math.ceil((r.left + edge - cur.x) / edge * 18);
              } else if (cur.x > r.right - edge) {
                speed = Math.ceil((cur.x - (r.right - edge)) / edge * 18);
              }
              if (speed) row.scrollLeft += speed;
            }
          }
          // Tiles move under a stationary finger while auto-scrolling,
          // so refresh the drop highlight every frame too.
          updateDropHover(cur.x, cur.y);
          cur.raf = requestAnimationFrame(tick);
        };
        d.raf = requestAnimationFrame(tick);
      }
      if (d.dragging && ghostRef.current) {
        ghostRef.current.style.left = e.clientX + 'px';
        ghostRef.current.style.top = e.clientY + 'px';
        ghostRef.current.style.transform = 'translate(-50%,-130%)';
        updateDropHover(e.clientX, e.clientY);
        e.preventDefault();
      }
    },
    onPointerUp: (e: React.PointerEvent) => {
      const d = dragRef.current;
      if (!d || d.kind !== kind) return;
      if (d.dragging) {
        ui.suppressClickUntil = Date.now() + 350;
        const under = document.elementFromPoint(e.clientX, e.clientY);
        const tile = under && (under as HTMLElement).closest('[data-account-tile]') as HTMLElement;
        const targetId = tile?.dataset.accountTile || null;
        endAmountDrag();
        if (tile) saveEntry(targetId);
      } else {
        dragRef.current = null;
      }
      // plain tap on amount: the overlaid input already focused natively
    },
    onPointerCancel: () => { endAmountDrag(); },
  });

  const longPressRef = useRef<any>(null);
  const reorderRef = useRef<any>(null);
  // While a reorder drag is active, block native touch scrolling
  // (the handle starts as touch-pan-y so a normal scroll gesture
  // scrolls the list instead of reordering).
  // The guard MUST be a stable function identity (useRef): it was
  // previously recreated every render, so if any re-render happened
  // between long-press activation and pointer-up (e.g. a sync status
  // bump), clearReorderStyles removed the new render's guard while
  // the one actually added stayed registered forever — its global
  // touchmove preventDefault then blocked manual scrolling on the
  // entry page (only programmatic auto-scroll while dragging the
  // amount still moved the account row).
  const reorderTouchGuardRef = useRef((e: TouchEvent) => { e.preventDefault(); });
  const reorderTouchGuard = reorderTouchGuardRef.current;
  // Stable window-level finishers (registered on activation): if the
  // pointer-up lands outside the row — pointer capture can fail on
  // iOS when capture is requested on a different element than the
  // pointer-down target — the row handler never fires and the touch
  // guard would leak. Bubble phase, so the row handler runs first
  // and these become no-ops when it already finished the drag.
  const endReorderRef = useRef<any>(null);
  const reorderWindowUpRef = useRef((e: PointerEvent) => {
    const r = reorderRef.current;
    if (r && r.active && e.pointerId === r.pointerId) endReorderRef.current?.(true);
  });
  const reorderWindowCancelRef = useRef((e: PointerEvent) => {
    const r = reorderRef.current;
    if (r && e.pointerId === r.pointerId) endReorderRef.current?.(false);
  });
  const clearReorderStyles = (r: any) => {
    document.removeEventListener('touchmove', reorderTouchGuard);
    window.removeEventListener('pointerup', reorderWindowUpRef.current);
    window.removeEventListener('pointercancel', reorderWindowCancelRef.current);
    const els = r.scrollEl
      ? [...r.scrollEl.querySelectorAll('[data-account-tile]')] as HTMLElement[]
      : [r.el as HTMLElement];
    els.forEach(c => {
      c.style.transform = ''; c.style.transition = '';
      c.style.position = ''; c.style.zIndex = '';
      c.style.touchAction = ''; c.style.boxShadow = '';
    });
    if (r.scrollEl) r.scrollEl.style.scrollSnapType = '';
    if (r.handleEl) r.handleEl.style.touchAction = '';
  };
  // Single exit path for every reorder ending (drop, cancel, modal
  // close, superseded by a new drag): always removes the global
  // touch guard and inline styles, so entry-page scrolling can
  // never be left blocked.
  const endReorder = (commit: boolean) => {
    clearTimeout(longPressRef.current);
    const r = reorderRef.current;
    reorderRef.current = null;
    document.removeEventListener('touchmove', reorderTouchGuard);
    window.removeEventListener('pointerup', reorderWindowUpRef.current);
    window.removeEventListener('pointercancel', reorderWindowCancelRef.current);
    if (!r) return;
    if (r.active) {
      clearReorderStyles(r);
      try { r.el.releasePointerCapture(r.pointerId); } catch { /* noop */ }
      ui.suppressClickUntil = Date.now() + 600;
      if (commit) {
        const ids = [...r.ids];
        const [moved] = ids.splice(r.from, 1);
        ids.splice(r.to, 0, moved);
        // Persist (also switches sort to custom).
        reorderAccounts(ids);
      } else {
        bump();
      }
    }
  };
  endReorderRef.current = endReorder;
  // Closing the picker (or any modal change) must not leave a
  // reorder drag's scroll lock behind on the entry page.
  useEffect(() => {
    if (!ui.modal && reorderRef.current) endReorderRef.current?.(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ui.modal]);
  useEffect(() => () => {
    document.removeEventListener('touchmove', reorderTouchGuard);
    window.removeEventListener('pointerup', reorderWindowUpRef.current);
    window.removeEventListener('pointercancel', reorderWindowCancelRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const activateReorder = (r: any) => {
    r.active = true;
    // Capture geometry before transforms so target/shift maths stays
    // correct even when row heights differ (multi-currency totals).
    if (r.scrollEl) {
      const cards = [...r.scrollEl.querySelectorAll('[data-account-tile]')] as HTMLElement[];
      r.rects = cards.map(c => ({ top: c.offsetTop, left: c.offsetLeft,
        height: c.offsetHeight, width: c.offsetWidth }));
    }
    ui.suppressClickUntil = Date.now() + 600;
    if (navigator.vibrate) navigator.vibrate(15);
    document.addEventListener('touchmove', reorderTouchGuard, { passive: false });
    window.addEventListener('pointerup', reorderWindowUpRef.current);
    window.addEventListener('pointercancel', reorderWindowCancelRef.current);
    try { r.el.setPointerCapture(r.pointerId); } catch { /* noop */ }
    r.el.style.touchAction = 'none';
    if (r.handleEl) r.handleEl.style.touchAction = 'none';
    r.el.style.position = 'relative';
    r.el.style.zIndex = '5';
    r.el.style.transition = 'none';
    r.el.style.transform = 'scale(1.03)';
    r.el.style.boxShadow = 'var(--shadow)';
    if (r.scrollEl) {
      r.scrollEl.style.scrollSnapType = 'none';
      (r.scrollEl.querySelectorAll('[data-account-tile]') as NodeListOf<HTMLElement>)
        .forEach(c => { if (c !== r.el) c.style.transition = 'transform .18s ease'; });
    }
  };
  // Reorder only ever starts from the ⠿ handle, and only after a
  // deliberate long-press: a scroll gesture (movement before the
  // timer fires, or the browser taking over the pan) cancels it.
  const beginReorder = (acc: AccountView, el: HTMLElement,
    e: React.PointerEvent, pickerIds: string[],
    handleEl?: HTMLElement | null) => {
    // Never stack a new drag on a leaked previous one.
    if (reorderRef.current) endReorder(false);
    const scrollEl = el.closest('[data-account-scroll]') as HTMLElement | null;
    const vertical = !!scrollEl?.hasAttribute('data-account-vertical');
    reorderRef.current = {
      id: acc.id, el, handleEl: handleEl || null, scrollEl, vertical,
      pointerId: e.pointerId,
      startX: e.clientX, startY: e.clientY, active: false,
      ids: [...pickerIds], from: pickerIds.indexOf(acc.id),
      to: pickerIds.indexOf(acc.id),
      startScroll: scrollEl ? (vertical ? scrollEl.scrollTop : scrollEl.scrollLeft) : 0,
    };
    clearTimeout(longPressRef.current);
    longPressRef.current = setTimeout(() => {
      const r = reorderRef.current;
      if (r && r.id === acc.id && !r.active) activateReorder(r);
    }, 400);
  };
  // Entry page: long-press opens account menu.
  // Picker popup: row body only taps/scrolls; reorder is handle-only.
  const tileHandlers = (acc: AccountView, onTap?: () => void,
    pickerIds?: string[]) => ({
    onPointerDown: (e: React.PointerEvent) => {
      if ((e.target as HTMLElement).closest('button')) return;
      const el = e.currentTarget as HTMLElement;
      const startX = e.clientX, startY = e.clientY;
      clearTimeout(longPressRef.current);
      if (pickerIds) {
        // Popup row body never starts a reorder (handle-only, long-
        // press), so scrolling the list — especially from the left
        // side — can't turn into drag-and-drop.
      } else {
        longPressRef.current = setTimeout(() => {
          ui.suppressClickUntil = Date.now() + 400;
          if (navigator.vibrate) navigator.vibrate(15);
          ui.modal = { type: 'account-menu', accountId: acc.id };
          bump();
        }, 550);
      }
      (longPressRef as any).start = { startX, startY };
    },
    onPointerMove: (e: React.PointerEvent) => {
      const r = reorderRef.current;
      if (r && r.id === acc.id && r.active) {
        e.preventDefault();
        const scrollEl = r.scrollEl as HTMLElement | null;
        const v = !!r.vertical;
        if (scrollEl) {
          const rect = scrollEl.getBoundingClientRect();
          if (v) {
            if (e.clientY < rect.top + 48) scrollEl.scrollTop -= 12;
            else if (e.clientY > rect.bottom - 48) scrollEl.scrollTop += 12;
          } else {
            if (e.clientX < rect.left + 48) scrollEl.scrollLeft -= 12;
            else if (e.clientX > rect.right - 48) scrollEl.scrollLeft += 12;
          }
        }
        const d = (v ? e.clientY - r.startY : e.clientX - r.startX) +
          ((scrollEl ? (v ? scrollEl.scrollTop : scrollEl.scrollLeft) : 0) - r.startScroll);
        r.el.style.transform = v
          ? `translateY(${d}px) scale(1.03)` : `translateX(${d}px) scale(1.05)`;
        const cards = scrollEl
          ? [...scrollEl.querySelectorAll('[data-account-tile]')] as HTMLElement[] : [];
        const rects = (r.rects || []) as { top: number; left: number; height: number; width: number }[];
        const mine = rects[r.from];
        let to = r.from;
        if (mine) {
          const center = (v ? mine.top + mine.height / 2 : mine.left + mine.width / 2) + d;
          to = rects.filter((rc, j) => j !== r.from &&
            (v ? rc.top + rc.height / 2 : rc.left + rc.width / 2) < center).length;
        }
        r.to = to;
        const gap = rects.length > 1
          ? Math.max(0, (v ? rects[1].top - (rects[0].top + rects[0].height)
            : rects[1].left - (rects[0].left + rects[0].width))) : 8;
        const shiftAmt = mine ? (v ? mine.height : mine.width) + gap : 0;
        cards.forEach((c, j) => {
          if (c === r.el) return;
          let shift = 0;
          if (r.from < to && j > r.from && j <= to) shift = -shiftAmt;
          else if (r.from > to && j < r.from && j >= to) shift = shiftAmt;
          c.style.transform = shift
            ? (v ? `translateY(${shift}px)` : `translateX(${shift}px)`) : '';
        });
        return;
      }
      // Movement before the long-press fires = scroll gesture:
      // cancel the pending reorder (handle or entry-page menu).
      const st = (r && !r.active && r.id === acc.id)
        ? { startX: r.startX, startY: r.startY }
        : (longPressRef as any).start;
      if (st && Math.hypot(e.clientX - st.startX, e.clientY - st.startY) > 10) {
        clearTimeout(longPressRef.current);
        if (r && !r.active) reorderRef.current = null;
      }
    },
    onPointerUp: () => {
      const r = reorderRef.current;
      if (r && r.id === acc.id) endReorder(true);
      else clearTimeout(longPressRef.current);
    },
    onPointerLeave: () => { if (!reorderRef.current?.active) clearTimeout(longPressRef.current); },
    onPointerCancel: () => {
      // Browser took over the pan (scrolling): drop any pending
      // reorder; clean up if one was already active.
      const r = reorderRef.current;
      if (r && r.id === acc.id) endReorder(false);
      else clearTimeout(longPressRef.current);
    },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onClick: () => {
      if (Date.now() < ui.suppressClickUntil) return;
      if (onTap) { onTap(); return; }
      ui.selectedAccountId = ui.selectedAccountId === acc.id ? null : acc.id;
      bump();
    },
  });

  /* Mini daily bar chart (vertical bars, one per day this month),
     shared scale across accounts via st.heatMax. */
  const miniChart = (st: AccStats, selected: boolean) => {
    const today = todayHK();
    const month = parseInt(today.slice(5, 7), 10);
    const year = parseInt(today.slice(0, 4), 10);
    const todayDay = parseInt(today.slice(8, 10), 10);
    const daysInMonth = new Date(year, month, 0).getDate();
    const fill = selected ? 'var(--on-accent)' : 'var(--accent)';
    const dimCls = selected ? 'opacity-80' : 'text-[var(--dim)]';
    return (
      <div className="overflow-hidden">
        <div className={`flex items-end h-11 gap-[1.5px] overflow-hidden border-b ${selected ? 'border-[var(--on-accent)]/40' : 'border-[var(--border)]'}`}
          aria-hidden="true">
          {Array.from({ length: daysInMonth }, (_, i) => {
            const day = i + 1;
            const amt = st.dailyMain[i] || 0;
            const ratio = st.heatMax > 0 ? amt / st.heatMax : 0;
            const future = day > todayDay;
            return (
              <div key={day} className="flex-1 min-w-0 rounded-t-[2px]"
                title={`${month}/${day}: ${formatMoney(amt, state.settings.mainCurrency)}`}
                style={{
                  height: future || amt <= 0 ? '3px'
                    : `${Math.max(8, Math.min(100, ratio * 100))}%`,
                  background: fill,
                  opacity: future ? 0.12 : amt <= 0 ? 0.18
                    : day === todayDay ? 1 : 0.72,
                }} />
            );
          })}
        </div>
        <div className={`flex justify-between text-[9px] leading-tight mt-1 ${dimCls}`}>
          <span>1</span><span>{todayDay}</span><span>{daysInMonth}</span>
        </div>
      </div>
    );
  };

  /* 今日/本月/總額 one per line: label left, amount right. */
  const totalsLines = (st: AccStats, dimCls: string, textCls = 'text-[13px]') => (
    <div className="flex flex-col gap-1">
      {([[t('today'), st.today], [t('thisMonth'), st.month],
        [t('totalAll'), st.total]] as [string, [string, number][]][]).map(([label, totals]) => (
        <div key={label} className={`flex items-baseline justify-between gap-2 ${textCls} leading-snug`}>
          <span className={`shrink-0 ${dimCls}`}>{label}</span>
          <span className="font-semibold tabular-nums text-right break-words min-w-0">
            {formatTotals(totals)}
          </span>
        </div>
      ))}
    </div>
  );

  /* Vertical (portrait) account card: name, 今日/今個月/總數 stacked,
     vertical bar-chart preview at the bottom. */
  const accountCard = (acc: AccountView, stats: Map<string, AccStats>,
    opts?: { inPicker?: boolean; pickerIds?: string[] }) => {
    const st = stats.get(acc.id) || emptyStats();
    const selected = ui.selectedAccountId === acc.id;
    const fav = isFav(acc.id);
    const stop = {
      onPointerDown: (e: React.PointerEvent) => e.stopPropagation(),
      onClick: (e: React.MouseEvent) => e.stopPropagation(),
    };
    const dimCls = selected ? 'opacity-80' : 'text-[var(--dim)]';
    return (
      <div key={acc.id} role="button" tabIndex={0} data-account-tile={acc.id}
        aria-label={acc.name}
        className={`snap-start shrink-0 w-[150px] min-h-[208px] flex flex-col overflow-hidden border rounded-2xl px-3.5 py-3 text-left select-none cursor-pointer ${selected ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)] shadow-[var(--shadow)]' : 'border-[var(--border)] bg-[var(--surface)]'}`}
        {...tileHandlers(acc, opts?.inPicker ? () => {
          ui.selectedAccountId = acc.id;
          ui.modal = null;
          bump();
        } : undefined, opts?.inPicker ? opts.pickerIds : undefined)}>
        <div className="flex items-start justify-between gap-1">
          <span className="text-base font-semibold break-words min-w-0 leading-snug">
            {acc.shared ? '👥 ' : ''}{acc.name}
          </span>
          {opts?.inPicker ? (
            <span className="flex items-center shrink-0 -mr-1.5 -mt-1">
              <button type="button" aria-label={t('favourite')} aria-pressed={fav} {...stop}
                className={`w-8 h-8 rounded-full border-0 bg-transparent text-lg leading-none ${fav ? (selected ? 'text-[var(--on-accent)]' : 'text-[var(--accent)]') : (selected ? 'opacity-60 text-[var(--on-accent)]' : 'text-[var(--dim)]')}`}
                onClick={e => { e.stopPropagation(); setAccPref(acc.id, { fav: !fav }); }}>
                {fav ? '★' : '☆'}
              </button>
              <button type="button" aria-label={t('accountMenu')} {...stop}
                className={`w-8 h-8 rounded-full border-0 bg-transparent text-lg leading-none ${selected ? 'text-[var(--on-accent)]' : 'text-[var(--dim)]'}`}
                onClick={e => {
                  e.stopPropagation();
                  ui.returnToPicker = true;
                  ui.modal = { type: 'account-menu', accountId: acc.id };
                  bump();
                }}>⋯</button>
            </span>
          ) : fav && (
            <span aria-hidden="true" className={`text-sm shrink-0 ${selected ? 'opacity-80' : 'text-[var(--accent)]'}`}>★</span>
          )}
        </div>
        <div className="mt-2.5">{totalsLines(st, dimCls)}</div>
        <div className="mt-3 overflow-hidden">{miniChart(st, selected)}</div>
      </div>
    );
  };
  /* Picker popup row: one account per row, vertical mini bars kept. */
  const accountRow = (acc: AccountView, stats: Map<string, AccStats>,
    pickerIds: string[]) => {
    const st = stats.get(acc.id) || emptyStats();
    const selected = ui.selectedAccountId === acc.id;
    const fav = isFav(acc.id);
    const dimCls = selected ? 'opacity-80' : 'text-[var(--dim)]';
    const stop = {
      onPointerDown: (e: React.PointerEvent) => e.stopPropagation(),
      onClick: (e: React.MouseEvent) => e.stopPropagation(),
    };
    return (
      <div key={acc.id} role="button" tabIndex={0} data-account-tile={acc.id}
        aria-label={acc.name}
        className={`relative shrink-0 min-h-[156px] flex items-start gap-2.5 border rounded-2xl px-3 pt-3 pb-3 text-left select-none cursor-pointer overflow-hidden ${selected ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)] shadow-[var(--shadow)]' : 'border-[var(--border)] bg-[var(--surface)]'}`}
        {...tileHandlers(acc, () => {
          ui.selectedAccountId = acc.id;
          ui.modal = null;
          bump();
        }, pickerIds)}>
        <button type="button" aria-label={t('sortCustom')}
          className={`relative z-[1] shrink-0 w-7 self-stretch rounded-lg border-0 bg-transparent text-base leading-none touch-pan-y cursor-grab ${dimCls}`}
          onPointerDown={e => {
            e.stopPropagation();
            const rowEl = (e.currentTarget as HTMLElement)
              .closest('[data-account-tile]') as HTMLElement;
            // Long-press the handle to lift; a scroll gesture from
            // here (touch-pan-y) scrolls the list and cancels.
            if (rowEl) beginReorder(acc, rowEl, e, pickerIds,
              e.currentTarget as HTMLElement);
          }}
          onClick={e => e.stopPropagation()}>⠿</button>
        <div className="relative z-[1] flex-1 min-w-0">
          <div className="text-base font-semibold truncate leading-snug mb-1">
            {acc.shared ? '👥 ' : ''}{acc.name}
          </div>
          {totalsLines(st, dimCls, 'text-xs')}
        </div>
        {/* Identical copy of the upright entry-card mini chart
            (same 122px inner width, height, labels and scale),
            anchored bottom-centre above the border. */}
        <div className="absolute left-1/2 -translate-x-1/2 bottom-2 w-[122px] pointer-events-none">
          {miniChart(st, selected)}
        </div>
        <span className="relative z-[1] flex items-center shrink-0 -mr-1.5">
          <button type="button" aria-label={t('favourite')} aria-pressed={fav} {...stop}
            className={`w-8 h-8 rounded-full border-0 bg-transparent text-lg leading-none ${fav ? (selected ? 'text-[var(--on-accent)]' : 'text-[var(--accent)]') : (selected ? 'opacity-60 text-[var(--on-accent)]' : 'text-[var(--dim)]')}`}
            onClick={e => { e.stopPropagation(); setAccPref(acc.id, { fav: !fav }); }}>
            {fav ? '★' : '☆'}
          </button>
          <button type="button" aria-label={t('accountMenu')} {...stop}
            className={`w-8 h-8 rounded-full border-0 bg-transparent text-lg leading-none ${selected ? 'text-[var(--on-accent)]' : 'text-[var(--dim)]'}`}
            onClick={e => {
              e.stopPropagation();
              ui.returnToPicker = true;
              ui.modal = { type: 'account-menu', accountId: acc.id };
              bump();
            }}>⋯</button>
        </span>
      </div>
    );
  };
  const accountScrollRow = (cards: React.ReactNode, inPicker = false,
    rowKey?: string) => (
    // snap-proximity, not mandatory: iOS WebKit can lock a mandatory
    // snap container after its children are reordered, leaving the
    // row unswipeable (amount-drag auto-scroll still worked because
    // it disables snapping). Keying by account order also remounts
    // a fresh scroll container after a reorder.
    <div data-account-scroll key={rowKey}
      className={inPicker
        ? 'flex gap-2.5 overflow-x-auto snap-x snap-proximity px-1.5 py-2.5 scroll-px-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
        : 'flex gap-2.5 overflow-x-auto snap-x snap-proximity -mx-5 px-5 py-2.5 scroll-px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'}>
      {cards}
    </div>
  );

  /* ---------- render helpers ---------- */
  const topbar = () => (
    <div className="sticky top-0 z-20 flex items-center justify-end pt-[calc(10px+env(safe-area-inset-top))] pb-2.5 bg-[color-mix(in_srgb,var(--bg)_88%,transparent)] backdrop-blur-[10px]">
      <button type="button" className={C.iconBtn} aria-label={t('settings')}
        onClick={() => { ui.page = 'settings'; bump(); }}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 9 19.4a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.51 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9c.24.6.86 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1z"/></svg></button>
    </div>
  );
  const tabbar = () => (
    <nav className="fixed left-0 right-0 bottom-0 z-30 bg-[var(--surface)] border-t border-[var(--border)] pb-safe">
      <div className="max-w-md mx-auto grid grid-cols-3">
        {([['entry', t('tabEntry')], ['today', t('tabToday')], ['history', t('tabHistory')]] as const)
          .map(([key, label]) => (
            <button key={key} type="button"
              className={`relative border-0 bg-transparent py-3.5 text-base ${ui.tab === key ? 'text-[var(--accent)] font-bold' : 'text-[var(--dim)] font-medium'}`}
              onClick={() => { ui.tab = key; ui.page = 'main'; ui.editingEntryId = null; ui.editingAmountId = null; ui.editingTimeId = null; bump(); }}>
              {ui.tab === key && <span className="absolute top-0 left-8 right-8 h-0.5 rounded-full bg-[var(--accent)]" />}
              {label}
            </button>
          ))}
      </div>
    </nav>
  );

  const entryPage = () => {
    const { digits, decimals } = digitModel();
    const longPrefix = CURRENCIES[ui.selectedCurrency].label.length > 3;
    const n = digits.length;
    let size = n <= 4 ? 48 : n === 5 ? 46 : n === 6 ? 42 : n === 7 ? 38 : n === 8 ? 32 : 28;
    if (longPrefix) size -= 4;
    const colW = Math.max(21, Math.round(size * 0.75));
    const entriesAll = allEntries();
    const selectedAcc = findAccount(ui.selectedAccountId);
    const saveLabel = selectedAcc
      ? t('saveTo', { account: selectedAcc.name }) : t('saveUncat');
    return (
      <>
        {topbar()}
        <div className="flex flex-wrap justify-center gap-1 pt-1 pb-2">
          {state.settings.enabledCurrencies.map(code => (
            <button key={code} type="button"
              className={ui.selectedCurrency === code
                ? 'border border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)] rounded-full px-3 py-1.5 font-semibold text-sm'
                : 'border border-[var(--border)] bg-[var(--surface)] rounded-full px-3 py-1.5 font-semibold text-sm text-[var(--dim)]'}
              onClick={() => selectCurrency(code)}>
              {code === state.settings.mainCurrency ? '★ ' : ''}{code}
            </button>
          ))}
        </div>
        <div className="text-center text-[var(--dim)] text-[11px] min-h-[18px] my-0.5">{rateLineText()}</div>

        <div className="relative flex items-center justify-center gap-1.5 py-2">
          <div className="relative flex items-start justify-center tabular-nums select-none touch-none px-1 py-0.5 rounded-xl"
            {...dragHandlers('amount')}>
            <div className="font-semibold text-[var(--dim)] whitespace-nowrap mr-1.5"
              style={{ fontSize: longPrefix ? 22 : 28, marginTop: 30 }}>
              {CURRENCIES[ui.selectedCurrency].label}
            </div>
            <div className="flex items-start">
              {digits.map((d, i) => (
                <span key={i} className="contents">
                  {decimals > 0 && d.isDecimalStart && (
                    <div className={`font-bold leading-[1.08] pt-9 ${ui.amountMinor === 0 ? 'text-[var(--dim)] opacity-50' : ''}`} style={{ fontSize: size }}>.</div>
                  )}
                  <div className="flex flex-col items-center">
                    <button type="button" aria-label="▲"
                      className="relative z-[3] border-0 bg-transparent text-[var(--dim)] text-2xl font-light leading-none h-9 px-1.5 rounded-lg active:bg-[var(--accent-soft)]"
                      onClick={() => digitStep(d.place, 1)}><svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 15 6-6 6 6"/></svg></button>
                    <div className={`font-bold leading-[1.08] text-center ${d.leading ? 'text-[var(--dim)] opacity-50' : ''}`}
                      style={{ fontSize: size, width: colW }}>{d.digit}</div>
                    <button type="button" aria-label="▼"
                      className="relative z-[3] border-0 bg-transparent text-[var(--dim)] text-2xl font-light leading-none h-9 px-1.5 rounded-lg active:bg-[var(--accent-soft)]"
                      onClick={() => digitStep(d.place, -1)}><svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>
                  </div>
                </span>
              ))}
            </div>
            <input type="text"
              inputMode={decimals === 0 ? 'numeric' : 'decimal'}
              autoComplete="off" aria-label={t('amount')}
              className="absolute inset-0 w-full h-full opacity-0 z-[2] border-0 outline-none bg-transparent text-transparent caret-transparent text-base touch-none appearance-none"
              value={ui.amountText ?? (ui.amountMinor === 0 ? '' : String(amountMajor()))}
              onFocus={e => {
                ui.amountText = ui.amountMinor === 0 ? '' : String(amountMajor());
                bump();
                requestAnimationFrame(() => e.target.select());
              }}
              onBlur={() => { ui.amountText = null; bump(); }}
              onChange={e => {
                // Keep the raw text while typing so "10." and "10.5"
                // survive re-renders; only the parsed value drives digits.
                let raw = e.target.value.replace(/,/g, '.').replace(/[^0-9.]/g, '');
                const dot = raw.indexOf('.');
                if (dot >= 0) {
                  raw = raw.slice(0, dot + 1) + raw.slice(dot + 1).replace(/\./g, '').slice(0, decimals);
                }
                ui.amountText = raw;
                const value = parseFloat(raw);
                setAmountMajor(isFinite(value) ? value : 0);
                bump();
              }} />
          </div>
          <div className="w-9 shrink-0 grid place-items-center">
            <button type="button" aria-label={t('clearAmount')}
              className={`w-9 h-11 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[17px] leading-none ${ui.amountMinor > 0 ? 'visible' : 'invisible'}`}
              onClick={() => { ui.amountMinor = 0; ui.amountText = null; bump(); }}>×</button>
          </div>
          <div role="slider" aria-label={t('amount')}
            className="shrink-0 w-12 h-32 rounded-full border border-[var(--border)] bg-[var(--surface)] flex flex-col items-center justify-between py-2.5 text-[28px] font-light text-[var(--dim)] touch-none select-none active:bg-[var(--accent)] active:text-[var(--on-accent)]"
            onPointerDown={onSliderDown} onPointerMove={onSliderMove}
            onPointerUp={onSliderUp} onPointerCancel={onSliderUp}>
            <svg className="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 15 6-6 6 6"/></svg><svg className="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
          </div>
        </div>
        {ui.deltaText && (
          <div className="text-center text-sm mt-1 text-[var(--accent)] font-bold">{ui.deltaText}</div>
        )}
        <input type="text" placeholder={t('descPlaceholder')} autoComplete="off"
          className="w-full mt-4 border border-[var(--border)] bg-[var(--surface)] rounded-2xl px-4 py-3 text-base text-left outline-none focus:border-[var(--accent)]"
          value={ui.description}
          onChange={e => { ui.description = e.target.value; bump(); }} />
        <button type="button"
          className="w-full mt-3 border-0 rounded-2xl bg-[var(--accent)] text-[var(--on-accent)] text-base font-semibold py-4 touch-none select-none"
          {...dragHandlers('save')}
          onClick={() => {
            if (Date.now() < ui.suppressClickUntil) return;
            saveEntry(ui.selectedAccountId);
          }}>
          {saveLabel}
        </button>

        {(() => {
          const stats = accountStats(entriesAll);
          // Entry page always shows every account (no favourite
          // filtering), in the chosen sort / custom order.
          const favs = sortedAccounts(allAccounts(), stats);
          return (
            <>
              <div className="flex items-center gap-2 mt-5 mb-2">
                <span className="text-base font-semibold">{t('accounts')}</span>
                <button type="button" aria-label={t('allAccounts')}
                  className="border border-[var(--border)] bg-[var(--surface)] rounded-full px-3.5 py-1.5 text-sm font-semibold max-w-[60%] truncate"
                  onClick={() => { ui.modal = { type: 'account-picker' }; bump(); }}>
                  {selectedAcc ? `${selectedAcc.shared ? '👥 ' : ''}${selectedAcc.name}` : t('uncategorized')} ▾
                </button>
              </div>
              {favs.length === 0 && (
                <p className="text-sm text-[var(--dim)] my-2">{t('noFavourites')}</p>
              )}
              {accountScrollRow(
                <>
                  {favs.map(acc => accountCard(acc, stats))}
                  {!ui.addAccountOpen && !ui.draggingAmount && (
                    <button type="button"
                      className="snap-start shrink-0 w-[150px] min-h-[208px] border border-dashed border-[var(--border)] bg-[var(--surface)] rounded-2xl px-4 py-3 text-[var(--dim)] font-semibold text-left"
                      onClick={() => { ui.addAccountOpen = true; bump(); }}>
                      {t('addAccount')}
                    </button>
                  )}
                </>,
                false,
                favs.map(a => a.id).join(','),
              )}
              {ui.addAccountOpen && (
                <form className="mt-1 border border-[var(--accent)] bg-[var(--surface)] rounded-2xl p-2 flex items-center gap-1.5"
                  onSubmit={async e => {
                    e.preventDefault();
                    const input = (e.target as HTMLFormElement).querySelector('input') as HTMLInputElement;
                    const name = input.value;
                    if (ui.createSharedChecked) {
                      if (!ui.cloudUser) { toast(t('shareNeedsLogin')); return; }
                      const acc = await createSharedAccount(name);
                      if (acc) { ui.selectedAccountId = acc.id; ui.addAccountOpen = false; ui.createSharedChecked = false; }
                    } else {
                      const acc = addAccount(name);
                      if (acc) { ui.selectedAccountId = acc.id; ui.addAccountOpen = false; }
                    }
                    bump();
                  }}>
                  <input type="text" autoFocus autoComplete="off"
                    placeholder={state.settings.language === 'en' ? 'e.g. Cash'
                      : state.settings.language === 'ja' ? '例：現金' : '例如：現金'}
                    className="flex-1 min-w-0 bg-transparent border-0 outline-none text-base px-2 py-1.5"
                    onKeyDown={e => {
                      if (e.key === 'Escape') { ui.addAccountOpen = false; bump(); }
                    }} />
                  <button type="submit"
                    className="border border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)] rounded-xl px-3 py-1.5 text-sm font-semibold shrink-0">
                    {state.settings.language === 'ja' ? '確定' : state.settings.language === 'en' ? 'OK' : '確定'}
                  </button>
                  <button type="button" aria-label={t('cancel')}
                    className="w-8 h-8 rounded-full border-0 bg-transparent text-[var(--dim)] text-lg leading-none shrink-0"
                    onClick={() => { ui.addAccountOpen = false; bump(); }}>×</button>
                </form>
              )}
              {ui.addAccountOpen && (
                <label className="flex items-center gap-2 text-sm mt-2.5">
                  <input type="checkbox" checked={ui.createSharedChecked}
                    onChange={e => { ui.createSharedChecked = e.target.checked; bump(); }} />
                  {t('createShared')}
                </label>
              )}
            </>
          );
        })()}
        {tabbar()}
      </>
    );
  };

  const applyFilters = (entries: Entry[]) => {
    const f = ui.filters;
    return entries.filter(e => {
      if (f.accounts.size && !f.accounts.has(e.accountId || '__none__')) return false;
      if (f.currencies.size && !f.currencies.has(e.currency)) return false;
      if (f.query && !e.description.toLowerCase().includes(f.query.toLowerCase())) return false;
      return true;
    });
  };

  // datetime-local value (Asia/Hong_Kong wall time) for an entry.
  const entryLocalInputValue = (e: Entry): string => {
    const d = e.createdAt ? new Date(e.createdAt) : null;
    if (!d || isNaN(d.getTime())) return `${e.date}T12:00`;
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Hong_Kong', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false,
    }).formatToParts(d);
    const get = (type: string) => parts.find(x => x.type === type)!.value;
    const hour = get('hour') === '24' ? '00' : get('hour');
    return `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}`;
  };


  /* ---------- split one entry across accounts ---------- */
  const splitEqualTexts = (totalMinor: number, n: number, currency: string): string[] => {
    const factor = minorFactor(currency);
    const base = Math.floor(totalMinor / n);
    const rem = totalMinor - base * n;
    return Array.from({ length: n }, (_, i) => {
      const minor = base + (i < rem ? 1 : 0);
      return CURRENCIES[currency].decimals
        ? (minor / factor).toFixed(CURRENCIES[currency].decimals)
        : String(minor);
    });
  };
  const openSplit = (e: Entry) => {
    const currentKey = e.sharedLedgerId ? sharedKey(e.sharedLedgerId) : e.accountId;
    const other = allAccounts().find(a => a.id !== currentKey);
    const keys: (string | null)[] = [currentKey, other ? other.id : null];
    const totalMinor = Math.round(e.amount * minorFactor(e.currency));
    const texts = splitEqualTexts(totalMinor, keys.length, e.currency);
    ui.modal = {
      type: 'split', entryId: e.id,
      parts: keys.map((key, i) => ({ key, amountText: texts[i] })),
    };
    bump();
  };

  /* ---------- settle （找數） ---------- */
  const setSettled = (ids: string[], settle: boolean, announce = true) => {
    const now = new Date().toISOString();
    const touchedLedgers = new Set<Ledger>();
    let personalTouched = false;
    const changed: string[] = [];
    for (const id of ids) {
      const located = locateEntry(id);
      if (!located || isSettled(located.entry) === settle) continue;
      located.entry.settledAt = settle ? now : null;
      located.entry.updatedAt = now;
      changed.push(id);
      if (located.ledger) touchedLedgers.add(located.ledger);
      else personalTouched = true;
    }
    if (!changed.length) return;
    touchedLedgers.forEach(ledger => saveLedger(ledger));
    if (personalTouched) { persistLocal(); scheduleCloudSave(); }
    if (announce) {
      toast(settle ? t('settleDone', { n: changed.length }) : t('unsettleDone'), 6000,
        { label: t('undo'), onClick: () => setSettled(changed, !settle, false) });
    }
    bump();
  };

  /* ---------- bulk delete / transfer (multi-select) ---------- */
  interface EntrySnapshot { entry: Entry; ledgerId: string | null }
  const snapshotEntries = (ids: string[]): EntrySnapshot[] => {
    const snaps: EntrySnapshot[] = [];
    for (const id of ids) {
      const located = locateEntry(id);
      if (located) snaps.push({ entry: { ...located.entry }, ledgerId: located.ledger ? located.ledger.id : null });
    }
    return snaps;
  };
  const removeEntriesByIds = (ids: string[]) => {
    const idSet = new Set(ids);
    const beforePersonal = state.entries.length;
    state.entries = state.entries.filter(e => !idSet.has(e.id));
    let personalTouched = state.entries.length !== beforePersonal;
    const touchedLedgers = new Set<Ledger>();
    for (const ledger of ledgers) {
      const before = ledger.entries.length;
      ledger.entries = ledger.entries.filter(e => !idSet.has(e.id));
      if (ledger.entries.length !== before) touchedLedgers.add(ledger);
    }
    return { personalTouched, touchedLedgers };
  };
  const saveTouched = (personalTouched: boolean, touchedLedgers: Set<Ledger>) => {
    touchedLedgers.forEach(ledger => saveLedger(ledger));
    if (personalTouched) { persistLocal(); scheduleCloudSave(); }
  };
  const restoreSnapshots = (snaps: EntrySnapshot[]) => {
    // Remove any current copies first (transfer undo), then put the
    // originals back exactly where they were (delete undo).
    const removed = removeEntriesByIds(snaps.map(snap => snap.entry.id));
    let personalTouched = removed.personalTouched;
    const touchedLedgers = removed.touchedLedgers;
    for (const snap of snaps) {
      const ledger = snap.ledgerId ? findLedger(snap.ledgerId) : null;
      if (ledger) {
        ledger.entries.push({ ...snap.entry });
        touchedLedgers.add(ledger);
      } else {
        state.entries.push({ ...snap.entry });
        personalTouched = true;
      }
    }
    saveTouched(personalTouched, touchedLedgers);
    bump();
  };
  const bulkDelete = (ids: string[]) => {
    const snaps = snapshotEntries(ids);
    if (!snaps.length) return;
    const removed = removeEntriesByIds(snaps.map(snap => snap.entry.id));
    saveTouched(removed.personalTouched, removed.touchedLedgers);
    toast(t('deletedDone', { n: snaps.length }), 6000,
      { label: t('undo'), onClick: () => restoreSnapshots(snaps) });
    bump();
  };
  const bulkTransfer = (ids: string[], targetKey: string | null) => {
    const target = targetKey ? findAccount(targetKey) : null;
    const targetLedger = target && target.shared ? findLedger(target.ledgerId!) : null;
    if (target && target.shared && !targetLedger) return;
    const snaps = snapshotEntries(ids).filter(snap => {
      const sourceKey = snap.ledgerId ? sharedKey(snap.ledgerId) : snap.entry.accountId;
      return sourceKey !== targetKey;
    });
    if (!snaps.length) return;
    const removed = removeEntriesByIds(snaps.map(snap => snap.entry.id));
    let personalTouched = removed.personalTouched;
    const touchedLedgers = removed.touchedLedgers;
    const now = new Date().toISOString();
    for (const snap of snaps) {
      // Preserve date/description/amount/currency/settled/recorder.
      const moved: Entry = { ...snap.entry, updatedAt: now };
      if (targetLedger) {
        targetLedger.entries.push({ ...moved, accountId: targetLedger.id, accountName: targetLedger.name });
        touchedLedgers.add(targetLedger);
      } else {
        state.entries.push({
          ...moved,
          accountId: target ? target.id : null,
          accountName: target ? target.name : null,
        });
        personalTouched = true;
      }
    }
    saveTouched(personalTouched, touchedLedgers);
    toast(t('transferredDone', {
      n: snaps.length,
      account: target ? target.name : t('uncategorized'),
    }), 6000, { label: t('undo'), onClick: () => restoreSnapshots(snaps) });
    bump();
  };

  const entryRow = (e: Entry) => {
    const editingDesc = ui.editingEntryId === e.id;
    const editingTime = ui.editingTimeId === e.id;
    const editing = editingDesc || editingTime;
    const settled = isSettled(e);
    const selecting = ui.settleSelectMode;
    const checked = ui.settleSelected.has(e.id);
    return (
      <div key={e.id} className={`flex items-center gap-2.5 bg-[var(--surface)] border rounded-2xl p-3 my-2 ${checked ? 'border-[var(--accent)]' : 'border-[var(--border)]'} ${settled ? 'opacity-60' : ''}`}>
        {selecting && (
          <button type="button" role="checkbox" aria-checked={checked} aria-label={t('settleSelect')}
            className={`w-7 h-7 shrink-0 rounded-full border-2 grid place-items-center text-sm font-bold ${checked ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--on-accent)]' : 'border-[var(--border)] text-transparent'}`}
            onClick={() => {
              if (checked) ui.settleSelected.delete(e.id); else ui.settleSelected.add(e.id);
              bump();
            }}>✓</button>
        )}
        <div className="flex-1 min-w-0">
          {editingDesc ? (
            <form className="flex gap-1.5 w-full" onSubmit={ev => {
              ev.preventDefault();
              const located = locateEntry(e.id);
              const input = (ev.target as HTMLFormElement).querySelector('input') as HTMLInputElement;
              if (located) {
                located.entry.description = input.value.trim();
                located.entry.updatedAt = new Date().toISOString();
                if (located.ledger) saveLedger(located.ledger);
                else { persistLocal(); scheduleCloudSave(); }
              }
              ui.editingEntryId = null; bump();
            }}>
              <input type="text" autoFocus defaultValue={e.description}
                placeholder={t('descPlaceholder')} autoComplete="off"
                ref={el => { el?.select(); }}
                className="flex-1 min-w-0 w-full border border-[var(--accent)] rounded-xl px-3 py-2.5 text-base bg-[var(--surface)] outline-none" />
              <button type="submit" className="border border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)] rounded-2xl px-3 py-2 text-sm font-semibold shrink-0">{t('save')}</button>
              <button type="button" className="border border-[var(--border)] bg-[var(--surface)] rounded-2xl px-3 py-2 text-sm font-semibold shrink-0"
                onClick={() => { ui.editingEntryId = null; bump(); }}>{t('cancel')}</button>
            </form>
          ) : (
            <div className={`text-base font-medium break-words ${e.description ? '' : 'text-[var(--dim)] font-semibold'} ${settled ? 'line-through' : ''}`}
              onClick={() => { ui.editingEntryId = e.id; ui.editingAmountId = null; ui.editingTimeId = null; bump(); }}>
              {e.description || t('addDesc')}
            </div>
          )}
          {editingTime ? (
            <form className="flex gap-1.5 items-center mt-1.5 w-full" onSubmit={ev => {
              ev.preventDefault();
              const located = locateEntry(e.id);
              const input = (ev.target as HTMLFormElement).querySelector('input') as HTMLInputElement;
              const value = input.value; // YYYY-MM-DDTHH:mm in Asia/Hong_Kong
              const parsed = value ? new Date(`${value}:00+08:00`) : null;
              if (!located || !parsed || isNaN(parsed.getTime())) { toast(t('editTime')); return; }
              located.entry.createdAt = parsed.toISOString();
              located.entry.date = value.slice(0, 10);
              located.entry.updatedAt = new Date().toISOString();
              if (located.ledger) saveLedger(located.ledger);
              else { persistLocal(); scheduleCloudSave(); }
              ui.editingTimeId = null; bump();
            }}>
              <input type="datetime-local" autoFocus defaultValue={entryLocalInputValue(e)}
                aria-label={t('editTime')}
                className="flex-1 min-w-0 border border-[var(--accent)] rounded-xl px-2.5 py-2 text-base bg-[var(--surface)] outline-none" />
              <button type="submit" className="border border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)] rounded-2xl px-3 py-2 text-sm font-semibold shrink-0">{t('save')}</button>
              <button type="button" className="border border-[var(--border)] bg-[var(--surface)] rounded-2xl px-3 py-2 text-sm font-semibold shrink-0"
                onClick={() => { ui.editingTimeId = null; bump(); }}>{t('cancel')}</button>
            </form>
          ) : (
          <div className="flex gap-2 items-center mt-1 flex-wrap">
            <button type="button" title={t('chooseAccount')}
              className="border border-[var(--border)] bg-[var(--surface-2)] rounded-full px-2.5 py-1 text-xs font-semibold text-[var(--dim)]"
              onClick={() => { ui.modal = { type: 'reassign', entryId: e.id }; bump(); }}>
              {e.accountId ? accountDisplayName(e) + ' ▾' : t('addCategory')}
            </button>
            <button type="button" title={t('splitTitle')}
              className="border border-[var(--border)] bg-[var(--surface-2)] rounded-full px-2.5 py-1 text-xs font-semibold text-[var(--dim)]"
              onClick={() => openSplit(e)}>{t('split')}</button>
            {settled ? (
              <>
                <span className="bg-[var(--surface-2)] rounded-full px-2.5 py-1 text-xs font-semibold text-[var(--dim)]">{t('settled')}</span>
                <button type="button"
                  className="border border-[var(--border)] bg-[var(--surface-2)] rounded-full px-2.5 py-1 text-xs font-semibold text-[var(--dim)]"
                  onClick={() => setSettled([e.id], false)}>{t('unsettle')}</button>
              </>
            ) : (
              <button type="button"
                className="border border-[var(--border)] bg-[var(--surface-2)] rounded-full px-2.5 py-1 text-xs font-semibold text-[var(--dim)]"
                onClick={() => setSettled([e.id], true)}>{t('settle')}</button>
            )}
            <span className="text-[var(--dim)] text-sm">
              <button type="button" title={t('editTime')}
                className="border-0 bg-transparent p-0 text-[var(--dim)] text-sm tabular-nums"
                onClick={() => { ui.editingTimeId = e.id; ui.editingEntryId = null; ui.editingAmountId = null; bump(); }}>
                {entryTimeText(e)}
              </button>
              {e.sharedLedgerId && e.createdByName ? ' · 👥 ' + t('recordedBy', { name: e.createdByName }) : ''}
            </span>
          </div>
          )}
        </div>
        {!editing && (ui.editingAmountId === e.id ? (
          <form className="flex gap-1.5 items-center" onSubmit={ev => {
            ev.preventDefault();
            const located = locateEntry(e.id);
            const input = (ev.target as HTMLFormElement).querySelector('input') as HTMLInputElement;
            const value = Number(input.value.replace(/,/g, ''));
            if (!located || !isFinite(value) || value <= 0) { toast(t('enterAmount')); return; }
            const factor = Math.pow(10, CURRENCIES[located.entry.currency].decimals);
            located.entry.amount = Math.round(value * factor) / factor;
            located.entry.updatedAt = new Date().toISOString();
            if (located.ledger) saveLedger(located.ledger);
            else { persistLocal(); scheduleCloudSave(); }
            ui.editingAmountId = null; bump();
          }}>
            <span className="text-[var(--dim)] text-sm">{CURRENCIES[e.currency].label}</span>
            <input type="text" autoFocus defaultValue={e.amount}
              inputMode={CURRENCIES[e.currency].decimals ? 'decimal' : 'numeric'}
              autoComplete="off" aria-label={t('amount')}
              ref={el => { el?.select(); }}
              className="w-24 border border-[var(--accent)] rounded-[10px] px-2.5 py-2 text-base bg-[var(--surface)] tabular-nums text-right outline-none" />
            <button type="submit" className="border border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)] rounded-2xl px-3 py-2 text-sm font-semibold shrink-0">{t('save')}</button>
            <button type="button" className="border border-[var(--border)] bg-[var(--surface)] rounded-2xl px-3 py-2 text-sm font-semibold shrink-0"
              onClick={() => { ui.editingAmountId = null; bump(); }}>{t('cancel')}</button>
          </form>
        ) : (
          <button type="button" title={t('editAmount')}
            className={`text-base font-semibold tabular-nums whitespace-nowrap border-0 bg-transparent px-0.5 py-1.5 ${settled ? 'line-through text-[var(--dim)]' : ''}`}
            onClick={() => { ui.editingAmountId = e.id; ui.editingEntryId = null; ui.editingTimeId = null; bump(); }}>
            {formatMoney(e.amount, e.currency)}
          </button>
        ))}
        {!editing && (
          <button type="button" aria-label={t('delete')}
            className="border-0 bg-transparent text-[var(--dim)] text-lg w-9 h-9 p-1.5 rounded-full shrink-0"
            onClick={() => {
              ui.modal = {
                type: 'confirm', title: t('confirmDeleteEntry'), confirmLabel: t('delete'),
                onConfirm: () => {
                  const located = locateEntry(e.id);
                  if (located && located.ledger) {
                    located.ledger.entries = located.ledger.entries.filter(x => x.id !== e.id);
                    saveLedger(located.ledger);
                  } else {
                    state.entries = state.entries.filter(x => x.id !== e.id);
                    persistLocal(); scheduleCloudSave();
                  }
                  bump();
                },
              };
              bump();
            }}>🗑</button>
        )}
      </div>
    );
  };

  const listArea = (scopeEntries: Entry[], grouped: boolean) => {
    const filtered = applyFilters(scopeEntries);
    const totals = totalsByCurrency(filtered); // settled excluded
    const settledTotals = settledTotalsByCurrency(filtered);
    const selectedVisible = filtered.filter(e => ui.settleSelected.has(e.id));
    const unsettledSelected = selectedVisible.filter(e => !isSettled(e));
    const selectedTotalsText = (() => {
      const map = new Map<string, number>();
      for (const e of selectedVisible) map.set(e.currency, (map.get(e.currency) || 0) + e.amount);
      return [...map.entries()].map(([c, amt]) => formatMoney(amt, c)).join(' · ');
    })();
    const exitSelectMode = () => { ui.settleSelectMode = false; ui.settleSelected.clear(); };
    const head = (
      <>
        <div className="flex items-center justify-between mt-2.5">
          <span className="text-[var(--dim)] text-sm">{t('summaryCount', { n: filtered.length })}</span>
          {filtered.length > 0 && (
            <button type="button" className={C.linkBtn} onClick={() => {
              if (ui.settleSelectMode) exitSelectMode(); else ui.settleSelectMode = true;
              bump();
            }}>{ui.settleSelectMode ? t('done') : t('settleSelect')}</button>
          )}
        </div>
        {ui.settleSelectMode && (
          <div className="flex items-center gap-2 flex-wrap bg-[var(--surface)] border border-[var(--border)] rounded-2xl px-3.5 py-2.5 my-2">
            <button type="button" className={C.linkBtn} onClick={() => {
              const allSelected = selectedVisible.length === filtered.length;
              filtered.forEach(e => allSelected
                ? ui.settleSelected.delete(e.id) : ui.settleSelected.add(e.id));
              bump();
            }}>{t('settleSelectAll')}</button>
            <span className="text-sm text-[var(--dim)] tabular-nums">
              {t('settleSelected', { n: selectedVisible.length })}
              {selectedVisible.length > 0 && ' · ' + selectedTotalsText}
            </span>
            <span className="flex-1" />
            <button type="button" disabled={!unsettledSelected.length}
              className={`border border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)] rounded-full px-4 py-1.5 text-sm font-semibold ${unsettledSelected.length ? '' : 'opacity-40'}`}
              onClick={() => {
                const ids = unsettledSelected.map(e => e.id);
                exitSelectMode();
                setSettled(ids, true);
              }}>{t('settle')}</button>
            <button type="button" disabled={!selectedVisible.length}
              className={`border border-[var(--border)] bg-[var(--surface)] rounded-full px-4 py-1.5 text-sm font-semibold ${selectedVisible.length ? '' : 'opacity-40'}`}
              onClick={() => {
                ui.modal = { type: 'bulkTransfer', ids: selectedVisible.map(e => e.id) };
                bump();
              }}>{t('transfer')}</button>
            <button type="button" disabled={!selectedVisible.length}
              className={`border border-[var(--danger)] text-[var(--danger)] bg-[var(--surface)] rounded-full px-4 py-1.5 text-sm font-semibold ${selectedVisible.length ? '' : 'opacity-40'}`}
              onClick={() => {
                const ids = selectedVisible.map(e => e.id);
                ui.modal = {
                  type: 'confirm',
                  title: t('confirmBulkDelete', { n: ids.length }),
                  body: t('bulkDeleteBody', { total: selectedTotalsText }),
                  confirmLabel: t('delete'),
                  onConfirm: () => { exitSelectMode(); bulkDelete(ids); },
                };
                bump();
              }}>{t('bulkDelete')}</button>
            <button type="button" className={C.linkBtn}
              onClick={() => { exitSelectMode(); bump(); }}>{t('cancel')}</button>
          </div>
        )}
        <div className="flex flex-wrap gap-2 my-2">
          {totals.map(([c, amt]) => (
            <span key={c} className="bg-[var(--accent-soft)] text-[var(--accent)] rounded-full px-3.5 py-1.5 font-bold tabular-nums">
              {formatMoney(amt, c)}
            </span>
          ))}
          {settledTotals.map(([c, amt]) => (
            <span key={'settled-' + c} className="bg-[var(--surface-2)] text-[var(--dim)] rounded-full px-3.5 py-1.5 font-semibold tabular-nums line-through">
              {t('settledTotal')} {formatMoney(amt, c)}
            </span>
          ))}
        </div>
      </>
    );
    if (!filtered.length) {
      return <>{head}<div className="text-center text-[var(--dim)] py-8 px-3">{t('noRecords')}</div></>;
    }
    if (!grouped) {
      return <>{head}{[...filtered]
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        .map(entryRow)}</>;
    }
    const byDay = new Map<string, Entry[]>();
    for (const e of filtered) {
      if (!byDay.has(e.date)) byDay.set(e.date, []);
      byDay.get(e.date)!.push(e);
    }
    const days = [...byDay.keys()].sort().reverse();
    return (
      <>{head}{days.map(day => {
        const dayEntries = byDay.get(day)!;
        const subtotals = totalsByCurrency(dayEntries)
          .map(([c, amt]) => formatMoney(amt, c)).join(' · ');
        return (
          <div key={day}>
            <div className="flex justify-between items-baseline gap-2.5 mt-5 mb-1.5 font-semibold text-base">
              <span>{day}</span>
              <span className="text-[var(--dim)] text-sm font-medium text-right tabular-nums">{subtotals}</span>
            </div>
            {[...dayEntries]
              .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
              .map(entryRow)}
          </div>
        );
      })}</>
    );
  };

  const filtersView = () => {
    const f = ui.filters;
    const accOpts = allAccounts().map(a => ({ key: a.id, label: (a.shared ? '👥 ' : '') + a.name }));
    const known = new Set(allAccounts().map(a => a.id));
    const orphans = new Map<string, string>();
    for (const e of allEntries()) {
      if (e.accountId && !known.has(e.accountId) && e.accountName) orphans.set(e.accountId, e.accountName);
    }
    for (const [id, name] of orphans) accOpts.push({ key: id, label: name });
    accOpts.push({ key: '__none__', label: t('uncategorized') });
    const present = new Set(allEntries().map(e => e.currency));
    const curOpts = CURRENCY_CODES.filter(c => present.has(c) || state.settings.enabledCurrencies.includes(c));
    const toggle = (set: Set<string>, key: string) => {
      if (set.has(key)) set.delete(key); else set.add(key);
      bump();
    };
    return (
      <div className={C.card}>
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold m-0">{t('filters')}</h2>
          <button type="button" className={C.linkBtn}
            onClick={() => { ui.filters = { accounts: new Set(), currencies: new Set(), query: '' }; bump(); }}>
            {t('clearFilter')}
          </button>
        </div>
        <div className="my-2.5">
          <div className="text-xs font-bold text-[var(--dim)] mb-1.5">{t('filterAccount')}</div>
          <div className="flex flex-wrap gap-1.5">
            {accOpts.map(o => (
              <button key={o.key} type="button"
                className={f.accounts.has(o.key) ? C.chipSel : C.chip}
                onClick={() => toggle(f.accounts, o.key)}>
                {f.accounts.has(o.key) ? '✓ ' : ''}{o.label}
              </button>
            ))}
          </div>
        </div>
        <div className="my-2.5">
          <div className="text-xs font-bold text-[var(--dim)] mb-1.5">{t('filterCurrency')}</div>
          <div className="flex flex-wrap gap-1.5">
            {curOpts.map(code => (
              <button key={code} type="button"
                className={f.currencies.has(code) ? C.chipSel : C.chip}
                onClick={() => toggle(f.currencies, code)}>
                {f.currencies.has(code) ? '✓ ' : ''}{code}
              </button>
            ))}
          </div>
        </div>
        <input type="search" placeholder={t('searchDesc')} autoComplete="off"
          className="w-full border border-[var(--border)] bg-[var(--surface)] rounded-2xl px-4 py-3 text-base outline-none focus:border-[var(--accent)]"
          value={f.query}
          onChange={e => { f.query = e.target.value; bump(); }} />
      </div>
    );
  };

  const todayPage = () => {
    const day = ui.selectedDate;
    const dayEntries = allEntries().filter(e => e.date === day);
    const totals = totalsByCurrency(dayEntries);
    const byAcc = new Map<string, { name: string; entries: Entry[] }>();
    for (const e of dayEntries.filter(x => !isSettled(x))) {
      const key = e.accountId || '__none__';
      if (!byAcc.has(key)) byAcc.set(key, { name: accountDisplayName(e), entries: [] });
      byAcc.get(key)!.entries.push(e);
    }
    const [y, m, d] = day.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    const weekday = new Intl.DateTimeFormat(localeOf(state.settings.language),
      { timeZone: 'UTC', weekday: 'long' }).format(dt);
    const title = state.settings.language === 'en'
      ? new Intl.DateTimeFormat('en', { timeZone: 'UTC', month: 'long', day: 'numeric' }).format(dt) + ' ' + weekday
      : state.settings.language === 'ja'
        ? `${m}月${d}日 ${weekday}`
        : `${m}月${d}日 ${weekday}`;
    const isToday = day === todayHK();
    return (
      <>
        {topbar()}
        <div className="flex items-center justify-between gap-2 my-2">
          <button type="button" aria-label={t('prevDay').replace('‹ ', '')}
            className="border border-[var(--border)] bg-[var(--surface)] rounded-full w-11 h-11 p-0 text-2xl leading-none grid place-items-center text-[var(--dim)] shrink-0"
            onClick={() => { ui.selectedDate = addDays(day, -1); bump(); }}>‹</button>
          <div className="text-center">
            <div className="font-bold text-xl flex items-center justify-center gap-2">
              {title}
              {isToday && (
                <span className="bg-[var(--accent)] text-[var(--on-accent)] rounded-full px-2.5 py-0.5 text-xs font-semibold">
                  {t('today')}
                </span>
              )}
            </div>
            <div className="text-[var(--dim)] text-xs tabular-nums">{day}</div>
          </div>
          <button type="button" aria-label={t('nextDay').replace(' ›', '')} disabled={isToday}
            className="border border-[var(--border)] bg-[var(--surface)] rounded-full w-11 h-11 p-0 text-2xl leading-none grid place-items-center text-[var(--dim)] shrink-0"
            onClick={() => { if (!isToday) { ui.selectedDate = addDays(day, 1); bump(); } }}>›</button>
        </div>
        <div className="flex items-center justify-center gap-3">
          <input type="date" value={day} max={todayHK()}
            className="border border-[var(--border)] bg-[var(--surface)] rounded-[10px] px-2.5 py-1.5"
            onChange={e => { if (e.target.value) { ui.selectedDate = e.target.value; bump(); } }} />
          {!isToday && (
            <button type="button" className={C.linkBtn}
              onClick={() => { ui.selectedDate = todayHK(); bump(); }}>{t('backToday')}</button>
          )}
        </div>
        <div className="bg-[var(--surface)] border border-[var(--border)] rounded-3xl px-5 py-4 my-3 text-center">
          <div className="text-sm text-[var(--dim)]">{t('dayTotal')}</div>
          {totals.length ? totals.map(([c, amt]) => (
            <div key={c} className="text-3xl font-bold tabular-nums">{formatMoney(amt, c)}</div>
          )) : dayEntries.length
            ? <div className="text-3xl font-bold tabular-nums">{formatMoney(0, state.settings.mainCurrency)}</div>
            : <div className="text-[var(--dim)]">{t('noRecords')}</div>}
          {byAcc.size > 0 && (
            <div className="text-left mt-3">
              <h3 className="text-sm font-semibold mt-3.5 mb-2">{t('byAccount')}</h3>
              {[...byAcc.values()].map((g, i) => (
                <div key={i} className="flex justify-between gap-2.5 py-2 border-b border-[var(--border)] last:border-b-0">
                  <span>{g.name}</span>
                  <span className="tabular-nums">{totalsByCurrency(g.entries).map(([c, amt]) => formatMoney(amt, c)).join(' · ')}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        {filtersView()}
        {listArea(dayEntries, false)}
        {tabbar()}
      </>
    );
  };

  const historyPage = () => (
    <>
      {topbar()}
      <h1 className="text-xl font-bold mt-1 mb-3">{t('tabHistory')}</h1>
      {filtersView()}
      {listArea(allEntries(), true)}
      {tabbar()}
    </>
  );

  const currencyRows = () => {
    const q = ui.currencySearch.trim().toLowerCase();
    return CURRENCY_CODES
      .filter(code => !q || code.toLowerCase().includes(q) ||
        CURRENCIES[code].label.toLowerCase().includes(q) ||
        currencyName(code, state.settings.language).toLowerCase().includes(q))
      .map(code => {
        const enabled = state.settings.enabledCurrencies.includes(code);
        const isMain = state.settings.mainCurrency === code;
        return (
          <div key={code} className={C.optionRow}>
            <button type="button" className="flex items-center gap-2 border-0 bg-transparent text-left flex-1 p-0"
              onClick={() => toggleCurrency(code)}>
              <span className="text-[var(--accent)] font-extrabold min-w-[22px] text-center">{enabled ? '✓' : ''}</span>
              <span><strong>{CURRENCIES[code].label}</strong>
                <span className="text-[var(--dim)] text-sm"> {code} · {currencyName(code, state.settings.language)}</span>
              </span>
            </button>
            <button type="button" aria-label={t('setMain')}
              className={`border-0 bg-transparent text-xl px-2 py-1 ${isMain ? 'text-amber-600' : 'text-[var(--dim)]'}`}
              onClick={() => setMainCurrency(code)}>{isMain ? '★' : '☆'}</button>
          </div>
        );
      });
  };

  const authForm = () => (
    <>
      {/* Native uses the GoogleSignIn SDK sheet; web uses the popup. */}
      <button type="button" className={`${C.btnPrimary} ${C.btnBlock}`} onClick={googleLogin}>
        {t('googleLogin')}
      </button>
      {!isNative() && <p className="text-[var(--dim)] text-sm">{t('popupHint')}</p>}
      <input type="email" placeholder={t('email')} autoComplete="email" className={C.input}
        value={ui.authEmail} onChange={e => { ui.authEmail = e.target.value; bump(); }} />
      <input type="password" placeholder={t('password')} autoComplete="current-password" className={C.input}
        value={ui.authPassword} onChange={e => { ui.authPassword = e.target.value; bump(); }} />
      <div className="flex gap-2">
        <button type="button" className={`${C.btnPrimary} flex-1`} onClick={() => emailAuth(false)}>{t('login')}</button>
        <button type="button" className={`${C.btn} flex-1`} onClick={() => emailAuth(true)}>{t('register')}</button>
      </div>
    </>
  );

  const cloudSection = () => {
    const configured = !!getFirebaseConfig();
    return (
      <div className={C.card}>
        <h2 className="text-base font-semibold mt-0 mb-2.5">{t('cloud')}</h2>
        {!configured ? (
          <>
            <p className="text-[var(--dim)] text-sm leading-relaxed">{t('cloudNotConfigured')}</p>
            <p className="text-sm">{t('pasteConfig')}</p>
            <textarea placeholder='{"apiKey":"...","authDomain":"...","projectId":"...","appId":"..."}'
              className="w-full border border-[var(--border)] bg-[var(--surface)] rounded-2xl px-3 py-2.5 font-mono text-[13px] min-h-24 my-1.5"
              value={ui.configText} onChange={e => { ui.configText = e.target.value; bump(); }} />
            <button type="button" className={`${C.btn} ${C.btnBlock}`} onClick={() => {
              try {
                const cfg = parseConfigText(ui.configText);
                if (!cfg.apiKey || !cfg.projectId) throw new Error('bad');
                localStorage.setItem(LS_CONFIG, JSON.stringify(cfg));
                if (initFirebase()) toast(t('configSaved'));
                bump();
              } catch { toast(t('configInvalid')); }
            }}>{t('saveConfig')}</button>
          </>
        ) : ui.cloudUser ? (
          <>
            <p>
              <span className={`inline-block w-[9px] h-[9px] rounded-full mr-1.5 ${ui.syncStatus === 'synced' ? 'bg-green-600' : ui.syncStatus === 'error' ? 'bg-[var(--danger)]' : ui.syncStatus === 'syncing' ? 'bg-amber-600' : 'bg-[var(--dim)]'}`} />
              {t('loggedInAs', { email: ui.cloudUser.email || ui.cloudUser.uid })}
            </p>
            <p className="text-[var(--dim)] text-sm">{syncLabel()}</p>
            {needsVerification() && (<>
              <p className="text-sm leading-relaxed">{state.settings.language === 'en'
                ? 'Your email is not verified yet. Cloud sync and shared accounts stay off until you click the verification link in your inbox.'
                : state.settings.language === 'ja'
                ? 'メール未確認のため、確認リンクをクリックするまでクラウド同期は無効です。'
                : '你嘅電郵未驗證，撳咗信箱入面嘅驗證連結之前，雲端同步同共享帳戶會暫停（本機記帳照常）。'}</p>
              <button type="button" className={`${C.btn} ${C.btnBlock}`} onClick={async () => {
                const u = getAuth().currentUser;
                if (!u) return;
                try { await sendEmailVerification(u); toast(state.settings.language === 'en' ? 'Verification email resent' : '驗證電郵已重寄'); }
                catch (err) { authError(err); }
              }}>{state.settings.language === 'en' ? 'Resend verification email' : state.settings.language === 'ja' ? '確認メールを再送' : '重寄驗證電郵'}</button>
              <button type="button" className={`${C.btnPrimary} ${C.btnBlock}`} onClick={async () => {
                const u = getAuth().currentUser;
                if (!u) return;
                await u.reload();
                await u.getIdToken(true);
                if (u.emailVerified && ui.cloudUser) {
                  ui.cloudUser = { ...ui.cloudUser, emailVerified: true };
                  stateRef.current.settings.cloudProvider = 'firebase';
                  persistLocal();
                  subscribeLedgers(u.uid);
                  handleCloudLogin(u.uid);
                  toast(state.settings.language === 'en' ? 'Email verified — cloud sync on' : '電郵已驗證，雲端同步已開啟');
                } else {
                  toast(state.settings.language === 'en' ? 'Not verified yet' : '仲未驗證到，請先撳信箱連結');
                }
                bump();
              }}>{state.settings.language === 'en' ? 'I have verified' : state.settings.language === 'ja' ? '確認しました' : '我已驗證'}</button>
            </>)}
            <button type="button" className={`${C.btn} ${C.btnBlock}`} onClick={async () => {
              try {
                const snap = await getDoc(cloudDocRef(ui.cloudUser!.uid));
                if (snap.exists()) {
                  const entries = await migratePersonalEntries(ui.cloudUser!.uid, snap.data());
                  const cloudState = sanitizeState(snap.data());
                  cloudState.entries = entries;
                  fbRef.current.syncedPersonal = entryHashMap(entries);
                  fbRef.current.cloudReady = true;
                  importCloudState(cloudState, (snap.data() as any).updatedAtMs);
                  toast(t('cloudImported'));
                } else toast(t('noCloudSave'));
              } catch { toast(t('syncError')); }
            }}>{t('importCloud')}</button>
            <button type="button" className={`${C.btn} ${C.btnBlock}`}
              onClick={() => pushToCloud(true)}>{t('uploadLocal')}</button>
            <button type="button" className={`${C.btn} ${C.btnBlock}`}
              onClick={() => { nativeGoogleSignOut(); signOut(getAuth()).catch(() => {}); }}>{t('logout')}</button>
          </>
        ) : (
          <>
            <p className="text-[var(--dim)] text-sm">{t('cloudLocal')}</p>
            {authForm()}
          </>
        )}
      </div>
    );
  };

  const sharedSection = () => (
    <div className={C.card}>
      <h2 className="text-base font-semibold mt-0 mb-2.5">👥 {t('sharedAccount')}</h2>
      {!ui.cloudUser ? (
        <p className="text-[var(--dim)] text-sm leading-relaxed">{t('shareNeedsLogin')}</p>
      ) : ledgers.length ? ledgers.map(l => (
        <div key={l.id} className={C.optionRow}>
          <span>👥 {l.name} <span className="text-[var(--dim)] text-sm">· {t('members')} {(l.memberUids || []).length}</span></span>
          <button type="button" className={C.linkBtn} onClick={() => {
            ui.modal = { type: 'share', ledgerId: l.id };
            loadInvites(l.id);
            bump();
          }}>{t('manageSharing')}</button>
        </div>
      )) : <p className="text-[var(--dim)] text-sm">{t('noSharedAccounts')}</p>}
      <h3 className="text-sm font-semibold mt-3.5 mb-2">{t('joinWithCode')}</h3>
      <div className="flex gap-2">
        <input type="text" placeholder={t('joinCodePlaceholder')} autoComplete="off"
          className="flex-1 min-w-0 border border-[var(--border)] bg-[var(--surface)] rounded-2xl px-4 py-3 text-base uppercase outline-none focus:border-[var(--accent)]"
          value={ui.joinCode} onChange={e => { ui.joinCode = e.target.value; bump(); }} />
        <button type="button" className={C.btnPrimary}
          onClick={() => beginJoin(ui.joinCode)}>{t('join')}</button>
      </div>
    </div>
  );

  const settingsPage = () => (
    <>
      <div className="sticky top-0 z-20 flex items-center justify-between pt-[calc(10px+env(safe-area-inset-top))] pb-2.5 bg-[color-mix(in_srgb,var(--bg)_88%,transparent)] backdrop-blur-[10px]">
        <div className="flex items-center gap-2">
          <button type="button" className={C.iconBtn} aria-label={t('back')}
            onClick={() => { ui.page = 'main'; bump(); }}>‹</button>
          <h1 className="text-xl font-bold m-0">{t('settings')}</h1>
        </div>
        <span className="text-xs text-[var(--dim)]">{syncLabel()}</span>
      </div>
      <div className={C.card}>
        <h2 className="text-base font-semibold mt-0 mb-2.5">{t('language')}</h2>
        {LANGUAGES.map(l => (
          <button key={l.code} type="button" className={C.optionRow}
            onClick={() => { state.settings.language = l.code; saveState(); }}>
            <span>{l.name}</span>
            <span className="text-[var(--accent)] font-extrabold min-w-[22px] text-center">
              {state.settings.language === l.code ? '✓' : ''}
            </span>
          </button>
        ))}
      </div>
      <div className={C.card}>
        <h2 className="text-base font-semibold mt-0 mb-2.5">{t('currency')}</h2>
        <p className="text-[var(--dim)] text-sm">
          {t('mainCurrency')}：★ {CURRENCIES[state.settings.mainCurrency].label} · {t('enabledCurrencies')}
        </p>
        <input type="search" placeholder={t('searchCurrency')} autoComplete="off"
          className="w-full border border-[var(--border)] bg-[var(--surface)] rounded-2xl px-4 py-3 text-base outline-none focus:border-[var(--accent)]"
          value={ui.currencySearch} onChange={e => { ui.currencySearch = e.target.value; bump(); }} />
        <div>{currencyRows()}</div>
      </div>
      {cloudSection()}
      {sharedSection()}
      <div className={C.card}>
        <h2 className="text-base font-semibold mt-0 mb-2.5">{state.settings.language === 'en' ? 'App update' : state.settings.language === 'ja' ? 'アプリ更新' : '應用程式更新'}</h2>
        <button type="button" className={`${C.btn} ${C.btnBlock}`}
          disabled={!!ui.updateStage}
          onClick={async () => {
            const lang = state.settings.language;
            if (isNative()) {
              // Native: download + apply immediately (reloads into the
              // new bundle). Background auto-check still stages for
              // next launch so it never interrupts entry.
              const label = (stage: string) => {
                ui.updateStage = stage === 'downloading'
                  ? (lang === 'en' ? 'Downloading update…' : lang === 'ja' ? 'ダウンロード中…' : '下載更新中…')
                  : stage === 'applying'
                  ? (lang === 'en' ? 'Applying update…' : lang === 'ja' ? '適用中…' : '套用更新中…')
                  : (lang === 'en' ? 'Checking…' : lang === 'ja' ? '確認中…' : '檢查中…');
                bump();
              };
              const result = await manualOtaUpdate(label);
              ui.updateStage = '';
              bump();
              toast(result === 'up-to-date'
                ? (lang === 'en' ? 'Already up to date' : lang === 'ja' ? '最新版です' : '已係最新版')
                : (lang === 'en' ? 'Update check failed' : lang === 'ja' ? '更新確認に失敗しました' : '檢查更新失敗，稍後再試'), 4000);
              return;
            }
            try {
              const reg = await navigator.serviceWorker?.getRegistration();
              await reg?.update();
              const keys = await caches.keys();
              await Promise.all(keys.map(k => caches.delete(k)));
            } catch { /* reload anyway */ }
            location.reload();
          }}>
          {ui.updateStage || (state.settings.language === 'en' ? 'Check for updates' : state.settings.language === 'ja' ? '更新を確認' : '檢查更新')}
        </button>
        <p className="text-[var(--dim)] text-xs mt-2.5 mb-0 break-all">
          {APP_VERSION}{isNative() ? ' · native' : ' · web'}
          {lastGoogleStage() ? ` · Google: ${lastGoogleStage()}` : ''}
        </p>
      </div>
      <div className={C.card}>
        <h2 className="text-base font-semibold mt-0 mb-2.5">{t('exportData')}</h2>
        <button type="button" className={`${C.btn} ${C.btnBlock}`}
          onClick={() => download(`expense-backup-${todayHK()}.json`,
            buildExportJSON(state, ledgers, allEntries()), 'application/json')}>
          {t('exportJson')}
        </button>
        <button type="button" className={`${C.btn} ${C.btnBlock}`}
          onClick={() => download(`expense-records-${todayHK()}.csv`,
            buildExportCSV(allEntries(), accountDisplayName), 'text/csv;charset=utf-8')}>
          {t('exportCsv')}
        </button>
      </div>
      <div className={C.card}>
        <h2 className="text-base font-semibold mt-0 mb-2.5">{t('importData')}</h2>
        <label className={`${C.btn} ${C.btnBlock} text-center block`}>
          {t('importFile')}
          <input type="file" accept=".json,.csv,application/json,text/csv" className="hidden"
            onChange={async e => {
              const file = e.target.files && e.target.files[0];
              e.target.value = '';
              if (!file) return;
              try {
                const text = await file.text();
                ui.importPreview = parseImportFile(text, file.name);
                ui.importSettingsToo = false;
                ui.modal = { type: 'import' };
              } catch { toast(t('importInvalid')); }
              bump();
            }} />
        </label>
      </div>
    </>
  );

  const onboarding = () => {
    const step = ui.onboardingStep;
    const bigOption = (selected: boolean) =>
      `w-full flex justify-between items-center border-[1.5px] rounded-2xl px-4 py-3.5 my-2 text-base font-semibold text-left ${selected ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]' : 'border-[var(--border)] bg-[var(--surface)]'}`;
    return (
      <div className="fixed inset-0 z-[60] overflow-y-auto bg-[var(--bg)] px-5 pt-[calc(18px+env(safe-area-inset-top))] pb-[calc(24px+env(safe-area-inset-bottom))]">
        <div className="max-w-md mx-auto">
          <div className="flex gap-1.5 mt-3.5 mb-5">
            {[0, 1, 2].map(i => (
              <span key={i} className={`flex-1 h-[5px] rounded-full ${i <= step ? 'bg-[var(--accent)]' : 'bg-[var(--border)]'}`} />
            ))}
          </div>
          {step === 0 && (
            <>
              <h1 className="text-2xl font-bold my-1.5">{t('obWelcome')}</h1>
              <p className="text-[var(--dim)] text-sm leading-relaxed mb-4">
                <strong>{t('obLangTitle')}</strong><br />{t('obLangLead')}
              </p>
              {LANGUAGES.map(l => (
                <button key={l.code} type="button" className={bigOption(state.settings.language === l.code)}
                  onClick={() => { state.settings.language = l.code; persistLocal(); bump(); }}>
                  <span>{l.name}</span>
                  <span>{state.settings.language === l.code ? '✓' : ''}</span>
                </button>
              ))}
              <div className="flex gap-2.5 mt-5">
                <button type="button" className={`${C.btnPrimary} flex-1 py-3.5`}
                  onClick={() => { ui.onboardingStep = 1; bump(); }}>{t('next')}</button>
              </div>
            </>
          )}
          {step === 1 && (
            <>
              <h1 className="text-2xl font-bold my-1.5">{t('obCurrencyTitle')}</h1>
              <p className="text-[var(--dim)] text-sm leading-relaxed mb-4">{t('obCurrencyLead')}</p>
              <div className={`${C.card} !my-0`}>
                <input type="search" placeholder={t('searchCurrency')} autoComplete="off"
                  className="w-full border border-[var(--border)] bg-[var(--surface)] rounded-2xl px-4 py-3 text-base outline-none focus:border-[var(--accent)]"
                  value={ui.currencySearch} onChange={e => { ui.currencySearch = e.target.value; bump(); }} />
                <div>{currencyRows()}</div>
              </div>
              <div className="flex gap-2.5 mt-5">
                <button type="button" className={`${C.btn} flex-1 py-3.5`}
                  onClick={() => { ui.onboardingStep = 0; bump(); }}>{t('back')}</button>
                <button type="button" className={`${C.btnPrimary} flex-1 py-3.5`}
                  onClick={() => { ui.onboardingStep = 2; bump(); }}>{t('next')}</button>
              </div>
            </>
          )}
          {step === 2 && (
            <>
              <h1 className="text-2xl font-bold my-1.5">{t('obCloudTitle')}</h1>
              <p className="text-[var(--dim)] text-sm leading-relaxed mb-4">{t('obCloudLead')}</p>
              {ui.pendingInvite && (
                <div className="bg-[var(--warn-soft)] rounded-xl px-3.5 py-3 text-sm my-2.5">👥 {t('invitePending')}</div>
              )}
              {getFirebaseConfig() ? authForm()
                : <div className="bg-[var(--warn-soft)] rounded-xl px-3.5 py-3 text-sm my-2.5">{t('cloudNotConfigured')}</div>}
              <div className="flex gap-2.5 mt-5">
                <button type="button" className={`${C.btn} flex-1 py-3.5`}
                  onClick={() => { ui.onboardingStep = 1; bump(); }}>{t('back')}</button>
                <button type="button" className={`${C.btnPrimary} flex-1 py-3.5`}
                  onClick={() => {
                    state.settings.onboarded = true;
                    state.settings.cloudProvider = ui.cloudUser ? 'firebase' : 'local';
                    persistLocal(); scheduleCloudSave(); bump();
                    maybePromptPendingInvite();
                  }}>{t('skipLocal')}</button>
              </div>
            </>
          )}
        </div>
      </div>
    );
  };

  const modalView = () => {
    const backdrop = (children: React.ReactNode, dismissable = true) => (
      <div className="fixed inset-0 z-[70] bg-black/45 grid place-items-end sm:place-items-center p-3.5"
        onClick={dismissable ? () => { ui.modal = null; bump(); } : undefined}>
        <div className="w-full max-w-[480px] max-h-[86dvh] overflow-y-auto bg-[var(--surface)] rounded-[20px] p-5 shadow-[var(--shadow)]"
          onClick={e => e.stopPropagation()}>
          {children}
        </div>
      </div>
    );
    const actions = (children: React.ReactNode) => (
      <div className="flex flex-col gap-2 mt-4 [&>button]:w-full [&>button]:py-3">{children}</div>
    );
    if (ui.conflict) {
      return backdrop(
        <>
          <h2 className="text-lg font-bold mt-0 mb-2.5">{t('conflictTitle')}</h2>
          <p className="text-[var(--dim)] leading-relaxed">{t('conflictBody')}</p>
          {actions(
            <>
              <button type="button" className={C.btnPrimary} onClick={() => resolveConflict('cloud')}>{t('useCloud')}</button>
              <button type="button" className={C.btn} onClick={() => resolveConflict('merge')}>{t('mergeBoth')}</button>
              <button type="button" className={C.btnDanger} onClick={() => resolveConflict('upload')}>{t('uploadOverwrite')}</button>
            </>,
          )}
        </>, false);
    }
    const m = ui.modal;
    if (!m) return null;
    if (m.type === 'account-picker') {
      const stats = accountStats(allEntries());
      const list = sortedAccounts(allAccounts(), stats);
      const sortModes: [string, string][] = [
        ['custom', t('sortCustom')], ['name', t('sortName')],
        ['today', t('today')], ['month', t('thisMonth')],
        ['total', t('totalAll')], ['recent', t('sortRecent')],
      ];
      return backdrop(
        <>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold mt-0 mb-0">{t('allAccounts')}</h2>
            <button type="button" aria-label={t('cancel')}
              className="w-9 h-9 rounded-full border border-[var(--border)] bg-[var(--surface)] text-lg leading-none"
              onClick={() => { ui.modal = null; ui.pickerAddOpen = false; bump(); }}>×</button>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap mt-3 mb-2">
            <span className="text-xs text-[var(--dim)] mr-0.5">{t('sortBy')}</span>
            {sortModes.map(([mode, label]) => (
              <button key={mode} type="button"
                className={state.settings.accountSort === mode ? C.chipSel : C.chip}
                onClick={() => {
                  state.settings.accountSort = mode;
                  persistLocal(); scheduleCloudSave(); bump();
                }}>{label}</button>
            ))}
          </div>
          <div data-account-scroll data-account-vertical
            className="flex flex-col gap-2 overflow-y-auto max-h-[52dvh] px-1.5 py-2.5 -mx-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {list.map(acc => accountRow(acc, stats, list.map(a => a.id)))}
            {!ui.pickerAddOpen && (
              <button type="button"
                className="shrink-0 border border-dashed border-[var(--border)] bg-[var(--surface)] rounded-2xl px-4 py-3.5 text-[var(--dim)] font-semibold text-left"
                onClick={() => { ui.pickerAddOpen = true; bump(); }}>
                {t('addAccount')}
              </button>
            )}
          </div>
          {ui.pickerAddOpen && (
            <form className="mt-1 border border-[var(--accent)] bg-[var(--surface)] rounded-2xl p-2 flex items-center gap-1.5"
              onSubmit={async e => {
                e.preventDefault();
                const input = (e.target as HTMLFormElement).querySelector('input') as HTMLInputElement;
                const name = input.value;
                if (ui.createSharedChecked) {
                  if (!ui.cloudUser) { toast(t('shareNeedsLogin')); return; }
                  const acc = await createSharedAccount(name);
                  if (acc) { ui.selectedAccountId = acc.id; ui.pickerAddOpen = false; ui.createSharedChecked = false; ui.modal = null; }
                } else {
                  const acc = addAccount(name);
                  if (acc) { ui.selectedAccountId = acc.id; ui.pickerAddOpen = false; ui.modal = null; }
                }
                bump();
              }}>
              <input type="text" autoFocus autoComplete="off"
                placeholder={state.settings.language === 'en' ? 'e.g. Cash'
                  : state.settings.language === 'ja' ? '例：現金' : '例如：現金'}
                className="flex-1 min-w-0 bg-transparent border-0 outline-none text-base px-2 py-1.5"
                onKeyDown={e => {
                  if (e.key === 'Escape') { ui.pickerAddOpen = false; bump(); }
                }} />
              <button type="submit"
                className="border border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)] rounded-xl px-3 py-1.5 text-sm font-semibold shrink-0">
                {state.settings.language === 'en' ? 'OK' : '確定'}
              </button>
              <button type="button" aria-label={t('cancel')}
                className="w-8 h-8 rounded-full border-0 bg-transparent text-[var(--dim)] text-lg leading-none shrink-0"
                onClick={() => { ui.pickerAddOpen = false; bump(); }}>×</button>
            </form>
          )}
          {ui.pickerAddOpen && (
            <label className="flex items-center gap-2 text-sm mt-2.5">
              <input type="checkbox" checked={ui.createSharedChecked}
                onChange={e => { ui.createSharedChecked = e.target.checked; bump(); }} />
              {t('createShared')}
            </label>
          )}
          <p className="text-xs text-[var(--dim)] mt-2">
            {state.settings.language === 'en'
              ? 'Tap a row to choose · long-press ⠿ to reorder · ⋯ to rename / delete / share'
              : state.settings.language === 'ja'
              ? '行をタップで選択 · ⠿ を長押しで並び替え · ⋯ で名前変更・削除・共有'
              : '撳行揀帳戶 · 長按 ⠿ 排序 · ⋯ 改名／刪除／分享'}
          </p>
        </>);
    }
    if (m.type === 'account-menu') {
      if (isSharedKey(m.accountId)) {
        const ledger = findLedger(ledgerIdFromKey(m.accountId));
        if (!ledger) return null;
        const isOwner = ui.cloudUser && ledger.ownerUid === ui.cloudUser.uid;
        return backdrop(
          <>
            <h2 className="text-lg font-bold mt-0 mb-2.5">👥 {ledger.name}</h2>
            <p className="text-[var(--dim)] text-sm">{t('sharedAccount')} · {t('members')} {(ledger.memberUids || []).length}</p>
            {isOwner ? (
              <form onSubmit={e => {
                e.preventDefault();
                const name = ((e.target as HTMLFormElement).querySelector('input') as HTMLInputElement).value.trim();
                if (name) {
                  const dup = allAccounts().find(a => a.id !== m.accountId &&
                    a.name.toLowerCase() === name.toLowerCase());
                  if (dup) { toast(t('accountExists')); return; }
                  ledger.name = name;
                  for (const en of ledger.entries) en.accountName = name;
                  saveLedger(ledger);
                }
                ui.modal = ui.returnToPicker ? { type: 'account-picker' } : null; ui.returnToPicker = false; bump();
              }}>
                <label className="text-sm text-[var(--dim)]">{t('renameAccount')}</label>
                <input type="text" autoFocus defaultValue={ledger.name} autoComplete="off"
                  ref={el => { el?.select(); }} className={C.input} />
                {actions(<button type="submit" className={C.btnPrimary}>{t('save')}</button>)}
              </form>
            ) : <p className="text-[var(--dim)] text-sm">{t('renameOwnerOnly')}</p>}
            {actions(
              <>
                <button type="button" className={C.btn} onClick={() => {
                  ui.modal = { type: 'share', ledgerId: ledger.id };
                  loadInvites(ledger.id); bump();
                }}>{t('manageSharing')}</button>
                {isOwner
                  ? <button type="button" className={C.btnDanger} onClick={() => {
                      ui.modal = {
                        type: 'confirm', title: t('confirmDeleteShared'),
                        confirmLabel: t('deleteAccount'),
                        onConfirm: () => deleteShared(ledger.id),
                      }; bump();
                    }}>{t('deleteAccount')}</button>
                  : <button type="button" className={C.btnDanger}
                      onClick={() => leaveShared(ledger.id)}>{t('leaveAccount')}</button>}
                <button type="button" className={C.btn}
                  onClick={() => { ui.modal = ui.returnToPicker ? { type: 'account-picker' } : null; ui.returnToPicker = false; bump(); }}>{t('cancel')}</button>
              </>,
            )}
          </>);
      }
      const acc = state.accounts.find(a => a.id === m.accountId);
      if (!acc) return null;
      return backdrop(
        <>
          <h2 className="text-lg font-bold mt-0 mb-2.5">{acc.name}</h2>
          <form onSubmit={e => {
            e.preventDefault();
            const name = ((e.target as HTMLFormElement).querySelector('input') as HTMLInputElement).value.trim();
            if (name) {
              const dup = allAccounts().find(a => a.id !== acc.id &&
                a.name.toLowerCase() === name.toLowerCase());
              if (dup) { toast(t('accountExists')); return; }
              acc.name = name;
              for (const en of state.entries) if (en.accountId === acc.id) en.accountName = name;
              persistLocal(); scheduleCloudSave();
            }
            ui.modal = ui.returnToPicker ? { type: 'account-picker' } : null; ui.returnToPicker = false; bump();
          }}>
            <label className="text-sm text-[var(--dim)]">{t('renameAccount')}</label>
            <input type="text" autoFocus defaultValue={acc.name} autoComplete="off"
              ref={el => { el?.select(); }} className={C.input} />
            {actions(
              <>
                <button type="submit" className={C.btnPrimary}>{t('save')}</button>
                <button type="button" className={C.btn} onClick={() => {
                  if (!ui.cloudUser) { toast(t('shareNeedsLogin')); ui.page = 'settings'; ui.modal = null; bump(); return; }
                  ui.modal = {
                    type: 'confirm', title: t('shareConfirmTitle', { account: acc.name }),
                    body: t('shareConfirmBody'), confirmLabel: t('shareAccount'),
                    onConfirm: () => convertAccountToShared(acc.id),
                  };
                  bump();
                }}>👥 {t('shareAccount')}</button>
                <button type="button" className={C.btnDanger} onClick={() => {
                  ui.modal = {
                    type: 'confirm', title: t('confirmDeleteAccount', { account: acc.name }),
                    confirmLabel: t('deleteAccount'),
                    onConfirm: () => {
                      state.accounts = state.accounts.filter(a => a.id !== acc.id);
                      if (ui.selectedAccountId === acc.id) ui.selectedAccountId = null;
                      persistLocal(); scheduleCloudSave(); bump();
                    },
                  };
                  bump();
                }}>{t('deleteAccount')}</button>
                <button type="button" className={C.btn}
                  onClick={() => { ui.modal = ui.returnToPicker ? { type: 'account-picker' } : null; ui.returnToPicker = false; bump(); }}>{t('cancel')}</button>
              </>,
            )}
          </form>
        </>);
    }
    if (m.type === 'share') {
      const ledger = findLedger(m.ledgerId);
      if (!ledger) return null;
      const isOwner = ui.cloudUser && ledger.ownerUid === ui.cloudUser.uid;
      const latest = ui.latestInvite && ui.latestInvite.ledgerId === ledger.id ? ui.latestInvite : null;
      const inviteRows = ui.invites.filter((inv: any) => inv.ledgerId === ledger.id);
      return backdrop(
        <>
          <h2 className="text-lg font-bold mt-0 mb-2.5">👥 {ledger.name}</h2>
          <h3 className="text-sm font-semibold mt-3.5 mb-2">{t('members')}</h3>
          {(ledger.memberUids || []).map(memberUid => {
            const info = ledger.members[memberUid] || {};
            const name = info.displayName || info.email || memberUid;
            const isSelf = ui.cloudUser && memberUid === ui.cloudUser.uid;
            return (
              <div key={memberUid} className={C.optionRow}>
                <span>{name}{isSelf ? ' (' + t('you') + ')' : ''}
                  {memberUid === ledger.ownerUid &&
                    <span className="text-[var(--dim)] text-sm"> · {t('owner')}</span>}
                </span>
                {isOwner && !isSelf && (
                  <button type="button" className={C.linkBtn} onClick={() => {
                    ui.modal = {
                      type: 'confirm', title: t('confirmRemoveMember', { name }),
                      confirmLabel: t('removeMember'),
                      onConfirm: () => removeMember(ledger.id, memberUid),
                    };
                    bump();
                  }}>{t('removeMember')}</button>
                )}
              </div>
            );
          })}
          {isOwner && (
            <>
              <h3 className="text-sm font-semibold mt-3.5 mb-2">{t('inviteCode')}</h3>
              <p className="text-[var(--dim)] text-sm leading-relaxed">{t('inviteValidNote')}</p>
              {latest && (
                <>
                  <div className="text-[28px] font-bold tracking-[2px] text-center px-2 py-3.5 my-3 border-[1.5px] border-dashed border-[var(--border)] rounded-xl bg-[var(--surface-2)] select-all break-all">
                    {latest.code}
                  </div>
                  {actions(
                    <>
                      <button type="button" className={C.btn}
                        onClick={() => copyText(latest.code)}>{t('copyCode')}</button>
                      <button type="button" className={C.btn}
                        onClick={() => copyText(inviteLink(latest.code))}>{t('copyLink')}</button>
                      <button type="button" className={C.btnPrimary} onClick={async () => {
                        const text = t('shareInviteText', { account: ledger.name, code: latest.code, link: inviteLink(latest.code) });
                        if (navigator.share) {
                          try { await navigator.share({ text }); } catch { /* dismissed */ }
                        } else copyText(text);
                      }}>{t('shareInvite')}</button>
                    </>,
                  )}
                </>
              )}
              <button type="button" className={`${C.btnPrimary} ${C.btnBlock}`}
                onClick={() => generateInvite(ledger.id)}>{t('generateInvite')}</button>
              {inviteRows.length > 0 && (
                <>
                  <h3 className="text-sm font-semibold mt-3.5 mb-2">{t('outstandingInvites')}</h3>
                  {inviteRows.map((inv: any) => (
                    <div key={inv.code} className={C.optionRow}>
                      <span><strong>{inv.code}</strong>
                        <span className="text-[var(--dim)] text-sm"> · {t('expiresOn', { date: inv.expiresDate || '' })}</span>
                      </span>
                      <button type="button" className={C.linkBtn}
                        onClick={() => revokeInvite(inv.code)}>{t('revoke')}</button>
                    </div>
                  ))}
                </>
              )}
            </>
          )}
          {actions(
            <>
              {!isOwner && (
                <button type="button" className={C.btnDanger}
                  onClick={() => leaveShared(ledger.id)}>{t('leaveAccount')}</button>
              )}
              <button type="button" className={C.btn}
                onClick={() => { ui.modal = null; bump(); }}>{t('cancel')}</button>
            </>,
          )}
        </>);
    }
    if (m.type === 'join') {
      return backdrop(
        <>
          <h2 className="text-lg font-bold mt-0 mb-2.5">👥 {t('joinConfirmTitle')}</h2>
          <p className="text-[var(--dim)] leading-relaxed">
            {t('joinConfirmBody', { account: m.ledgerName || t('sharedAccount') })}
          </p>
          <div className="text-[28px] font-bold tracking-[2px] text-center px-2 py-3.5 my-3 border-[1.5px] border-dashed border-[var(--border)] rounded-xl bg-[var(--surface-2)] select-all break-all">
            {m.code}
          </div>
          {actions(
            <>
              <button type="button" className={C.btnPrimary}
                onClick={() => confirmJoin(m.code)}>{t('join')}</button>
              <button type="button" className={C.btn} onClick={() => {
                clearPendingInvite(); ui.modal = null; bump();
              }}>{t('cancel')}</button>
            </>,
          )}
        </>);
    }
    if (m.type === 'confirm') {
      return backdrop(
        <>
          <h2 className="text-lg font-bold mt-0 mb-2.5">{m.title}</h2>
          {m.body && <p className="text-[var(--dim)] leading-relaxed">{m.body}</p>}
          {actions(
            <>
              <button type="button" className={C.btnDanger} onClick={() => {
                const fn = m.onConfirm;
                ui.modal = null; bump();
                if (fn) fn();
              }}>{m.confirmLabel || t('delete')}</button>
              <button type="button" className={C.btn}
                onClick={() => { ui.modal = null; bump(); }}>{t('cancel')}</button>
            </>,
          )}
        </>);
    }
    if (m.type === 'reassign') {
      const located = locateEntry(m.entryId);
      if (!located) return null;
      const currentKey = located.ledger ? sharedKey(located.ledger.id) : located.entry.accountId;
      const reassignTo = (targetKey: string | null) => {
        const target = targetKey ? findAccount(targetKey) : null;
        const sourceKey = located.ledger ? sharedKey(located.ledger.id) : located.entry.accountId;
        if (sourceKey !== targetKey) {
          const moved: Entry = { ...located.entry, updatedAt: new Date().toISOString() };
          if (located.ledger) {
            located.ledger.entries = located.ledger.entries.filter(e => e.id !== moved.id);
            saveLedger(located.ledger);
          } else {
            state.entries = state.entries.filter(e => e.id !== moved.id);
          }
          if (target && target.shared) {
            const ledger = findLedger(target.ledgerId!);
            if (ledger) {
              ledger.entries.push({ ...moved, accountId: ledger.id, accountName: ledger.name });
              saveLedger(ledger);
            }
          } else {
            state.entries.push({
              ...moved,
              accountId: target ? target.id : null,
              accountName: target ? target.name : null,
            });
            persistLocal(); scheduleCloudSave();
          }
        }
        ui.modal = null; bump();
      };
      return backdrop(
        <>
          <h2 className="text-lg font-bold mt-0 mb-2.5">{t('chooseAccount')}</h2>
          {allAccounts().map(a => (
            <button key={a.id} type="button" className={C.optionRow}
              onClick={() => reassignTo(a.id)}>
              <span>{a.shared ? '👥 ' : ''}{a.name}</span>
              <span className="text-[var(--accent)] font-extrabold min-w-[22px] text-center">
                {currentKey === a.id ? '✓' : ''}
              </span>
            </button>
          ))}
          <button type="button" className={C.optionRow} onClick={() => reassignTo(null)}>
            <span>{t('uncategorized')}</span>
            <span className="text-[var(--accent)] font-extrabold min-w-[22px] text-center">
              {!currentKey ? '✓' : ''}
            </span>
          </button>
          {actions(
            <button type="button" className={C.btn}
              onClick={() => { ui.modal = null; bump(); }}>{t('cancel')}</button>,
          )}
        </>);
    }

    if (m.type === 'bulkTransfer') {
      const ids: string[] = m.ids || [];
      const doTransfer = (targetKey: string | null) => {
        ui.modal = null;
        ui.settleSelectMode = false;
        ui.settleSelected.clear();
        bulkTransfer(ids, targetKey);
      };
      return backdrop(
        <>
          <h2 className="text-lg font-bold mt-0 mb-2.5">{t('transferTitle')}</h2>
          <p className="text-[var(--dim)] text-sm mt-0">{t('settleSelected', { n: ids.length })}</p>
          {allAccounts().map(a => (
            <button key={a.id} type="button" className={C.optionRow}
              onClick={() => doTransfer(a.id)}>
              <span>{a.shared ? '👥 ' : ''}{a.name}</span>
            </button>
          ))}
          <button type="button" className={C.optionRow} onClick={() => doTransfer(null)}>
            <span>{t('uncategorized')}</span>
          </button>
          {actions(
            <button type="button" className={C.btn}
              onClick={() => { ui.modal = null; bump(); }}>{t('cancel')}</button>,
          )}
        </>);
    }
    if (m.type === 'split') {
      const located = locateEntry(m.entryId);
      if (!located) return null;
      const orig = located.entry;
      const factor = minorFactor(orig.currency);
      const totalMinor = Math.round(orig.amount * factor);
      const partMinor = (part: any): number => {
        const v = Number(String(part.amountText).replace(/,/g, ''));
        return isFinite(v) && v > 0 ? Math.round(v * factor) : 0;
      };
      const parts: { key: string | null; amountText: string }[] = m.parts;
      const sumMinor = parts.reduce((acc, part) => acc + partMinor(part), 0);
      const remaining = totalMinor - sumMinor;
      const valid = parts.length >= 2 && remaining === 0 &&
        parts.every(part => partMinor(part) > 0);
      const redistribute = () => {
        const texts = splitEqualTexts(totalMinor, parts.length, orig.currency);
        parts.forEach((part, i) => { part.amountText = texts[i]; });
        bump();
      };
      const confirmSplit = () => {
        if (!valid) return;
        const now = new Date().toISOString();
        if (located.ledger) {
          located.ledger.entries = located.ledger.entries.filter(x => x.id !== orig.id);
        } else {
          state.entries = state.entries.filter(x => x.id !== orig.id);
        }
        const touchedLedgers = new Set<Ledger>();
        if (located.ledger) touchedLedgers.add(located.ledger);
        let personalTouched = !located.ledger;
        for (const part of parts) {
          const target = part.key ? findAccount(part.key) : null;
          const base: Entry = {
            id: uid(), amount: partMinor(part) / factor, currency: orig.currency,
            accountId: null, accountName: null,
            description: orig.description, date: orig.date,
            createdAt: orig.createdAt, updatedAt: now,
            createdByUid: ui.cloudUser ? ui.cloudUser.uid : orig.createdByUid,
            createdByName: ui.cloudUser ? myDisplayName() : orig.createdByName,
            settledAt: orig.settledAt || null, // split parts inherit settled state
          };
          if (target && target.shared) {
            const ledger = findLedger(target.ledgerId!);
            if (ledger) {
              ledger.entries.push({ ...base, accountId: ledger.id, accountName: ledger.name });
              touchedLedgers.add(ledger);
            }
          } else {
            state.entries.push({
              ...base,
              accountId: target ? target.id : null,
              accountName: target ? target.name : null,
            });
            personalTouched = true;
          }
        }
        touchedLedgers.forEach(ledger => saveLedger(ledger));
        if (personalTouched) { persistLocal(); scheduleCloudSave(); }
        ui.modal = null;
        toast(t('splitDone'));
        bump();
      };
      return backdrop(
        <>
          <h2 className="text-lg font-bold mt-0 mb-2.5">{t('splitTitle')}</h2>
          <div className="bg-[var(--surface-2)] rounded-2xl px-3.5 py-3 mb-3">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-medium break-words min-w-0">
                {orig.description || t('addDesc')}
              </span>
              <span className="font-bold tabular-nums whitespace-nowrap">
                {formatMoney(orig.amount, orig.currency)}
              </span>
            </div>
            <div className="text-[var(--dim)] text-sm mt-1">
              {accountDisplayName({ ...orig, sharedLedgerId: located.ledger ? located.ledger.id : undefined })}
              {' · '}{entryTimeText(orig)}
            </div>
          </div>
          <div className="flex flex-col gap-2">
            {parts.map((part, i) => (
              <div key={i} className="flex items-center gap-2">
                <select aria-label={t('chooseAccount')}
                  className="flex-1 min-w-0 border border-[var(--border)] bg-[var(--surface)] rounded-2xl px-3 py-3 text-base outline-none"
                  value={part.key ?? '__none__'}
                  onChange={e => {
                    part.key = e.target.value === '__none__' ? null : e.target.value;
                    bump();
                  }}>
                  {allAccounts().map(a => (
                    <option key={a.id} value={a.id}>{a.shared ? '👥 ' : ''}{a.name}</option>
                  ))}
                  <option value="__none__">{t('uncategorized')}</option>
                </select>
                <span className="text-[var(--dim)] text-sm shrink-0">
                  {CURRENCIES[orig.currency].label}
                </span>
                <input type="text" autoComplete="off" aria-label={t('amount')}
                  inputMode={CURRENCIES[orig.currency].decimals ? 'decimal' : 'numeric'}
                  className="w-24 shrink-0 border border-[var(--border)] bg-[var(--surface)] rounded-2xl px-3 py-3 text-base tabular-nums text-right outline-none focus:border-[var(--accent)]"
                  value={part.amountText}
                  onChange={e => { part.amountText = e.target.value; bump(); }} />
                {parts.length > 2 && (
                  <button type="button" aria-label={t('splitRemovePart')}
                    className="w-9 h-9 shrink-0 rounded-full border-0 bg-transparent text-[var(--dim)] text-lg leading-none"
                    onClick={() => { parts.splice(i, 1); bump(); }}>×</button>
                )}
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between gap-2 mt-3">
            <button type="button" className={C.linkBtn} onClick={() => {
              const used = new Set(parts.map(part => part.key));
              const next = allAccounts().find(a => !used.has(a.id));
              parts.push({ key: next ? next.id : null, amountText: '' });
              redistribute();
            }}>{t('splitAddPart')}</button>
            <button type="button" className={C.linkBtn} onClick={redistribute}>
              {t('splitEqual')}
            </button>
          </div>
          <div className={`text-sm font-semibold mt-1 tabular-nums ${remaining === 0 ? 'text-[var(--accent)]' : 'text-[var(--danger)]'}`}>
            {remaining === 0 ? t('splitExact')
              : remaining > 0
                ? t('splitRemaining', { amount: formatMoney(remaining / factor, orig.currency) })
                : t('splitOver', { amount: formatMoney(-remaining / factor, orig.currency) })}
          </div>
          {actions(
            <>
              <button type="button" disabled={!valid}
                className={`${C.btnPrimary} ${valid ? '' : 'opacity-40'}`}
                onClick={confirmSplit}>{t('splitConfirm')}</button>
              <button type="button" className={C.btn}
                onClick={() => { ui.modal = null; bump(); }}>{t('cancel')}</button>
            </>,
          )}
        </>);
    }
    if (m.type === 'import') {
      const p = ui.importPreview;
      if (!p) return null;
      const dates = p.data.entries.map(e => e.date).sort();
      const range = dates.length
        ? t('dateRange', { from: dates[0], to: dates[dates.length - 1] }) : t('noDateRange');
      return backdrop(
        <>
          <h2 className="text-lg font-bold mt-0 mb-2.5">{t('importPreview')}</h2>
          <p>{t('importCounts', { accounts: p.data.accounts.length, entries: p.data.entries.length })}</p>
          <p className="text-[var(--dim)] text-sm">{range}</p>
          {p.hasSettings && (
            <label className="flex items-center gap-2 text-sm my-2.5">
              <input type="checkbox" checked={ui.importSettingsToo}
                onChange={e => { ui.importSettingsToo = e.target.checked; bump(); }} />
              {t('importSettingsToo')}
            </label>
          )}
          {actions(
            <>
              <button type="button" className={C.btnPrimary}
                onClick={() => doImport('merge')}>{t('merge')}</button>
              <button type="button" className={C.btnDanger} onClick={() => {
                ui.modal = {
                  type: 'confirm', title: t('confirmReplace'), confirmLabel: t('replace'),
                  onConfirm: () => doImport('replace'),
                };
                bump();
              }}>{t('replace')}</button>
              <button type="button" className={C.btn} onClick={() => {
                ui.importPreview = null; ui.modal = null; bump();
              }}>{t('cancel')}</button>
            </>,
          )}
        </>);
    }
    return null;
  };

  return (
    <div className="max-w-md mx-auto px-5 pb-[calc(92px+env(safe-area-inset-bottom))]">
      {!state.settings.onboarded ? onboarding()
        : ui.page === 'settings' ? settingsPage()
        : ui.tab === 'today' ? todayPage()
        : ui.tab === 'history' ? historyPage()
        : entryPage()}
      {modalView()}
      <div role="status" aria-live="polite"
        className={`fixed left-1/2 bottom-[calc(96px+env(safe-area-inset-bottom))] z-[100] ${ui.toastAction ? 'pointer-events-auto' : 'pointer-events-none'} bg-[var(--text)] text-[var(--bg)] rounded-full px-4.5 py-2.5 font-semibold text-sm transition-all max-w-[90vw] text-center flex items-center gap-3 ${ui.toast ? 'opacity-100 -translate-x-1/2 translate-y-0' : 'opacity-0 -translate-x-1/2 translate-y-4'}`}>
        <span>{ui.toast}</span>
        {ui.toastAction && (
          <button type="button" className="border-0 bg-transparent text-[var(--bg)] font-bold underline underline-offset-2 p-0 shrink-0"
            onClick={() => { const a = ui.toastAction; ui.toast = ''; ui.toastAction = null; bump(); a?.onClick(); }}>
            {ui.toastAction.label}
          </button>
        )}
      </div>
    </div>
  );
}
