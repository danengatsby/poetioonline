'use strict';
const { DatabaseSync } = require('node:sqlite');
const { isIP } = require('node:net');
const { execFile } = require('node:child_process');
const path = require('node:path');
const retention = 14 * 86400000;
const dbFile = process.env.POETIO_GEO_DB || path.join(__dirname, 'dbip-city-lite.mmdb');
const memberSections = new Set([
  'messages',
  'friends',
  'online',
  'unread',
  'duels',
  'quotes',
  'stories',
  'articles',
  'wall',
  'memorial',
  'poems',
  'inbox',
  'outbox',
  'favorites',
  'favorited',
  'entries',
]);
const adminSections = new Set([
  'overview',
  'accesses',
  'users',
  'poems',
  'comments',
  'reports',
  'contests',
  'challenges',
  'premium',
  'messages',
  'content',
]);

// Traffic classification only. Never use a user agent to grant or deny access.
function automated(agent) {
  const ua = String(agent || '').trim();
  return (
    !ua ||
    ua === '-' ||
    /bot\b|bot_|crawl|spider|slurp|scrapy|archiver|headless|phantomjs|puppeteer|playwright|selenium|lighthouse|pagespeed|prerender/i.test(
      ua,
    ) ||
    /preview|facebookexternalhit|meta-external|whatsapp\/|embedly|iframely|skypeuripreview|vkshare|pinterest\/|fetcher|chatgpt-user|claude-user|perplexity-user|googleother|google-inspectiontool|mediapartners-google|google-read-aloud|googleweblight|yahoo! slurp/i.test(
      ua,
    ) ||
    /uptime|pingdom|statuscake|site24x7|betterstack|better uptime|checkly|httpmonitor|semrush|ahrefs|screaming frog|bytespider|petalsearch|yandex(images|video|mobile)|bingpreview/i.test(
      ua,
    ) ||
    /^(?:curl|wget|python|libwww-perl|go-http-client|httpie|axios|node|undici|java|apache-httpclient|postmanruntime|ruby|aiohttp|okhttp|httpx|restsharp|got|powershell)(?:[\/\s-]|$)/i.test(
      ua,
    )
  );
}

function locations(ips) {
  if (!ips.length) return {};
  return new Promise((resolve) => {
    const child = execFile(
      '/usr/bin/python3',
      ['-I', path.join(__dirname, 'geoip.py'), dbFile],
      { timeout: 3500, maxBuffer: 65536, env: { LANG: 'C.UTF-8' } },
      (error, stdout) => {
        if (!error) {
          try {
            return resolve(JSON.parse(stdout));
          } catch {}
        }
        resolve({});
      },
    );
    child.stdin.on('error', () => resolve({}));
    child.stdin.end(JSON.stringify([...new Set(ips)]));
  });
}

