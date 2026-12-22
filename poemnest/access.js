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
  // The reader comes from the session. Resolve the author independently from the visited page.
  function subject(section, slug, member, language, at) {
    if (!slug) return;
    if (section === 'poem')
      return q1(
        `SELECT p.title,p.lang,u.slug AS poet,u.pen_name AS poet_name FROM ${poemSource(language)} p
       JOIN users u ON u.id=p.user_id WHERE p.slug=? AND u.banned=0 AND unixepoch(p.created_at)<=?`,
        slug,
        Math.floor(at / 1000),
      );
    if (section === 'poet')
      return q1(
        'SELECT slug AS poet,pen_name AS poet_name FROM users WHERE slug=? AND banned=0 AND unixepoch(created_at)<=?',
        slug === 'me' ? member : slug,
        Math.floor(at / 1000),
      );
  }

  function addAuthors() {
    if (db.prepare("SELECT 1 FROM pragma_table_info('visits') WHERE name='poet'").get()) return;
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec('ALTER TABLE visits ADD COLUMN poet TEXT; ALTER TABLE visits ADD COLUMN poet_name TEXT');
      const update = db.prepare('UPDATE visits SET poet=?,poet_name=? WHERE id=?');
      const rows = db
        .prepare(
          `SELECT id,page,member,lang,at FROM visits WHERE at>=? AND hidden=0
        AND (page GLOB '/poem/*' OR page GLOB '/poet/*')`,
        )
        .all(Date.now() - retention);
      for (const row of rows) {
        const [, section, part] = row.page.split('/');
        let slug;
        try {
          slug = decodeURIComponent(part);
        } catch {
          continue;
        }
        const item = subject(section, slug, row.member, row.lang, row.at);
        if (item) update.run(item.poet, item.poet_name, row.id);
      }
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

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
    addAuthors();
    db.function('fold', { deterministic: true }, searchKey);
    insert = db.prepare(
      'INSERT INTO visits(at,ip,page,member,name,title,lang,poet,poet_name) VALUES(?,?,?,?,?,?,?,?,?)',
    );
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
      const at = Date.now();
      const item = subject(section, slug, user?.slug ?? null, language, at);
      if (section === 'poem' && (parts.length !== 2 || !item)) return;
      insert.run(
        at,
        ip,
        page,
        user?.slug ?? null,
        user?.pen_name ?? null,
        item?.title ?? null,
        item?.lang ?? null,
        item?.poet ?? null,
        item?.poet_name ?? null,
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
      where += ` AND instr(fold(ip||' '||page||' '||coalesce(name,'')||' '||coalesce(member,'')||' '||coalesce(title,'')||' '||coalesce(poet,'')||' '||coalesce(poet_name,'')),?)>0`;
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
        `SELECT at,ip,page,member,name,poet,poet_name AS poetName,title,lang FROM visits WHERE ${where}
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
        db?.prepare('UPDATE visits SET poet=NULL,poet_name=NULL WHERE poet=?').run(slug);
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
