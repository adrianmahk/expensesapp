// Regression guard: after reordering accounts in the picker popup,
// the entry-page account row must stay manually scrollable. The bug
// was a leaked global touchmove preventDefault guard (recreated per
// render, so removal could miss the registered identity; and no
// cleanup if pointer-up landed outside the row).
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');

// Guard identity is stable across renders.
assert.match(src, /reorderTouchGuardRef = useRef\(\(e: TouchEvent\)/);
assert.doesNotMatch(src, /const reorderTouchGuard = \(e: TouchEvent\)/);
// Every add has a matching remove of the same stable reference.
assert.match(src, /addEventListener\('touchmove', reorderTouchGuard, \{ passive: false \}\)/);
assert.ok((src.match(/removeEventListener\('touchmove', reorderTouchGuard\)/g) || []).length >= 3);
// Window-level finishers guarantee cleanup even if row pointer-up misses.
assert.match(src, /window\.addEventListener\('pointerup', reorderWindowUpRef\.current\)/);
assert.match(src, /window\.addEventListener\('pointercancel', reorderWindowCancelRef\.current\)/);
// Modal close clears any leftover reorder scroll lock.
assert.match(src, /if \(!ui\.modal && reorderRef\.current\) endReorderRef\.current\?\.\(false\)/);
// Single exit path used by drop and cancel.
assert.match(src, /if \(r && r\.id === acc\.id\) endReorder\(true\)/);
assert.match(src, /if \(r && r\.id === acc\.id\) endReorder\(false\)/);
// Entry row must not use mandatory snap (WebKit locks it after reorder).
assert.doesNotMatch(src, /snap-mandatory/);
assert.match(src, /snap-proximity/);
assert.match(src, /favs\.map\(a => a\.id\)\.join\(','\)/);
console.log('reorder-cleanup tests passed');
