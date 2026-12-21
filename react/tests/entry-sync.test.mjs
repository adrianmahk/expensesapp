// Pure-logic checks for diff/merge (mirrors src/lib.ts implementations).
import assert from 'node:assert';
const entryHash = e => JSON.stringify([e.amount,e.currency,e.accountId,e.accountName,e.description,e.date,e.createdAt,e.updatedAt,e.createdByUid,e.createdByName]);
const hashMap = es => new Map(es.map(e=>[e.id,entryHash(e)]));
function diffEntries(local, synced){const ids=new Set(local.map(e=>e.id));return{upserts:local.filter(e=>synced.get(e.id)!==entryHash(e)),deletes:[...synced.keys()].filter(id=>!ids.has(id))};}
function mergeRemoteEntries(local,remote,synced){const byId=new Map(local.map(e=>[e.id,e]));const rIds=new Set(remote.map(e=>e.id));const out=[];for(const r of remote){const l=byId.get(r.id);if(!l){out.push(r);continue;}out.push(synced.get(r.id)!==entryHash(l)?l:r);}for(const l of local){if(rIds.has(l.id))continue;if(!synced.has(l.id)||synced.get(l.id)!==entryHash(l))out.push(l);}return out;}
const mk=(id,amount)=>({id,amount,currency:'HKD',accountId:null,accountName:null,description:'',date:'2026-12-20',createdAt:null,updatedAt:null,createdByUid:null,createdByName:null});
const a=mk('a',10),b=mk('b',20),synced=hashMap([a,b]);
// diff: changed + new + deleted
let d=diffEntries([mk('a',11),mk('c',5)],synced);
assert.deepEqual(d.upserts.map(e=>e.id),['a','c']);assert.deepEqual(d.deletes,['b']);
// diff: no-op
d=diffEntries([a,b],synced);assert.equal(d.upserts.length+d.deletes.length,0);
// merge: remote new added, local pending edit kept, remote delete of unmodified applied
let merged=mergeRemoteEntries([mk('a',99),b],[a,mk('c',5)],synced);
assert.deepEqual(merged.map(e=>[e.id,e.amount]),[['a',99],['c',5]]);
// merge: local new kept, remote change taken when local unmodified
merged=mergeRemoteEntries([a,mk('d',1)],[mk('a',12),b],synced);
assert.deepEqual(merged.map(e=>[e.id,e.amount]),[['a',12],['b',20],['d',1]]);
// migration idempotency: re-running diff after sync = no writes
const legacy=[a,b];const after=hashMap(legacy);
assert.equal(diffEntries(legacy,after).upserts.length,0);
console.log('entry-sync tests passed');

// --- sync decision: canonical content + baseline (mirrors src/lib.ts) ---
function canonicalContent(s){
  const prefs={};
  for(const k of Object.keys(s.settings.accountPrefs||{}).sort()){
    const v=s.settings.accountPrefs[k]||{};
    const norm={fav:v.fav!==false,order:typeof v.order==='number'?v.order:null};
    if(!(norm.fav&&norm.order===null))prefs[k]=norm;
  }
  return JSON.stringify({
    accounts:[...s.accounts].sort((a,b)=>a.id.localeCompare(b.id)).map(a=>[a.id,a.name,a.createdAt]),
    entries:[...s.entries].sort((a,b)=>a.id.localeCompare(b.id)).map(e=>[e.id,e.amount,e.currency,e.accountId,e.accountName,e.description,e.date,e.createdAt,e.updatedAt,e.createdByUid,e.createdByName]),
    settings:{language:s.settings.language,mainCurrency:s.settings.mainCurrency,
      enabledCurrencies:s.settings.enabledCurrencies,accountPrefs:prefs,
      accountSort:s.settings.accountSort||'custom'}});
}
const contentHash=s=>canonicalContent(s);
function decideSync(local,cloud,baseline){
  const lh=contentHash(local),ch=contentHash(cloud);
  if(lh===ch)return'equal';
  if(!baseline)return'conflict';
  const lc=lh!==baseline,cc=ch!==baseline;
  if(cc&&!lc)return'cloud';
  if(lc&&!cc)return'local';
  return'conflict';
}
const baseState=()=>({version:1,
  accounts:[{id:'bear',name:'Bear',createdAt:null},{id:'mox',name:'Mox',createdAt:null}],
  entries:[mk('a',10),mk('b',20)],
  settings:{language:'zh',mainCurrency:'HKD',enabledCurrencies:['HKD','JPY'],
    onboarded:true,cloudProvider:'firebase',accountPrefs:{},accountSort:'custom'},
  fx:{date:'2026-12-21',rates:{HKD:1}}});
