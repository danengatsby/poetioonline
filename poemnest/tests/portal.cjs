// Node 22 + Playwright. Isolated fixture, no real users or messages.
'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const { spawn } = require('node:child_process'),
  { once } = require('node:events');
const { DatabaseSync } = require('node:sqlite');
const { randomBytes, createHash } = require('node:crypto');
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'),
  web = path.resolve(process.env.WEB_ROOT || root + '/../html');
const storage = fs.mkdtempSync(path.join(os.tmpdir(), 'poetio-members-test-'));
const port = String(51000 + Math.floor(Math.random() * 5000)),
  origin = 'http://127.0.0.1:' + port;
const service = spawn(process.execPath, ['--no-warnings', root + '/server.js'], {
  cwd: root,
  env: {
    ...process.env,
    PORT: port,
    DATA_DIR: storage,
    WEB_ROOT: web,
    SITE_URL: origin,
  },
  stdio: ['ignore', 'pipe', 'inherit'],
});
const errors = [];
const tokens = {};
let db, browser;
async function api(user, method, url, body, status = 200) {
  const headers = { 'X-PN': '1', 'Content-Type': 'application/json' };
  if (user) headers.Cookie = 'pn_sid=' + tokens[user];
  const response = await fetch(origin + '/api/' + url, { method, headers, body: JSON.stringify(body) });
  const data = await response.json();
  assert.equal(response.status, status, method + ' ' + url + ' ' + String(data.error || response.status));
  return data;
}
const get = (user, url, status) => api(user, 'GET', url, undefined, status);
const post = (user, url, data = {}, status) => api(user, 'POST', url, data, status);
async function run() {
  await Promise.race([
    once(service.stdout, 'data'),
    once(service, 'exit').then(() => {
      throw Error('startup failed');
    }),
  ]);
  db = new DatabaseSync(path.join(storage, 'poemnest.db'));
  const ids = {};
  for (const name of ['alice', 'bob', 'chris', 'editor']) {
    ids[name] = db
      .prepare('INSERT INTO users(slug,username,pen_name,country,role) VALUES(?,?,?,?,?)')
      .run(
        name,
        name,
        name.toUpperCase(),
        'Romania',
        name === 'editor' ? 'editor' : 'member',
      ).lastInsertRowid;
    const token = (tokens[name] = randomBytes(32).toString('hex'));
    db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(
      createHash('sha256').update(token).digest('hex'),
      ids[name],
      Date.now() + 3600e3,
    );
  }
  for (const [name, form] of [
    ['bob', 'Sonnet'],
    ['alice', 'Haiku'],
    ['chris', 'Ode'],
  ]) {
    const id = db
      .prepare(
        `INSERT INTO poems(slug,user_id,title,body,category,form,lang,lines) VALUES(?,?,?,'Visible text','Love',?,'en',1)`,
      )
      .run('work-' + name, ids[name], 'Title ' + name, form).lastInsertRowid;
    db.prepare(
      `INSERT INTO poem_translations(poem_id,lang,title,body,lines) VALUES(?,'ro',?,'Text vizibil',1)`,
    ).run(id, 'Titlu ' + name);
  }
  const change = (name, type, data, status) => post(name, 'me/portal/' + type + '?ui=ro', data, status);
  const page = async (section, name) => (await get(name, 'portal/' + section + '?ui=ro')).html;
  const iso = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Bucharest' });
  const data = require(web + '/js/portal-data.js');
  const pages = Object.keys(data.titles);
  const sitemap = await (await fetch(origin + '/sitemap.xml')).text();
  for (const key of pages) {
    for (const lang of ['ro', 'en']) {
      const path = '/poetry' + (key ? '/' + key : ''),
        title = data.titles[key][lang === 'ro' ? 0 : 1];
      const response = await fetch(origin + path + '?ui=' + lang);
      assert(response.ok, path);
      assert((await response.text()).includes('<h1>' + title + '</h1>'), title);
      const html = await get('editor', 'portal/' + (key || 'index') + '?ui=' + lang);
      assert(html.html.includes(title));
      assert.equal(sitemap.includes(origin + path + '?ui=ro<'), !html.noindex, path);
    }
  }
  assert.equal((await fetch(origin + '/poetry/nonexistent')).status, 404);
  assert.match(await page('haiku'), /Bashō/);
  assert.match((await get(null, 'explore/cinquain')).html, /Adelaide Crapsey/);
  assert.match(await page('classic'), /href="\/poem/);
  assert.match(await page('english'), /href="\/poem/);
  console.log('PASS portal metadata and SSR', pages.length, 'pages in two languages');
  await change(null, 'duel', {}, 401);
  const duel = (name, action, fields = {}, status) =>
    change(name, 'duel', { id: 1, action, ...fields }, status);
  await duel('alice', 'invite', { poet: 'bob', topic: 'Invitation123' });
  assert(!(await page('duels')).includes('Invitation123'));
  await duel('chris', 'accept', {}, 403);
  assert((await get('bob', 'notifications')).items.some((x) => x.kind === 'duel_invite'));
  await duel('bob', 'accept');
  assert((await get('alice', 'notifications')).items.some((x) => x.kind === 'duel_start'));
  await duel('alice', 'submit', { verse: 'SecretLines <x>' });
  assert(!(await page('duels', 'bob')).includes('SecretLines'));
  await duel('alice', 'submit', { verse: 'Again' }, 403);
  await duel('bob', 'submit', { verse: 'Second set of lines' });
  const publicRound = await page('duels');
  assert(
    publicRound.includes('SecretLines &lt;x&gt;') &&
      !publicRound.includes('ALICE') &&
      !publicRound.includes('BOB'),
  );
  await duel('alice', 'vote', { pick: 1 }, 403);
  await duel('chris', 'vote', { pick: 0 });
  await duel('chris', 'vote', { pick: 1 }, 409);
  db.exec('UPDATE portal_duels SET until=0');
  await duel('editor', 'vote', { pick: 1 }, 403);
  assert((await page('duels')).includes('A câștigat'));
  assert((await page('points')).includes('CHRIS'));
  console.log('PASS anonymous duel, single ballot, deadline, points');
  const contest = {
    title: 'New contest',
    description: 'Original text',
    opens: iso,
    deadline: iso,
    forms: 'Any form',
    prize: 'Medal',
    maxLines: 12,
    maxEntries: 1,
  };
  await change('alice', 'contest', contest, 403);
  db.prepare('UPDATE users SET premium=1 WHERE id=?').run(ids.alice);
  const slug = (await change('alice', 'contest', contest)).to.split('/').pop();
  const id = db.prepare('SELECT id FROM contests WHERE slug=?').get(slug).id;
  await post('alice', 'contests/' + slug + '/enter', { poem: 'work-alice' }, 403);
  await post('bob', 'contests/' + slug + '/enter', { poem: 'work-bob' });
  await post('chris', 'contests/' + slug + '/enter', { poem: 'work-chris' }, 409);
  assert.equal((await get(null, 'contests/' + slug)).maxEntries, 1);
  const awards = { id, first: 'work-bob' };
  await change('alice', 'awards', awards, 403);
  db.prepare("UPDATE contests SET opens=date(?,'-2 days'),deadline=date(?,'-1 day') WHERE id=?").run(
    iso,
    iso,
    id,
  );
  await change('bob', 'awards', awards, 403);
  await change('alice', 'awards', { id, first: 'work-chris' }, 400);
  assert.match(await page('results', 'alice'), /data-action="awards"/);
  await change('alice', 'awards', awards);
  assert.match(await page('winners'), /BOB/);
  const book = {
    title: 'Test book',
    description: 'Read this book',
    poems: ['work-bob'],
    buyUrl: 'javascript:void(0)',
  };
  await post('bob', 'books', book, 400);
  book.buyUrl = 'https://example.org/book';
  const volume = await post('bob', 'books', book);
  assert.equal((await get(null, 'books/' + volume.id)).book.buyUrl, book.buyUrl);
  assert.match(await page('books'), /Test book/);
  const collection = db.prepare("SELECT id FROM books WHERE kind='anthology' LIMIT 1").get().id;
  const call = { title: 'My anthology', rules: 'Original poems', deadline: iso, book: collection };
  await change('alice', 'call', call, 403);
  await change('editor', 'call', call);
  await change('bob', 'offer', { id: 1, poem: 'work-alice' }, 403);
  await change('bob', 'offer', { id: 1, poem: 'work-bob' });
  await change('bob', 'review', { id: 1, status: 'withdrawn' });
  await change('bob', 'offer', { id: 1, poem: 'work-bob' });
  await change('bob', 'review', { id: 2, status: 'accepted' }, 403);
  await change('editor', 'review', { id: 2, status: 'accepted' });
  assert(
    db
      .prepare(
        "SELECT 1 FROM book_poems bp JOIN poems p ON bp.poem_id=p.id WHERE bp.book_id=? AND p.slug='work-bob'",
      )
      .get(collection),
  );
  console.log('PASS host, entries, judging, books and anthology review');
  const blogData = { title: 'My blog', body: 'Published by me.' };
  const blog = await post('alice', 'blog', blogData);
  assert.equal((await get(null, 'blog?author=alice')).items.length, 1);
  await api('chris', 'PUT', 'blog/' + blog.id, blogData, 403);
  await api('alice', 'PUT', 'blog/' + blog.id, { ...blogData, title: 'My new blog' });
  await api('chris', 'DELETE', 'blog/' + blog.id, undefined, 403);
  assert((await get('alice', 'blog/' + blog.id)).post.canEdit);
  const write = (cat, fields) =>
    post('alice', 'forum/' + cat + '/threads', {
      title: 'Original ' + cat,
      body: 'My original work',
      ...fields,
    });
  await write('stories', { genre: 'memoir' });
  const quote = await write('quotes', {});
  await change('alice', 'quote', { key: 'm' + quote.id }, 403);
  await change('bob', 'quote', { key: 'm' + quote.id });
  await change('bob', 'quote', { key: 'c1' });
  assert((await page('quotes', 'bob')).includes('Retrage votul'));
  for (const category of ['collaboration', 'ai-ethics']) {
    await write(category, {});
    assert.match((await get(null, 'forum/' + category)).items[0].title, new RegExp(category));
  }
  const ideas = Object.keys(data.ideas);
  for (const idea of ideas.slice(0, 5)) await change('alice', 'idea', { idea });
  await change('alice', 'idea', { idea: ideas[5] }, 409);
  await change('alice', 'idea', { idea: ideas[0] });
  await change('alice', 'idea', { idea: ideas[5] });
  assert.equal(db.prepare('SELECT count(*) n FROM portal_ideas').get().n, 5);
  await post('bob', 'me/recordings/work-alice', { mp3: 'invalid' }, 403);
  await post('alice', 'me/recordings/work-alice', { mp3: 'invalid' }, 400);
  const mp3 = require('node:child_process')
    .execFileSync('/usr/bin/ffmpeg', [
      '-v',
      'error',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=600:duration=1',
      '-f',
      'mp3',
      'pipe:1',
    ])
    .toString('base64');
  await post('alice', 'me/recordings/work-alice', { mp3 });
  const audio = await fetch(origin + '/api/recordings/work-alice', { headers: { Range: 'bytes=0-63' } });
  assert.equal(audio.status, 206);
  assert.equal((await audio.arrayBuffer()).byteLength, 64);
  assert.equal((await get(null, 'poems/work-alice')).poem.audio, true);
  await api('bob', 'DELETE', 'me/recordings/work-alice', undefined, 403);
  await api('alice', 'DELETE', 'me/recordings/work-alice');
  await get(null, 'recordings/work-alice', 404);
  console.log('PASS new forum threads, five-vote cap, contest capacity, MP3 upload, playback and ownership');
  const entry = await write('classifieds', { genre: 'event', expires: iso });
  assert.match(await page('classifieds'), /Original classifieds/);
  db.prepare("UPDATE threads SET expires='2020-01-01' WHERE id=?").run(entry.id);
  assert(!(await page('classifieds')).includes('Original classifieds'));
  assert(!(await get(null, 'forum/classifieds')).items.some((t) => t.id === entry.id));
  await get(null, 'threads/' + entry.id, 404);
  console.log('PASS personal blog ownership, stories, votes and expiry');
  await change('alice', 'gift', { poet: 'bob' });
  assert((await get('bob', 'notifications')).items.some((x) => x.kind === 'premium_gift'));
  await change('chris', 'gift-answer', { id: 1, answer: 'yes' }, 404);
  await change('bob', 'gift-answer', { id: 1, answer: 'yes' });
  assert(db.prepare("SELECT 1 FROM premium_requests WHERE user_id=? AND status='pending'").get(ids.bob));
  const tribute = { poet: 'chris', details: 'PrivateProofForEditors', tribute: 'PublicTributeForReaders' };
  await change('bob', 'tribute', tribute);
  assert(!(await page('memorial')).includes(tribute.tribute));
  assert((await page('memorial', 'editor')).includes(tribute.details));
  await change('editor', 'moderate', {
    id: 1,
    tribute: tribute.tribute,
    status: 'published',
    confirm: 'yes',
  });
  const published = await page('memorial');
  assert(published.includes(tribute.tribute) && !published.includes(tribute.details));
  await api('alice', 'PUT', 'me/presence', { visible: true });
  assert(!(await page('online')).includes('ALICE'));
  await change('alice', 'presence', { visible: '1' });
  assert.match(await page('online'), /ALICE/);
  await api('alice', 'PUT', 'me/presence', { visible: false });
  assert(!(await page('online')).includes('ALICE'));
  await post('bob', 'poems/work-alice/like');
  db.prepare("UPDATE portal_daily_votes SET day=date(?,'-1 day')").run(iso);
  const daily = await get(null, 'potd?ui=ro');
  assert(daily.byVotes && daily.poem.id === 'work-alice');
  await post('bob', 'poems/work-alice/like');
  assert.equal(db.prepare('SELECT count(*) n FROM portal_daily_votes').get().n, 0);
  assert.equal((await get(null, 'potd?ui=ro')).poem.id, 'work-alice');
  console.log('PASS gift consent, private evidence, opt-in and daily voting');

  browser = await chromium.launch();
  const ctx = await browser.newContext({ locale: 'ro-RO', viewport: { width: 375, height: 820 } });
  await ctx.route('**/*', (r) => {
    const url = new URL(r.request().url()),
      file = url.pathname;
    if (url.origin !== origin) return r.abort();
    if (/^\/(?:js|css|fonts|images)\/[a-zA-Z0-9._-]+$/.test(file) || /^\/favicon\./.test(file))
      return r.fulfill({ path: web + file });
    return r.continue();
  });
  const pg = await ctx.newPage();
  pg.setDefaultTimeout(7500);
  pg.on('pageerror', (e) => errors.push(e.message));
  pg.on('response', (r) => {
    if (r.status() >= 500) errors.push(r.url());
  });
  const go = async (path) => {
    await pg.evaluate((path) => P.go(path), path);
    assert.equal(await pg.locator('#reload-btn,#session-retry').count(), 0, path);
    assert.equal(await pg.locator('main h1').count(), 1, path);
    if (path.startsWith('/my/'))
      assert.equal(await pg.locator('meta[name=robots][content=noindex]').count(), 1, path);
    assert.equal(
      await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      0,
      'Page overflow ' + path,
    );
  };
  await ctx.addCookies([{ url: origin, name: 'pn_sid', value: tokens.alice }]);
  await pg.goto(origin + '/poetry?ui=ro');
  await pg.waitForSelector('#app .pt-page');
  for (const [width, lang] of [
    [375, 'ro'],
    [1350, 'en'],
  ]) {
    await pg.setViewportSize({ width, height: 820 });
    for (const key of pages) {
      await go('/poetry' + (key ? '/' + key : '') + '?ui=' + lang);
      assert.equal(await pg.innerText('main h1'), data.titles[key][lang === 'ro' ? 0 : 1]);
      if (process.env.PORTAL_SNAPS && ['', 'duels', 'search', 'biographies', 'results'].includes(key))
        await pg.screenshot({ path: 'test-' + width + '-' + (key || 'index') + '.png' });
    }
  }
  await go('/poetry/quotes?ui=ro');
  await pg.selectOption('main [name=author]', 'Emily Dickinson');
  assert.equal(new URL(pg.url()).searchParams.get('author'), 'Emily Dickinson');
  await pg.reload();
  await pg.waitForSelector('main .pt-filter');
  assert.equal(await pg.locator('main [data-item]:visible').count(), 2);
  await go('/poetry/quotes?type=member&writer=alice');
  assert.equal(await pg.locator('main [data-item]:visible').count(), 1);
  await go('/poetry/map');
  await pg.click('#atlas-zoom');
  assert.equal(await pg.getAttribute('#atlas-zoom','aria-pressed'),'true');
  await pg.click('#atlas-zoom');
  assert(await pg.locator('main svg a[href*="country=Romania"]').count());
  await go('/poems?country=England&type=famous');
  assert(await pg.locator('#poem-list a[href*="/poem/"]').count());
  assert((await get(null, 'poems?country=England&type=famous')).items.length);
  assert.notDeepEqual(
    (await get(null, 'poems?country=England&type=famous')).items.map((x) => x.id),
    (await get(null, 'poems?country=Spain&type=famous')).items.map((x) => x.id),
  );
  await go('/poet/emily-dickinson');
  await pg.click('main a[href*="/poems?poet=emily-dickinson"]');
  await pg.waitForSelector('#poem-list');
  assert.equal(await pg.inputValue('#f-poet'), 'emily-dickinson');
  assert.equal(await pg.inputValue('#f-maxl'), '14');
  assert.equal(await pg.locator('#poem-list a[href^="/poet/"]:not([href$="/emily-dickinson"])').count(), 0);
  await go('/poem/dickinson-im-nobody?ui=ro');
  assert.equal(await pg.locator('#analysis h3').count(), 5);
  await go('/poetry/analyses');
  assert((await pg.locator('main [data-item]').count()) >= 6);
  await go('/poetry/jewish');
  assert((await pg.locator('main a[href^="/poem/"]').count()) >= 2);
  await go('/explore/limerick');
  assert.match(await pg.innerText('main'), /Edward Lear/);
  await go('/explore/periods');
  assert.match(await pg.innerText('main'), /Catullus/);
  for (const level of ['1-4', '5-8', '9-12']) {
    await go('/poetry/tests?level=' + level);
    for (const row of await pg.locator('#assessment fieldset').all())
      await row
        .locator('input')
        .nth(Number(await row.getAttribute('data-answer')))
        .check();
    await pg.click('#assessment button:not([type=reset])');
    assert.match(await pg.innerText('#assessment output'), /5 \/ 5/);
    await pg.click('#assessment [type=reset]');
    assert.equal(await pg.innerText('#assessment output'), '');
  }
  console.log('PASS URL filters, map, profiles, readings, lessons and answer keys');
  await go('/poetry/counter?ui=ro');
  await pg.fill('.pt-page textarea', 'Știi, cer albastru!\n🍃');
  assert.match(await pg.innerText('#pt-count'), /3 cuvinte · 21 caractere/);
  await go('/poetry/stories?ui=ro');
  await pg.selectOption('.pt-filter [name=genre]', 'fable');
  assert.equal(await pg.locator('[data-item]:visible').count(), 0);
  await pg.selectOption('.pt-filter [name=genre]', 'memoir');
  assert.equal(await pg.locator('[data-item]:visible').count(), 1);
  await go('/poetry/words');
  assert.equal((await pg.innerText('#pt-words')).split(' · ').length, 6);
  await pg.selectOption('[name=part]', 'verb');
  await pg.fill('[name=letters]', '4');
  await pg.click('[data-tool=draw]');
  assert((await pg.innerText('#pt-words')).split(' · ').every((w) => w.length >= 4));
  const pendingWords = pg.waitForEvent('download');
  await pg.click('[data-tool=download]');
  assert.match((await pendingWords).suggestedFilename(), /\.txt$/);
  await go('/game/trivia?ui=ro');
  await pg.click('[data-level="0"]');
  await pg.locator('.choice').first().click();
  await go('/game/trivia?ui=ro');
  await pg.click('#trivia-resume');
  assert.match(await pg.innerText('.game-meta'), /2 \/ 5/);
  await go('/poetry/studio');
  await pg.selectOption('[name=shape]', 'free');
  await pg.click('[data-tool=mode]');
  const pixels = () => pg.locator('#pt-image').evaluate((el) => el.toDataURL());
  const before = await pixels();
  await pg.locator('#pt-image').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  const box = await pg.locator('#pt-image').boundingBox();
  await pg.mouse.move(box.x + 25, box.y + box.height * 0.55);
  await pg.mouse.down();
  await pg.mouse.move(box.x + 140, box.y + box.height * 0.65, { steps: 10 });
  await pg.mouse.up();
  assert.notEqual((await pixels()) === before, true);
  await pg.click('[data-tool=undo]');
  assert.equal((await pixels()) === before, true);
  const pending = pg.waitForEvent('download');
  await pg.click('[data-tool=save]');
  assert.equal((await pending).suggestedFilename(), 'poetio.png');
  await go('/poetry/hangman');
  await pg.locator('#pt-board button').first().click();
  assert.equal(await pg.locator('#pt-board button:disabled').count(), 1);
  await go('/poetry/search');
  assert.equal(await pg.locator('#pt-board button').count(), 100);
  await go('/poetry/read');
  const text = await pg.getAttribute('[data-read]', 'data-read');
  await pg.waitForFunction(() => !document.querySelector('[data-read]').disabled);
  await pg.click('.pt-page a[href^="/poetry/read?after"]');
  await pg.waitForFunction(
    (v) =>
      document.querySelector('[data-read]')?.dataset.read !== v && !!document.querySelector('[data-read]'),
    text,
  );
  await go('/my/duels');
  assert(await pg.locator('main a[href="/poetry/duels"]').count());
  await go('/my/online');
  assert(await pg.locator('main a[href="/poetry/online"]').count());
  await go('/tools');
  assert(await pg.locator('main a[href="/poetry/counter"]').count());
  await go('/links');
  assert(await pg.locator('main a[href="/poetry"]').count());
  await go('/library?kind=book');
  assert(await pg.locator('main a[href="/poetry/books"]').count());
  await go('/book/' + volume.id);
  assert.equal(await pg.locator('main a[rel*="ugc"]').getAttribute('href'), book.buyUrl);
  await ctx.addCookies([{ url: origin, name: 'pn_sid', value: tokens.bob }]);
  await pg.reload();
  await pg.waitForSelector('.pt-binding summary');
  await pg.click('.pt-binding summary');
  await pg.fill('#book-subtitle', 'Bilingual edition');
  await pg.evaluate(
    () =>
      (window.print = () => {
        window.printTest =
          document.body.classList.contains('pt-printing') &&
          document.querySelector('.pt-cover i').textContent === 'Bilingual edition';
      }),
  );

  await pg.click('#print-volume');
  assert(await pg.evaluate(() => window.printTest));
  if (process.env.PORTAL_SNAPS) {
    await pg.evaluate(() => document.body.classList.add('pt-printing'));
    await pg.pdf({
      path: 'volume.pdf',
      format: 'A4',
      margin: { top: '16mm', bottom: '16mm', left: '16mm', right: '16mm' },
    });
    await pg.evaluate(() => document.body.classList.remove('pt-printing'));
  }
  await ctx.addCookies([{ url: origin, name: 'pn_sid', value: tokens.alice }]);
  await pg.reload();
  await pg.waitForSelector('.reader');
  await go('/contests');
  assert(await pg.locator('main a[href="/poetry/contests"]').count());
  await go('/premium');
  assert(await pg.locator('main a[href="/poetry/gifts"]').count());
  await go('/blog/new');
  await pg.waitForSelector('#post-form');
  await go('/forum/stories/new');
  await pg.waitForSelector('#th-genre');
  await go('/poetry/duels');
  await pg.fill('.pt-page [name=poet]', 'chris');
  await pg.fill('.pt-page [name=topic]', 'Another invitation');
  await pg.click('[data-action=duel] button');
  await pg.waitForSelector('[data-item]:has-text("Another invitation")');
  assert.deepEqual(errors, []);
  console.log('PASS portal controls and mobile/desktop navigation');
  db.prepare('DELETE FROM users WHERE id=?').run(ids.alice);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  db.exec('BEGIN');
  const writer = db.prepare('INSERT INTO users(slug,username,pen_name) VALUES(?,?,?)');
  const work = db.prepare(
    "INSERT INTO poems(slug,user_id,title,body,category,form,lang,lines) VALUES(?,?,'New','Line','Love','Haiku',?,1)",
  );
  for (let i = 0; i < 205; i++) {
    const name = 'writer-' + i;
    const id = writer.run(name, name, name).lastInsertRowid;
    for (const lang of ['ro', 'en']) work.run(name + '-' + lang, id, lang);
  }
  db.exec('COMMIT');
  const index = await get(null, 'poems?sort=new&lang=ro&offset=180&limit=60');
  assert.equal(index.total, 200);
  assert.equal(index.items.length, 20);
  assert(index.items.every((x) => x.lang === 'ro' && x.id.endsWith('-ro')));
  console.log('PASS last publication per language, 200-poet cap');
  console.log('PASS ALL PORTAL CHECKS');
}

run()
  .catch((e) => {
    console.error(e, errors);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (browser) await browser.close();
    db?.close();
    if (service.exitCode === null && !service.signalCode) {
      const stop = once(service, 'exit');
      service.kill('SIGTERM');
      await stop;
    }
    fs.rmSync(storage, { recursive: true, force: true });
  });
