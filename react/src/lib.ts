import { CURRENCIES, CURRENCY_CODES, DEFAULT_ENABLED, I18N, LANGUAGES } from './data';

export { CURRENCIES, CURRENCY_CODES, DEFAULT_ENABLED, I18N, LANGUAGES };

export interface Account { id: string; name: string; createdAt: string | null }
export interface Entry {
  id: string; amount: number; currency: string;
  accountId: string | null; accountName: string | null;
  description: string; date: string;
  createdAt: string | null; updatedAt: string | null;
  createdByUid: string | null; createdByName: string | null;
  sharedLedgerId?: string;
  /** Set when settled （找數）: shown struck through, excluded from totals. */
  settledAt?: string | null;
}
export interface Settings {
  language: string; mainCurrency: string; enabledCurrencies: string[];
  onboarded: boolean; cloudProvider: string;
  // Per-user account preferences keyed by account id (shared: 'shared:<ledgerId>').
  // fav undefined = favourite (existing accounts stay visible on entry page).
  accountPrefs: Record<string, { fav?: boolean; order?: number }>;
  accountSort: string; // custom|name|today|month|total|recent
}
export interface AppState {
  version: number; accounts: Account[]; entries: Entry[];
  settings: Settings; fx: { date: string | null; rates: Record<string, number> | null };
}
export interface Ledger {
  id: string; name: string; ownerUid: string | null;
  memberUids: string[]; members: Record<string, any>;
  entries: Entry[]; createdAt: string | null; updatedAtMs: number | null;
}
export interface AccountView {
  id: string; name: string; shared: boolean;
  ledgerId?: string; ownerUid?: string | null; memberCount?: number;
}

// Same localStorage keys as the vanilla PWA — existing users keep data/login.
export const LS_STATE = 'expensePwaStateV1';
export const LS_META = 'expensePwaMetaV1';
export const LS_CONFIG = 'expensePwaFirebaseConfig';
export const LS_DEVICE = 'expensePwaDeviceId';
export const LS_PENDING_INVITE = 'expensePwaPendingInvite';

export function uid(): string {
  return crypto.randomUUID ? crypto.randomUUID()
    : 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}
export const deviceId = (() => {
  let d = localStorage.getItem(LS_DEVICE);
  if (!d) { d = uid(); localStorage.setItem(LS_DEVICE, d); }
  return d;
})();

export function defaultState(): AppState {
  return {
    version: 1, accounts: [], entries: [],
    settings: {
      language: 'yue', mainCurrency: 'HKD',
      enabledCurrencies: [...DEFAULT_ENABLED],
      onboarded: false, cloudProvider: 'local', accountPrefs: {}, accountSort: 'custom',
    },
    fx: { date: null, rates: null },
  };
}

