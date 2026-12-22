// Run with Node 22 + Playwright. Uses a throwaway database by default.
// Set CHECK_PUBLIC=1 to check the published pages. No sign-ins or publications.
'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { chromium } = require('playwright'),
  { spawn } = require('node:child_process'),
  { once } = require('node:events');
const root = path.resolve(__dirname, '../../html');
const { items } = require(path.join(root, 'js/resources.js')).resources;
const prod = process.env.CHECK_PUBLIC === '1';
const dir = prod ? null : fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'resource-test-'));
const port = String(42000 + Math.floor(Math.random() * 9000));
let origin = prod ? 'https://poetio.online' : 'http://127.0.0.1:' + port;
let service,
  browser,
  local,
  n = 0;
const issues = [];
const log = (...args) => console.log('PASS', ...args);
(async () => {
  try {
    if (!prod) {
      service = spawn(process.execPath, ['--no-warnings', path.join(__dirname, '../server.js')], {
        env: { ...process.env, PORT: port, WEB_ROOT: root, DATA_DIR: dir, SITE_URL: origin },
        stdio: ['ignore', 'pipe', 'inherit'],
      });
      await once(service.stdout, 'data');
      const { DatabaseSync } = require('node:sqlite');
      const db = new DatabaseSync(path.join(dir, 'poemnest.db'));
      const seen = db.prepare(
        "INSERT INTO users(slug,username,pen_name,hide_dir,banned,created_at) VALUES(?,?,?,?,?,datetime('now',?))",
      );
      for (const name of ['visible', 'hidden', 'banned', 'outside']) {
        const id = seen.run(
          name,
          name,
          'Reader ' + name,
          +(name === 'hidden'),
          +(name === 'banned'),
          name === 'outside' ? '-32 days' : '-2 days',
        ).lastInsertRowid;
        db.prepare(
          "INSERT INTO poems(slug,user_id,title,body,category,form,lang,lines) VALUES(?,?,?,'An orchard hidden in a peculiar cloud of paper','Nature','Sonnet','en',1)",
        ).run('by-' + name, id, name + ' work');
      }
      db.close();
      const fresh = await (await fetch(origin + '/resources/new-poets')).text();
      assert(fresh.includes('Reader visible') && !/Reader (hidden|banned|outside)/.test(fresh));
      const post = async (text) =>
        await (
          await fetch(origin + '/api/resources-compare', {
            method: 'POST',
            headers: { 'X-PN': '1', 'Content-Type': 'application/json' },
            body: JSON.stringify({ text }),
          })
        ).json();
      const hits = await post('An orchard hidden in a peculiar cloud of paper');
      assert.deepEqual(hits.hits.map((p) => p.slug).sort(), ['by-outside', 'by-visible']);
      assert((await post('one two')).short);
      // Serve assets over HTTP: Chromium downloads bypass Playwright's request handlers.
      const http = require('node:http');
      local = http.createServer((req, res) => {
        const u = new URL(req.url, 'http://127.0.0.1/');
        if (
          /^\/(fonts|images|js|css|learn)\/[a-zA-Z0-9._-]+$/.test(u.pathname) ||
          /^\/favicon\.(svg|ico)$/.test(u.pathname)
        ) {
          const file = path.join(root, u.pathname);
          if (!fs.existsSync(file)) {
            res.writeHead(404);
            res.end();
            return;
          }
          const type = {
            js: 'application/javascript',
            css: 'text/css',
            pdf: 'application/pdf',
            mp4: 'video/mp4',
            json: 'application/json',
            woff2: 'font/woff2',
            webp: 'image/webp',
            svg: 'image/svg+xml',
            ico: 'image/x-icon',
          };
          res.writeHead(200, {
            'Content-Type': type[path.extname(file).slice(1)] || 'text/plain; charset=utf-8',
            'Content-Length': fs.statSync(file).size,
          });
          fs.createReadStream(file).pipe(res);
          return;
        }
        const upstream = http.request(
          { hostname: '127.0.0.1', port, path: req.url, method: req.method, headers: req.headers },
          (out) => {
            res.writeHead(out.statusCode, out.headers);
            out.pipe(res);
          },
        );
        req.pipe(upstream);
      });
      local.listen(0, '127.0.0.1');
      await once(local, 'listening');
      origin = 'http://127.0.0.1:' + local.address().port;
      log('private profiles and demo content excluded, date boundary, local comparison');
    }
    const xml = await (await fetch(origin + '/sitemap.xml')).text();
    assert.equal(items.length, 37);
    for (const [key] of items)
      for (const lang of ['ro', 'en']) assert(xml.includes('/resources/' + key + '?ui=' + lang + '</loc>'), key);
    assert.equal((await fetch(origin + '/resources/missing-route')).status, 404);
    log('sitemap, translations, 404');
    browser = await chromium.launch();
    for (const [width, height, lang] of [
      [390, 844, 'ro'],
      [1440, 900, 'en'],
      [320, 700, 'ro'],
    ]) {
      const context = await browser.newContext({
        locale: lang === 'ro' ? 'ro-RO' : 'en-US',
        viewport: { width, height },
        acceptDownloads: true,
      });
      const ro = lang === 'ro';
      const p = await context.newPage();
      p.setDefaultTimeout(12500);
      p.on('pageerror', (err) => issues.push(p.url() + ' ' + err.message));
      p.on('response', (resp) => {
        if (resp.status() >= 400) issues.push(resp.status() + ' ' + resp.url());
      });
      p.on('console', (m) => {
        if (m.type() === 'error') issues.push(m.text().slice(0, 200));
      });
      const go = async (key) => {
        const url = origin + '/resources' + (key ? '/' + key : '') + '?ui=' + lang;
        const res = await p.goto(url, { waitUntil: 'domcontentloaded' });
        assert.equal(res.status(), 200, url);
        const ssr = await res.text();
        assert(
          ssr.includes('data-resource="' + key + '"') &&
            ssr.includes(
              '<link rel="canonical" href="' +
                (prod ? url : url.replace(origin, 'http://127.0.0.1:' + port)) +
                '">',
            ),
          url,
        );
        await p.waitForFunction(() => window.P?.booted);
        await p.waitForSelector('.res-page[data-resource="' + key + '"]');
        assert.equal(await p.locator('h1').count(), 1, key);
        assert.equal(await p.locator('html').getAttribute('lang'), lang);
        assert.equal(
          await p.evaluate(() => document.documentElement.scrollWidth > innerWidth),
          false,
          url + ' overflow',
        );
        assert.equal(await p.locator('#mainnav a[href="/resources"].active').count(), 1);
        if (process.env.RES_SNAPS && ['', 'teachers', 'hindi', 'cards', 'store', 'top-classics'].includes(key))
          await p.screenshot({ path: 'test-' + width + '-' + (key || 'index') + '.png' });
        n++;
      };
      await go('');
      assert.equal(await p.locator('main .resource-links a').count(), 37);
      await p.fill('#res-filter', ro ? 'gramatica si' : 'grammar check');
      assert.equal(await p.locator('main .resource-links a:visible').count(), 1);
      const run = async (value) => {
        if (value) await p.fill('.res-tool textarea', value);
        await p.click('.res-tool button[type=submit]');
        await p.waitForFunction(() => !document.querySelector('.res-tool button[type=submit]').disabled);
        return p.innerText('.res-output');
      };
      for (const [key, r, e] of items) {
        if (
          width === 320 &&
          ![
            'spelling',
            'store',
            'teachers',
            'cards',
            'videos',
            'new-poets',
            'top-classics',
            'urdu',
            'homophones',
            'love-poem',
          ].includes(key)
        )
          continue;
        await go(key);
        assert.equal(await p.innerText('main h1'), ro ? r : e);
        if (width === 320) continue;
        switch (key) {
          case 'teachers':
            assert.equal(await p.locator('.res-panel a[download]').count(), 3);
            break;
          case 'store': {
            const [file] = await Promise.all([p.waitForEvent('download'), p.click('.res-body a[download]')]);
            assert((await file.path()) && file.suggestedFilename() === 'pack-' + lang + '.pdf');
            break;
          }
          case 'spelling': {
            const s = await run(ro ? 'poezie poezziie' : 'poetry poetryy');
            console.log('spell', lang, s.slice(0, 170));
            assert(s.includes(ro ? 'poezziie' : 'poetryy') && s.includes('→'), s);
            break;
          }
          case 'lyrics':
            await p.fill('#lyrics-filter', ro ? 'tramvai' : 'tram');
            assert.equal(await p.locator('.res-songs article:visible').count(), 1);
            break;
          case 'bible':
            assert.equal(await p.locator('.res-body details a').count(), 66);
            break;
          case 'grammar-check':
            assert((await run(ro ? 'Noi este aici' : 'They is here')).includes(ro ? 'noi suntem' : 'they are'));
            break;
          case 'anagrams':
            assert((await run()).includes(ro ? 'rac' : 'silent'));
            break;
          case 'cliche-finder':
            assert(
              (await run(ro ? 'O INIMA FRANTA' : 'A broken heart')).includes(ro ? 'inimă frântă' : 'broken heart'),
            );
            break;
          case 'frequent-words':
            assert((await run('ABC abc abc')).includes('abc · 3'));
            break;
          case 'love-poem': {
            const one = await run();
            await run();
            assert.equal(await p.locator('.res-output textarea').count(), 1);
            assert(one.length > 10);
            break;
          }
          case 'cards': {
            await p.selectOption('.res-tool select', 'ocean');
            await p.setInputFiles('#card-photo', path.join(root, 'images/poems-ocean.webp'));
            await p.waitForFunction(
              () =>
                !document.querySelector('.res-tool button').disabled &&
                document.getElementById('card-photo').files.length === 1,
            );
            const [file] = await Promise.all([p.waitForEvent('download'), p.click('.res-tool button')]);
            assert(file.suggestedFilename() === 'POETIO.png' && fs.statSync(await file.path()).size > 10000);
            break;
          }
          case 'similarity':
            assert((await run('Lacul codrilor albastru nuferi galbeni îl încarcă')).includes('Lacul'));
            break;
          case 'top-classics':
            assert.equal(await p.locator('.res-rank li').count(), 100);
            break;
          case 'videos':
            await p.waitForFunction(() => [...document.querySelectorAll('video')].every((v) => v.duration > 25));
            break;
          case 'advertising':
            await p.click('a[href="/contact?topic=partnership"]');
            await p.waitForSelector('#ct-msg');
            assert((await p.inputValue('#ct-msg')).includes(ro ? 'parteneriat' : 'partnership'));
            break;
        }
      }
      await p.click('#mainnav a[href="/tools"]');
      await p.waitForSelector('main a[href="/resources/spelling"]');
      await p.click('#mainnav a[href="/resources"]');
      await p.waitForSelector('#res-filter');
      await p.click('main a[href="/resources/teachers"]');
      await p.waitForSelector('#lesson-1');
      await context.close();
      log('UI', width, lang, n);
    }
    assert.deepEqual(issues, []);
    log('ALL RESOURCE CHECKS', n);
  } finally {
    if (browser) await browser.close();
    if (local) local.close();
    if (service) {
      service.kill();
      await once(service, 'exit');
      fs.rmSync(dir, { recursive: true, force: true });
    }
    if (issues.length) console.error(issues.slice(0, 6));
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
