// Guard: multi-select in 今日/歷史 supports settle, bulk delete and
// transfer, with undo restoring original locations (personal/shared).
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const data = readFileSync(new URL('../src/data.ts', import.meta.url), 'utf8');

// Settled entries are selectable too (delete/transfer apply to them).
assert.match(src, /\{selecting && \(/);
assert.doesNotMatch(src, /selecting && !settled/);
// Select-all covers everything visible, not only unsettled.
assert.match(src, /const selectedVisible = filtered\.filter/);
assert.match(src, /filtered\.forEach\(e => allSelected/);
// Bulk delete: confirm with count/total, undo restores snapshots.
assert.match(src, /confirmBulkDelete/);
assert.match(src, /const bulkDelete = \(ids: string\[\]\)/);
assert.match(src, /onClick: \(\) => restoreSnapshots\(snaps\)/);
// Transfer: target incl. uncategorized/shared, preserves fields, undo.
assert.match(src, /type: 'bulkTransfer'/);
assert.match(src, /const bulkTransfer = \(ids: string\[\], targetKey: string \| null\)/);
assert.match(src, /accountId: targetLedger\.id, accountName: targetLedger\.name/);
assert.match(src, /accountId: target \? target\.id : null/);
// Generic mode label in all languages.
for (const label of ["settleSelect: '選擇'", "settleSelect: 'Select'", "settleSelect: '選択'"])
  assert.ok(data.includes(label), label);
console.log('bulk-select tests passed');