const baseline=contentHash(baseState());
// open-no-change on second device: order/fx/onboarded/provider/prefs noise only
const ipadOpened=baseState();
ipadOpened.accounts.reverse(); ipadOpened.entries.reverse();
ipadOpened.fx={date:'2026-12-22',rates:{HKD:2}};
ipadOpened.settings.cloudProvider='local'; ipadOpened.settings.onboarded=false;
ipadOpened.settings.accountPrefs={bear:{fav:true},mox:{}};
assert.equal(decideSync(baseState(),ipadOpened,baseline),'equal');
assert.equal(decideSync(baseState(),ipadOpened,null),'equal');
// cloud-only change auto-applies
const cloudChanged=baseState(); cloudChanged.accounts[0].name='Bear2';
assert.equal(decideSync(baseState(),cloudChanged,baseline),'cloud');
// local-only change auto-uploads
const localChanged=baseState(); localChanged.settings.language='en';
assert.equal(decideSync(localChanged,baseState(),baseline),'local');
// both changed divergently -> prompt
assert.equal(decideSync(localChanged,cloudChanged,baseline),'conflict');
// both changed to same content -> equal, no prompt
assert.equal(decideSync(cloudChanged,JSON.parse(JSON.stringify(cloudChanged)),baseline),'equal');
// no baseline + genuine difference -> prompt (first-login protection)
assert.equal(decideSync(baseState(),cloudChanged,null),'conflict');
console.log('sync-decision tests passed');

// --- settle （找數）: totals exclude settled, hash changes (mirrors src/lib.ts) ---
const isSettled=e=>!!e.settledAt;
function totalsByCurrency(entries){const map=new Map();for(const e of entries){if(isSettled(e))continue;map.set(e.currency,(map.get(e.currency)||0)+e.amount);}return[...map.entries()].sort((a,b)=>a[0].localeCompare(b[0]));}
function settledTotalsByCurrency(entries){const map=new Map();for(const e of entries){if(!isSettled(e))continue;map.set(e.currency,(map.get(e.currency)||0)+e.amount);}return[...map.entries()].sort((a,b)=>a[0].localeCompare(b[0]));}
const settledEntry={...mk('s',30),settledAt:'2026-12-21T10:00:00.000Z'};
assert.deepEqual(totalsByCurrency([mk('a',10),settledEntry,{...mk('j',500),currency:'JPY'}]),[['HKD',10],['JPY',500]]);
assert.deepEqual(settledTotalsByCurrency([mk('a',10),settledEntry]),[['HKD',30]]);
assert.deepEqual(totalsByCurrency([settledEntry]),[]);
// settling changes entry hash so diff syncs it; unsettling changes it back
const hashWithSettled=e=>JSON.stringify([e.amount,e.currency,e.accountId,e.accountName,e.description,e.date,e.createdAt,e.updatedAt,e.createdByUid,e.createdByName,e.settledAt||null]);
assert.notEqual(hashWithSettled(mk('a',10)),hashWithSettled({...mk('a',10),settledAt:'2026-12-21T10:00:00.000Z'}));
assert.equal(hashWithSettled(mk('a',10)),hashWithSettled({...mk('a',10),settledAt:null}));
console.log('settle tests passed');
