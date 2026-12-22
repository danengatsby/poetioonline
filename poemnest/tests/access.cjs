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
// Exercise migration of the log used before administrators and bots were excluded.
const old = new DatabaseSync(path.join(storage, 'access.db'));
old.exec(
  'CREATE TABLE visits(id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, ip TEXT NOT NULL, page TEXT NOT NULL, member TEXT, name TEXT, title TEXT, lang TEXT)',
);
old
  .prepare("INSERT INTO visits(at,ip,page,member) VALUES(?, '127.0.0.1', '/about', 'alice')")
  .run(Date.now());
old
  .prepare("INSERT INTO visits(at,ip,page,title) VALUES(?, '127.0.0.1', '/poem/eminescu-lacul', 'Lacul')")
  .run(Date.now());
old.close();
const human = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36';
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
  const headers = { 'User-Agent': human, 'X-PN': '1', 'Content-Type': 'application/json' };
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
  db.prepare("UPDATE users SET role='admin' WHERE id=?").run(ids.alice);
  db.prepare('UPDATE users SET pen_name=? WHERE id=?').run('Ana <b>Șoim</b>', ids.bob);
  const list = (opts = {}) => post('alice', 'admin/accesses', opts);
  await get(null, 'admin/accesses', 401);
  await post('editor', 'admin/accesses', {}, 403);
  await get('bob', 'admin/accesses', 403);
  assert.equal((await fetch(origin + '/api/navigation', { method: 'POST' })).status, 403);
  const head = await fetch(origin + '/about', { method: 'HEAD' });
  assert.equal(head.status, 200);
  await fetch(origin + '/poem/no-such-poem');
  await fetch(origin + '/', { headers: { 'Sec-Purpose': 'prefetch', 'User-Agent': human } });
  for (const path of [
    '/recover?secret=hidden',
    '/api/users',
    '//other',
    '/poem/invalid',
    '/poem/%2f..',
    '/poem/..',
  ]) {
    await post(null, 'navigation', { path });
  }
  await fetch(origin + '/poem/work-bob', {
    headers: { 'User-Agent': human, Cookie: 'pn_sid=' + tokens.alice },
  });
  await post('alice', 'navigation', { path: '/about' });
  const logs = new DatabaseSync(path.join(storage, 'access.db'));
  logs.prepare("INSERT INTO visits(at,ip,page,hidden) VALUES(?, '127.0.0.1','/old-bot',1)").run(Date.now());
  const previous = await list({ q: 'Mihai Eminescu' });
  assert.equal(previous.total, 1);
  assert.equal(previous.rows[0].poet, 'mihai-eminescu');
  assert.equal(previous.rows[0].title, 'Lacul');
  logs.prepare("DELETE FROM visits WHERE page='/poem/eminescu-lacul'").run();
  for (const agent of [
    'Googlebot/2.1',
    human + ' bingbot/2.0',
    'facebookexternalhit/1.1',
    'HeadlessChrome/124',
    'GPTBot/1.0',
    'ClaudeBot',
    'ChatGPT-User/1.0',
    'Applebot/0.1',
    'DuckDuckBot',
    'YandexBot',
    'curl/8.0',
    'python-requests/2',
    'UptimeRobot/2.0',
    'Mozilla/5.0 (compatible; Bytespider)',
    '',
    'node',
  ]) {
    const headers = { 'User-Agent': agent, 'X-PN': '1', 'Content-Type': 'application/json' };
    assert.equal((await fetch(origin + '/about', { headers })).status, 200);
    assert.equal(
      (
        await fetch(origin + '/api/navigation', {
          method: 'POST',
          headers,
          body: JSON.stringify({ path: '/poem/work-bob' }),
        })
      ).status,
      200,
    );
  }
  assert.equal(logs.prepare('SELECT count(*) n FROM visits').get().n, 2);
  assert.equal((await list()).total, 0);
  assert.equal((await get('alice', 'admin/accesses')).rows.length, 0);
  await fetch(origin + '/poem/work-bob?lang=ro&secret=hidden', {
    headers: { 'User-Agent': human, 'X-Real-IP': '8.8.8.8', 'X-Forwarded-For': '1.1.1.1' },
  });
  const first = (await list()).rows[0];
  assert.equal(first.ip, '8.8.8.8');
  assert.equal(first.member, null);
  assert.equal(first.title, 'Titlu bob');
  assert.equal(first.poet, 'bob');
  assert.equal(first.poetName, 'Ana <b>Șoim</b>');
  assert.equal((await list({ q: 'soim', kind: 'guest' })).total, 1);
  await post('chris', 'navigation', { path: '/poet/bob', poet: 'chris', poetName: 'Fake' });
  await post('chris', 'navigation', { path: '/poet/me' });
  const profiles = (await list({ kind: 'member' })).rows;
  assert.equal(profiles[0].poet, 'chris');
  assert.equal(profiles[1].member, 'chris');
  assert.equal(profiles[1].poet, 'bob');
  assert.equal(profiles[1].title, null);
  logs.prepare("DELETE FROM visits WHERE member='chris'").run();
  assert.equal(first.page, '/poem/work-bob');
  if (process.env.POETIO_GEO_DB && fs.existsSync(process.env.POETIO_GEO_DB))
    assert.equal(first.location.country, 'US');
  else if (process.env.POETIO_GEO_DB) assert.equal(first.location, null);
  await post('bob', 'navigation', { path: '/my/messages/hidden', user: 'alice', ip: '8.8.8.8' });
  await fetch(origin + '/recover/hidden?token=hidden', { headers: { 'User-Agent': human } });
  const current = await list();
  assert.equal(current.rows[1].page, '/my/messages');
  assert.equal(current.rows[1].member, 'bob');
  assert.equal(current.rows[1].location, null);
  assert.equal(current.rows[1].poet, null);
  assert.equal(JSON.stringify(current).includes('hidden'), false);
  assert.equal((await list({ q: 'soim', kind: 'member' })).total, 1);
  assert.equal((await list({ kind: 'guest' })).total, 2);
  db.prepare("UPDATE users SET role='admin' WHERE id=?").run(ids.bob);
  // A guest may still read an administrator's work.
  assert.equal((await list({ q: 'soim' })).total, 1);
  assert.equal((await list({ kind: 'member' })).total, 0);
  assert.equal((await list()).total, 2);
  db.prepare("UPDATE users SET role='member' WHERE id=?").run(ids.bob);
  logs.prepare('INSERT INTO visits(at,ip,page) VALUES(?,?,?)').run(Date.now() - 15 * 86400000, '::1', '/old');
  assert.equal((await list()).total, 3);
  logs.close();
  for (let i = 0; i < 24; i++) await post(null, 'navigation', { path: '/about' });
  const data = await list();
  assert.equal(data.rows.length, 25);
  await post(null, 'navigation', { path: '/privacy' });
  assert.equal((await list({ page: 2, snapshot: data.snapshot })).rows.length, 2);

  browser = await chromium.launch();
  const ctx = await browser.newContext({
    userAgent: human,
    locale: 'ro-RO',
    viewport: { width: 375, height: 820 },
  });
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
  await ctx.addCookies([{ url: origin, name: 'pn_sid', value: tokens.bob }]);
  await pg.goto(origin + '/about');
  await pg.waitForFunction(() => window.P?.booted);
  const humanVisit = pg.waitForResponse((r) => r.url().endsWith('/api/navigation'));
  await go('/poem/work-alice?lang=en');
  await humanVisit;
  assert.equal((await list({ q: 'Title alice' })).total, 1);
  await ctx.addCookies([{ url: origin, name: 'pn_sid', value: tokens.alice }]);
  await pg.goto(origin + '/admin?ui=ro');
  await pg.waitForSelector('.access-log tbody tr');
  const fits = async () =>
    assert.equal(await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  await fits();
  assert.deepEqual(await pg.locator('.access-log th').allTextContents(), [
    'IP',
    'Locație',
    'Data și ora',
    'Pagina accesată',
    'Membru',
    'Poet',
    'Titlu poem',
  ]);
  const reading = pg.locator('.access-log tbody tr').filter({ hasText: 'Title alice' });
  assert.equal(await reading.locator('td:nth-child(5) a').getAttribute('href'), '/poet/bob');
  assert.equal(await reading.locator('td:nth-child(6) a').getAttribute('href'), '/poet/alice');
  assert.equal(await reading.locator('td:nth-child(6)').textContent(), 'ALICE');
  assert.equal(await reading.locator('td:nth-child(7)').textContent(), 'Title alice');
  assert.equal((await list({ q: '/admin' })).total, 0);
  await pg.click('.access-log [data-next]');
  await pg.waitForSelector('.access-log td a[href*="work-bob"]');
  await fits();
  const guest = pg.locator('.access-log tbody tr').filter({ hasText: 'Titlu bob' });
  assert.equal(await guest.locator('td:nth-child(5)').textContent(), 'Vizitator');
  assert.equal(await guest.locator('td:nth-child(6) a').getAttribute('href'), '/poet/bob');
  await pg.fill('.access-filter input', 'soim');
  await pg.click('.access-filter button:first-of-type');
  await pg.waitForFunction(() => document.querySelectorAll('.access-log tbody tr').length === 4);
  assert.equal(await pg.locator('.access-log td a b').count(), 0);
  assert.match(await pg.locator('.access-log tbody').innerText(), /Ana <b>Șoim/);
  const sent = pg.waitForRequest((r) => r.url().endsWith('/api/navigation'));
  await go('/poem/work-alice?lang=en&secret=hidden');
  const event = await sent;
  assert.equal(event.postData().includes('hidden'), false);
  assert.equal(event.headers().referer, undefined);
  await event.response();
  await go('/poem/work-alice?lang=en&secret=hidden');
  await pg.setViewportSize({ width: 1400, height: 950 });
  await go('/admin/accesses?ui=ro');
  await pg.waitForSelector('.access-log tbody a[href*="work-alice"]');
  await fits();
  assert.equal((await list({ q: '/admin/accesses' })).total, 0);
  assert.equal((await list({ q: 'Title alice' })).total, 1);
  assert.equal((await list({ q: 'alice', kind: 'member' })).rows[0].member, 'bob');
  assert.equal((await list()).total, 30);
  await pg.selectOption('.access-filter select', 'guest');
  await pg.waitForFunction(
    () =>
      !document.querySelector('.access-log tbody td:nth-child(5) a[href*="/poet/"]') &&
      !!document.querySelector('.access-log tbody'),
  );
  await pg.click('.access-filter [type=reset]');
  await pg.waitForSelector('.access-log tbody td:nth-child(5) a[href*="/poet/"]');
  if (process.env.ACCESS_SNAPS) await pg.locator('.access-log').screenshot({ path: 'access-test.png' });
  await ctx.addCookies([{ url: origin, name: 'pn_sid', value: tokens.editor }]);
  await pg.goto(origin + '/admin?ui=en');
  await pg.waitForSelector('.stat-row');
  assert.equal(await pg.locator('.access-log, a[href="/admin/accesses"]').count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    'PASS access log: reader and author, legacy visits, authorization, privacy, localization, SSR, SPA, paging and filters, mobile and desktop',
  );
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
