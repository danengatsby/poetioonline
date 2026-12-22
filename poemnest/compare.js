'use strict';
// A separate read-only connection keeps a long comparison off the HTTP event loop.
// No draft content goes to disk or to an external service.
const { parentPort, workerData } = require('node:worker_threads');
const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync(workerData.path, { readOnly: true });
const words = (text) =>
  text
    .normalize('NFC')
    .replace(/<\/?(?:i|b|center)>/gi, '')
    .toLowerCase()
    .match(/[\p{L}\p{M}]+/gu) || [];
const source = words(workerData.text);
function compare() {
  if (source.length < 5) return { short: true };
  const fragments = new Map();
  for (let i = 0; i <= source.length - 5; i++) {
    const fragment = source.slice(i, i + 5).join(' ');
    if (!fragments.has(fragment)) fragments.set(fragment, []);
    fragments.get(fragment).push(i);
  }
  const first = new Set(source);
  const hits = [];
  let checked = 0;
  const rows = db.prepare(`WITH visible AS (
    SELECT p.id,p.slug,p.lang,p.title,p.body FROM poems p JOIN users u ON u.id=p.user_id
    WHERE u.hide_dir=0 AND u.banned=0 AND (u.famous=1 OR u.username IS NOT NULL)
  ) SELECT slug,lang,title,body FROM visible UNION ALL
    SELECT p.slug,t.lang,t.title,t.body FROM visible p JOIN poem_translations t ON t.poem_id=p.id
    WHERE t.current=1 AND t.lang<>p.lang`);
  for (const row of rows.iterate()) {
    checked++;
    const other = words(row.body);
    let matching;
    const counted = new Set();
    for (let i = 0; i <= other.length - 5; i++) {
      if (!first.has(other[i])) continue;
      const found = fragments.get(other.slice(i, i + 5).join(' '));
      if (!found || counted.has(found)) continue;
      counted.add(found);
      matching ??= new Set();
      for (const pos of found) for (let k = pos; k < pos + 5; k++) matching.add(k);
      if (matching.size === source.length) break;
    }
    if (matching) hits.push({ slug: row.slug, lang: row.lang, title: row.title, count: matching.size });
  }
  hits.sort((a, b) => b.count - a.count);
  return { checked, words: source.length, total: hits.length, hits: hits.slice(0, 12) };
}
try {
  parentPort.postMessage(compare());
} finally {
  db.close();
}
