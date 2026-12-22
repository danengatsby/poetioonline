'use strict';
// Rebuild after replacing lexicon.sqlite. Runtime only loads the compact index.
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const fs = require('node:fs');
const lexicon = new DatabaseSync(path.join(__dirname, 'lexicon.sqlite'), { readOnly: true });
const letters = (s) => Array.from(s).sort().join('');
const out = {};
for (const lang of ['ro', 'en']) {
  const library = new Map();
  const push = (raw) => {
    const w = raw.toLowerCase().normalize('NFC');
    if (!/^\p{L}{2,24}$/u.test(w)) return;
    const k = letters(w);
    if (!library.has(k)) library.set(k, new Set());
    library.get(k).add(w);
  };
  for (const row of lexicon.prepare('SELECT DISTINCT word FROM lex WHERE lang=?').iterate(lang)) push(row.word);
  const extras =
    lang === 'ro'
      ? 'rac arc car mare arme rame lac cal dor rod aer era luna alun'
      : 'listen silent enlist inlets tinsel stone tones notes onset set tea eat ate act cat dog god evil live veil vile heart earth hater';
  for (const w of extras.split(' ')) push(w);

  out[lang] = Object.fromEntries(
    [...library]
      .filter(([, v]) => v.size > 1)
      .map(([k, v]) => [k, [...v].sort((a, b) => a.localeCompare(b, lang))]),
  );
}
lexicon.close();
fs.writeFileSync(path.join(__dirname, 'anagrams.json'), JSON.stringify(out) + '\n');
