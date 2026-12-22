'use strict';
// Render the same pages for initial HTML and navigation. Only API responses receive a session.
module.exports = ({
  qa,
  editions,
  q1,
  he: h,
  PN,
  today,
  localized,
  siteDay,
  plainPoem,
  catalog,
  poemSource,
  isStaff,
  members,
  participation: actions,
  route,
  HttpError,
  explore,
  topicLabel,
  searchKey,
  LISTED_POET: member,
  SITE_URL,
  data,
}) => {
  const { titles, groups, names } = data;
  const dynamic = new Set(['read', 'online', 'gifts', 'duels', 'contests', 'subscriptions']);
  const path = (k) => '/poetry' + (k ? '/' + k : '');
  const links = (ro, index = false) =>
    Object.keys(titles)
      .filter((k) => !index || !dynamic.has(k))
      .map((k) => [path(k), titles[k][ro ? 0 : 1]]);
  const enc = encodeURIComponent;
  const anchor = (href, label) => `<a href="${h(href)}">${h(label)}</a>`;
  const author = (u) => anchor('/poet/' + enc(u.slug), u.pen_name);
  const poem = (p) => anchor('/poem/' + enc(p.poem) + (p.lang ? '?lang=' + p.lang : ''), p.title);
  const paragraph = (x) => `<p>${x}</p>`;
  const panel = (name, body) => `<section class="res-panel"><h2>${name}</h2>${body}</section>`;
  const line = (name, value) => `<label>${h(name)}${value}</label>`;
  const input = (key, label, max = 120, val = '', attrs = 'required') =>
    line(label, `<input name="${key}" maxlength="${max}" value="${h(val)}" ${attrs}>`);
  const area = (key, label, max = 2000, val = '', min = 1) =>
    line(
      label,
      `<textarea name="${key}" rows="5" required minlength="${min}" maxlength="${max}">${h(val)}</textarea>`,
    );
  const select = (key, label, options, required = false) =>
    line(
      label,
      `<select name="${key}" ${required ? 'required' : ''}>${options.map(([v, n]) => `<option value="${h(v)}">${h(n)}</option>`).join('')}</select>`,
    );
  const hidden = (key, val) => `<input type="hidden" name="${key}" value="${h(val)}">`;
  const form = (key, button, fields = '', info = {}) =>
    `<form class="pt-form" data-action="${key}">${Object.entries(info)
      .map((x) => hidden(...x))
      .join(
        '',
      )}${fields}<button class="btn btn-sm">${h(button)}</button><output role="status"></output></form>`;
  const verse = (text) => `<div class="pt-verse">${h(text)}</div>`;
  const activeUser = (user) => (user && !user.banned ? user : null);
  route('GET', '/api/portal/:section', ({ params, query, ui, user }) => {
    const result = render(
      params.section === 'index' ? '' : params.section,
      ui === 'ro',
      query,
      activeUser(user),
    );
    if (!result) throw new HttpError(404, 'Not found.');
    return result;
  });
  function render(k, ro, q, user) {
    if (!Object.hasOwn(titles, k)) return null;
    const lang = ro ? 'ro' : 'en',
      idx = ro ? 0 : 1,
      L = (a, b) => (ro ? a : b),
      local = (x, f = 'title') => localized(x, f, ro);
    const title = titles[k][idx],
      uid = user?.id || -1,
      staff = isStaff(user);
    const group = groups.find((g) => g[2].split(' ').includes(k));
    const link = (key) => anchor(path(key), titles[key][idx]);
    const nav = (keys) =>
      '<nav class="res-nav">' +
      keys.map((key) => (Array.isArray(key) ? anchor(...key) : link(key))).join('') +
      '</nav>';
    const list = (items, render, blank = empty) =>
      items.length
        ? '<ol class="res-rank">' + items.map((x, i) => '<li>' + render(x, i) + '</li>').join('') + '</ol>'
        : blank;
    const empty = paragraph(
      L('Încă nu există rezultate pentru această secțiune.', 'There are no results in this section yet.'),
    );
    const login = paragraph(
      anchor('/join?next=' + enc(path(k)), L('Intră în cont pentru a participa', 'Sign in to participate')),
    );
    const dateField = (key, label) => input(key, label, 10, today(), `type="date" min="${today()}" required`);
    const search = (fields = '') =>
      `<div class="pt-filter">${line(L('Caută', 'Search'), `<input type="search" name="query" placeholder="${L('Cuvinte sau nume', 'Words or names')}">`)}${fields}<output aria-live="polite"></output></div>`;
    const option = (name, label, opts) => select(name, label, [['', L('Toate', 'All')], ...opts]);
    const filter = (items, fields = '') => (items.length ? search(fields) + items.join('') : empty);
    const target = (content, attrs = {}) =>
      `<article data-item ${Object.entries(attrs)
        .map(([a, b]) => `data-${a}="${h(b)}"`)
        .join(' ')}>${content}</article>`;
    const memberField = () =>
      input(
        'poet',
        L('Membru · identificator din adresa profilului', 'Member · ID from profile URL'),
        120,
        q.get('poet') || '',
        'list="pt-members" required',
      ) +
      '<datalist id="pt-members">' +
      qa(
        `SELECT u.slug,u.pen_name FROM users u WHERE ${member} AND u.id<>? ORDER BY u.pen_name LIMIT 500`,
        uid,
      )
        .map((x) => `<option value="${h(x.slug)}">${h(x.pen_name)}</option>`)
        .join('') +
      '</datalist>';
    const allPoems = poemSource(lang),
      source = catalog(lang);
    const info = (p) => poem(p) + ' · ' + author(p);
    const score = `(SELECT count(*) FROM likes l JOIN users reader ON reader.id=l.user_id
      WHERE p.id=l.poem_id AND l.user_id<>p.user_id AND reader.banned=0 AND reader.username IS NOT NULL)`;
    let desc = '',
      body = '';
    if (!k) {
      desc = L(
        'Alege o poezie, descoperă un autor sau înscrie un text într-un concurs.',
        'Read a poem, discover an author or enter a contest.',
      );
      body =
        nav([
          ['/poems?sort=new', L('Poezii noi', 'New poems')],
          ['/potd', L('Poezia zilei', 'Poem of the day')],
          ['/explore/recent', L('Top pe 14 zile', '14-day chart')],
          ['/resources', L('Resurse', 'Resources')],
          ['/collections', L('Clasamente de poeți', 'Poet rankings')],
          ['/rewards', L('Jocul zilei', 'Daily quiz')],
          ['/sponsors', L('Publicitate', 'Advertising')],
          ['/write', L('Scrie', 'Write')],
        ]) +
        groups
          .map(
            (g) =>
              `<section class="res-group"><h2>${g[idx]}</h2><div class="resource-links">${g[2].split(' ').map(link).join('')}</div></section>`,
          )
          .join('');
    }
    if (['weekly', 'map', 'people', 'ideas', 'tests', 'analyses', 'subscriptions'].includes(k))
      ({ desc, body } = require('./discover')({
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
        score,
        line,
        input,
      }));
    if (k === 'read' || k === 'daily') {
      const daily = k === 'daily';
      desc = daily
        ? L(
            'Un text clasic în fiecare zi, cu repere pentru lectură.',
            'One classic a day, with notes for close reading.',
          )
        : L(
            'Treci de la o poezie la alta. În cont, fiecare lectură se salvează și vei primi doar texte necitite.',
            'Keep reading. Sign in to track your progress and see only unread work.',
          );
      const fields = 'p.id,p.slug AS poem,p.title,p.lang,p.form,p.body,u.slug,u.pen_name,p.category';
      const base = `FROM ${source} p JOIN users u ON u.id=p.user_id WHERE u.hide_dir=0 AND u.banned=0`;
      let p;
      if (daily) {
        const size = q1(`SELECT count(*) n ${base} AND u.famous=1`).n;
        if (size)
          p = q1(`SELECT ${fields} ${base} AND u.famous=1 ORDER BY p.id LIMIT 1 OFFSET ?`, siteDay() % size);
      } else {
        const prev = q.get('after') || '';
        p = q1(
          `SELECT ${fields} ${base} AND (u.famous=1 OR u.username IS NOT NULL) AND p.user_id<>?
         AND NOT EXISTS(SELECT 1 FROM poem_reads r WHERE r.reader=? AND r.poem=p.id)
         ORDER BY p.id<=coalesce((SELECT id FROM poems WHERE slug=?),0),p.id LIMIT 1`,
          uid,
          uid,
          prev,
        );
      }
      if (!p)
        body =
          paragraph(L('Ai ajuns la capătul listei.', 'You reached the end of the list.')) +
          nav([['/my/unread', L('Lecturile mele', 'My reading')]]);
      else {
        const text = plainPoem(p.body);
        body = panel(poem(p), paragraph(author(p) + ' · ' + h(p.form)) + verse(text));
        if (daily) {
          const lines = text
              .split(/\n/)
              .map((x) => x.trim())
              .filter(Boolean),
            stanzas = text.trim().split(/\n\s*\n/).length;
          const echoes = new Map();
          for (const word of text.toLocaleLowerCase(lang).match(/\p{L}{4,}/gu) || [])
            echoes.set(word, (echoes.get(word) || 0) + 1);
          const repeated = [...echoes]
            .filter((x) => x[1] > 1)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 4)
            .map(([word, n]) => h(word) + ' × ' + n)
            .join(' · ');
          body +=
            panel(
              L('Lectură atentă', 'Close reading'),
              paragraph(
                L(
                  `${lines.length} versuri · ${stanzas} strofe · Tema din catalog este „${h(topicLabel(p.category, ro))}”.`,
                  `${lines.length} lines · ${stanzas} stanzas · Catalogue theme “${h(p.category)}”.`,
                ),
              ) +
                (repeated
                  ? paragraph(
                      L('Urmărește repetițiile din text. ', 'Trace these repetitions in the text. ') +
                        repeated,
                    )
                  : '') +
                paragraph(
                  L(
                    `Ce se schimbă între „${h(lines[0])}” și „${h(lines.at(-1))}”? Citește din nou ultima strofă cu voce tare. Cum schimbă pauzele sensul?`,
                    `What changes between “${h(lines[0])}” and “${h(lines.at(-1))}”? Read the ending aloud. How do the pauses affect the meaning?`,
                  ),
                ),
            ) +
            nav([
              ['/potd', L('Poezia zilei', 'Poem of the day')],
              ['/tools/analysis', L('Analiză', 'Analysis')],
            ]);
        } else {
          body +=
            `<nav class="res-nav"><a href="/poetry/read?after=${enc(p.poem)}">${L('Următoarea poezie', 'Next poem')} →</a>${user ? anchor('/my/unread', L('Necitite', 'Unread poems')) : ''}</nav>` +
            (user
              ? `<button class="btn-ghost" data-read="${h(p.poem)}">${L('Marchează ca necitită', 'Mark unread')}</button>`
              : login);
        }
      }
    }
    if (['member', 'classic', 'english', 'haiku', 'jewish'].includes(k)) {
      const classic = k !== 'member';
      desc = L(
        'Clasament după aprecierile cititorilor, apoi după vizualizări. Alege o temă pentru a vedea până la 100 de texte.',
        'Ranked by reader likes, then views. Choose a topic to see up to 100 poems.',
      );
      const short = k === 'classic' && q.get('maxl') === '14';
      const condition = short
        ? ' AND p.lines<=14'
        : k === 'jewish'
          ? " AND u.slug IN ('emma-lazarus','heinrich-heine')"
          : k === 'haiku'
            ? " AND p.form='Haiku'"
            : k === 'english'
              ? " AND u.country='England'"
              : '';
      const from = `FROM ${['english', 'jewish'].includes(k) ? allPoems : source} p JOIN users u ON p.user_id=u.id WHERE ${classic ? 'u.famous=1 AND u.banned=0' : member}${condition}`;
      const formOptions = qa(`SELECT p.form,count(*) n ${from} GROUP BY p.form ORDER BY p.form`).filter(
        (x) => x.form,
      );
      const selectedForm = formOptions.find((f) => f.form === q.get('form'))?.form || '';
      const topicPath =
        path(k) +
        (short ? '?maxl=14' : '') +
        (selectedForm ? (short ? '&' : '?') + 'form=' + enc(selectedForm) : '');
      const categories = qa(
        `SELECT p.category,count(*) AS n ${from} AND (?='' OR p.form=?) GROUP BY p.category ORDER BY n DESC,p.category`,
        selectedForm,
        selectedForm,
      );
      const cat =
        q.get('cat') === 'Love'
          ? 'Love'
          : categories.find((x) => x.category === q.get('cat'))?.category || '';
      const top10 = short && cat === 'Love';
      const tops =
        k === 'classic'
          ? nav([
              ['/poetry/classic?maxl=14', L('Top 100 poezii scurte', 'Top 100 short poems')],
              ['/poetry/classic?cat=Love', L('Top 100 de dragoste', 'Top 100 love poems')],
              ['/poetry/classic?maxl=14&cat=Love', L('Top 10 scurte de dragoste', 'Top 10 short love poems')],
            ])
          : '';
      const rows = qa(
        `SELECT p.slug AS poem,p.title,p.lang,p.category,u.slug,u.pen_name,${score} AS likes,p.views ${from}
      AND (?='' OR p.form=?) AND (?='' OR p.category=?) ORDER BY likes DESC,p.views DESC,p.created_at DESC,p.id DESC LIMIT 100`,
        selectedForm,
        selectedForm,
        cat,
        cat,
      );
      if (top10) rows.splice(10);
      body =
        tops +
        (['member', 'classic'].includes(k)
          ? '<details ' +
            (selectedForm ? 'open' : '') +
            '><summary>' +
            L('Clasamente după formă', 'Charts by form') +
            (selectedForm ? ' · ' + h(selectedForm) : '') +
            '</summary>' +
            nav([
              [path(k) + (short ? '?maxl=14' : ''), L('Toate formele', 'All forms')],
              ...formOptions.map((x) => [
                path(k) + (short ? '?maxl=14&form=' : '?form=') + enc(x.form),
                ((ro && PN.forms.find((f) => f.name === x.form)?.name_ro) || x.form) + ' (' + x.n + ')',
              ]),
            ]) +
            '</details>'
          : '') +
        (short
          ? paragraph(L('Cel mult 14 versuri', 'Up to 14 lines') + ' · ' + (top10 ? 'Top 10' : 'Top 100'))
          : '') +
        nav([
          [topicPath, L('Toate temele', 'All topics')],
          ...categories.map((c) => [
            topicPath + (topicPath.includes('?') ? '&cat=' : '?cat=') + enc(c.category),
            topicLabel(c.category, ro) + ' (' + c.n + ')',
          ]),
        ]) +
        (cat ? '<h2>' + h(topicLabel(cat, ro)) + '</h2>' : '') +
        list(rows, (p) => info(p) + ` <small>♥ ${p.likes} · ${p.views} ${L('vizualizări', 'views')}</small>`);
      if (k === 'jewish') body += nav([['/resources/jewish', L('Despre autori', 'About these poets')]]);
      if (k === 'haiku') body += nav([['/explore/haiku', L('Autori de haiku', 'Haiku poets')]]);
    }
    if (['biographies', 'women', 'popular', 'romantic', 'metaphysical', 'spanish'].includes(k)) {
      const bios = k === 'biographies';
      desc = bios
        ? L(
            'Caută în biografii după nume, perioadă sau țară.',
            'Search biographies by name, period or country.',
          )
        : L(
            'Selecție din biblioteca POETIO, ordonată după aprecierile cititorilor și apoi după vizualizări.',
            'A selection from POETIO ranked by reader likes, with views breaking ties.',
          );
      const selected = {
        women: explore.women,
        romantic: new Set(explore.schools[0][2].split(' ')),
        metaphysical: new Set(['john-donne']),
        spanish: new Set(['gustavo-adolfo-becquer']),
      };
      const rows =
        qa(`SELECT u.slug,u.pen_name,u.bio,u.bio_ro,u.years,u.country,count(*) AS works,sum(${score}) AS likes,sum(p.views) AS views
       FROM users u JOIN poems p ON u.id=p.user_id WHERE u.famous=1 AND u.banned=0 GROUP BY u.id
       ORDER BY ${bios ? '' : 'likes DESC,views DESC,'}u.pen_name COLLATE NOCASE`).filter(
          (u) => !selected[k] || selected[k].has(u.slug),
        );
      body =
        nav([
          ['/explore/classics', 'A–Z'],
          ['/explore/periods', L('Perioade', 'Periods')],
          ['/explore/movements', L('Curente', 'Movements')],
          ['/explore/forms', L('Forme', 'Forms')],
        ]) +
        filter(
          rows.map((u, i) =>
            target(
              `<h2>${bios ? '' : i + 1 + '. '}${author(u)}</h2><small>${h(u.years)} · ${h(u.country)} · ♥ ${u.likes} · ${u.views} ${L('vizualizări', 'views')}</small>` +
                paragraph(h(local(u, 'bio'))) +
                anchor('/poet/' + enc(u.slug) + '#poems-list', u.works + ' ' + L('texte', 'works')),
            ),
          ),
        );
      const academy = 'https://poets.org/poet/';
      const external = {
        metaphysical: [
          [
            'Andrew Marvell',
            academy + 'andrew-marvell',
            L(
              'În „To His Coy Mistress”, argumentul despre timp ia forma unei conversații în versuri.',
              'In “To His Coy Mistress” a meditation on time takes the form of a conversation in verse.',
            ),
          ],
          [
            'George Herbert',
            academy + 'george-herbert',
            L(
              'Poet și preot, Herbert a lăsat manuscrisul volumului „The Temple” spre publicare la sfârșitul vieții.',
              'A poet and priest, Herbert passed on the manuscript of The Temple at the end of his life.',
            ),
          ],
          [
            'Henry Vaughan',
            academy + 'henry-vaughan',
            L(
              'Poet galez asociat cu lirica metafizică a secolului al XVII-lea, contemporan mai tânăr al lui Herbert.',
              'A Welsh poet of the seventeenth century, Vaughan belonged to the generation following Herbert.',
            ),
          ],
        ],
        romantic: [
          [
            'John Clare',
            academy + 'john-clare',
            L(
              'Peisajele rurale și viața naturii sunt în centrul poeziei lui Clare. Începe cu volumul său din 1820.',
              'Clare wrote closely observed poems about rural scenery and nature. Begin with his 1820 collection.',
            ),
          ],
          [
            'Felicia Dorothea Hemans',
            'https://www.poetryfoundation.org/poets/felicia-dorothea-hemans',
            L(
              'Născută la Liverpool, poeta romantică și-a petrecut o parte din copilărie în Țara Galilor.',
              'Born in Liverpool, the Romantic poet spent part of her childhood in Wales.',
            ),
          ],
        ],
        spanish: [
          [
            'José Martí · Cuba',
            academy + 'jose-marti',
            L(
              'Născut la Havana, Martí a îmbinat literatura și jurnalismul cu lupta pentru independența Cubei.',
              'Born in Havana, Martí combined literary and journalistic work with the struggle for Cuban independence.',
            ),
          ],
          [
            'Sor Juana Inés de la Cruz · México',
            academy + 'sor-juana-ines-de-la-cruz',
            L(
              'Poetă a Noii Spanii, Sor Juana a pledat pentru accesul femeilor la educație în „Respuesta a Sor Filotea”.',
              'A poet of New Spain, Sor Juana defended women’s education in Respuesta a Sor Filotea.',
            ),
          ],
          [
            'Rubén Darío · Nicaragua',
            'https://www.cervantesvirtual.com/portales/ruben_dario/biografia_ruben_dario/',
            L(
              'Descoperă poezia nicaraguanului Darío prin volumul „Cantos de vida y esperanza”.',
              'Explore the work of the Nicaraguan poet through Cantos de vida y esperanza.',
            ),
          ],
        ],
      }[k];
      if (external)
        body += external
          .map(([name, url, bio]) =>
            target(
              `<h2>${h(name)}</h2>${paragraph(bio)}${anchor(url, L('Biografie și sursă externă', 'Biography and external source'))}`,
            ),
          )
          .join('');
      if (k === 'popular') {
        const picks = ['william-shakespeare', 'emily-dickinson', 'mihai-eminescu', 'matsuo-basho'];
        const bySlug = new Map(rows.map((r) => [r.slug, r]));
        body =
          panel(
            L('Patru repere de lectură', 'Four editorial picks'),
            list(picks.map((slug) => bySlug.get(slug)).filter(Boolean), author),
          ) + body;
      }
    }

    if (['volume', 'monthly', 'points', 'winners', 'challenges'].includes(k)) {
      let scores,
        unit = L('puncte', 'points');
      if (k === 'volume' || k === 'monthly') {
        desc =
          k === 'monthly'
            ? L('Publicări în ultimele 30 de zile.', 'Publications in the last 30 days.')
            : L(
                'Primii 100 de membri, în ordinea numărului de poezii publicate.',
                'The first 100 members by total published poems.',
              );
        scores = `SELECT user_id,count(*) AS n FROM poems ${k === 'monthly' ? "WHERE created_at BETWEEN datetime('now','-30 days') AND datetime('now')" : ''} GROUP BY user_id`;
        unit = L('poezii', 'poems');
      } else if (k === 'points') {
        desc = L(
          'În ultimele 14 zile primești câte un punct pentru fiecare poezie a altcuiva comentată, discuție a altcuiva la care ai răspuns, provocare la care ai participat și duel în care ai votat.',
          'Over 14 days earn one point for each distinct poem or discussion by someone else you respond to, each challenge entered and each duel voted on.',
        );
        scores = `SELECT user_id,sum(v) AS n FROM (
        SELECT c.user_id,count(distinct c.poem_id) v FROM comments c JOIN poems p ON c.poem_id=p.id JOIN users w ON w.id=p.user_id
         WHERE c.user_id<>p.user_id AND w.banned=0 AND c.created_at>=datetime('now','-14 days') GROUP BY c.user_id
        UNION ALL SELECT r.user_id,count(distinct r.thread_id) FROM replies r JOIN threads t ON t.id=r.thread_id JOIN users w ON w.id=t.user_id
         WHERE t.user_id<>r.user_id AND w.banned=0 AND r.created_at>=datetime('now','-14 days') GROUP BY r.user_id
        UNION ALL SELECT user_id,count(*) FROM challenge_entries WHERE created_at>=datetime('now','-14 days') GROUP BY user_id
        UNION ALL SELECT voter,count(*) FROM portal_ballots WHERE created>=datetime('now','-14 days') GROUP BY voter
      ) GROUP BY user_id`;
      } else if (k === 'challenges') {
        desc = L(
          'Un punct pentru fiecare provocare săptămânală la care ai publicat o poezie. Clasamentul contribuțiilor include și dueluri și discuții.',
          'One point for each weekly challenge you entered. The contributions chart also counts duels and discussions.',
        );
        scores = 'SELECT user_id,count(*) AS n FROM challenge_entries GROUP BY user_id';
        body = nav([['/challenges', L('Participă la provocări', 'Enter challenges')], 'duels', 'points']);
      } else {
        desc = L(
          'Concursuri încheiate în ultimele șase luni. Locurile I, II și III valorează 3, 2 și 1 punct. Se ia în calcul cel mai bun loc per autor la fiecare concurs.',
          'Completed contests over the past six months. The first three places earn 3, 2 and 1 point. Only the best placement per author per contest counts.',
        );
        scores = `SELECT user_id,sum(v) AS n FROM (
        SELECT p.user_id,c.id,max(3-w.key) AS v FROM contests c JOIN json_each(c.winners) w JOIN poems p ON p.slug=w.value
         WHERE c.deadline<site_today() AND c.deadline>=date(site_today(),'-6 months') AND w.key<3 GROUP BY p.user_id,c.id
       ) GROUP BY user_id`;
        body = nav([['/explore/winners', L('Toate edițiile', 'All-time winners')], 'results']);
      }
      const rows = qa(
        `SELECT u.slug,u.pen_name,r.n FROM (${scores}) r JOIN users u ON u.id=r.user_id WHERE ${member} ORDER BY n DESC,u.pen_name COLLATE NOCASE,u.id LIMIT 100`,
      );
      body +=
        list(rows, (r) => author(r) + ' · <b>' + r.n + ' ' + unit + '</b>') +
        nav([
          ['/explore/recent', L('Publicări în 14 zile', 'Poems in 14 days')],
          ['/poets?type=member', L('Toți membrii', 'All members')],
        ]);
    }
    if (k === 'books') {
      desc = L(
        'Membri care au publicat volume pe POETIO. În pagina fiecărei cărți găsești cuprinsul și, dacă autorul a furnizat o adresă, legătura spre librărie.',
        'Members with books on POETIO. Each volume includes its contents and any purchase link supplied by the author.',
      );
      const rows = qa(
        `SELECT u.slug,u.pen_name,b.slug AS book,b.title,b.title_ro FROM books b JOIN users u ON u.id=b.user_id WHERE ${member} AND b.kind='book' ORDER BY u.pen_name COLLATE NOCASE,b.created_at DESC`,
      );
      body =
        nav([
          ['/library?kind=book', L('Cărți', 'Books')],
          ['/books/new', L('Publică o carte', 'Publish a book')],
        ]) +
        (!rows.length
          ? panel(
              L('Primul volum', 'First volume'),
              paragraph(
                L(
                  'Niciun membru cu profil public nu are încă o carte în acest catalog. Alege și ordonează propriile poezii, apoi creează o copertă pentru tipar.',
                  'No books from public member profiles yet. Choose and order your poems, then design a print cover.',
                ),
              ) + anchor('/library?kind=anthology', L('Răsfoiește antologiile', 'Read anthologies')),
            )
          : '') +
        (rows.length
          ? filter(
              Object.values(Object.groupBy(rows, (b) => b.slug)).map((group) =>
                target(
                  '<h2>' +
                    author(group[0]) +
                    '</h2>' +
                    list(group, (b) => anchor('/book/' + enc(b.book), local(b))),
                ),
              ),
            )
          : '');
    }
    if (Object.hasOwn(data.genres, k)) {
      desc = L(
        'Filtrează după autor, cuvinte și categorie. Pentru a publica, deschide un subiect nou în secțiunea de forum corespunzătoare.',
        'Filter by author, keywords and category. Start a new forum topic to publish here.',
      );
      const rows = qa(
        `SELECT t.id,t.title,t.title_ro,t.genre,t.expires,t.body,t.body_ro,t.created_at,u.slug,u.pen_name FROM threads t
        JOIN users u ON t.user_id=u.id WHERE t.category=? AND u.banned=0 AND u.hide_dir=0 AND (u.username IS NOT NULL OR u.role IN ('editor','admin'))
        AND (t.expires IS NULL OR t.expires>=site_today()) ORDER BY t.created_at DESC,t.id DESC`,
        k,
      );
      const opts = data.genres[k].map((g) => [g, names[g][idx]]);
      if (k === 'articles') {
        const posts =
          qa(`SELECT p.slug AS post,p.title,p.title_ro,p.body,p.body_ro,p.created_at,u.slug,u.pen_name,'blog' AS genre
        FROM posts p JOIN users u ON u.id=p.user_id WHERE u.banned=0 AND u.hide_dir=0 AND u.role IN ('admin','editor')`);
        rows.push(...posts);
        rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
        opts.push(['blog', L('Blogul redacției', 'Editorial blog')]);
      }
      const authors = [...new Map(rows.map((x) => [x.slug, x.pen_name])).entries()];
      body =
        nav([
          ['/forum/' + k + '/new', L('Publică', 'Publish')],
          ['/forum/' + k, L('Discuții', 'Discussion')],
        ]) +
        filter(
          rows.map((t) => {
            const genre = t.genre || 'other',
              text = local(t, 'body'),
              words = (text.match(/[\p{L}\p{N}]+/gu) || []).length;
            return target(
              `<small>${genre === 'blog' ? L('Blogul redacției', 'Editorial blog') : names[genre][idx]} · ${t.created_at.slice(0, 10)}${t.expires ? ' · ' + L('Expiră la ', 'Expires ') + h(t.expires) : ''}</small><h2>${anchor(t.post ? '/post/' + enc(t.post) : '/thread/' + t.id, local(t))}</h2>${author(t)} · ${words} ${L('cuvinte', 'words')}` +
                paragraph(h(text.slice(0, 300)) + (text.length > 300 ? '…' : '')),
              { genre, author: t.slug, size: words < 500 ? 's' : words < 1500 ? 'm' : 'l' },
            );
          }),
          option('genre', L('Categorie', 'Category'), opts) +
            option('author', L('Autor', 'Author'), authors) +
            (k === 'stories'
              ? option('size', L('Cuvinte', 'Words'), [
                  ['s', '< 500'],
                  ['m', '500–1499'],
                  ['l', '1500+'],
                ])
              : ''),
        );
    }
    if (k === 'quotes') {
      desc = L(
        'Index comun al autorilor. Alege o colecție pentru clasamentul citatelor după voturile membrilor.',
        'Browse authors together or select a collection to rank quotes by member votes.',
      );
      const votes = new Map(
        qa(
          `SELECT quote,count(*) AS n,max(user_id=?) AS mine FROM portal_quote_likes v JOIN users u ON u.id=v.user_id WHERE u.banned=0 GROUP BY quote`,
          uid,
        ).map((x) => [x.quote, x]),
      );
      const all = PN.quotes
        .map((x, i) => ({ key: 'c' + i, by: x.by, text: local(x, 'text'), type: 'classic' }))
        .concat(
          qa(
            `SELECT t.id,t.body AS text,t.user_id,u.slug AS writer,u.pen_name AS byline FROM threads t JOIN users u ON u.id=t.user_id WHERE t.category='quotes' AND ${member}`,
          ).map((x) => ({ ...x, key: 'm' + x.id, by: x.byline, type: 'member' })),
        );
      const opts = [...new Set(all.map((x) => x.by))]
        .sort((a, b) => a.localeCompare(b, lang))
        .map((a) => [a, a]);
      const types = [
        ['classic', L('Top 50 clasic', 'Top 50 classics')],
        ['member', L('Top 50 membri', 'Top 50 members')],
      ];
      body =
        nav([
          [path('quotes') + '?type=classic', L('Top clasic', 'Classic chart')],
          [path('quotes') + '?type=member', L('Top membri', 'Member chart')],
          'people',
          ['/quotes', L('Teme', 'Topics')],
          ['/forum/quotes/new', L('Adaugă un citat', 'Submit a quote')],
        ]) +
        (!user ? login : '') +
        filter(
          all
            .sort(
              (a, b) =>
                (votes.get(b.key)?.n || 0) - (votes.get(a.key)?.n || 0) || a.by.localeCompare(b.by, lang),
            )
            .map((x) => {
              const v = votes.get(x.key);
              return target(
                verse(x.text) +
                  (!x.id
                    ? anchor('/quote/' + (Number(x.key.slice(1)) + 1), L('Deschide citatul', 'Open quote'))
                    : '') +
                  paragraph(
                    (x.id
                      ? anchor('/thread/' + x.id, x.by)
                      : anchor('/poetry/quotes?type=classic&author=' + enc(x.by), x.by)) +
                      ' · ♥ ' +
                      (v?.n || 0),
                  ) +
                  (user && uid !== x.user_id
                    ? form('quote', v?.mine ? L('Retrage votul', 'Remove vote') : L('Votează', 'Vote'), '', {
                        key: x.key,
                      })
                    : ''),
                { author: x.by, type: x.type, writer: x.writer || '' },
              );
            }),
          option('type', L('Clasament', 'Chart'), types) +
            option('author', L('Autor', 'Author'), opts) +
            (q.has('writer')
              ? option('writer', L('Profil', 'Profile'), [
                  ...new Map(all.filter((x) => x.writer).map((x) => [x.writer, x.by])),
                ])
              : ''),
        );
    }
    if (k === 'contests') {
      desc = L(
        'Membrii Premium și redacția pot organiza concursuri. Organizatorul jurizează după închidere și nu poate concura la propria ediție.',
        'Premium members and editors can host contests. Hosts judge after the deadline and cannot enter their own contests.',
      );
      body = nav([['/contests', L('Toate concursurile', 'All contests')], 'results']);
      if (!user) body += login;
      else if (!user.premium && !staff) body += nav([['/premium', L('Solicită Premium', 'Request Premium')]]);
      else
        body += panel(
          L('Concurs nou', 'New contest'),
          form(
            'contest',
            L('Publică concursul', 'Publish contest'),
            input('title', L('Titlu', 'Title')) +
              area('description', L('Temă și regulament', 'Topic and rules')) +
              dateField('opens', L('Început', 'Opens')) +
              dateField('deadline', L('Ultima zi', 'Deadline')) +
              input(
                'maxLines',
                L('Număr maxim de versuri', 'Line limit'),
                3,
                40,
                'type="number" min="1" max="400" required',
              ) +
              select(
                'forms',
                L('Formă', 'Form'),
                [
                  ['Any form', L('Orice formă', 'Any form')],
                  ...PN.forms.map((f) => [f.name, local(f, 'name')]),
                ],
                true,
              ) +
              input(
                'maxEntries',
                L('Limită de înscrieri (opțional)', 'Entry limit (optional)'),
                5,
                '',
                'type="number" min="1" max="10000"',
              ) +
              input('prize', L('Premiu', 'Prize')),
          ),
        );
    }
    if (k === 'results') {
      desc = L(
        'Urmărește înscrierile, jurizarea și premiile. Dacă organizezi un concurs, aici alegi câștigătorii după termenul limită.',
        'Track entries, judging and awards. Hosts can choose winners here after the deadline.',
      );
      const labels = {
        soon: L('În curând', 'Upcoming'),
        open: L('Înscrieri', 'Open'),
        judging: L('În jurizare', 'Judging'),
        closed: L('Fără înscrieri', 'No entries'),
        done: L('Rezultate', 'Results'),
      };
      const contests = qa(
        `SELECT c.*,h.host,(SELECT count(*) FROM entries e JOIN users u ON e.user_id=u.id WHERE e.contest_id=c.id AND u.banned=0) n
      FROM contests c LEFT JOIN portal_hosts h ON h.contest=c.id ORDER BY h.host=? DESC,c.deadline DESC`,
        uid,
      );
      body =
        nav([['/contests', L('Participă', 'Participate')], 'contests']) +
        filter(
          contests.map((c) => {
            const stage =
              c.opens > today()
                ? 'soon'
                : c.deadline >= today()
                  ? 'open'
                  : c.winners
                    ? 'done'
                    : c.n + c.base_entries
                      ? 'judging'
                      : 'closed';
            let extra = '';
            if (stage === 'done')
              extra = list(
                qa(
                  `SELECT p.slug AS poem,p.title,p.lang,u.pen_name,u.slug FROM json_each(?) w JOIN ${allPoems} p ON p.slug=w.value
        JOIN users u ON p.user_id=u.id WHERE u.banned=0 ORDER BY w.key`,
                  c.winners,
                ),
                info,
              );
            if (stage === 'judging' && uid === c.host && c.n) {
              const entries = qa(
                `SELECT p.slug AS poem,p.title,u.slug,u.pen_name FROM entries e JOIN poems p ON p.id=e.poem_id JOIN users u ON p.user_id=u.id WHERE e.contest_id=? AND u.banned=0`,
                c.id,
              );
              const opts = [['', '—'], ...entries.map((x) => [x.poem, x.title + ' · ' + x.pen_name])];
              extra =
                list(entries, info) +
                form(
                  'awards',
                  L('Publică rezultatele', 'Publish results'),
                  ['first', 'second', 'third']
                    .slice(0, entries.length)
                    .map((field, i) => select(field, L('Locul ', 'Place ') + (i + 1), opts, !i))
                    .join(''),
                  { id: c.id },
                );
            }
            return target(
              `<small>${labels[stage]} · ${c.opens} – ${c.deadline}</small><h2>${anchor('/contest/' + enc(c.slug), local(c))}</h2>${h(c.judge)} · ${L('Înscrieri', 'Entries')} (${c.n + c.base_entries})` +
                extra,
              { stage },
            );
          }),
          option('stage', L('Stadiu', 'Stage'), Object.entries(labels)),
        );
    }
    if (k === 'anthology') {
      desc = L(
        'Propune o poezie proprie publicată pe POETIO pentru fiecare apel. O poți retrage înainte de decizie. Textele acceptate intră în volumul indicat, dacă există.',
        'Offer one of your published poems per call. Withdraw before review. Accepted poems are added to the linked anthology, if any.',
      );
      body =
        nav([
          ['/library?kind=anthology', L('Citește antologiile', 'Read anthologies')],
          ['/poet/me', L('Poeziile mele', 'My poems')],
        ]) + (!user ? login : '');
      if (staff) {
        const books = qa("SELECT id,title,title_ro FROM books WHERE kind='anthology'");
        body += panel(
          L('Apel nou', 'New call'),
          form(
            'call',
            L('Publică apelul', 'Publish call'),
            input('title', L('Titlu', 'Title')) +
              area('rules', L('Condiții', 'Rules')) +
              dateField('deadline', L('Termen', 'Deadline')) +
              select('book', L('Volum', 'Volume'), [
                ['', L('Doar selecție', 'Selection only')],
                ...books.map((b) => [b.id, local(b)]),
              ]),
          ),
        );
      }
      const calls = qa(
        'SELECT c.*,b.slug FROM portal_calls c LEFT JOIN books b ON b.id=c.book ORDER BY c.id DESC',
      );
      const status = {
        accepted: L('Acceptată', 'Accepted'),
        declined: L('Respinsă', 'Declined'),
        pending: L('În evaluare', 'Under review'),
      };
      if (user)
        body +=
          '<datalist id="pt-poems">' +
          qa('SELECT slug,title FROM poems WHERE user_id=? ORDER BY created_at DESC LIMIT 100', uid)
            .map((p) => `<option value="${h(p.slug)}">${h(p.title)}</option>`)
            .join('') +
          '</datalist>';
      body +=
        calls
          .map((c) => {
            const active = !c.closed && c.deadline >= today();
            const offered = qa(
              `SELECT s.*,p.title,p.slug AS poem,u.slug,u.pen_name FROM portal_submissions s JOIN poems p ON p.id=s.poem JOIN users u ON u.id=s.creator
        WHERE s.call_id=? AND (s.creator=? OR ?=1) AND u.banned=0`,
              c.id,
              uid,
              Number(staff),
            );
            let html =
              paragraph(
                (active ? L('Deschis până la ', 'Open through ') : L('Închis · ', 'Closed · ')) + c.deadline,
              ) + verse(c.rules);
            if (c.slug)
              html += paragraph(anchor('/book/' + enc(c.slug), L('Vezi volumul', 'View anthology')));
            for (const row of offered) {
              html += paragraph(info(row) + ' · ' + status[row.status]);
              if (row.status !== 'pending') continue;
              if (row.creator === uid)
                html += form('review', L('Retrage', 'Withdraw'), '', { id: row.id, status: 'withdrawn' });
              if (staff)
                html +=
                  form('review', L('Acceptă', 'Accept'), '', { id: row.id, status: 'accepted' }) +
                  form('review', L('Respinge', 'Decline'), '', { id: row.id, status: 'declined' });
            }
            if (user && active && !offered.some((x) => x.creator === uid))
              html += form(
                'offer',
                L('Trimite spre selecție', 'Submit for selection'),
                input(
                  'poem',
                  L('Titlu recent sau identificator din adresa poeziei', 'Recent title or ID from poem URL'),
                  250,
                  q.get('poem') || '',
                  'list="pt-poems" required',
                ),
                { id: c.id },
              );
            if (staff && active) html += form('close', L('Închide apelul', 'Close call'), '', { id: c.id });
            return panel(h(c.title), html);
          })
          .join('') || paragraph(L('Nu sunt apeluri publicate.', 'No published calls yet.'));
    }

    if (k === 'duels') {
      desc = L(
        'Invitația expiră în 48 de ore. După acceptare aveți o oră pentru câte un text original. Ambele texte devin publice pentru 24 de ore de vot anonim, câte un vot per cititor. Numele autorilor și textele rămân publice după vot.',
        'Invitations expire in 48 hours. After acceptance each poet has one hour to submit original work. Both texts go public for 24 hours of anonymous voting, one ballot per reader. Names and poems remain public afterwards.',
      );
      body =
        nav(['online', ['/my/duels', L('Istoric local', 'Local history')]]) +
        (user
          ? panel(
              L('Invită un poet', 'Invite a poet'),
              form('duel', L('Invită', 'Invite'), memberField() + input('topic', L('Temă', 'Topic'), 180), {
                action: 'invite',
              }),
            )
          : login);
      const rows = qa(
        `SELECT d.*,a.pen_name AS first,b.pen_name AS second ${actions.duelBase}
      AND (d.host=? OR d.guest=? OR d.state='voting') ORDER BY (d.host=? OR d.guest=?) DESC,d.id DESC`,
        uid,
        uid,
        uid,
        uid,
      );
      const labels = {
        invited: L('Invitație', 'Invitation'),
        writing: L('Scriere', 'Writing'),
        voting: L('Vot', 'Voting'),
        cancelled: L('Anulat', 'Cancelled'),
        expired: L('Expirat', 'Expired'),
        finished: L('Rezultat', 'Result'),
      };
      body += filter(
        rows.map((r) => {
          const state = actions.state(r),
            mine = r.host === uid || r.guest === uid,
            done = state === 'finished';
          const action = (act, label, content = '', values = {}) =>
            form('duel', label, content, { action: act, id: r.id, ...values });
          const deadline = new Date(r.until).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
          let extra = `<small>#${r.id} · ${labels[state]}${['invited', 'writing', 'voting'].includes(state) ? ' · ' + deadline : ''}</small><h2>${h(r.topic)}</h2>`;
          if (mine) extra += paragraph(h(r.first) + ' · ' + h(r.second));
          if (state === 'invited' && r.guest === uid) extra += action('accept', L('Acceptă', 'Accept'));
          if (state === 'writing')
            extra += (r.host === uid ? r.first_text : r.second_text)
              ? paragraph(
                  L('Text trimis. Așteaptă al doilea text.', 'Submitted. Waiting for the other poet.'),
                )
              : action(
                  'submit',
                  L('Trimite textul final', 'Submit final text'),
                  area('verse', L('Poezie fără semnătură', 'Unsigned poem'), 3500, '', 5),
                );
          if (['invited', 'writing'].includes(state)) extra += action('cancel', L('Anulează', 'Cancel'));
          if (state === 'voting' || done) {
            const sides = [
              [r.first, r.first_text],
              [r.second, r.second_text],
            ];
            if (r.flip) sides.reverse();
            const votes = done
              ? [0, 1].map(
                  (i) => q1('SELECT count(*) n FROM portal_ballots WHERE duel=? AND pick=?', r.id, i).n,
                )
              : null;
            const voted = user && q1('SELECT 1 FROM portal_ballots WHERE duel=? AND voter=?', r.id, uid);
            if (done)
              extra += paragraph(
                votes[0] === votes[1]
                  ? L('Egalitate', 'Tie')
                  : L('A câștigat ', 'Winner · ') + h(sides[Number(votes[1] > votes[0])][0]),
              );
            if (staff)
              extra += form(
                'duel',
                L('Retrage duelul', 'Remove duel'),
                '<label><input type="checkbox" required> ' +
                  L('Confirm eliminarea', 'Confirm removal') +
                  '</label>',
                { id: r.id, action: 'remove' },
              );
            if (!done && voted) extra += paragraph(L('Vot înregistrat', 'Vote recorded'));
            extra +=
              '<div class="res-two">' +
              sides
                .map(([a, text], i) =>
                  panel(
                    done ? h(a) + ' · ' + votes[i] + ' ♥' : i ? 'B' : 'A',
                    verse(text) +
                      (user && !mine && !done && !voted
                        ? action('vote', L('Votează ', 'Vote ') + (i ? 'B' : 'A'), '', { pick: i })
                        : ''),
                  ),
                )
                .join('') +
              '</div>';
          }
          return target(extra, { state });
        }),
        option('state', L('Etapă', 'Stage'), Object.entries(labels)),
      );
    }
    if (k === 'online') {
      desc = L(
        'Apar doar membrii activi care au acceptat separat afișarea publică. Lista se actualizează automat.',
        'Only active members who separately opted into public listing appear. The list refreshes automatically.',
      );
      const people = members.publicOnline();
      body =
        `<div id="pt-online">${list(people, (p) => anchor('/poet/' + enc(p.id), p.name) + (user && user.slug !== p.id ? ' · ' + anchor('/poetry/duels?poet=' + enc(p.id), L('Invită la duel', 'Invite to a duel')) : ''))}</div>` +
        (user
          ? nav([['/my/online', L('Vizibilitate între membri', 'Member visibility')]]) +
            form(
              'presence',
              user.public_online
                ? L('Ascunde prezența publică', 'Hide public presence')
                : L('Accept afișarea publică a prezenței', 'Show my presence publicly'),
              '',
              { visible: user.public_online ? 0 : 1 },
            )
          : login);
    }
    if (k === 'memorial') {
      desc = L(
        'Omagii dedicate membrilor comunității. O propunere devine publică doar după verificarea sursei de către un alt membru al redacției.',
        'Tributes to members of the community. An editor other than the proposer must verify the source before publication.',
      );
      body =
        nav([['/explore/memorial', L('Poeți clasici', 'Classic poets')]]) +
        (user
          ? `<details><summary>${L('Propune un omagiu', 'Propose a tribute')}</summary>${form('tribute', L('Trimite redacției', 'Send to editors'), memberField() + area('details', L('Sursa confirmării, vizibilă doar redacției. Evită datele sensibile.', 'Source for editors only. Omit sensitive information.'), 1200, '', 12) + area('tribute', L('Omagiu public', 'Public tribute'), 2000, '', 12))}</details>`
          : login);
      const rows = qa(
        `SELECT t.id,t.tribute,t.status,u.slug,u.pen_name FROM portal_tributes t JOIN users u ON u.id=t.subject
      WHERE ${member} AND (t.status='published' OR (?=1 AND t.status='pending')) ORDER BY t.id DESC`,
        Number(staff),
      );
      body +=
        rows
          .map((x) => {
            let extra = verse(x.tribute);
            if (staff) {
              if (x.status === 'pending') {
                const row = q1('SELECT details,proposer FROM portal_tributes WHERE id=?', x.id);
                extra += panel(L('Sursă privată', 'Private source'), verse(row.details));
                if (row.proposer !== uid)
                  extra += form(
                    'moderate',
                    L('Publică', 'Publish'),
                    area('tribute', L('Omagiu', 'Tribute'), 2000, x.tribute, 12) +
                      `<label><input type="checkbox" required name="confirm" value="yes"> ${L('Am verificat sursa', 'I verified the source')}</label>`,
                    { status: 'published', id: x.id },
                  );
              }
              extra += form('moderate', L('Retrage', 'Remove'), '', { status: 'removed', id: x.id });
            }
            return panel(author(x), extra);
          })
          .join('') || empty;
    }
    if (k === 'gifts') {
      desc = L(
        'Poți propune gratuit acces Premium pentru un membru. După acceptare, cererea merge la administrator pentru aprobare. Nu se percep taxe și nu se activează plăți recurente.',
        'Nominate a member for free Premium access. Once accepted the request goes to an administrator for approval. There is no charge or renewal fee.',
      );
      body =
        nav([['/premium', L('Acces Premium', 'Premium access')]]) +
        (user ? form('gift', L('Propune un cadou', 'Offer a gift'), memberField()) : login);
      if (user) {
        const statuses = {
          invited: L('În așteptare', 'Awaiting response'),
          requested: L('Cerere trimisă', 'Request sent'),
          declined: L('Refuzat', 'Declined'),
        };
        body += qa(
          `SELECT g.*,a.pen_name sender_name,b.pen_name recipient_name FROM portal_gifts g JOIN users a ON a.id=g.sender JOIN users b ON b.id=g.recipient
        WHERE (g.sender=? OR g.recipient=?) AND a.banned=0 AND b.banned=0 ORDER BY g.id DESC`,
          uid,
          uid,
        )
          .map((g) => {
            const mine = g.recipient === uid;
            return panel(
              (mine ? L('De la ', 'From ') : L('Pentru ', 'For ')) +
                h(mine ? g.sender_name : g.recipient_name),
              paragraph(statuses[g.status]) +
                (mine && g.status === 'invited'
                  ? form('gift-answer', L('Acceptă', 'Accept'), '', { id: g.id, answer: 'yes' }) +
                    form('gift-answer', L('Refuză', 'Decline'), '', { id: g.id, answer: 'no' })
                  : ''),
            );
          })
          .join('');
      }
    }
    if (k === 'promote') {
      desc = L(
        'Alege un link sau un banner și copiază codul HTML pe site-ul tău.',
        'Choose a text link or a banner and copy its HTML to your site.',
      );
      body = [
        anchor(SITE_URL + '/', L('POETIO · Citește și publică poezie', 'POETIO · Read and publish poetry')),
        `<a href="${h(SITE_URL)}/"><img src="${h(SITE_URL)}/images/poetio-share.jpg" alt="POETIO" width="320"></a>`,
      ]
        .map(
          (code) =>
            `<section class="res-panel">${code}${line('HTML', `<textarea readonly>${h(code)}</textarea>`)}<button class="btn" data-copy>${L('Copiază', 'Copy')}</button></section>`,
        )
        .join('');
    }
    if (
      ['counter', 'words', 'studio', 'search', 'hangman', 'writing', 'copyright', 'moderation'].includes(k)
    ) {
      ({ body, desc } = require('./guides')({
        k,
        L,
        panel,
        paragraph,
        line,
        nav,
        area,
        input,
        select,
        anchor,
      }));
    }
    const heading = `<header class="res-top">${k ? link('') + ' / ' + h(group[idx]) : ''}<h1>${h(title)}</h1><p>${h(desc)}</p></header>`;
    const more = group ? nav(group[2].split(' ').filter((x) => x !== k)) : '';
    return {
      title,
      desc,
      path: path(k),
      noindex:
        dynamic.has(k) ||
        ['query', 'author', 'writer', 'type', 'genre', 'size', 'country', 'subject', 'level', 'form', 'maxl'].some(
          (f) => q.has(f),
        ),
      html: `<div class="res-page pt-page" data-section="${k}">${heading}${body}${more}</div>`,
    };
  }
  return { links, render };
};
