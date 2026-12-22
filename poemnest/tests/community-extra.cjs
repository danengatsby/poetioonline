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
  db.prepare('UPDATE users SET premium=1 WHERE id=?').run(ids.alice);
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
  const iso = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Bucharest' });

  const { id: book } = await post('alice', 'books', { title: 'Zăpadă & ploi', poems: ['work-alice'] });
  await go('/book/' + book);
  await pg.click('.pt-binding summary');
  await pg.fill('#book-subtitle', 'Două luni & o seară');
  await pg.click('#edition summary');
  await pg.fill('#edition [data-chapter]', 'Cântece & văi');
  assert.equal(await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  for (const name of ['epub', 'ebook', 'spread']) {
    const dl = pg.waitForEvent('download');
    await pg.click('[data-produce=' + name + ']');
    const res = await dl;
    if (process.env.PORTAL_SNAPS) await res.saveAs(name === 'epub' ? 'test.epub' : name + '.png');
  }
  console.log('PASS book downloads');
  await go('/poet/me');
  await pg.click('#profile-cover summary');
  const pic = { name: 'file.png', mimeType: 'image/png', buffer: await pg.screenshot() };
  await pg.setInputFiles('#profile-cover input[type=file]', pic);
  await pg.click('#profile-cover form button');
  await pg.waitForSelector('img.extra-cover');
  await pg.waitForFunction(() => document.querySelector('img.extra-cover').naturalWidth > 0);
  await post('bob', 'me/art/cover/alice', { action: 'remove' }, 403);
  await post('bob', 'me/art/cover/bob', { image: 'abc' }, 403);
  await post(
    'alice',
    'me/art/poem/work-alice',
    { video: 'https://youtube.com.example.org/watch?v=abcdefghijk' },
    400,
  );
  await post('alice', 'me/art/poem/work-alice', { image: 'garbage' }, 400);
  await go('/poem/work-alice');
  await pg.click('#poem-images summary');
  await pg.setInputFiles('#poem-images input[type=file]', pic);
  await pg.fill('[name=video]', 'https://youtu.be/Abc_123-ghi');
  await pg.click('#poem-images form button');
  await pg.waitForSelector('img.extra-poem');
  assert.equal(await pg.locator('iframe').count(), 0);
  await pg.click('[data-player]');
  assert.match(
    await pg.getAttribute('iframe', 'src'),
    /^https:\/\/www.youtube-nocookie.com\/embed\/Abc_123-ghi$/,
  );
  await pg.click('[data-selection]');
  await pg.waitForSelector('[data-selection="1"]');
  assert.equal((await get(null, 'home')).selection.slug, 'work-alice');
  await post('bob', 'me/spotlight/work-alice', {}, 403);
  await post('alice', 'me/art/poem/work-alice', { action: 'remove' });
  await get(null, 'art/poem/work-alice', 404);
  await post('editor', 'me/art/cover/alice', { action: 'remove' });
  console.log('PASS covers and media');
  await go('/sponsors');
  await pg.waitForSelector('#offer');
  for (const [k, v] of Object.entries({
    title: 'Școală',
    brand: 'POET',
    link: 'https://example.org/',
    body: 'Atelier',
  }))
    await pg.fill('#offer [name=' + k + ']', v);
  await pg.click('#offer button');
  await pg.waitForSelector('[data-campaign]');
  const ad = { id: 1, action: 'approved' };
  await post('alice', 'me/sponsors', ad, 403);
  await post('editor', 'me/sponsors', ad);
  assert.equal((await get(null, 'home')).sponsor.brand, 'POET');
  assert.equal((await get('alice', 'home')).sponsor, null);
  await post('editor', 'me/sponsors', { ...ad, action: 'stopped' });
  assert.equal((await get(null, 'home')).sponsor, null);
  console.log('PASS campaigns');
  await go('/rewards');
  await pg.waitForSelector('#daily-quiz form');
  await pg.click('#daily-quiz button');
  for (let i = 0; i < 5; i++) {
    await pg.waitForSelector('#daily-quiz [data-answer="0"]');
    if (i === 1) {
      await pg.reload();
      await pg.waitForSelector('#daily-quiz h2');
      assert.match(await pg.innerText('#daily-quiz h2:first-of-type'), /2 \/ 5/);
      await post('alice', 'me/quiz', { day: iso, step: 0, answer: 0 }, 409);
    }
    const p = pg.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes('me/quiz'));
    await pg.click('#daily-quiz [data-answer="0"]');
    assert((await p).ok());
    await pg.waitForFunction(
      (n) =>
        document.querySelector('#daily-quiz h2')?.textContent.includes(n + 2 + ' /') ||
        !document.querySelector('#daily-quiz [data-answer]'),
      i,
    );
  }
  assert.equal((await get('alice', 'me/quiz')).totals.games, 1);
  await post('alice', 'me/quiz', { topic: 'forms', count: 10 }, 409);
  await go('/quote/1');
  await pg.click('#quote-vote');
  await pg.waitForFunction(() => document.querySelector('#quote-vote')?.textContent.includes('1'));
  await go('/poetry/classic?form=Haiku');
  assert((await pg.locator('main .res-rank a[href^="/poem/"]').count()) > 0);
  await go('/collections');
  await pg.selectOption('#rankings [name=form]', 'Haiku');
  await pg.click('#rankings button');
  await pg.waitForURL(/form=Haiku/);
  await pg.waitForSelector('a[href="/poet/matsuo-basho"]');
  console.log('PASS game, quotes, rankings');
  for (const level of ['forms', 'imagery', 'advanced']) {
    await go('/poetry/tests?level=' + level);
    assert.equal(await pg.locator('#assessment fieldset').count(), 10);
    for (const field of await pg.locator('#assessment fieldset').all())
      await field
        .locator('input')
        .nth(Number(await field.getAttribute('data-answer')))
        .check();
    await pg.click('#assessment button:not([type=reset])');
    assert.match(await pg.innerText('#assessment output'), /10 \/ 10/);
  }
  for (const url of [
    '/sponsors',
    '/collections',
    '/rewards',
    '/quote/1',
    '/quote/20',
    '/poet/alice?top=10',
    '/poetry/tests?level=forms',
  ]) {
    assert.equal((await fetch(origin + url)).status, 200);
    await go(url + '?'.replace('?', url.includes('?') ? '&' : '?') + 'ui=en');
  }
  assert.equal((await fetch(origin + '/quote/0')).status, 404);
  assert.match(await (await fetch(origin + '/sitemap.xml')).text(), /\/quote\/20/);
  assert.deepEqual(errors, []);
  console.log('PASS assessments and public routes');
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
