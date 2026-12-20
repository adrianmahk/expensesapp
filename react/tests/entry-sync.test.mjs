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
