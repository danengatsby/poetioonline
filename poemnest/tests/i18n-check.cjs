'use strict';
/* RO coverage check: every literal key passed to t()/tText()/tn() in the frontend
   must exist in window.RO (js/i18n.js), or Romanian UI silently falls back to
   English. Also flags RO entries no longer used. No dependencies; run via
   `npm run check` (or directly: node tests/i18n-check.cjs). Exit 1 on gaps. */
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const WEB = path.resolve(__dirname, '../../html');
const win = {};
vm.createContext(win);
win.window = win;
vm.runInContext(fs.readFileSync(path.join(WEB, 'js/i18n.js'), 'utf8'), win);
const RO = win.RO || {};
if (!RO || !Object.keys(RO).length) { console.error('FAIL could not load window.RO'); process.exit(1); }

const used = new Map(); // key -> first file
const files = fs.readdirSync(path.join(WEB, 'js')).filter(f => f.endsWith('.js') && f !== 'i18n.js' && f !== 'spell-worker.js');
const KEY_RE = /\b(?:t|tText|tn)\s*\(\s*(['"`])((?:\\.|(?!\1)[^\\])*?)\1/g;
function unescapeLit(s, q) {
  if (q === '`') return s; // template literals may interpolate; only plain ones count as keys
  return s.replace(/\\(.)/g, '$1');
}
// Strip // and /* */ comments so keys mentioned in docs don't count as used.
function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/([^:])\/\/.*$/gm, '$1');
}
for (const f of files) {
  const src = stripComments(fs.readFileSync(path.join(WEB, 'js', f), 'utf8'));
  for (const m of src.matchAll(KEY_RE)) {
    const quote = m[1], raw = m[2];
    if (quote === '`' && raw.includes('${')) continue; // interpolated: not a static key
    const key = unescapeLit(raw, quote);
    if (!used.has(key)) used.set(key, f);
  }
}
const missing = [...used.entries()].filter(([k]) => !(k in RO));
const unused = Object.keys(RO).filter(k => !used.has(k));
console.log(`i18n keys used=${used.size} in RO=${Object.keys(RO).length} missing=${missing.length} unused≈${unused.length}`);
for (const [k, f] of missing.slice(0, 60)) console.log('MISSING', JSON.stringify(k), 'in', f);
if (missing.length > 60) console.log(`... and ${missing.length - 60} more`);
if (unused.length) console.log('UNUSED sample:', unused.slice(0, 12).map(k => JSON.stringify(k)).join(', '));
if (missing.length) { console.error(`FAIL ${missing.length} untranslated keys`); process.exit(1); }
console.log('PASS i18n coverage');
