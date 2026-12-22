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
  db.prepare("UPDATE users SET role='admin',pen_name=? WHERE id=?").run('Ana <b>Șoim</b>', ids.alice);
  const list = (opts = {}) => post('alice', 'admin/accesses', opts);
  await get(null, 'admin/accesses', 401);
  await post('editor', 'admin/accesses', {}, 403);
  await get('bob', 'admin/accesses', 403);
  assert.equal((await fetch(origin + '/api/navigation', { method: 'POST' })).status, 403);
  const head = await fetch(origin + '/about', { method: 'HEAD' });
  assert.equal(head.status, 200);
  await fetch(origin + '/poem/no-such-poem');
  await fetch(origin + '/', { headers: { 'Sec-Purpose': 'prefetch' } });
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
  assert.equal((await list()).total, 0);
  await fetch(origin + '/poem/work-bob?lang=ro&secret=hidden', {
    headers: { 'X-Real-IP': '8.8.8.8', 'X-Forwarded-For': '1.1.1.1' },
  });
  const first = (await list()).rows[0];
  assert.equal(first.ip, '8.8.8.8');
  assert.equal(first.member, null);
  assert.equal(first.title, 'Titlu bob');
  assert.equal(first.page, '/poem/work-bob');
  if (process.env.POETIO_GEO_DB && fs.existsSync(process.env.POETIO_GEO_DB))
    assert.equal(first.location.country, 'US');
  else if (process.env.POETIO_GEO_DB) assert.equal(first.location, null);
  await post('alice', 'navigation', { path: '/my/messages/hidden', user: 'bob', ip: '8.8.8.8' });
  await fetch(origin + '/recover/hidden?token=hidden');
  const current = await list();
  assert.equal(current.rows[1].page, '/my/messages');
  assert.equal(current.rows[1].member, 'alice');
  assert.equal(current.rows[1].location, null);
  assert.equal(JSON.stringify(current).includes('hidden'), false);
  assert.equal((await list({ q: 'soim', kind: 'member' })).total, 1);
  assert.equal((await list({ kind: 'guest' })).total, 2);
  const logs = new DatabaseSync(path.join(storage, 'access.db'));
  logs.prepare('INSERT INTO visits(at,ip,page) VALUES(?,?,?)').run(Date.now() - 15 * 86400000, '::1', '/old');
  assert.equal((await list()).total, 3);
  logs.close();
  for (let i = 0; i < 24; i++) await post(null, 'navigation', { path: '/about' });
  const data = await list();
  assert.equal(data.rows.length, 25);
  await post(null, 'navigation', { path: '/privacy' });
  assert.equal((await list({ page: 2, snapshot: data.snapshot })).rows.length, 2);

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
  await pg.goto(origin + '/admin?ui=ro');
  await pg.waitForSelector('.access-log tbody tr');
  const fits = async () =>
    assert.equal(await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  await fits();
  assert.equal(await pg.locator('.access-log th').count(), 6);
  assert.equal((await list({ q: '/admin' })).total, 1);
  await pg.click('.access-log [data-next]');
  await pg.waitForSelector('.access-log td a[href*="work-bob"]');
  await fits();
  await pg.fill('.access-filter input', 'soim');
  await pg.click('.access-filter button:first-of-type');
  await pg.waitForFunction(() => document.querySelectorAll('.access-log tbody tr').length === 2);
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
  assert.equal((await list({ q: '/admin/accesses' })).total, 1);
  assert.equal((await list({ q: 'Title alice' })).total, 1);
  await pg.selectOption('.access-filter select', 'guest');
  await pg.waitForFunction(
    () =>
      !document.querySelector('.access-log tbody a[href*="/poet/"]') &&
      !!document.querySelector('.access-log tbody'),
  );
  await pg.click('.access-filter [type=reset]');
  await pg.waitForSelector('.access-log tbody a[href*="/poet/"]');
  if (process.env.ACCESS_SNAPS) await pg.locator('.access-log').screenshot({ path: 'access-test.png' });
  await ctx.addCookies([{ url: origin, name: 'pn_sid', value: tokens.editor }]);
  await pg.goto(origin + '/admin?ui=en');
  await pg.waitForSelector('.stat-row');
  assert.equal(await pg.locator('.access-log, a[href="/admin/accesses"]').count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    'PASS access log: authorization, privacy, localization, SSR, SPA, paging and filters, mobile and desktop',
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
