'use strict';
const atlas = require('./atlas.json');
const notes = require('./interpretations');
const classroom = require('./classroom');
const thinkers = [
  [
    'René Descartes',
    'Discours de la méthode',
    1637,
    'Gândesc, deci exist.',
    'I think, therefore I am.',
    'https://www.gutenberg.org/files/59/59-h/59-h.htm',
  ],
  [
    'Abraham Lincoln',
    'Gettysburg',
    1863,
    '…guvernarea poporului, de către popor, pentru popor…',
    '…government of the people, by the people, for the people…',
    'https://www.loc.gov/exhibits/gettysburg-address/ext/trans-nicolay-inscribed.html',
  ],
  [
    'John F. Kennedy',
    'Washington, D.C.',
    1961,
    '…întreabă ce poți face tu pentru țara ta.',
    '…ask what you can do for your country.',
    'https://www.archives.gov/milestone-documents/president-john-f-kennedys-inaugural-address',
  ],
];
module.exports = function discover({
  k,
  L,
  h,
  q,
  lang,
  qa,
  q1,
  uid,
  login,
  nav,
  anchor,
  form,
  author,
  poem,
  verse,
  plainPoem,
  paragraph,
  panel,
  member,
  allPoems,
  siteDay,
  editions,
  source,
  option,
  filter,
  target,
  data,
  enc,
  line,
  input,
}) {
  let desc, body;
  if (k === 'map') {
    desc = L(
      'Alege o țară colorată pe hartă sau caută în lista de mai jos. Sunt incluși poeții cu profil public și cel puțin o poezie.',
      'Choose a highlighted country or search the list below. Poets with a public profile and at least one poem are included.',
    );
    const rows =
      qa(`SELECT u.country,count(distinct u.id) poets,count(*) n FROM users u JOIN poems p ON u.id=p.user_id
      WHERE u.country<>'' AND u.banned=0 AND u.hide_dir=0 AND (u.famous=1 OR u.username IS NOT NULL) GROUP BY u.country`);
    const labels = new Intl.DisplayNames([lang], { type: 'region' });
    const localized = new Map();
    const href = (name) => '/poems?country=' + enc(name);
    const links = (name) =>
      anchor(href(name), L('Poezii', 'Poems')) +
      ' · ' +
      anchor('/poets?type=all&country=' + enc(name), L('Poeți', 'Poets'));
    const paths = atlas.map(([names, iso, d]) => {
      const matches = rows.filter((r) => names.includes(r.country));
      const shape = `<path d="${d}"/>`;
      if (!matches.length) return shape;
      const name = iso === 'GB' ? 'United Kingdom' : matches[0].country;
      const label = /^[A-Z]{2}$/.test(iso) ? labels.of(iso) : name;
      for (const row of matches) if (iso !== 'GB' || row.country === name) localized.set(row.country, label);
      const n = matches.reduce((v, r) => v + r.n, 0);
      return `<a href="${h(href(name))}" aria-label="${h(label)} (${n})"><title>${h(label)} · ${n}</title>${shape}</a>`;
    });
    const display = (r) => localized.get(r.country) || r.country;
    body =
      `<div class="pt-atlas"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 435" aria-label="${h(data.titles.map[lang === 'ro' ? 0 : 1])}">${paths.join('')}</svg></div>
      <p class="small">● ${L('Țări cu poezii', 'Countries with poems')} · ${anchor('https://www.naturalearthdata.com/', 'Natural Earth')} · <button type="button" class="btn-ghost btn-sm" aria-pressed="false" id="atlas-zoom">${L('Mărește harta', 'Zoom in')}</button></p>` +
      filter(
        rows
          .sort((a, b) => display(a).localeCompare(display(b), lang))
          .map((r) =>
            target(
              `<h2>${h(display(r))}</h2><p>${links(r.country)}</p><small>${L('Autori', 'Authors')} · ${r.poets} &nbsp; ${L('Texte', 'Works')} · ${r.n}</small>`,
            ),
          ),
      );
  } else if (k === 'people') {
    desc = L(
      'Fragmente din filosofie și discursuri publice, cu trimitere la textul sursă. Versiuni românești realizate de POETIO.',
      'Excerpts from philosophy and public speeches with links to their sources.',
    );
    body =
      nav(['quotes', ['/quotes', L('Citate pe teme', 'Quotes by topic')]]) +
      filter(
        thinkers.map(([name, work, date, ro, en, url]) =>
          target(
            '<h2>' +
              anchor('/poetry/people?author=' + enc(name), name) +
              '</h2>' +
              verse(L(ro, en)) +
              paragraph(anchor(url, work + ' · ' + date)),
            { author: name },
          ),
        ),
        option(
          'author',
          L('Autor', 'Author'),
          thinkers.map(([name]) => [name, name]),
        ),
      );
  } else if (k === 'ideas') {
    desc = L(
      'Alege până la cinci propuneri. Poți retrage oricând un vot și îl poți acorda altei idei.',
      'Support up to five proposals. Withdraw any vote to use it on a different idea.',
    );
    const votes = qa(
      'SELECT idea,count(*) n,max(user_id=?) mine FROM portal_ideas JOIN users ON users.id=user_id WHERE banned=0 GROUP BY idea',
      uid,
    );
    const left = 5 - votes.filter((x) => x.mine).length;
    body =
      nav([
        ['/resources/features', L('Noutăți', 'Updates')],
        ['/contact', L('Propune o idee', 'Suggest an idea')],
      ]) +
      (uid < 0 ? login : paragraph(L('Voturi disponibile', 'Available votes') + ' · ' + left)) +
      Object.entries(data.ideas)
        .map(([id, label]) => ({ id, label, ...votes.find((v) => v.idea === id) }))
        .sort((a, b) => (b.n || 0) - (a.n || 0))
        .map((x) =>
          panel(
            h(L(...x.label)),
            paragraph(L('Voturi', 'Votes') + ' · ' + (x.n || 0)) +
              (uid > 0 && (left || x.mine)
                ? form('idea', x.mine ? L('Retrage votul', 'Withdraw vote') : L('Votează', 'Vote'), '', {
                    idea: x.id,
                  })
                : ''),
          ),
        )
        .join('');
  } else if (k === 'subscriptions') {
    desc = L(
      'Alege cât de des vrei să primești un link de lectură. Abonarea prin e-mail este separată de adresa de recuperare a contului.',
      'Choose how often to receive a reading link. Email subscriptions are separate from account recovery.',
    );
    const state = uid > 0 ? editions.status(uid) : null;
    body = nav([['/potd', L('Poezia zilei', 'Poem of the day')], 'weekly']);
    if (!editions.enabled)
      body += paragraph(
        L(
          'Expedierea prin e-mail nu este activă. Poți consulta ambele selecții pe site.',
          'Email delivery is currently disabled. Both selections are available online.',
        ),
      );
    else if (uid < 0) body += login;
    else if (!state)
      body += form(
        'subscription',
        L('Trimite codul de confirmare', 'Send confirmation code'),
        line('E-mail', '<input type="email" name="address" maxlength="160" required>') +
          '<label><input type="checkbox" name="daily"> ' +
          L('Zilnic', 'Daily') +
          '</label>' +
          '<label><input type="checkbox" name="weekly"> ' +
          L('Săptămânal', 'Weekly') +
          '</label>' +
          paragraph(
            L(
              'După confirmare primești selecțiile în română. Te poți dezabona aici oricând.',
              'After verification you will receive the English selections. Unsubscribe here at any time.',
            ),
          ),
        { action: 'request' },
      );
    if (state) {
      body += paragraph(
        h(state.address) +
          ' · ' +
          state.lang.toUpperCase() +
          (state.daily ? ' · ' + L('Zilnic', 'Daily') : '') +
          (state.weekly ? ' · ' + L('Săptămânal', 'Weekly') : ''),
      );
      if (!state.pending && editions.enabled)
        body += form(
          'subscription',
          L('Actualizează frecvența și limba', 'Update frequency and language'),
          '<label><input name="daily" type="checkbox" ' +
            (state.daily ? 'checked' : '') +
            '> ' +
            L('Zilnic', 'Daily') +
            '</label>' +
            '<label><input name="weekly" type="checkbox" ' +
            (state.weekly ? 'checked' : '') +
            '> ' +
            L('Săptămânal', 'Weekly') +
            '</label>' +
            paragraph(L('Selecțiile vor fi în română.', 'Selections will be in English.')),
          { action: 'change' },
        );
      if (state.pending && editions.enabled)
        body += form(
          'subscription',
          L('Confirmă', 'Verify'),
          input(
            'code',
            L('Cod primit prin e-mail (15 minute)', 'Email code (15 minutes)'),
            6,
            '',
            'required inputmode="numeric" autocomplete="one-time-code"',
          ),
          { action: 'verify' },
        );
      body += form(
        'subscription',
        state.pending ? L('Anulează', 'Cancel') : L('Dezabonează-mă', 'Unsubscribe'),
        '',
        { action: 'remove' },
      );
    }
  } else if (k === 'weekly') {
    const { work, pick, monday, date } = editions.weekly(lang);
    desc = L(
      'Cel mai apreciat text al membrilor din săptămâna precedentă. La egalitate are prioritate publicarea mai recentă.',
      'The member poem with the most likes last week. The more recent publication wins a tie.',
    );
    body =
      nav([
        ['/potd', L('Poezia zilei', 'Poem of the day')],
        ['/featured', L('Recomandări', 'Featured poems')],
        'subscriptions',
      ]) +
      paragraph(
        date(monday - 7) +
          ' – ' +
          date(monday - 1) +
          ' · ' +
          (pick
            ? '♥ ' + pick.votes
            : L(
                'Fără voturi eligibile. Citim un clasic în această săptămână.',
                'No eligible votes. This week we are reading a classic.',
              )),
      ) +
      (work ? panel(poem(work), paragraph(author(work)) + verse(plainPoem(work.body))) : '');
  } else if (k === 'analyses') {
    desc = L(
      'Citește poemul, apoi urmărește cum imaginile, vocea și ritmul îi schimbă sensul. Fiecare lectură se încheie cu o întrebare.',
      'Read the poem and explore how imagery, voice and rhythm shape its meaning. Each reading ends with a question.',
    );
    body = filter(
      qa(
        `SELECT p.slug poem,p.lang,p.title,u.slug,u.pen_name FROM ${allPoems} p JOIN users u ON u.id=p.user_id
      WHERE u.famous=1 AND u.banned=0 AND p.slug IN (SELECT value FROM json_each(?)) ORDER BY u.pen_name`,
        JSON.stringify(Object.keys(notes.readings)),
      ).map((x) =>
        target(
          '<h2>' +
            poem(x) +
            '</h2>' +
            author(x) +
            paragraph(h(L(...notes.readings[x.poem][0]))) +
            anchor(
              '/poem/' + enc(x.poem) + '?ui=' + lang + '#analysis',
              L('Citește analiza', 'Read analysis'),
            ),
        ),
      ),
    );
  } else if (k === 'tests') {
    desc = L(
      'Rezolvă testul, verifică explicațiile sau tipărește separat fișa și baremul. Răspunsurile rămân în browser.',
      'Take a test, review the explanations or print separate worksheets and answer keys. Answers stay in your browser.',
    );
    body =
      nav([['/resources/teachers', L('Planuri de lecție și fișe', 'Lessons and worksheets')], 'analyses']) +
      classroom({ L, h, q });
  }
  return { body, desc };
};