export function sanitizeState(raw: any): AppState {
  const s = defaultState();
  if (!raw || typeof raw !== 'object') return s;
  if (Array.isArray(raw.accounts)) {
    s.accounts = raw.accounts.filter((a: any) => a && a.id && typeof a.name === 'string')
      .map((a: any) => ({ id: String(a.id), name: a.name, createdAt: a.createdAt || null }));
  }
  if (Array.isArray(raw.entries)) {
    s.entries = raw.entries.filter((e: any) => e && e.id && CURRENCIES[e.currency] &&
      typeof e.amount === 'number' && isFinite(e.amount) && e.amount >= 0 &&
      /^\d{4}-\d{2}-\d{2}$/.test(e.date || ''))
      .map((e: any) => ({
        id: String(e.id), amount: e.amount, currency: e.currency,
        accountId: e.accountId ? String(e.accountId) : null,
        accountName: typeof e.accountName === 'string' ? e.accountName : null,
        description: typeof e.description === 'string' ? e.description : '',
        date: e.date, createdAt: e.createdAt || null, updatedAt: e.updatedAt || null,
        createdByUid: e.createdByUid ? String(e.createdByUid) : null,
        createdByName: typeof e.createdByName === 'string' ? e.createdByName : null,
        settledAt: typeof e.settledAt === 'string' ? e.settledAt : null,
      }));
  }
  if (raw.settings && typeof raw.settings === 'object') {
    const st = raw.settings;
    if (I18N[st.language]) s.settings.language = st.language;
    if (CURRENCIES[st.mainCurrency]) s.settings.mainCurrency = st.mainCurrency;
    if (Array.isArray(st.enabledCurrencies)) {
      const list = st.enabledCurrencies.filter((c: string) => CURRENCIES[c]);
      if (list.length) s.settings.enabledCurrencies = [...new Set<string>(list)];
    }
    if (!s.settings.enabledCurrencies.includes(s.settings.mainCurrency)) {
      s.settings.enabledCurrencies.unshift(s.settings.mainCurrency);
    }
    s.settings.onboarded = !!st.onboarded;
    if (st.cloudProvider === 'firebase' || st.cloudProvider === 'local') {
      s.settings.cloudProvider = st.cloudProvider;
    }
    if (st.accountPrefs && typeof st.accountPrefs === 'object') {
      for (const [k, v] of Object.entries<any>(st.accountPrefs)) {
        if (v && typeof v === 'object') {
          s.settings.accountPrefs[k] = {
            ...(typeof v.fav === 'boolean' ? { fav: v.fav } : {}),
            ...(typeof v.order === 'number' && isFinite(v.order) ? { order: v.order } : {}),
          };
        }
      }
    }
    if (['custom','name','today','month','total','recent'].includes(st.accountSort)) {
      s.settings.accountSort = st.accountSort;
    }
  }
  if (raw.fx && typeof raw.fx === 'object') s.fx = raw.fx;
  return s;
}

export function sanitizeLedger(raw: any, id: string): Ledger | null {
  if (!raw || typeof raw !== 'object') return null;
  const entries: Entry[] = Array.isArray(raw.entries) ? raw.entries
    .filter((e: any) => e && e.id && CURRENCIES[e.currency] &&
      typeof e.amount === 'number' && isFinite(e.amount) && e.amount >= 0 &&
      /^\d{4}-\d{2}-\d{2}$/.test(e.date || ''))
    .map((e: any) => ({
      id: String(e.id), amount: e.amount, currency: e.currency,
      accountId: id, accountName: typeof raw.name === 'string' ? raw.name : null,
      description: typeof e.description === 'string' ? e.description : '',
      date: e.date, createdAt: e.createdAt || null, updatedAt: e.updatedAt || null,
      createdByUid: e.createdByUid ? String(e.createdByUid) : null,
      createdByName: typeof e.createdByName === 'string' ? e.createdByName : null,
      settledAt: typeof e.settledAt === 'string' ? e.settledAt : null,
    })) : [];
  return {
    id,
    name: typeof raw.name === 'string' && raw.name ? raw.name : 'Shared',
    ownerUid: raw.ownerUid || null,
    memberUids: Array.isArray(raw.memberUids) ? raw.memberUids.map(String) : [],
    members: (raw.members && typeof raw.members === 'object') ? raw.members : {},
    entries,
    createdAt: raw.createdAt || null,
    updatedAtMs: raw.updatedAtMs || null,
  };
}

export function stateHash(s: AppState): string {
  const str = JSON.stringify({ a: s.accounts, e: s.entries, s: s.settings });
  let h = 0;
  for (let i = 0; i < str.length; i++) h = ((h << 5) - h + str.charCodeAt(i)) | 0;
  return String(h);
}

/**
 * Canonical content for sync decisions. Ignores volatile/per-device fields
 * (fx cache, onboarded, cloudProvider) and ordering noise (accounts/entries
 * order, accountPrefs key order, fav undefined vs true). Two devices that
 * merely opened the app produce the same canonical content.
 */