module.exports = function ({
  DATA_DIR,
  route,
  needAdmin,
  currentUser,
  SPA_PAGES,
  PRIVATE_PAGES,
  q1,
  qa,
  isAdmin,
  poemSource,
  limit,
  searchKey,
  HttpError,
}) {
  let db, insert, remove, timer;
  function warn() {
    console.warn('Access log unavailable');
  }
  function clean() {
    try {
      db.prepare('DELETE FROM visits WHERE at < ?').run(Date.now() - retention);
    } catch {
      warn();
    }
  }
  try {
    db = new DatabaseSync(path.join(DATA_DIR, 'access.db'));
    db.exec(`PRAGMA journal_mode=WAL;
      PRAGMA synchronous=NORMAL;
      PRAGMA secure_delete=ON;
      PRAGMA busy_timeout=100;
      CREATE TABLE IF NOT EXISTS visits(
        id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL,
        ip TEXT NOT NULL, page TEXT NOT NULL, member TEXT, name TEXT, title TEXT, lang TEXT
      );
      CREATE INDEX IF NOT EXISTS visit_date ON visits(at);
      CREATE INDEX IF NOT EXISTS visit_member ON visits(member);`);
    // Existing visits predate bot filtering. Flag confirmed historical matches without deleting them.
    if (!db.prepare("SELECT 1 FROM pragma_table_info('visits') WHERE name='hidden'").get())
      db.exec('ALTER TABLE visits ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0');
    db.function('fold', { deterministic: true }, searchKey);
    insert = db.prepare('INSERT INTO visits(at,ip,page,member,name,title,lang) VALUES(?,?,?,?,?,?,?)');
    remove = db.prepare('DELETE FROM visits WHERE member=?');
    clean();
    timer = setInterval(clean, 600000);
    timer.unref();
  } catch {
    warn();
  }

  function record(req, user, pathname, language) {
    if (
      !insert ||
      automated(req.headers['user-agent']) ||
      typeof pathname !== 'string' ||
      pathname.length > 640 ||
      !/^\/(?!\/)/.test(pathname) ||
      /[?#\\\s]/.test(pathname)
    )
      return;
    const ip = String(req.headers['x-real-ip'] || req.socket.remoteAddress || '').replace(
      /^::ffff:(?=\d+\.)/i,
      '',
    );
    if (!isIP(ip)) return;
    let parts;
    try {
      parts = pathname.split('/').slice(1).map(decodeURIComponent);
    } catch {
      return;
    }
    if (!parts.at(-1)) parts.pop();
    const [section = '', slug] = parts;
    if (
      !SPA_PAGES.has(section) ||
      parts.some((p) => !p || p === '.' || p === '..' || /[\\/?#\x00-\x1f\x7f]/.test(p))
    )
      return;
    // Keep only the section for private paths. Never persist query strings or form fields.
    if (PRIVATE_PAGES.has(section)) {
      const knownTab =
        (section === 'my' && memberSections.has(slug)) || (section === 'admin' && adminSections.has(slug));
      parts.length = knownTab ? 2 : 1;
    }
    if (
      parts.length > 3 ||
      (parts.length === 3 && !['edit', 'new', 'following', 'followers'].includes(parts[2]))
    )
      return;
    try {
      if (user === undefined) user = currentUser(req);
      if (isAdmin(user)) return;
      const page = '/' + parts.map(encodeURIComponent).join('/');
      let poem;
      if (section === 'poem') {
        if (!slug || parts.length !== 2) return;
        poem = q1(
          `SELECT p.title,p.lang FROM ${poemSource(language)} p
          JOIN users u ON u.id=p.user_id WHERE p.slug=? AND u.banned=0`,
          slug,
        );
        if (!poem) return;
      }
      insert.run(
        Date.now(),
        ip,
        page,
        user?.slug ?? null,
        user?.pen_name ?? null,
        poem?.title ?? null,
        poem?.lang ?? null,
      );
    } catch {
      warn();
    }
  }

  route(
    'POST',
    '/api/navigation',
    (ctx) => {
      limit('navigation:' + ctx.ip, 180, 60000);
      record(ctx.req, ctx.user, ctx.body?.path, ctx.body?.lang);
      return { ok: true };
    },
    { maxBody: 2048 },
  );

  async function list(ctx) {
    const admin = needAdmin(ctx);
    limit('access-list:' + admin.id, 90, 60000);
    if (!insert) throw new HttpError(503, 'Access log unavailable.');
    const { q, kind, snapshot, page } = ctx.body || {};
    const maxId = db.prepare('SELECT coalesce(max(id),0) AS id FROM visits').get().id;
    const end = Number.isSafeInteger(snapshot) && snapshot > 0 ? Math.min(snapshot, maxId) : maxId;
    const args = [Date.now() - retention, end];
    let where = 'hidden=0 AND at>=? AND id<=?';
    // Also cover visits recorded before the filter or before a member was promoted.
    const admins = qa("SELECT slug FROM users WHERE role='admin'").map((u) => u.slug);
    if (admins.length) {
      where += ' AND (member IS NULL OR member NOT IN (' + admins.map(() => '?').join(',') + '))';
      args.push(...admins);
    }
    if (kind === 'member') where += ' AND member IS NOT NULL';
    if (kind === 'guest') where += ' AND member IS NULL';
    if (typeof q === 'string' && q.trim()) {
      where += ` AND instr(fold(ip||' '||page||' '||coalesce(name,'')||' '||coalesce(member,'')||' '||coalesce(title,'')),?)>0`;
      args.push(searchKey(q.trim().slice(0, 120)));
    }
    const size = 25;
    const total = db.prepare(`SELECT count(*) AS n FROM visits WHERE ${where}`).get(...args).n;
    const number = Math.min(
      Math.max(1, Math.ceil(total / size)),
      Number.isSafeInteger(page) && page > 0 ? page : 1,
    );
    const rows = db
      .prepare(
        `SELECT at,ip,page,member,name,title,lang FROM visits WHERE ${where}
      ORDER BY id DESC LIMIT ? OFFSET ?`,
      )
      .all(...args, size, (number - 1) * size);
    const places = await locations(rows.map((row) => row.ip));
    // A session or role may have changed during the local lookup.
    if (needAdmin({ ...ctx, user: currentUser(ctx.req) }).id !== admin.id)
      throw new HttpError(403, 'Admins only.');
    for (const row of rows) row.location = places[row.ip] || null;
    return { rows, total, size, page: number, snapshot: end };
  }
  route('GET', '/api/admin/accesses', list);
  route('POST', '/api/admin/accesses', list, { maxBody: 2048 });
  return {
    record,
    forget(slug) {
      try {
        remove?.run(slug);
      } catch {
        warn();
      }
    },
    close() {
      clearInterval(timer);
      db?.close();
    },
  };
};
