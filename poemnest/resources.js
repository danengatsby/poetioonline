'use strict';
const path = require('node:path');
const { Worker } = require('node:worker_threads');
const urlFor = (key) => '/resources' + (key ? '/' + key : '');
const letters = (s) => Array.from(s).sort().join('');
module.exports = (deps) => {
  const { qa, he, route, bad, limit, HttpError, DATA_DIR, registry } = deps;
  const reading = require('./reading')(deps),
    workshop = require('./workshop')(deps);
  const { groups, links } = registry;
  const byKey = new Map(registry.items.map((item) => [item[0], item]));
  const link = (url, caption) => `<a href="${he(url)}">${he(caption)}</a>`;
  const section = (title, body) => `<article class="res-panel"><h2>${title}</h2>${body}</article>`;
  const items = (rows) =>
    rows.length ? `<ul class="res-list">${rows.map((x) => `<li>${x}</li>`).join('')}</ul>` : '';
  function render(key, ro) {
    const l = (roText, en) => (ro ? roText : en);
    const label = (row) => row[ro ? 1 : 2];
    const cat = groups.find((g) => g[3].some((x) => x[0] === key));
    if (key && !cat) return null;
    const title = key ? label(byKey.get(key)) : l('Resurse pentru poezie', 'Poetry resources');
    const rail = groups
      .map(
        ([id, r, e]) =>
          `<a href="/resources#${id}"${id === cat?.[0] ? ' aria-current="location"' : ''}>${l(r, e)}</a>`,
      )
      .join('');
    const list = (rows) =>
      `<div class="resource-links">${rows.map((row) => link(urlFor(row[0]), label(row))).join('')}</div>`;
    const directory = () =>
      groups
        .map((g) => `<section class="res-group" id="${g[0]}"><h2>${label(g)}</h2>${list(g[3])}</section>`)
        .join('');
    const ui = { link, l, items, section };
    const [desc, body] = key
      ? cat[0] === 'reading'
        ? reading(key, ro, ui)
        : workshop(key, ro, ui)
      : [
          l(
            'Pregătește o lecție, verifică un text sau descoperă o colecție de poeți.',
            'Prepare a lesson, check a draft or find a new collection of poets.',
          ),
          `<div class="res-feature"><img src="/images/poetio-journal.webp" alt=""><div>
        <h2>${link('/resources/teachers', l('Resurse pentru profesori', 'Teaching resources'))}</h2>
        <p>${l('Trei lecții cu fișe de tipărit, exerciții de scriere și criterii de evaluare.', 'Three lessons with printable worksheets, writing exercises and assessment rubrics.')}</p>
        ${link('/resources/teachers', l('Alege nivelul de studiu →', 'Choose a grade level →'))}</div></div>
        <label class="res-filter">${l('Caută în resurse', 'Search resources')}<input type="search" id="res-filter" placeholder="${l('Ex. poeți, gramatică, versuri', 'Try poets, grammar, lyrics')}"></label><p id="res-status" role="status"></p>${directory()}`,
        ];
    const related = cat
      ? `<aside class="res-group"><h2>${label(cat)}</h2>${list(cat[3].filter((row) => row[0] !== key))}</aside>`
      : '';
    const html = `<div class="res-page" data-resource="${key}"><div class="res-top">
      ${link(key ? '/resources' : '/links', key ? l('Toate resursele', 'All resources') : l('Linkuri', 'Site links'))}
      <h1>${he(title)}</h1><p>${he(desc)}</p></div>
      <nav class="res-nav" aria-label="${l('Secțiuni', 'Sections')}">${rail}</nav>
      <div class="res-body">${body}</div>${related}</div>`;
    return { path: urlFor(key), title, desc, html };
  }
  route('GET', '/api/resources/:section', ({ params, ui }) => {
    const result = render(params.section === 'index' ? '' : params.section, ui === 'ro');
    if (!result) throw new HttpError(404, 'Not found.');
    return result;
  });
  const lexicons = require('./anagrams.json');
  route('GET', '/api/resources-anagrams', ({ query, ip }) => {
    limit('anagram:' + ip, 100, 600e3);
    const lang = query.get('lang') === 'ro' ? 'ro' : 'en';
    const input = (query.get('word') || '').trim().normalize('NFC').toLowerCase();
    if (!/^\p{L}{2,24}$/u.test(input)) throw bad('Enter a word.');
    const index = lexicons[lang],
      key = letters(input);
    const options = Object.hasOwn(index, key) ? index[key] : [];
    return { words: options.filter((w) => w !== input) };
  });
  let comparing = false;
  route(
    'POST',
    '/api/resources-compare',
    async ({ body, ip }) => {
      limit('similarity:' + ip, 10, 600e3);
      if (typeof body.text !== 'string' || body.text.length > 6000) throw bad('Invalid text.');
      if (comparing) throw new HttpError(429, 'Please try again in a moment.');
      comparing = true;
      try {
        return await new Promise((resolve, reject) => {
          const job = new Worker(path.join(__dirname, 'compare.js'), {
            workerData: { text: body.text, path: path.join(DATA_DIR, 'poemnest.db') },
          });
          const timer = setTimeout(() => job.terminate(), 15000);
          job.once('message', resolve);
          job.once('error', () => reject(new HttpError(503, 'Comparison unavailable.')));
          job.once('exit', () => {
            clearTimeout(timer);
            reject(new HttpError(503, 'Comparison unavailable.'));
          });
        });
      } finally {
        comparing = false;
      }
    },
    { maxBody: 40000 },
  );
  return { render, links };
};