export function canonicalContent(s: AppState): string {
  const prefs: Record<string, any> = {};
  for (const k of Object.keys(s.settings.accountPrefs || {}).sort()) {
    const v = s.settings.accountPrefs[k] || {};
    const norm = { fav: v.fav !== false, order: typeof v.order === 'number' ? v.order : null };
    if (!(norm.fav && norm.order === null)) prefs[k] = norm; // default pref = no pref
  }
  return JSON.stringify({
    accounts: [...s.accounts].sort((a, b) => a.id.localeCompare(b.id))
      .map(a => [a.id, a.name, a.createdAt]),
    entries: [...s.entries].sort((a, b) => a.id.localeCompare(b.id))
      .map(e => [e.id, e.amount, e.currency, e.accountId, e.accountName,
        e.description, e.date, e.createdAt, e.updatedAt, e.createdByUid, e.createdByName, e.settledAt || null]),
    settings: {
      language: s.settings.language, mainCurrency: s.settings.mainCurrency,
      enabledCurrencies: s.settings.enabledCurrencies,
      accountPrefs: prefs, accountSort: s.settings.accountSort || 'custom',
    },
  });
}
export function contentHash(s: AppState): string {
  const str = canonicalContent(s);
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < str.length; i++) {
    h1 = Math.imul(h1 ^ str.charCodeAt(i), 0x01000193);
    h2 = Math.imul(h2 + str.charCodeAt(i), 0x85ebca6b);
  }
  return (h1 >>> 0).toString(36) + '.' + (h2 >>> 0).toString(36) + '.' + str.length;
}
export type SyncDecision = 'equal' | 'cloud' | 'local' | 'conflict';
/**
 * Decide from content vs the last-synced baseline hash (null = no baseline
 * recorded yet, e.g. first run of this version). Prompt ('conflict') only
 * when both sides changed away from baseline in different ways — or, with
 * no baseline, when contents genuinely differ.
 */
export function decideSync(local: AppState, cloud: AppState,
  baselineHash: string | null): SyncDecision {
  const lh = contentHash(local), ch = contentHash(cloud);
  if (lh === ch) return 'equal';
  if (!baselineHash) return 'conflict';
  const localChanged = lh !== baselineHash;
  const cloudChanged = ch !== baselineHash;
  if (cloudChanged && !localChanged) return 'cloud';
  if (localChanged && !cloudChanged) return 'local';
  return 'conflict';
}

export function todayHK(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Hong_Kong', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const get = (type: string) => parts.find(p => p.type === type)!.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}
export function addDays(dateStr: string, n: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
export function localeOf(lang: string): string {
  const l = LANGUAGES.find(x => x.code === lang);
  return l ? l.locale : 'zh-Hant';
}
export function currencyName(code: string, lang: string): string {
  try {
    const dn = new Intl.DisplayNames([localeOf(lang)], { type: 'currency' });
    return dn.of(code === 'NTD' ? 'TWD' : code) || code;
  } catch { return code; }
}
export function formatMoney(amount: number, code: string): string {
  const meta = CURRENCIES[code];
  const num = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: Number.isInteger(amount) ? 0 : meta.decimals,
    maximumFractionDigits: meta.decimals,
  }).format(amount);
  return /[A-Za-z]$/.test(meta.label) ? `${meta.label} ${num}` : `${meta.label}${num}`;
}
export function isSettled(e: Entry): boolean { return !!e.settledAt; }
/** Totals never count settled （找數） entries. */
export function settledTotalsByCurrency(entries: Entry[]): [string, number][] {
  const map = new Map<string, number>();
  for (const e of entries) {
    if (!isSettled(e)) continue;
    map.set(e.currency, (map.get(e.currency) || 0) + e.amount);
  }
  return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}
export function totalsByCurrency(entries: Entry[]): [string, number][] {
  const map = new Map<string, number>();
  for (const e of entries) {
    if (isSettled(e)) continue;
    map.set(e.currency, (map.get(e.currency) || 0) + e.amount);
  }
  return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}
export function entryTimeText(e: Entry): string {
  if (!e.createdAt) return e.date;
  const d = new Date(e.createdAt);
  if (isNaN(d.getTime())) return e.date;
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Hong_Kong', hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(d);
  return `${e.date} ${time}`;
}
export function minorFactor(code: string): number {
  return CURRENCIES[code].decimals === 0 ? 1 : 100;
}

/* ---------- Export / Import (same formats as vanilla PWA) ---------- */
export function download(filename: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
function csvEscape(v: any): string {
  const s = String(v == null ? '' : v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
export function buildExportJSON(state: AppState, ledgers: Ledger[], allEntries: Entry[]): string {
  const accounts = [
    ...state.accounts,
    ...ledgers.map(l => ({ id: 'shared:' + l.id, name: l.name, shared: true, ledgerId: l.id })),
  ];
  const entries = allEntries.map(e => e.sharedLedgerId
    ? { ...e, shared: true, ledgerId: e.sharedLedgerId } : e);
  return JSON.stringify({
    app: 'expense-pwa', version: 1, exportedAt: new Date().toISOString(),
    accounts, entries, settings: state.settings,
  }, null, 2);
}
export function buildExportCSV(allEntries: Entry[], displayName: (e: Entry) => string): string {
  const rows: any[][] = [['id', 'date', 'amount', 'currency', 'account', 'description', 'createdAt', 'shared', 'recordedBy', 'settledAt']];
  for (const e of [...allEntries].sort((a, b) => a.date.localeCompare(b.date))) {
    rows.push([e.id, e.date, e.amount, e.currency,
      e.accountId ? displayName(e) : '', e.description, e.createdAt || '',
      e.sharedLedgerId ? 'yes' : '', e.createdByName || '', e.settledAt || '']);
  }
  return rows.map(r => r.map(csvEscape).join(',')).join('\n');
}
function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], field = '', inQuotes = false;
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
export interface ImportPreview { data: AppState; hasSettings: boolean }
export function parseImportFile(text: string, filename: string): ImportPreview {
  if (/\.csv$/i.test(filename) || (!/^\s*\{/.test(text) && text.includes(','))) {
    const rows = parseCSV(text);
    if (rows.length < 1) throw new Error('empty');
    const header = rows[0].map(h => h.trim().toLowerCase());
    const idx = (name: string) => header.indexOf(name);
    if (idx('date') < 0 || idx('amount') < 0 || idx('currency') < 0) throw new Error('header');
    const accountNames = new Map<string, Account>();
    const entries: any[] = [];
    for (const r of rows.slice(1)) {
      const amount = Number(r[idx('amount')]);
      const currency = (r[idx('currency')] || '').trim().toUpperCase();
      const date = (r[idx('date')] || '').trim();
      if (!CURRENCIES[currency] || !isFinite(amount) || amount < 0 ||
          !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('row');
      const accName = idx('account') >= 0 ? (r[idx('account')] || '').trim() : '';
      let accountId: string | null = null;
      if (accName) {
        if (!accountNames.has(accName.toLowerCase())) {
          accountNames.set(accName.toLowerCase(),
            { id: uid(), name: accName, createdAt: new Date().toISOString() });
        }
        accountId = accountNames.get(accName.toLowerCase())!.id;
      }
      entries.push({
        id: (idx('id') >= 0 && r[idx('id')]) ? r[idx('id')] : uid(),
        amount, currency, accountId, accountName: accName || null,
        description: idx('description') >= 0 ? (r[idx('description')] || '') : '',
        date, createdAt: idx('createdat') >= 0 ? r[idx('createdat')] : null, updatedAt: null,
      });
    }
    return { data: sanitizeState({ accounts: [...accountNames.values()], entries }), hasSettings: false };
  }
  const raw = JSON.parse(text);
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.entries)) throw new Error('json');
  // Muse Space export: amountCents + createdAt, top-level settings fields.
  const langMap: Record<string, string> = {
    'zh-hant': 'zh', 'zh-tw': 'zh', 'zh-hk': 'yue', yue: 'yue', zh: 'zh', en: 'en', ja: 'ja',
  };
  const hkDate = (iso: string) => {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return null;
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Hong_Kong' }).format(d);
  };
  const normalized = {
    accounts: Array.isArray(raw.accounts) ? raw.accounts : [],
    entries: raw.entries.map((e: any) => (e && typeof e === 'object') ? {
      ...e,
      amount: typeof e.amount === 'number' ? e.amount
        : (typeof e.amountCents === 'number' ? e.amountCents / 100 : e.amount),
      date: e.date || (e.createdAt ? hkDate(e.createdAt) : null),
    } : e),
    settings: (raw.settings && typeof raw.settings === 'object') ? raw.settings : {
      language: langMap[String(raw.language || '').toLowerCase()] || undefined,
      mainCurrency: raw.mainCurrency,
      enabledCurrencies: raw.enabledCurrencies,
    },
  };
  const data = sanitizeState(normalized);
  if (raw.entries.length && data.entries.length === 0) throw new Error('entries');
  return {
    data,
    hasSettings: !!(normalized.settings &&
      (normalized.settings.language || normalized.settings.mainCurrency ||
       Array.isArray(normalized.settings.enabledCurrencies))),
  };
}

/* ---------- Invite codes ---------- */
const INVITE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function generateInviteCode(): string {
  const bytes = new Uint8Array(10);
  crypto.getRandomValues(bytes);
  const chars = [...bytes].map(b => INVITE_ALPHABET[b % INVITE_ALPHABET.length]);
  return chars.slice(0, 4).join('') + '-' + chars.slice(4, 8).join('') + '-' + chars.slice(8).join('');
}
export function normalizeInviteCode(raw: any): string | null {
  const clean = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length !== 10) return null;
  return clean.slice(0, 4) + '-' + clean.slice(4, 8) + '-' + clean.slice(8);
}
export function parseConfigText(text: string): any {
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

/* ---------- Table-like cloud storage: one Firestore doc per entry ---------- */
export function sanitizeEntry(raw: any, accountIdOverride?: string | null,
  accountNameOverride?: string | null): Entry | null {
  if (!raw || !raw.id || !CURRENCIES[raw.currency] ||
      typeof raw.amount !== 'number' || !isFinite(raw.amount) || raw.amount < 0 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(raw.date || '')) return null;
  return {
    id: String(raw.id), amount: raw.amount, currency: raw.currency,
    accountId: accountIdOverride !== undefined ? accountIdOverride
      : (raw.accountId ? String(raw.accountId) : null),
    accountName: accountNameOverride !== undefined ? accountNameOverride
      : (typeof raw.accountName === 'string' ? raw.accountName : null),
    description: typeof raw.description === 'string' ? raw.description : '',
    date: raw.date, createdAt: raw.createdAt || null, updatedAt: raw.updatedAt || null,
    createdByUid: raw.createdByUid ? String(raw.createdByUid) : null,
    createdByName: typeof raw.createdByName === 'string' ? raw.createdByName : null,
    settledAt: typeof raw.settledAt === 'string' ? raw.settledAt : null,
  };
}
export function entryHash(e: Entry): string {
  const str = JSON.stringify([e.amount, e.currency, e.accountId, e.accountName,
    e.description, e.date, e.createdAt, e.updatedAt, e.createdByUid, e.createdByName, e.settledAt || null]);
  let h = 0;
  for (let i = 0; i < str.length; i++) h = ((h << 5) - h + str.charCodeAt(i)) | 0;
  return String(h);
}
export function entryHashMap(entries: Entry[]): Map<string, string> {
  return new Map(entries.map(e => [e.id, entryHash(e)]));
}
/** Diff local entries against last-known cloud hashes. */
export function diffEntries(local: Entry[], synced: Map<string, string>):
  { upserts: Entry[]; deletes: string[] } {
  const localIds = new Set(local.map(e => e.id));
  return {
    upserts: local.filter(e => synced.get(e.id) !== entryHash(e)),
    deletes: [...synced.keys()].filter(id => !localIds.has(id)),
  };
}
/**
 * Merge a remote entries snapshot into local without losing pending local
 * edits: remote-new/changed entries are taken unless locally modified;
 * remote deletions apply only to locally-unmodified entries.
 */
export function mergeRemoteEntries(local: Entry[], remote: Entry[],
  synced: Map<string, string>): Entry[] {
  const localById = new Map(local.map(e => [e.id, e]));
  const remoteIds = new Set(remote.map(e => e.id));
  const out: Entry[] = [];
  for (const r of remote) {
    const l = localById.get(r.id);
    if (!l) { out.push(r); continue; }
    const localModified = synced.get(r.id) !== entryHash(l);
    out.push(localModified ? l : r);
  }
  for (const l of local) {
    if (remoteIds.has(l.id)) continue;
    const wasSynced = synced.has(l.id);
    const localModified = synced.get(l.id) !== entryHash(l);
    if (!wasSynced || localModified) out.push(l); // new local, or edited vs remote delete
  }
  return out;
}
