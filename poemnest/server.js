'use strict';
/*
 * POETIO community API — Node 22 + built-in SQLite (node:sqlite), no npm dependencies.
 * Listens on 127.0.0.1 only; nginx serves the static site from /var/www/html and proxies /api/ here.
 *
 *   PORT      (default 3400)
 *   DATA_DIR  (default ./data)  — holds poemnest.db
 */
const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { promisify } = require('node:util');
const { DatabaseSync } = require('node:sqlite');

const PORT = Number(process.env.PORT) || 3400;
const HOST = '127.0.0.1';
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const SESSION_DAYS = 30;
const MAX_BODY = 128 * 1024;
const FREE_BOOK_LIMIT = 1;
const SITE_TZ = process.env.SITE_TZ || 'Europe/Bucharest';   // contest deadlines and weekly challenges follow this calendar
const scrypt = promisify(crypto.scrypt);

const SEED = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed-data.json'), 'utf8'));
const SEED2 = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed-community.json'), 'utf8'));
const SEED_CLASSICS = path.join(__dirname, 'seed-classics.json');   // public-domain texts from Wikisource (v4)
const SEED_SAMPLES = path.join(__dirname, 'seed-samples.json');     // invented sample poets, four per country (v5 + v6)
const CATEGORIES = new Set(SEED.categories);
// forms added with the Types of Poems page (2026-12-06); the browser has their definitions in js/data.js
const MORE_FORMS = ['Quatrain', 'Lyric', 'Narrative', 'Epic', 'Blank Verse', 'Epigram', 'Concrete', 'Diamante', 'Prose Poetry', 'Found Poetry',
  'Spoken Word', 'Sestina', 'Pantoum', 'Ekphrasis', 'Pastoral', 'Rubaiyat'];
const FORMS = new Set([...SEED.forms, ...MORE_FORMS]);
const formSlug = name => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');   // same as P.formSlug in core.js
const LANGS = ['en', 'ro', 'fr', 'de', 'es', 'it', 'other'];
const ROLES = ['member', 'editor', 'admin'];
const FORUM = [
  { id: 'general', name: 'General discussion', name_ro: 'Discuții generale', desc: 'Introduce yourself and talk about anything poetry.', desc_ro: 'Prezintă-te și vorbește despre orice ține de poezie.' },
  { id: 'workshop', name: 'Poetry workshop', name_ro: 'Atelier de poezie', desc: 'Share a draft and ask for honest feedback.', desc_ro: 'Publică o ciornă și cere un feedback sincer.' },
  { id: 'craft', name: 'Craft & forms', name_ro: 'Tehnică și forme', desc: 'Meter, rhyme, forms, revision and technique.', desc_ro: 'Metrică, rimă, forme, revizie și tehnică.' },
  { id: 'contests', name: 'Contests & challenges', name_ro: 'Concursuri și provocări', desc: 'Talk about contests and the weekly challenge.', desc_ro: 'Discuții despre concursuri și provocarea săptămânii.' },
  { id: 'reading', name: 'Reading & books', name_ro: 'Lecturi și cărți', desc: 'Recommend poets, books and anthologies.', desc_ro: 'Recomandă poeți, cărți și antologii.' },
  { id: 'articles', name: 'Articles', name_ro: 'Articole', desc: 'Essays and articles by members about poetry, reading and writing.', desc_ro: 'Eseuri și articole scrise de membri despre poezie, lectură și scris.' },
  { id: 'classifieds', name: 'Classifieds', name_ro: 'Anunțuri', desc: 'Members\' announcements: new books, readings, events, calls for submissions. Free; no paid advertising.', desc_ro: 'Anunțurile membrilor: cărți noi, lecturi, evenimente, apeluri la texte. Gratuit; fără reclame plătite.' },
  { id: 'cafe', name: "Poets' café", name_ro: 'Cafeneaua poeților', desc: 'Off-topic chat.', desc_ro: 'Discuții libere.' },
];
const FORUM_IDS = new Set(FORUM.map(f => f.id));

/* ================================================================== db */
fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
const db = new DatabaseSync(path.join(DATA_DIR, 'poemnest.db'));
db.exec(`
PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY, slug TEXT UNIQUE NOT NULL, username TEXT UNIQUE COLLATE NOCASE,
  pen_name TEXT NOT NULL, password_hash TEXT, famous INTEGER NOT NULL DEFAULT 0, years TEXT,
  country TEXT NOT NULL DEFAULT '', bio TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS sessions(
  token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS poems(
  id INTEGER PRIMARY KEY, slug TEXT UNIQUE NOT NULL, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL, body TEXT NOT NULL, category TEXT NOT NULL, form TEXT NOT NULL,
  base_likes INTEGER NOT NULL DEFAULT 0, views INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT);
CREATE INDEX IF NOT EXISTS poems_user ON poems(user_id);
CREATE INDEX IF NOT EXISTS poems_created ON poems(created_at);
CREATE TABLE IF NOT EXISTS likes(
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  poem_id INTEGER NOT NULL REFERENCES poems(id) ON DELETE CASCADE, PRIMARY KEY(user_id, poem_id));
CREATE INDEX IF NOT EXISTS likes_poem ON likes(poem_id);
CREATE TABLE IF NOT EXISTS comments(
  id INTEGER PRIMARY KEY, poem_id INTEGER NOT NULL REFERENCES poems(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS comments_poem ON comments(poem_id);
CREATE TABLE IF NOT EXISTS follows(
  follower_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  followee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY(follower_id, followee_id));
CREATE TABLE IF NOT EXISTS contests(
  id INTEGER PRIMARY KEY, slug TEXT UNIQUE NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL,
  opens TEXT NOT NULL, deadline TEXT NOT NULL, prize TEXT NOT NULL, judge TEXT NOT NULL, forms TEXT NOT NULL,
  max_lines INTEGER NOT NULL, base_entries INTEGER NOT NULL DEFAULT 0, winners TEXT);
CREATE TABLE IF NOT EXISTS entries(
  contest_id INTEGER NOT NULL REFERENCES contests(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  poem_id INTEGER NOT NULL REFERENCES poems(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY(contest_id, user_id));
`);

const q1 = (sql, ...a) => db.prepare(sql).get(...a);
const qa = (sql, ...a) => db.prepare(sql).all(...a);
const run = (sql, ...a) => db.prepare(sql).run(...a);
function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}
function addCol(table, col, def) {
  if (!qa(`PRAGMA table_info(${table})`).some(c => c.name === col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
}

/* ---- migration v2: POETIO community ---- */
addCol('users', 'role', "TEXT NOT NULL DEFAULT 'member'");
addCol('users', 'premium', 'INTEGER NOT NULL DEFAULT 0');
addCol('users', 'banned', 'INTEGER NOT NULL DEFAULT 0');
addCol('users', 'bio_ro', 'TEXT');
addCol('poems', 'lang', "TEXT NOT NULL DEFAULT 'en'");
addCol('poems', 'featured', 'INTEGER NOT NULL DEFAULT 0');
addCol('contests', 'title_ro', 'TEXT');
addCol('contests', 'description_ro', 'TEXT');
addCol('follows', 'created_at', 'TEXT');
db.exec(`
CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT);
CREATE INDEX IF NOT EXISTS poems_featured ON poems(featured);
CREATE TABLE IF NOT EXISTS challenges(
  id INTEGER PRIMARY KEY, title TEXT NOT NULL, title_ro TEXT, prompt TEXT NOT NULL, prompt_ro TEXT,
  starts TEXT NOT NULL, ends TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS challenge_entries(
  challenge_id INTEGER NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  poem_id INTEGER NOT NULL REFERENCES poems(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY(challenge_id, user_id));
CREATE TABLE IF NOT EXISTS books(
  id INTEGER PRIMARY KEY, slug TEXT UNIQUE NOT NULL, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, title TEXT NOT NULL, title_ro TEXT, description TEXT NOT NULL DEFAULT '', description_ro TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT);
CREATE TABLE IF NOT EXISTS book_poems(
  book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  poem_id INTEGER NOT NULL REFERENCES poems(id) ON DELETE CASCADE,
  position INTEGER NOT NULL, PRIMARY KEY(book_id, poem_id));
CREATE TABLE IF NOT EXISTS threads(
  id INTEGER PRIMARY KEY, category TEXT NOT NULL, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL, body TEXT NOT NULL, pinned INTEGER NOT NULL DEFAULT 0, locked INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')), last_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS threads_cat ON threads(category, pinned, last_at);
CREATE TABLE IF NOT EXISTS replies(
  id INTEGER PRIMARY KEY, thread_id INTEGER NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS replies_thread ON replies(thread_id);
CREATE TABLE IF NOT EXISTS posts(
  id INTEGER PRIMARY KEY, slug TEXT UNIQUE NOT NULL, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL, title_ro TEXT, body TEXT NOT NULL, body_ro TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT);
CREATE TABLE IF NOT EXISTS post_comments(
  id INTEGER PRIMARY KEY, post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS reports(
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, target TEXT NOT NULL, reason TEXT NOT NULL, resolved INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS contact_messages(
  id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  name TEXT NOT NULL, email TEXT NOT NULL DEFAULT '', message TEXT NOT NULL, handled INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS premium_requests(
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (datetime('now')), decided_at TEXT);
`);
const metaGet = k => { const r = q1('SELECT value FROM meta WHERE key=?', k); return r ? r.value : null; };
const metaSet = (k, v) => run('INSERT INTO meta(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, String(v));

/* ================================================================== seed */
function seedV1() {
  if (q1('SELECT COUNT(*) n FROM users').n) return;
  tx(() => {
    const ins = db.prepare('INSERT INTO users(slug, pen_name, famous, years, country, bio, created_at) VALUES (?,?,?,?,?,?,?)');
    for (const p of SEED.poets) ins.run(p.id, p.name, p.famous ? 1 : 0, p.years || null, p.country || '', p.bio || '', (p.joined || '2020-01-01') + ' 12:00:00');
    const uid = slug => q1('SELECT id FROM users WHERE slug=?', slug).id;
    const insP = db.prepare('INSERT INTO poems(slug, user_id, title, body, category, form, base_likes, views, created_at) VALUES (?,?,?,?,?,?,?,?,?)');
    for (const p of SEED.poems) insP.run(p.id, uid(p.poet), p.title, p.body, p.category, p.form, p.likes || 0, p.views || 0, p.date + ' 12:00:00');
    const insC = db.prepare('INSERT INTO comments(poem_id, user_id, body, created_at) VALUES (?,?,?,?)');
    for (const [poem, list] of Object.entries(SEED.comments)) {
      const pid = q1('SELECT id FROM poems WHERE slug=?', poem).id;
      for (const c of list) { const u = q1('SELECT id FROM users WHERE pen_name=?', c.name); if (u) insC.run(pid, u.id, c.text, c.date + ' 12:00:00'); }
    }
    const insK = db.prepare(`INSERT OR IGNORE INTO contests(slug, title, description, opens, deadline, prize, judge, forms, max_lines, base_entries, winners) VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
    for (const c of SEED.contests) insK.run(c.id, c.title, c.desc, c.opens, c.deadline, c.prize, c.judge, c.forms, c.maxLines, c.entries || 0, c.winners ? JSON.stringify(c.winners) : null);
  });
}
function seedV2() {
  if (Number(metaGet('seed_version') || 1) >= 2) return;
  tx(() => {
    // contests may already exist from the v1 seeding (which upserted on every start)
    const insK = db.prepare(`INSERT OR IGNORE INTO contests(slug, title, description, opens, deadline, prize, judge, forms, max_lines, base_entries, winners) VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
    for (const c of SEED.contests) insK.run(c.id, c.title, c.desc, c.opens, c.deadline, c.prize, c.judge, c.forms, c.maxLines, c.entries || 0, c.winners ? JSON.stringify(c.winners) : null);
    for (const [slug, [t, d]] of Object.entries(SEED2.contestsRo)) run('UPDATE contests SET title_ro=?, description_ro=? WHERE slug=?', t, d, slug);

    const s = SEED2.staff;
    if (!q1('SELECT 1 FROM users WHERE slug=?', s.slug))
      run(`INSERT INTO users(slug, pen_name, role, country, bio, bio_ro, created_at) VALUES (?,?,'admin','',?,?,'2026-12-01 12:00:00')`, s.slug, s.pen_name, s.bio, s.bio_ro);
    for (const p of SEED2.famousPoets)
      if (!q1('SELECT 1 FROM users WHERE slug=?', p.id))
        run(`INSERT INTO users(slug, pen_name, famous, years, country, bio, bio_ro, created_at) VALUES (?,?,1,?,?,?,?,'2020-01-01 12:00:00')`, p.id, p.name, p.years, p.country, p.bio, p.bio_ro);
    for (const [slug, bio] of Object.entries(SEED2.famousBiosRo)) run('UPDATE users SET bio_ro=? WHERE slug=?', bio, slug);

    const uid = slug => (q1('SELECT id FROM users WHERE slug=?', slug) || {}).id;
    for (const p of SEED2.poems) {
      if (q1('SELECT 1 FROM poems WHERE slug=?', p.id) || !uid(p.poet)) continue;
      run('INSERT INTO poems(slug, user_id, title, body, category, form, lang, base_likes, views, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
        p.id, uid(p.poet), p.title, p.body, p.category, p.form, p.lang, p.likes, p.views, p.date + ' 12:00:00');
    }
    for (const slug of SEED2.featured) run('UPDATE poems SET featured=1 WHERE slug=?', slug);

    for (const t of SEED2.threads) {
      if (!uid(t.by)) continue;
      const r = run('INSERT INTO threads(category, user_id, title, body, created_at, last_at) VALUES (?,?,?,?,?,?)', t.cat, uid(t.by), t.title, t.body, t.date + ' 10:00:00', t.date + ' 10:00:00');
      for (const [by, date, body] of t.replies) {
        if (!uid(by)) continue;
        run('INSERT INTO replies(thread_id, user_id, body, created_at) VALUES (?,?,?,?)', r.lastInsertRowid, uid(by), body, date + ' 14:00:00');
        run('UPDATE threads SET last_at=? WHERE id=?', date + ' 14:00:00', r.lastInsertRowid);
      }
    }
    for (const p of SEED2.posts)
      if (!q1('SELECT 1 FROM posts WHERE slug=?', p.slug))
        run('INSERT INTO posts(slug, user_id, title, title_ro, body, body_ro, created_at) VALUES (?,?,?,?,?,?,?)', p.slug, uid('poetio'), p.title, p.title_ro, p.body, p.body_ro, p.date + ' 09:00:00');
    for (const b of SEED2.books) {
      if (q1('SELECT 1 FROM books WHERE slug=?', b.slug) || !uid(b.by)) continue;
      const r = run('INSERT INTO books(slug, user_id, kind, title, title_ro, description, description_ro, created_at) VALUES (?,?,?,?,?,?,?,?)',
        b.slug, uid(b.by), b.kind, b.title, b.title_ro, b.description, b.description_ro, b.date + ' 12:00:00');
      b.poems.forEach((ps, i) => { const p = q1('SELECT id FROM poems WHERE slug=?', ps); if (p) run('INSERT INTO book_poems(book_id, poem_id, position) VALUES (?,?,?)', r.lastInsertRowid, p.id, i); });
    }
    metaSet('seed_version', 2);
  });
}
seedV1();
seedV2();

/* v3 (audit 2026-12-06): no cash prizes or invented numbers on the public site.
   Sample prizes become things POETIO can actually give; sample counters go to zero; the two closed sample
   contests (fictional judges and winners) are removed. Sample accounts are labelled in the UI (see isSample). */
function seedV3() {
  if (Number(metaGet('seed_version') || 1) >= 3) return;
  tx(() => {
    run(`DELETE FROM contests WHERE slug IN ('autumn-leaves','city-voices')`);
    run(`UPDATE contests SET prize='Featured on the homepage + Premium', judge='POETIO', base_entries=0`);
    run('UPDATE poems SET base_likes=0');
    run('UPDATE poems SET views=0 WHERE user_id IN (SELECT id FROM users WHERE username IS NULL)');
    metaSet('seed_version', 3);
  });
}
seedV3();

/* v4 (2026-12-06): more classic poets and public-domain poems (EU rule: author died 1955 or earlier).
   Texts from Wikisource; the source URL of each poem is kept in seed-classics.json. Skips anything that already exists. */
function seedV4() {
  if (Number(metaGet('seed_version') || 1) >= 4) return;
  const C = JSON.parse(fs.readFileSync(SEED_CLASSICS, 'utf8'));
  tx(() => {
    for (const p of C.poets)
      if (!q1('SELECT 1 FROM users WHERE slug=?', p.id))
        run(`INSERT INTO users(slug, pen_name, famous, years, country, bio, bio_ro, created_at) VALUES (?,?,1,?,?,?,?,'2020-01-01 12:00:00')`, p.id, p.name, p.years, p.country, p.bio, p.bio_ro);
    for (const p of C.poems) {
      const u = q1('SELECT id FROM users WHERE slug=? AND famous=1', p.poet);
      if (!u || q1('SELECT 1 FROM poems WHERE slug=?', p.src)) continue;
      run('INSERT INTO poems(slug, user_id, title, body, category, form, lang, base_likes, views, created_at) VALUES (?,?,?,?,?,?,?,0,0,?)',
        p.src, u.id, p.title, p.body, p.category, p.form, p.lang, p.date + ' 12:00:00');
    }
    metaSet('seed_version', 4);
  });
}
seedV4();

/* v5 (2026-12-06): invented sample poets, two for every inhabited country, with two invented poems each.
   v6 (2026-12-06): two more per country (the file now holds four per country); poets already present are skipped,
   so the same function adds only the new ones to a site seeded with v5.
   They are ordinary sample members (no username, not famous, role member), so the UI labels them SAMPLE, they are not
   counted as real members, and they stay out of the sitemap and search engines. `node admin.js samples remove` deletes them. */
function seedSamples() {
  if (Number(metaGet('seed_version') || 1) >= 6) return;
  const list = JSON.parse(fs.readFileSync(SEED_SAMPLES, 'utf8'));
  // deterministic dates between 2025-01-01 and 2026-11-30, so a re-seed gives the same result
  let h = 2166136261; const rnd = () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return (h >>> 0) / 4294967296; };
  const START = Date.UTC(2025, 0, 1), END = Date.UTC(2026, 10, 30), DAY = 864e5;
  const stamp = ms => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
  tx(() => {
    for (const p of list) {
      if (q1('SELECT 1 FROM users WHERE pen_name=? AND country=?', p.name, p.country)) continue;
      const joined = START + Math.floor(rnd() * (END - START - 30 * DAY));
      const u = run(`INSERT INTO users(slug, pen_name, famous, country, bio, created_at) VALUES (?,?,0,?,?,?)`,
        uniqueSlug('users', p.name), p.name, p.country, p.bio, stamp(joined));
      for (const m of p.poems) {
        const at = joined + DAY + Math.floor(rnd() * (END - joined - DAY));
        run('INSERT INTO poems(slug, user_id, title, body, category, cats, form, lang, base_likes, views, created_at) VALUES (?,?,?,?,?,?,?,?,0,0,?)',
          uniqueSlug('poems', m.title), u.lastInsertRowid, m.title, m.body, m.category, `|${m.category}|`, m.form, p.lang || 'en', stamp(at));
      }
    }
    metaSet('seed_version', 6);
  });
}
db.exec(`
CREATE INDEX IF NOT EXISTS comments_user ON comments(user_id);
CREATE INDEX IF NOT EXISTS replies_user ON replies(user_id);
CREATE INDEX IF NOT EXISTS threads_user ON threads(user_id);
CREATE INDEX IF NOT EXISTS follows_followee ON follows(followee_id);
CREATE INDEX IF NOT EXISTS entries_poem ON entries(poem_id);
CREATE INDEX IF NOT EXISTS challenge_entries_poem ON challenge_entries(poem_id);
CREATE INDEX IF NOT EXISTS book_poems_poem ON book_poems(poem_id);
CREATE INDEX IF NOT EXISTS books_user ON books(user_id);
CREATE INDEX IF NOT EXISTS posts_user ON posts(user_id);
CREATE INDEX IF NOT EXISTS post_comments_post ON post_comments(post_id);
CREATE INDEX IF NOT EXISTS post_comments_user ON post_comments(user_id);
CREATE INDEX IF NOT EXISTS reports_user ON reports(user_id);
CREATE INDEX IF NOT EXISTS premium_requests_user ON premium_requests(user_id);
`);

/* notifications (in-site): someone commented on / liked your poem, followed you, replied in your topic,
   your poem won a contest, your Premium request was decided. actor_id NULL = the POETIO team. */
db.exec(`
CREATE TABLE IF NOT EXISTS notifications(
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  actor_id INTEGER REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, target TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '', extra TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')), read_at TEXT);
CREATE INDEX IF NOT EXISTS notifications_user ON notifications(user_id, read_at);
CREATE INDEX IF NOT EXISTS notifications_actor ON notifications(actor_id);
`);
function notify(to, actor, kind, target, title, extra) {
  if (!to || to === actor) return;
  const r = q1('SELECT username, banned, notify_comments, notify_replies FROM users WHERE id=?', to);
  if (!r || !r.username || r.banned) return;   // classic poets and sample members cannot sign in
  if ((kind === 'comment' && r.notify_comments === 0) || (kind === 'reply' && r.notify_replies === 0)) return;   // turned off in Profile & Settings
  // one unread notification per actor + kind + target: a second comment or a re-like refreshes it instead of piling up
  run('DELETE FROM notifications WHERE user_id=? AND actor_id IS ? AND kind=? AND target=? AND read_at IS NULL', to, actor || null, kind, String(target));
  run('INSERT INTO notifications(user_id, actor_id, kind, target, title, extra) VALUES (?,?,?,?,?,?)',
    to, actor || null, kind, String(target), title || '', extra ? JSON.stringify(extra) : null);
}
const unnotify = (to, actor, kind, target) =>
  run('DELETE FROM notifications WHERE user_id=? AND actor_id=? AND kind=? AND target=? AND read_at IS NULL', to, actor, kind, String(target));
const unreadCount = id => q1(`SELECT COUNT(*) n FROM notifications n LEFT JOIN users a ON a.id=n.actor_id
  WHERE n.user_id=? AND n.read_at IS NULL AND (a.id IS NULL OR a.banned=0)`, id).n;
setInterval(() => run("DELETE FROM notifications WHERE created_at < datetime('now','-180 days')"), 3600e3).unref();
/* profile photos: data/media/avatars/<slug>-<16 hex>.<ext>, served by the app (see serveAvatar) */
addCol('users', 'photo', 'TEXT');
addCol('users', 'email', 'TEXT');          // optional, never public; only to help the member recover the account
addCol('users', 'sec_q', 'TEXT');          // security question written by the member
addCol('users', 'sec_a_hash', 'TEXT');
addCol('users', 'notify_comments', 'INTEGER NOT NULL DEFAULT 1');   // in-site notification when someone comments on my poems
addCol('users', 'notify_replies', 'INTEGER NOT NULL DEFAULT 1');    // ... when someone replies in a forum topic I wrote in
addCol('users', 'hide_dir', 'INTEGER NOT NULL DEFAULT 0');          // 1 = not listed in the member directory (poet lists, home faces)
addCol('users', 'allow_comments', 'INTEGER NOT NULL DEFAULT 1');    // Premium: 0 = no new comments on my poems     // its answer, normalised (lower case, single spaces) and scrypt-hashed
// submission form (2026-12-06): extra categories, keywords, notes from the poet, "show first on my page"
addCol('poems', 'cats', 'TEXT');        // all chosen categories as |Love|Nature| (category = the first one)
addCol('poems', 'keywords', 'TEXT');    // comma-separated, at most 7
addCol('poems', 'notes', 'TEXT');
addCol('poems', 'pinned', 'INTEGER NOT NULL DEFAULT 0');
addCol('poems', 'featured_at', 'TEXT');
addCol('poems', 'lines', 'INTEGER');      // non-empty lines, for the length filters of the poem search   // when an editor recommended it (Recommended Poems page shows the newest first)
const AVATAR_DIR = path.join(DATA_DIR, 'media', 'avatars');
fs.mkdirSync(AVATAR_DIR, { recursive: true, mode: 0o700 });
const AVATAR_RE = /^[a-z0-9_-]{1,60}-[a-f0-9]{16}\.(jpg|png|webp)$/;
const AVATAR_MAX = 600 * 1024;
const photoUrl = u => (u && u.photo && !u.banned ? '/media/avatars/' + u.photo : null);
function dropPhotoFile(name) { if (name && AVATAR_RE.test(name)) fs.rm(path.join(AVATAR_DIR, name), { force: true }, () => {}); }

/* tell the authors of newly announced contest winners (only poems that were not winners before) */
function notifyWinners(contest, oldJson, newJson) {
  const before = new Set(oldJson ? JSON.parse(oldJson) : []);
  (newJson ? JSON.parse(newJson) : []).forEach((slug, i) => {
    if (before.has(slug)) return;
    const p = q1('SELECT user_id, slug, title FROM poems WHERE slug=?', slug);
    if (p) notify(p.user_id, null, 'contest_win', contest.slug, contest.title, { place: i + 1, poem: p.slug, poem_title: p.title, title_ro: contest.title_ro || null });
  });
}

/* weekly challenge: if no challenge covers today, create one for the current ISO week from the prompt list */
function mondayOf(d) { const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x; }
function ensureWeekly() {
  const t = today();
  if (q1('SELECT 1 FROM challenges WHERE starts<=? AND ends>=?', t, t)) return;
  const mon = mondayOf(new Date(t + 'T00:00:00Z')), sun = new Date(mon.getTime() + 6 * 864e5);
  const idx = Math.floor(mon.getTime() / (7 * 864e5)) % SEED2.prompts.length;
  const [title, title_ro, prompt, prompt_ro] = SEED2.prompts[idx];
  run('INSERT INTO challenges(title, title_ro, prompt, prompt_ro, starts, ends) VALUES (?,?,?,?,?,?)', title, title_ro, prompt, prompt_ro, mon.toISOString().slice(0, 10), sun.toISOString().slice(0, 10));
}

/* ================================================================== helpers */
/* Errors carry an English template + params so the client can translate them. */
class HttpError extends Error {
  constructor(status, key, params) { super(fill(key, params)); this.status = status; this.key = key; this.params = params || null; }
}
function fill(s, p) { return p ? String(s).replace(/\{(\w+)\}/g, (m, k) => (k in p ? p[k] : m)) : s; }
const bad = (k, p) => new HttpError(400, k, p);
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: SITE_TZ });   // YYYY-MM-DD in the site's calendar
const slugify = s => String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'item';
const sha256 = s => crypto.createHash('sha256').update(s).digest('hex');
function uniqueSlug(table, base) {
  let s = slugify(base);
  while (q1(`SELECT 1 FROM ${table} WHERE slug=?`, s)) s = slugify(base) + '-' + crypto.randomBytes(3).toString('hex');
  return s;
}

function penName(v) {
  const s = text(v, 'Pen name', { required: true, min: 2, max: 40 });
  if (/[<>]/.test(s)) throw bad('Pen name cannot contain < or >.');
  return s;
}
function text(v, name, { max, min = 0, required = false, multiline = false } = {}) {
  let s = v == null ? '' : String(v);
  s = multiline ? s.replace(/\r\n?/g, '\n').replace(/\s+$/, '') : s.replace(/\s+/g, ' ').trim();
  s = s.replace(multiline ? /[\u0000-\u0008\u000B-\u001F\u007F]/g : /[\u0000-\u001F\u007F]/g, '');
  if (required && !s.trim()) throw bad('{field} is required.', { field: name });
  if (s.trim() && s.length < min) throw bad('{field} must be at least {n} characters.', { field: name, n: min });
  if (max && s.length > max) throw bad('{field} must be at most {n} characters.', { field: name, n: max });
  return s;
}
const optText = (v, name, opts) => { const s = text(v, name, opts); return s.trim() ? s : null; };
function isoDate(v, name) {
  const s = String(v || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || isNaN(Date.parse(s + 'T00:00:00Z'))) throw bad('{field} must be a valid date.', { field: name });
  return s;
}
const lineCount = body => body.split('\n').filter(l => l.trim()).length;
const bool = v => v === true || v === 1 || v === '1' || v === 'true';

/* rate limiter */
const hits = new Map();
function limit(key, max, windowMs) {
  const now = Date.now(), arr = (hits.get(key) || []).filter(t => now - t < windowMs);
  if (arr.length >= max) throw new HttpError(429, 'Too many requests, please slow down and try again later.');
  arr.push(now); hits.set(key, arr);
}
setInterval(() => { const now = Date.now(); for (const [k, a] of hits) if (!a.some(t => now - t < 3600e3)) hits.delete(k); }, 600e3).unref();
setInterval(() => run('DELETE FROM sessions WHERE expires_at < ?', Date.now()), 3600e3).unref();

/* passwords */
async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(pw, salt, 64);
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}
const DUMMY_HASH = 'scrypt$' + crypto.randomBytes(16).toString('base64') + '$' + crypto.randomBytes(64).toString('base64');
async function checkPassword(pw, stored) {
  const [, salt, hash] = String(stored || DUMMY_HASH).split('$');
  const key = await scrypt(pw, Buffer.from(salt, 'base64'), 64);
  const want = Buffer.from(hash, 'base64');
  return want.length === key.length && crypto.timingSafeEqual(key, want) && !!stored;
}

/* sessions & roles */
function cookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) { try { out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); } catch { /* ignore bad cookie */ } }
  }
  return out;
}
function sessionCookie(req, value, maxAge) {
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  return `pn_sid=${value}; Path=/; HttpOnly; SameSite=Lax${maxAge == null ? '' : `; Max-Age=${maxAge}`}${secure}`;
}
/* remember=false: the cookie ends when the browser closes and the session lasts at most one day */
function startSession(req, res, userId, remember = true) {
  const token = crypto.randomBytes(32).toString('base64url');
  run('INSERT INTO sessions(token_hash, user_id, expires_at) VALUES (?,?,?)', sha256(token), userId, Date.now() + (remember ? SESSION_DAYS : 1) * 864e5);
  res.setHeader('Set-Cookie', sessionCookie(req, token, remember ? SESSION_DAYS * 86400 : null));
}
function currentUser(req) {
  const t = cookies(req).pn_sid; if (!t) return null;
  return q1('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?', sha256(t), Date.now()) || null;
}
const isStaff = u => !!u && (u.role === 'editor' || u.role === 'admin');
/* sample (demo) members created by the seed: no login, not classic poets, not the staff account */
const isSample = u => !!u && !u.username && !u.famous && u.role === 'member';
const SAMPLE_SQL = a => `(${a}.username IS NULL AND ${a}.famous=0 AND ${a}.role='member')`;
const REAL_MEMBERS_SQL = "SELECT COUNT(*) n FROM users WHERE username IS NOT NULL AND famous=0 AND banned=0";
const isAdmin = u => !!u && u.role === 'admin';
/* content of banned members is hidden from the public (staff still see it where noted) */
const NOT_BANNED = col => `${col} NOT IN (SELECT id FROM users WHERE banned=1)`;
const REPLY_COUNT = `(SELECT COUNT(*) FROM replies r WHERE r.thread_id=t.id AND ${NOT_BANNED('r.user_id')})`;
function needUser(ctx) {
  if (!ctx.user) throw new HttpError(401, 'Please sign in first.');
  if (ctx.user.banned) throw new HttpError(403, 'Your account is suspended.');
  return ctx.user;
}
function needStaff(ctx) { const u = needUser(ctx); if (!isStaff(u)) throw new HttpError(403, 'Editors and admins only.'); return u; }
function needAdmin(ctx) { const u = needUser(ctx); if (!isAdmin(u)) throw new HttpError(403, 'Admins only.'); return u; }
const publicUser = u => u && ({
  id: u.slug, username: u.username, name: u.pen_name, country: u.country, bio: u.bio,
  joined: u.created_at.slice(0, 10), role: u.role, premium: !!u.premium, banned: !!u.banned, photo: photoUrl(u),
});

/* ================================================================== poems */
const POEM_COLS = `p.id AS _id, p.user_id AS _uid, p.slug AS id, p.title, p.body, p.category, p.form, p.lang, p.featured,
  p.cats AS _cats, p.keywords AS _kw, p.notes, p.pinned, p.lines, CASE WHEN u.banned=0 THEN u.photo END AS _photo,
  substr(p.created_at,1,10) AS date, p.views,
  u.slug AS poet, u.pen_name AS poet_name, u.famous, u.years, u.premium AS poet_premium, ${SAMPLE_SQL('u')} AS poet_sample,
  p.base_likes + (SELECT COUNT(*) FROM likes l WHERE l.poem_id=p.id) AS likes,
  (SELECT COUNT(*) FROM comments c WHERE c.poem_id=p.id AND c.user_id NOT IN (SELECT id FROM users WHERE banned=1)) AS comments,
  EXISTS(SELECT 1 FROM likes l WHERE l.poem_id=p.id AND l.user_id=?) AS liked,
  (p.user_id=?) AS mine`;
const LIKES_EXPR = `(p.base_likes + (SELECT COUNT(*) FROM likes l WHERE l.poem_id=p.id))`;
/* Poems may use <b>, <i> and <center> (the only markup allowed; everything else is shown as text).
   poemFormat() checks that the tags are closed and nested; plainPoem() removes them for snippets and word lists. */
const FMT_RE = /<(\/?)(b|i|center)>/gi;
function poemFormat(body) {
  const open = [];
  for (const m of body.matchAll(FMT_RE)) {
    const tag = m[2].toLowerCase();
    if (!m[1]) { if (open.includes(tag)) throw bad('The bold, italic or center marks in the poem are not closed correctly.'); open.push(tag); }
    else if (open.pop() !== tag) throw bad('The bold, italic or center marks in the poem are not closed correctly.');
  }
  if (open.length) throw bad('The bold, italic or center marks in the poem are not closed correctly.');
  return body.replace(FMT_RE, (m, c, tag) => `<${c}${tag.toLowerCase()}>`).replace(/<(b|i|center)><\/\1>/g, '');
}
const plainPoem = s => String(s).replace(/<\/?(?:b|i|center)>/g, '');
function clip(body, n = 14) { const l = body.split('\n'); return l.length > n ? l.slice(0, n).join('\n') + '\n…' : body; }
function poemOut(r, full = false) {
  if (!r) return r;
  const { _id, _uid, _cats, _kw, _photo, ...o } = r;
  o.poet_photo = _photo ? '/media/avatars/' + _photo : null;
  for (const k of ['famous', 'liked', 'mine', 'featured', 'pinned', 'poet_premium', 'poet_sample']) o[k] = !!o[k];
  o.categories = _cats ? _cats.split('|').filter(Boolean) : [o.category];
  o.keywords = _kw ? _kw.split(',') : [];
  if (!full) { o.body = clip(o.body); delete o.notes; }
  return o;
}
const noBody = ({ body, ...p }) => p;
const likeEsc = s => '%' + s.replace(/[\\%_]/g, m => '\\' + m) + '%';

function listPoems(uid, f = {}, x = {}) {
  const where = [], args = [];
  if (x.likedBy) { where.push('p.id IN (SELECT poem_id FROM likes WHERE user_id=?)'); args.push(x.likedBy); }   // My Favorite Poems
  if (x.favoritedOf) { where.push('p.user_id=? AND EXISTS(SELECT 1 FROM likes l WHERE l.poem_id=p.id AND l.user_id<>p.user_id)'); args.push(x.favoritedOf); }   // my poems other members liked
  if (!f.includeBanned) where.push('u.banned=0');
  if (f.type === 'member') where.push('u.famous=0');
  if (f.type === 'famous') where.push('u.famous=1');
  if (f.cat) { where.push(`(p.category=? OR p.cats LIKE ? ESCAPE '\\')`); args.push(f.cat, likeEsc('|' + f.cat + '|')); }
  if (f.form) { where.push('p.form=?'); args.push(f.form); }
  if (f.lang) { where.push('p.lang=?'); args.push(f.lang); }
  if (f.poet) { where.push('u.slug=?'); args.push(f.poet); }
  if (f.exclude) { where.push('p.slug<>?'); args.push(f.exclude); }
  if (bool(f.featured) || f.sort === 'featured' || f.sort === 'recommended') where.push('p.featured=1');
  if (bool(f.following)) { where.push('p.user_id IN (SELECT followee_id FROM follows WHERE follower_id=?)'); args.push(uid); }
  const minl = parseInt(f.minl, 10), maxl = parseInt(f.maxl, 10);
  if (minl > 0) { where.push('p.lines>=?'); args.push(minl); }
  if (maxl > 0) { where.push('p.lines<=?'); args.push(maxl); }
  if (f.q) {
    // mode: exact = the whole phrase; all = every word somewhere (default); any = at least one word
    const q = String(f.q).trim().slice(0, 100);
    const words = f.mode === 'exact' ? [q] : [...new Set(q.split(/\s+/).filter(Boolean))].slice(0, 8);
    const one = `(p.title LIKE ? ESCAPE '\\' OR p.body LIKE ? ESCAPE '\\' OR u.pen_name LIKE ? ESCAPE '\\' OR p.category LIKE ? ESCAPE '\\' OR p.form LIKE ? ESCAPE '\\' OR p.keywords LIKE ? ESCAPE '\\')`;
    if (words.length) {
      where.push('(' + words.map(() => one).join(f.mode === 'any' ? ' OR ' : ' AND ') + ')');
      for (const w of words) { const l = likeEsc(w); args.push(l, l, l, l, l, l); }
    }
  }
  const W = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const order = f.sort === 'recommended' ? 'p.featured_at IS NULL, p.featured_at DESC, p.created_at DESC, p.id DESC'   // newest recommendations first
    : f.sort === 'short' ? 'p.lines, p.id DESC' : f.sort === 'long' ? 'p.lines DESC, p.id DESC' : f.sort === 'random' ? 'RANDOM()'
    : f.sort === 'liked' ? `${LIKES_EXPR} DESC, p.id DESC` : f.sort === 'title' ? 'p.title COLLATE NOCASE' : f.sort === 'views' ? 'p.views DESC'
    : (f.poet ? 'p.pinned DESC, ' : '') + 'p.created_at DESC, p.id DESC';   // on a poet's own list, poems they chose to show first
  const lim = Math.min(Math.max(parseInt(f.limit, 10) || 24, 1), 60), offset = Math.max(parseInt(f.offset, 10) || 0, 0);
  const total = q1(`SELECT COUNT(*) n FROM poems p JOIN users u ON u.id=p.user_id ${W}`, ...args).n;
  const items = qa(`SELECT ${POEM_COLS} FROM poems p JOIN users u ON u.id=p.user_id ${W} ORDER BY ${order} LIMIT ? OFFSET ?`, uid, uid, ...args, lim, offset).map(r => poemOut(r, bool(f.full)));
  return { items, total };
}
const poemRaw = (uid, slug) => q1(`SELECT ${POEM_COLS} FROM poems p JOIN users u ON u.id=p.user_id WHERE p.slug=?`, uid, uid, slug);
const poemById = (uid, id) => q1(`SELECT ${POEM_COLS} FROM poems p JOIN users u ON u.id=p.user_id WHERE p.id=?`, uid, uid, id);

function poetOut(u) {
  return {
    id: u.slug, name: u.pen_name, famous: !!u.famous, years: u.years, country: u.country, bio: u.bio, bio_ro: u.bio_ro || null,
    joined: u.created_at.slice(0, 10), role: u.role, premium: !!u.premium, sample: isSample(u), photo: photoUrl(u),
    poems: q1('SELECT COUNT(*) n FROM poems WHERE user_id=?', u.id).n,
  };
}

/* ================================================================== contests & challenges */
function contestStatus(c) { const t = today(); return t < c.opens ? 'soon' : t > c.deadline ? 'closed' : 'open'; }
function contestOut(c) {
  return {
    id: c.slug, title: c.title, title_ro: c.title_ro, desc: c.description, desc_ro: c.description_ro,
    opens: c.opens, deadline: c.deadline, prize: c.prize, judge: c.judge, forms: c.forms, maxLines: c.max_lines,
    status: contestStatus(c), entries: c.base_entries + q1('SELECT COUNT(*) n FROM entries WHERE contest_id=?', c.id).n,
  };
}
function contestAllowsForm(c, form) {
  if (/any form/i.test(c.forms)) return true;
  return c.forms.split(',').map(s => s.trim().toLowerCase()).includes(String(form).toLowerCase());
}
function enterContest(user, contest, poem) {
  if (contestStatus(contest) !== 'open') throw bad('This contest is not open for entries.');
  if (poem.user_id !== user.id) throw new HttpError(403, 'You can only enter your own poems.');
  if (lineCount(plainPoem(poem.body)) > contest.max_lines) throw bad('This contest allows at most {n} lines.', { n: contest.max_lines });
  if (!contestAllowsForm(contest, poem.form)) throw bad('This contest only accepts: {forms}.', { forms: contest.forms });
  if (q1('SELECT 1 FROM entries WHERE contest_id=? AND user_id=?', contest.id, user.id)) throw new HttpError(409, 'You have already entered this contest (one entry per member).');
  run('INSERT INTO entries(contest_id, user_id, poem_id) VALUES (?,?,?)', contest.id, user.id, poem.id);
}
function challengeStatus(c) { const t = today(); return t < c.starts ? 'soon' : t > c.ends ? 'closed' : 'open'; }
function challengeOut(c) {
  return {
    id: c.id, title: c.title, title_ro: c.title_ro, prompt: c.prompt, prompt_ro: c.prompt_ro, starts: c.starts, ends: c.ends,
    status: challengeStatus(c), entries: q1('SELECT COUNT(*) n FROM challenge_entries WHERE challenge_id=?', c.id).n,
  };
}
function currentChallenge() { ensureWeekly(); const t = today(); const c = q1('SELECT * FROM challenges WHERE starts<=? AND ends>=? ORDER BY starts DESC, id DESC', t, t); return c ? challengeOut(c) : null; }
function enterChallenge(user, ch, poem) {
  if (challengeStatus(ch) !== 'open') throw bad('This challenge is not open.');
  if (poem.user_id !== user.id) throw new HttpError(403, 'You can only enter your own poems.');
  if (q1('SELECT 1 FROM challenge_entries WHERE challenge_id=? AND user_id=?', ch.id, user.id)) throw new HttpError(409, 'You have already answered this challenge.');
  run('INSERT INTO challenge_entries(challenge_id, user_id, poem_id) VALUES (?,?,?)', ch.id, user.id, poem.id);
}

/* ================================================================== routes */
const routes = [];
const route = (method, pattern, fn, opts = {}) => routes.push({ method, re: new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), fn, maxBody: opts.maxBody || MAX_BODY });

route('GET', '/api/health', () => ({ ok: true }));

/* ---------- auth ---------- */
route('GET', '/api/me', ({ user }) => ({ user: publicUser(user), unread: user ? unreadCount(user.id) : 0,
  recovery: user ? { email: user.email || '', question: user.sec_q || '' } : null, settings: user ? settingsOut(user) : null }));
const settingsOut = u => ({ notifyComments: u.notify_comments !== 0, notifyReplies: u.notify_replies !== 0,
  showInDirectory: u.hide_dir !== 1, allowComments: u.allow_comments !== 0 });
const commentsClosed = u => !!(u && u.premium && u.allow_comments === 0);   // a Premium feature: lapses with Premium

/* account recovery helpers */
const secAnswer = v => String(v == null ? '' : v).normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
function recoveryFields(b, required) {
  const email = text(b.email, 'E-mail', { max: 120 });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad('{field} must be a valid address.', { field: 'E-mail' });
  const question = text(b.question, 'Security question', { required, min: 5, max: 120 });
  const answer = secAnswer(b.answer);
  if (required && !answer) throw bad('{field} is required.', { field: 'Security question answer' });
  if (answer && (answer.length < 2 || answer.length > 80)) throw bad('The answer must be 2–80 characters.');
  return { email, question, answer };
}

/* the "What does 2+7 equal?" question of the sign-up form: the answer travels only inside an HMAC, checked here */
const CHALLENGE_KEY = crypto.randomBytes(32);
const challengeMac = (exp, nonce, sum) => crypto.createHmac('sha256', CHALLENGE_KEY).update(`${exp}.${nonce}.${sum}`).digest('base64url');
route('GET', '/api/register/challenge', () => {
  const a = 1 + crypto.randomInt(9), b = 1 + crypto.randomInt(9), exp = Date.now() + 3 * 3600e3, nonce = crypto.randomBytes(9).toString('base64url');
  return { question: `${a}+${b}`, token: `${exp}.${nonce}.${challengeMac(exp, nonce, a + b)}` };
});
function checkChallenge(token, answer) {
  const [exp, nonce, mac] = String(token || '').split('.');
  const sum = parseInt(String(answer || '').trim(), 10);
  if (!mac || !(Number(exp) > Date.now()) || !Number.isInteger(sum)) throw bad('Please answer the math question.');
  const want = Buffer.from(challengeMac(exp, nonce, sum)), got = Buffer.from(mac);
  if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) throw bad('The answer to the math question is wrong.');
}

route('POST', '/api/register', async ({ req, res, body, ip }) => {
  limit('reg:' + ip, 5, 3600e3);
  if (String(body.website || '')) throw bad('Registration failed, please try again.');   // honeypot: only bots fill it
  if (!(Number(body.elapsed) >= 3000)) throw bad('Please take a moment to fill in the form, then try again.');
  const username = text(body.username, 'Username', { required: true, max: 24 });
  if (!/^[A-Za-z0-9_]{3,24}$/.test(username)) throw bad('Username must be 3–24 letters, numbers or underscores.');
  const name = String(body.name || '').trim() ? penName(body.name) : username;
  const password = String(body.password || '');
  if (password.length < 8 || password.length > 200) throw bad('Password must be 8–200 characters.');
  if (body.password2 != null && String(body.password2) !== password) throw bad('The two passwords are not the same.');
  const country = text(body.country, 'Country', { max: 40 });
  const bio = text(body.bio, 'Bio', { max: 300 });
  const rec = recoveryFields(body, true);
  if (body.email2 != null && text(body.email2, 'E-mail', { max: 120 }) !== rec.email) throw bad('The two e-mail addresses are not the same.');
  checkChallenge(body.challenge, body.challengeAnswer);
  if (!bool(body.accept)) throw bad('Please confirm that you are at least 16 and accept the Terms and the Privacy Policy.');
  if (q1('SELECT 1 FROM users WHERE username=? OR slug=?', username, username.toLowerCase())) throw new HttpError(409, 'That username is taken.');
  const hash = await hashPassword(password), aHash = await hashPassword(rec.answer);
  const r = run('INSERT INTO users(slug, username, pen_name, password_hash, country, bio, email, sec_q, sec_a_hash) VALUES (?,?,?,?,?,?,?,?,?)',
    username.toLowerCase(), username, name, hash, country, bio, rec.email || null, rec.question, aHash);
  startSession(req, res, Number(r.lastInsertRowid));
  return { user: publicUser(q1('SELECT * FROM users WHERE id=?', r.lastInsertRowid)) };
});

const LOGIN_FAILS = 7, LOGIN_LOCK_MS = 900e3;
route('POST', '/api/login', async ({ req, res, body, ip }) => {
  limit('login:' + ip, 20, 900e3);
  const username = String(body.username || '').trim(), password = String(body.password || '');
  const u = username ? q1('SELECT * FROM users WHERE username=?', username) : null;
  const failKey = 'loginfail:' + (u ? u.id : '');
  const fails = u ? (hits.get(failKey) || []).filter(t => Date.now() - t < LOGIN_LOCK_MS) : [];
  if (fails.length >= LOGIN_FAILS) throw new HttpError(429, 'This account is locked for 15 minutes after {n} failed sign-in attempts.', { n: LOGIN_FAILS });
  const ok = await checkPassword(password, u && u.password_hash);
  if (!u || !ok) {
    if (u) { fails.push(Date.now()); hits.set(failKey, fails); }
    throw new HttpError(401, 'Wrong username or password.');
  }
  if (u.banned) throw new HttpError(403, 'Your account is suspended.');
  hits.delete(failKey);
  startSession(req, res, u.id, body.remember !== false);
  return { user: publicUser(u) };
});

/* forgotten password: the member answers their security question and chooses a new password */
route('POST', '/api/recover/question', ({ body, ip }) => {
  limit('recq:' + ip, 30, 900e3);
  const u = q1('SELECT * FROM users WHERE username=?', String(body.username || '').trim());
  if (!u || u.banned) throw new HttpError(404, 'No account with that user name.');
  if (!u.sec_q || !u.sec_a_hash) throw new HttpError(409, 'This account has no security question. Please write to us through the contact form.');
  return { question: u.sec_q };
});
route('POST', '/api/recover', async ({ req, res, body, ip }) => {
  limit('rec:' + ip, 20, 900e3);
  const u = q1('SELECT * FROM users WHERE username=?', String(body.username || '').trim());
  if (!u || u.banned || !u.sec_a_hash) throw new HttpError(404, 'No account with that user name.');
  const failKey = 'loginfail:' + u.id;   // wrong answers and wrong passwords share the 7-attempt lock
  const fails = (hits.get(failKey) || []).filter(t => Date.now() - t < LOGIN_LOCK_MS);
  if (fails.length >= LOGIN_FAILS) throw new HttpError(429, 'This account is locked for 15 minutes after {n} failed sign-in attempts.', { n: LOGIN_FAILS });
  const pw = String(body.password || '');
  if (pw.length < 8 || pw.length > 200) throw bad('Password must be 8–200 characters.');
  if (!(await checkPassword(secAnswer(body.answer), u.sec_a_hash))) {
    fails.push(Date.now()); hits.set(failKey, fails);
    throw new HttpError(403, 'The answer is wrong.');
  }
  hits.delete(failKey);
  run('UPDATE users SET password_hash=? WHERE id=?', await hashPassword(pw), u.id);
  run('DELETE FROM sessions WHERE user_id=?', u.id);
  startSession(req, res, u.id, true);
  return { user: publicUser(q1('SELECT * FROM users WHERE id=?', u.id)) };
});

route('POST', '/api/logout', ({ req, res }) => {
  const t = cookies(req).pn_sid; if (t) run('DELETE FROM sessions WHERE token_hash=?', sha256(t));
  res.setHeader('Set-Cookie', sessionCookie(req, '', 0));
  return { ok: true };
});

route('PUT', '/api/me', (ctx) => {
  const u = needUser(ctx), b = ctx.body;
  const name = penName(b.name);
  run('UPDATE users SET pen_name=?, country=?, bio=? WHERE id=?', name, text(b.country, 'Country', { max: 40 }), text(b.bio, 'Bio', { max: 300 }), u.id);
  const st = b.settings;
  if (st && typeof st === 'object') {
    const yes = (v, cur) => v === undefined ? cur : (bool(v) ? 1 : 0);
    run('UPDATE users SET notify_comments=?, notify_replies=?, hide_dir=? WHERE id=?',
      yes(st.notifyComments, u.notify_comments), yes(st.notifyReplies, u.notify_replies), st.showInDirectory === undefined ? u.hide_dir : (bool(st.showInDirectory) ? 0 : 1), u.id);
    if (st.allowComments !== undefined && (u.premium || isStaff(u))) run('UPDATE users SET allow_comments=? WHERE id=?', bool(st.allowComments) ? 1 : 0, u.id);
  }
  const nu = q1('SELECT * FROM users WHERE id=?', u.id);
  return { user: publicUser(nu), settings: settingsOut(nu) };
});

route('PUT', '/api/me/recovery', async (ctx) => {
  const u = needUser(ctx);
  limit('pw:' + u.id, 10, 900e3);
  if (!(await checkPassword(String(ctx.body.current || ''), u.password_hash))) throw new HttpError(403, 'Current password is wrong.');
  const rec = recoveryFields(ctx.body, !u.sec_a_hash);
  if (rec.question && !rec.answer && rec.question !== u.sec_q) throw bad('{field} is required.', { field: 'Security question answer' });
  if (rec.question && rec.answer) run('UPDATE users SET sec_q=?, sec_a_hash=? WHERE id=?', rec.question, await hashPassword(rec.answer), u.id);
  run('UPDATE users SET email=? WHERE id=?', rec.email || null, u.id);
  const v = q1('SELECT email, sec_q FROM users WHERE id=?', u.id);
  return { recovery: { email: v.email || '', question: v.sec_q || '' } };
});

route('PUT', '/api/me/password', async (ctx) => {
  const u = needUser(ctx);
  limit('pw:' + u.id, 10, 900e3);
  if (!(await checkPassword(String(ctx.body.current || ''), u.password_hash))) throw new HttpError(403, 'Current password is wrong.');
  const pw = String(ctx.body.password || '');
  if (pw.length < 8 || pw.length > 200) throw bad('Password must be 8–200 characters.');
  run('UPDATE users SET password_hash=? WHERE id=?', await hashPassword(pw), u.id);
  run('DELETE FROM sessions WHERE user_id=? AND token_hash<>?', u.id, sha256(cookies(ctx.req).pn_sid || ''));
  return { ok: true };
});

/* profile photo: the browser resizes the picture and sends it as a data: URL (JPEG, PNG or WebP, at most 600 KB) */
const MAGIC = { jpg: b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff, png: b => b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
  webp: b => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP' };
route('PUT', '/api/me/photo', (ctx) => {
  const u = needUser(ctx);
  limit('photo:' + u.id, 20, 3600e3);
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(ctx.body.data || ''));
  if (!m) throw bad('Choose a JPG, PNG or WebP image.');
  const ext = m[1] === 'jpeg' ? 'jpg' : m[1], buf = Buffer.from(m[2], 'base64');
  if (buf.length > AVATAR_MAX) throw new HttpError(413, 'That image is too large.');
  if (buf.length < 100 || !MAGIC[ext](buf)) throw bad('Choose a JPG, PNG or WebP image.');
  const name = `${u.slug.replace(/[^a-z0-9_-]/g, '').slice(0, 60) || 'user'}-${crypto.randomBytes(8).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(AVATAR_DIR, name), buf, { mode: 0o600 });
  run('UPDATE users SET photo=? WHERE id=?', name, u.id);
  dropPhotoFile(u.photo);
  return { user: publicUser(q1('SELECT * FROM users WHERE id=?', u.id)) };
}, { maxBody: 900 * 1024 });
route('DELETE', '/api/me/photo', (ctx) => {
  const u = needUser(ctx);
  run('UPDATE users SET photo=NULL WHERE id=?', u.id);
  dropPhotoFile(u.photo);
  return { user: publicUser(q1('SELECT * FROM users WHERE id=?', u.id)) };
});

/* GDPR: download everything we hold about you, or delete the account and everything you posted */
route('GET', '/api/me/export', (ctx) => {
  const u = needUser(ctx), id = u.id;
  const { password_hash, ...profile } = q1('SELECT * FROM users WHERE id=?', id);
  ctx.res.setHeader('Content-Disposition', `attachment; filename="poetio-${u.slug}-${today()}.json"`);
  return {
    exported_at: new Date().toISOString(), site: 'POETIO (contabo.space)',
    profile: { ...profile, sec_a_hash: undefined, security_answer: profile.sec_a_hash ? '(stored only as a scrypt hash)' : null, password: password_hash ? '(stored only as a scrypt hash)' : null },
    poems: qa('SELECT slug, title, body, category, form, lang, views, created_at, updated_at FROM poems WHERE user_id=?', id),
    comments: qa('SELECT p.slug AS poem, c.body, c.created_at FROM comments c JOIN poems p ON p.id=c.poem_id WHERE c.user_id=?', id),
    blog_comments: qa('SELECT p.slug AS post, c.body, c.created_at FROM post_comments c JOIN posts p ON p.id=c.post_id WHERE c.user_id=?', id),
    forum_topics: qa('SELECT id, category, title, body, created_at FROM threads WHERE user_id=?', id),
    forum_replies: qa('SELECT thread_id, body, created_at FROM replies WHERE user_id=?', id),
    books: qa('SELECT id, slug, kind, title, title_ro, description, description_ro, created_at FROM books WHERE user_id=?', id)
      .map(b => ({ ...b, poems: qa('SELECT p.slug FROM book_poems bp JOIN poems p ON p.id=bp.poem_id WHERE bp.book_id=? ORDER BY bp.position', b.id).map(r => r.slug) })),
    likes: qa('SELECT p.slug FROM likes l JOIN poems p ON p.id=l.poem_id WHERE l.user_id=?', id).map(r => r.slug),
    following: qa('SELECT u.slug FROM follows f JOIN users u ON u.id=f.followee_id WHERE f.follower_id=?', id).map(r => r.slug),
    followers: qa('SELECT u.slug FROM follows f JOIN users u ON u.id=f.follower_id WHERE f.followee_id=?', id).map(r => r.slug),
    contest_entries: qa('SELECT c.slug AS contest, p.slug AS poem, e.created_at FROM entries e JOIN contests c ON c.id=e.contest_id JOIN poems p ON p.id=e.poem_id WHERE e.user_id=?', id),
    challenge_entries: qa('SELECT e.challenge_id, p.slug AS poem, e.created_at FROM challenge_entries e JOIN poems p ON p.id=e.poem_id WHERE e.user_id=?', id),
    reports_filed: qa('SELECT kind, target, reason, created_at FROM reports WHERE user_id=?', id),
    premium_requests: qa('SELECT message, status, created_at, decided_at FROM premium_requests WHERE user_id=?', id),
    contact_messages: qa('SELECT name, email, message, created_at FROM contact_messages WHERE user_id=?', id),
    notifications: qa('SELECT kind, target, title, created_at, read_at FROM notifications WHERE user_id=? ORDER BY id', id),
  };
});
route('DELETE', '/api/me', async (ctx) => {
  const u = needUser(ctx);
  limit('del:' + u.id, 10, 900e3);
  if (!(await checkPassword(String(ctx.body.password || ''), u.password_hash))) throw new HttpError(403, 'Current password is wrong.');
  if (u.role === 'admin' && !q1("SELECT 1 FROM users WHERE role='admin' AND id<>? AND password_hash IS NOT NULL AND banned=0", u.id))
    throw bad('You are the only admin. Make another member admin before deleting your account.');
  dropPhotoFile(u.photo);
  run('DELETE FROM users WHERE id=?', u.id);   // ON DELETE CASCADE removes poems, comments, topics, books, likes, follows, sessions…
  corpus = null;
  ctx.res.setHeader('Set-Cookie', sessionCookie(ctx.req, '', 0));
  return { ok: true };
});
route('POST', '/api/contact', (ctx) => {
  limit('contact:' + ctx.ip, 5, 3600e3);
  const b = ctx.body;
  if (String(b.website || '')) return { ok: true };   // honeypot: bots fill every field
  const name = text(b.name, 'Name', { required: true, max: 80 });
  const email = text(b.email, 'E-mail', { max: 120 });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad('{field} must be a valid address.', { field: 'E-mail' });
  const message = text(b.message, 'Message', { required: true, min: 10, max: 5000, multiline: true });
  run('INSERT INTO contact_messages(user_id, name, email, message) VALUES (?,?,?,?)', ctx.user ? ctx.user.id : null, name, email, message);
  return { ok: true };
});

/* ---------- home & sidebar ---------- */
route('GET', '/api/home', ({ uid }) => {
  const cand = qa(`SELECT p.id FROM poems p JOIN users u ON u.id=p.user_id WHERE u.famous=1 OR p.featured=1 ORDER BY p.id`);
  const day = Math.floor(Date.now() / 864e5);
  const potd = cand.length ? poemOut(poemById(uid, cand[day % cand.length].id), true) : null;
  return {
    stats: {
      poems: q1('SELECT COUNT(*) n FROM poems').n,
      members: q1(REAL_MEMBERS_SQL).n,
      contests: qa('SELECT * FROM contests').filter(c => contestStatus(c) !== 'closed').length,
      books: q1('SELECT COUNT(*) n FROM books').n,
    },
    potd,
    challenge: currentChallenge(),
    featured: listPoems(uid, { featured: 1, limit: 6 }).items,
    newMember: listPoems(uid, { type: 'member', limit: 6 }).items,
    famousPoets: qa('SELECT * FROM users WHERE famous=1 ORDER BY id LIMIT 6').map(poetOut),
    threads: qa(`SELECT t.id, t.title, t.category, u.pen_name AS name, substr(t.last_at,1,10) AS last,
        ${REPLY_COUNT} AS replies FROM threads t JOIN users u ON u.id=t.user_id WHERE u.banned=0 ORDER BY t.last_at DESC LIMIT 5`),
    posts: qa('SELECT slug AS id, title, title_ro, substr(created_at,1,10) AS date FROM posts ORDER BY created_at DESC LIMIT 3'),
    // members with a profile photo first, then the other members, then classic poets
    faces: qa('SELECT slug, pen_name, photo, banned FROM users WHERE banned=0 AND hide_dir=0 ORDER BY photo IS NULL, famous, created_at DESC, id DESC LIMIT 28')
      .map(u => ({ id: u.slug, name: u.pen_name, photo: photoUrl(u) })),
    winners: qa('SELECT * FROM contests WHERE winners IS NOT NULL ORDER BY deadline DESC LIMIT 6').flatMap(c =>
      JSON.parse(c.winners).map((slug, i) => {
        const w = q1('SELECT p.slug, p.title, u.slug AS poet, u.pen_name AS name FROM poems p JOIN users u ON u.id=p.user_id WHERE p.slug=?', slug);
        return w && { id: w.slug, title: w.title, poet: w.poet, name: w.name, place: i + 1, contest: c.slug, contest_title: c.title, contest_title_ro: c.title_ro };
      }).filter(Boolean)).slice(0, 6),
    books: qa('SELECT b.* FROM books b JOIN users u ON u.id=b.user_id WHERE u.banned=0 ORDER BY b.kind=\'book\' DESC, b.created_at DESC LIMIT 4').map(bookOut),
    premium: qa('SELECT slug AS id, pen_name AS name FROM users WHERE premium=1 AND banned=0 ORDER BY id DESC LIMIT 30'),
  };
});
route('GET', '/api/sidebar', ({ uid }) => ({
  challenge: currentChallenge(),
  openContests: qa('SELECT * FROM contests ORDER BY deadline').filter(c => contestStatus(c) === 'open').slice(0, 4).map(contestOut),
  topPoems: listPoems(uid, { sort: 'liked', limit: 5 }).items.map(noBody),
  comment: (() => {
    const n = q1(`SELECT COUNT(*) n FROM comments c JOIN users u ON u.id=c.user_id JOIN poems p ON p.id=c.poem_id WHERE u.banned=0 AND ${NOT_BANNED('p.user_id')} AND length(c.body)>=20`).n;
    if (!n) return null;
    return q1(`SELECT c.body AS text, u.pen_name AS name, u.slug AS poet, p.slug AS poem, p.title FROM comments c JOIN users u ON u.id=c.user_id
      JOIN poems p ON p.id=c.poem_id WHERE u.banned=0 AND ${NOT_BANNED('p.user_id')} AND length(c.body)>=20 ORDER BY c.id LIMIT 1 OFFSET ?`, Math.floor(Date.now() / 36e5) % n);
  })(),
  threads: qa(`SELECT t.id, t.title, u.pen_name AS name, ${REPLY_COUNT} AS replies
      FROM threads t JOIN users u ON u.id=t.user_id WHERE u.banned=0 ORDER BY t.last_at DESC LIMIT 8`),
  posts: qa('SELECT p.slug AS id, p.title, p.title_ro, u.pen_name AS name FROM posts p JOIN users u ON u.id=p.user_id ORDER BY p.created_at DESC LIMIT 4'),
}));

/* ---------- poems ---------- */
// fill poems.lines for rows written before the column existed (and by the seeds)
seedSamples();   // after the poems columns above exist
for (const r of qa('SELECT id, body FROM poems WHERE lines IS NULL')) run('UPDATE poems SET lines=? WHERE id=?', lineCount(plainPoem(r.body)), r.id);
route('GET', '/api/poems', ({ uid, query }) => listPoems(uid, Object.fromEntries(query)));
/* Top 100 lists ("100 Best New Poems" and "Top 100 Poems All-time"): member poems ranked by what members did with them:
   likes first, then comments, then reads, then the newest. "New" means posted in the last TOP_NEW_DAYS days. */
const TOP_NEW_DAYS = 14;
function topPoems(period, noSamples = false) {
  const where = ['u.famous=0', 'u.banned=0'];
  if (period === 'new') where.push(`p.created_at >= datetime('now', '-${TOP_NEW_DAYS} days')`);
  if (noSamples) where.push(`NOT ${SAMPLE_SQL('u')}`);
  return qa(`SELECT p.slug AS id, p.title, u.slug AS poet, u.pen_name AS poet_name, ${SAMPLE_SQL('u')} AS sample, ${LIKES_EXPR} AS likes,
      (SELECT COUNT(*) FROM comments c WHERE c.poem_id=p.id AND c.user_id NOT IN (SELECT id FROM users WHERE banned=1)) AS comments, p.views
    FROM poems p JOIN users u ON u.id=p.user_id WHERE ${where.join(' AND ')}
    ORDER BY likes DESC, comments DESC, p.views DESC, p.created_at DESC, p.id DESC LIMIT 100`)
    .map((r, i) => ({ rank: i + 1, ...r, sample: !!r.sample }));
}
route('GET', '/api/top', ({ query }) => {
  const period = query.get('period') === 'all' ? 'all' : 'new';
  return { period, days: TOP_NEW_DAYS, items: topPoems(period) };
});

const seen = new Map();   // "poemId:viewer" -> last counted view (ms)
setInterval(() => { const now = Date.now(); for (const [k, t] of seen) if (now - t > 6 * 3600e3) seen.delete(k); }, 600e3).unref();
function countView(poemId, owner, uid, ip, req) {
  if (uid === owner || /bot|crawl|spider|preview|headless/i.test(String(req.headers['user-agent'] || ''))) return false;
  const k = poemId + ':' + (uid > 0 ? 'u' + uid : 'ip' + ip), now = Date.now();
  if (now - (seen.get(k) || 0) < 6 * 3600e3) return false;
  seen.set(k, now);
  run('UPDATE poems SET views=views+1 WHERE id=?', poemId);
  return true;
}
/* Poem of the Day: every recommended poem in turn (a fixed shuffled order, so no poem comes twice in a row);
   classic poems if nothing is recommended. */
function potdFor(day) {
  let pool = qa('SELECT p.slug FROM poems p JOIN users u ON u.id=p.user_id WHERE p.featured=1 AND u.banned=0');
  if (!pool.length) pool = qa('SELECT p.slug FROM poems p JOIN users u ON u.id=p.user_id WHERE u.famous=1');
  if (!pool.length) return null;
  pool.sort((a, b) => sha256(a.slug) < sha256(b.slug) ? -1 : 1);
  return pool[((day % pool.length) + pool.length) % pool.length].slug;
}
route('GET', '/api/potd', ({ uid }) => {
  const today = Math.floor(Date.now() / 864e5);
  const iso = d => new Date(d * 864e5).toISOString().slice(0, 10);
  const slug = potdFor(today);
  if (!slug) return { date: iso(today), poem: null, previous: [] };
  const previous = [];
  for (let d = today - 1; d >= today - 7; d--) {
    const r = poemRaw(uid, potdFor(d));
    if (r) previous.push({ date: iso(d), poem: poemOut(r) });
  }
  return { date: iso(today), poem: poemOut(poemRaw(uid, slug), true), previous };
});
route('GET', '/api/poems/:slug', ({ uid, user, params, ip, req }) => {
  const r = poemRaw(uid, params.slug);
  if (!r) throw new HttpError(404, 'Poem not found.');
  const poemId = r._id, owner = r._uid;
  const author = q1('SELECT * FROM users WHERE id=?', owner);
  if (author.banned && !isStaff(user)) throw new HttpError(404, 'Poem not found.');
  if (countView(poemId, owner, uid, ip, req)) r.views++;
  const poem = poemOut(r, true);
  const staff = isStaff(user) ? 1 : 0;
  const comments = qa(`SELECT c.id, c.body AS text, substr(c.created_at,1,10) AS date, u.pen_name AS name, u.slug AS poet, u.premium, ${SAMPLE_SQL('u')} AS sample,
      (c.user_id=? OR ?=? OR ?=1) AS canDelete FROM comments c JOIN users u ON u.id=c.user_id WHERE c.poem_id=? AND (u.banned=0 OR ?=1) ORDER BY c.created_at, c.id`,
    uid, owner, uid, staff, poemId, staff).map(c => ({ ...c, canDelete: !!c.canDelete, premium: !!c.premium, sample: !!c.sample }));
  const related = listPoems(uid, { poet: author.slug, exclude: poem.id, sort: 'liked', limit: 3 }).items
    .concat(listPoems(uid, { cat: poem.category, exclude: poem.id, sort: 'liked', limit: 5 }).items)
    .filter((p, i, a) => a.findIndex(x => x.id === p.id) === i).slice(0, 5).map(noBody);
  const contests = qa('SELECT c.slug AS id, c.title, c.title_ro FROM entries e JOIN contests c ON c.id=e.contest_id WHERE e.poem_id=?', poemId);
  const challenges = qa('SELECT c.id, c.title, c.title_ro FROM challenge_entries e JOIN challenges c ON c.id=e.challenge_id WHERE e.poem_id=?', poemId);
  const books = qa('SELECT b.slug AS id, b.title, b.title_ro, b.kind FROM book_poems bp JOIN books b ON b.id=bp.book_id WHERE bp.poem_id=?', poemId);
  return { poem, poet: poetOut(author), comments, related, contests, challenges, books, canModerate: !!staff, commentsOff: commentsClosed(author) };
});

const MAX_CATS = 6, MAX_KEYWORDS = 7, POEMS_PER_DAY = 5;
function poemInput(b) {
  const title = text(b.title, 'Title', { required: true, max: 120 });
  const body = poemFormat(text(b.body, 'Poem', { required: true, max: 10000, multiline: true }));
  if (lineCount(plainPoem(body)) > 400) throw bad('Poems can be at most {n} lines.', { n: 400 });
  const cats = [...new Set(Array.isArray(b.categories) ? b.categories.map(String) : [String(b.category || '')])].filter(Boolean);
  if (!cats.length) throw bad('Please choose at least one category.');
  if (cats.length > MAX_CATS) throw bad('Choose at most {n} categories.', { n: MAX_CATS });
  if (!cats.every(c => CATEGORIES.has(c))) throw bad('Please choose a valid category.');
  if (!FORMS.has(b.form)) throw bad('Please choose a valid form.');
  const lang = LANGS.includes(b.lang) ? b.lang : 'en';
  const keywords = [...new Set(text(b.keywords, 'Keywords', { max: 300 }).split(',').map(k => k.trim().toLowerCase()).filter(Boolean))];
  if (keywords.length > MAX_KEYWORDS) throw bad('Add at most {n} keywords.', { n: MAX_KEYWORDS });
  if (keywords.some(k => k.length > 30 || /[<>|]/.test(k))) throw bad('Each keyword can have at most {n} characters, without < > or |.', { n: 30 });
  const notes = optText(b.notes, 'Notes', { max: 2000, multiline: true });
  return { title, body, category: cats[0], cats: '|' + cats.join('|') + '|', form: b.form, lang,
    keywords: keywords.join(',') || null, notes, pinned: bool(b.pinned) ? 1 : 0 };
}
route('POST', '/api/poems', (ctx) => {
  const u = needUser(ctx);
  limit('poem:' + u.id, 30, 3600e3);
  if (ctx.body.agree !== true) throw bad('Please confirm that you have read and agree to the terms.');
  if (!isStaff(u) && q1(`SELECT COUNT(*) n FROM poems WHERE user_id=? AND created_at > datetime('now','-1 day')`, u.id).n >= POEMS_PER_DAY)
    throw new HttpError(429, 'You can publish at most {n} poems in 24 hours. Please come back later.', { n: POEMS_PER_DAY });
  const p = poemInput(ctx.body);
  const contest = ctx.body.contest ? q1('SELECT * FROM contests WHERE slug=?', String(ctx.body.contest)) : null;
  const challenge = ctx.body.challenge ? q1('SELECT * FROM challenges WHERE id=?', Number(ctx.body.challenge) || 0) : null;
  const slug = uniqueSlug('poems', p.title);
  return tx(() => {
    const r = run('INSERT INTO poems(slug, user_id, title, body, category, cats, form, lang, keywords, notes, pinned, lines) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
      slug, u.id, p.title, p.body, p.category, p.cats, p.form, p.lang, p.keywords, p.notes, p.pinned, lineCount(plainPoem(p.body)));
    const poem = q1('SELECT * FROM poems WHERE id=?', r.lastInsertRowid);
    const out = { id: slug, entered: false, entryError: null };
    const attempt = (fn) => { try { fn(); out.entered = true; } catch (e) { if (!(e instanceof HttpError)) throw e; out.entryError = e.message; out.entryKey = e.key; out.entryParams = e.params; } };
    if (contest) attempt(() => enterContest(u, contest, poem));
    else if (challenge) attempt(() => enterChallenge(u, challenge, poem));
    return out;
  });
});
function editablePoem(ctx) {
  const u = needUser(ctx);
  const p = q1('SELECT * FROM poems WHERE slug=?', ctx.params.slug);
  if (!p) throw new HttpError(404, 'Poem not found.');
  return { u, p };
}
route('PUT', '/api/poems/:slug', (ctx) => {
  const { u, p } = editablePoem(ctx);
  if (p.user_id !== u.id) throw new HttpError(403, 'You can only change your own poems.');
  const n = poemInput(ctx.body);
  for (const c of qa('SELECT c.* FROM entries e JOIN contests c ON c.id=e.contest_id WHERE e.poem_id=?', p.id)) {
    const st = contestStatus(c);
    if (st === 'closed' && !c.winners) throw new HttpError(409, 'This poem is being judged in {contest} and cannot be changed until the results are out.', { contest: c.title });
    if (st !== 'closed' && (lineCount(plainPoem(n.body)) > c.max_lines || !contestAllowsForm(c, n.form)))
      throw bad('This poem is entered in {contest}: it must keep to at most {n} lines and the form {forms}.', { contest: c.title, n: c.max_lines, forms: c.forms });
  }
  run(`UPDATE poems SET title=?, body=?, category=?, cats=?, form=?, lang=?, keywords=?, notes=?, pinned=?, lines=?, updated_at=datetime('now') WHERE id=?`,
    n.title, n.body, n.category, n.cats, n.form, n.lang, n.keywords, n.notes, n.pinned, lineCount(plainPoem(n.body)), p.id);
  return { id: p.slug };
});
route('DELETE', '/api/poems/:slug', (ctx) => {
  const { u, p } = editablePoem(ctx);
  if (p.user_id !== u.id && !isStaff(u)) throw new HttpError(403, 'You can only change your own poems.');
  run('DELETE FROM poems WHERE id=?', p.id);
  return { ok: true };
});
route('POST', '/api/poems/:slug/like', (ctx) => {
  const u = needUser(ctx);
  limit('like:' + u.id, 300, 3600e3);
  const p = q1(`SELECT p.id, p.user_id, p.slug, p.title FROM poems p JOIN users u ON u.id=p.user_id WHERE p.slug=? AND u.banned=0`, ctx.params.slug);
  if (!p) throw new HttpError(404, 'Poem not found.');
  const had = run('DELETE FROM likes WHERE user_id=? AND poem_id=?', u.id, p.id).changes > 0;
  if (!had) { run('INSERT INTO likes(user_id, poem_id) VALUES (?,?)', u.id, p.id); notify(p.user_id, u.id, 'like', p.slug, p.title); }
  else unnotify(p.user_id, u.id, 'like', p.slug);
  return { liked: !had, likes: q1('SELECT base_likes + (SELECT COUNT(*) FROM likes WHERE poem_id=?) n FROM poems WHERE id=?', p.id, p.id).n };
});
route('POST', '/api/poems/:slug/comments', (ctx) => {
  const u = needUser(ctx);
  limit('comment:' + u.id, 60, 3600e3);
  const p = q1(`SELECT p.id, p.user_id, p.slug, p.title, u.premium, u.allow_comments FROM poems p JOIN users u ON u.id=p.user_id WHERE p.slug=? AND u.banned=0`, ctx.params.slug);
  if (!p) throw new HttpError(404, 'Poem not found.');
  if (commentsClosed(p) && p.user_id !== u.id && !isStaff(u)) throw new HttpError(403, 'The author has turned off comments on this poem.');
  run('INSERT INTO comments(poem_id, user_id, body) VALUES (?,?,?)', p.id, u.id, text(ctx.body.text, 'Comment', { required: true, max: 2000, multiline: true }));
  notify(p.user_id, u.id, 'comment', p.slug, p.title);
  return { ok: true };
});
route('DELETE', '/api/comments/:id', (ctx) => {
  const u = needUser(ctx);
  const c = q1('SELECT c.id, c.user_id, p.user_id AS owner FROM comments c JOIN poems p ON p.id=c.poem_id WHERE c.id=?', Number(ctx.params.id) || 0);
  if (!c) throw new HttpError(404, 'Comment not found.');
  if (c.user_id !== u.id && c.owner !== u.id && !isStaff(u)) throw new HttpError(403, 'You cannot delete this comment.');
  run('DELETE FROM comments WHERE id=?', c.id);
  return { ok: true };
});

/* ---------- reports ---------- */
const REPORT_KINDS = ['poem', 'comment', 'thread', 'reply', 'post_comment', 'user'];
route('POST', '/api/reports', (ctx) => {
  const u = needUser(ctx);
  limit('report:' + u.id, 20, 3600e3);
  const kind = String(ctx.body.kind || '');
  if (!REPORT_KINDS.includes(kind)) throw bad('Invalid report.');
  const target = text(ctx.body.target, 'Target', { required: true, max: 100 });
  const reason = text(ctx.body.reason, 'Reason', { required: true, max: 500, multiline: true });
  run('INSERT INTO reports(user_id, kind, target, reason) VALUES (?,?,?,?)', u.id, kind, target, reason);
  return { ok: true };
});

/* ---------- poets ---------- */
route('GET', '/api/poets', ({ query }) => {
  const type = query.get('type'), country = String(query.get('country') || '').slice(0, 60), q = String(query.get('q') || '').trim().slice(0, 60);
  const where = [type === 'famous' ? 'u.famous=1' : type === 'member' ? 'u.famous=0' : '1'], args = [];
  if (country) {   // classic poets from England/Scotland/Wales also count as United Kingdom
    if (country === 'United Kingdom') where.push(`u.country IN ('United Kingdom','England','Scotland','Wales','Northern Ireland')`);
    else { where.push('u.country=?'); args.push(country); }
  }
  if (q) { where.push(`u.pen_name LIKE ? ESCAPE '\\'`); args.push(likeEsc(q)); }
  const sort = query.get('sort');
  const order = sort === 'new' ? 'u.famous, u.created_at DESC, u.id DESC'   // newest members first
    : sort === 'liked' ? '(SELECT COUNT(*) FROM likes l JOIN poems p ON p.id=l.poem_id WHERE p.user_id=u.id AND l.user_id<>u.id) DESC, n DESC, u.id'
    : sort === 'active' ? '((SELECT COUNT(*) FROM comments c WHERE c.user_id=u.id) + (SELECT COUNT(*) FROM replies r WHERE r.user_id=u.id)) DESC, n DESC, u.id'
    : sort === 'poems' ? 'n DESC, u.id' : 'u.famous DESC, n DESC, u.id';
  const cond = `${where.join(' AND ')} AND u.banned=0 AND u.hide_dir=0 AND (u.famous=1 OR EXISTS(SELECT 1 FROM poems WHERE user_id=u.id))`;
  const lim = Math.min(300, Math.max(1, parseInt(query.get('limit'), 10) || 300)), off = Math.max(0, parseInt(query.get('offset'), 10) || 0);
  const rows = qa(`SELECT u.*, (SELECT COUNT(*) FROM poems WHERE user_id=u.id) AS n FROM users u WHERE ${cond} ORDER BY ${order} LIMIT ? OFFSET ?`, ...args, lim, off);
  return { items: rows.map(poetOut), total: q1(`SELECT COUNT(*) n FROM users u WHERE ${cond}`, ...args).n };
});
/* member poets per country (for the poets hub table), and how many of them are real members, not samples */
route('GET', '/api/poet-countries', () => {
  const rows = qa(`SELECT u.country, COUNT(*) n, SUM(CASE WHEN ${SAMPLE_SQL('u')} THEN 0 ELSE 1 END) nreal FROM users u
     WHERE u.famous=0 AND u.banned=0 AND u.hide_dir=0 AND EXISTS(SELECT 1 FROM poems WHERE user_id=u.id) GROUP BY u.country`);
  return { countries: Object.fromEntries(rows.filter(r => r.country).map(r => [r.country, r.n])), real: rows.reduce((a, r) => a + r.nreal, 0) };
});
function poetBySlug(ctx) {
  const slug = ctx.params.slug === 'me' ? needUser(ctx).slug : ctx.params.slug;
  const u = q1('SELECT * FROM users WHERE slug=?', slug);
  if (!u) throw new HttpError(404, 'Poet not found.');
  return u;
}
route('GET', '/api/poets/:slug', (ctx) => {
  const u = poetBySlug(ctx);
  return {
    poet: {
      ...poetOut(u), me: ctx.uid === u.id, banned: !!u.banned,
      likes: q1(`SELECT COALESCE(SUM(${LIKES_EXPR}),0) n FROM poems p WHERE p.user_id=?`, u.id).n,
      followers: q1('SELECT COUNT(*) n FROM follows WHERE followee_id=?', u.id).n,
      followingCount: q1('SELECT COUNT(*) n FROM follows WHERE follower_id=?', u.id).n,
      following: !!q1('SELECT 1 FROM follows WHERE follower_id=? AND followee_id=?', ctx.uid, u.id),
      books: qa('SELECT slug AS id, title, title_ro, kind FROM books WHERE user_id=? ORDER BY created_at DESC', u.id),
    },
  };
});
route('GET', '/api/poets/:slug/:rel', (ctx) => {
  const u = poetBySlug(ctx);
  const rel = ctx.params.rel;
  if (rel !== 'followers' && rel !== 'following') throw new HttpError(404, 'Not found.');
  const sql = rel === 'followers'
    ? 'SELECT u.* FROM follows f JOIN users u ON u.id=f.follower_id WHERE f.followee_id=? ORDER BY u.pen_name LIMIT 500'
    : 'SELECT u.* FROM follows f JOIN users u ON u.id=f.followee_id WHERE f.follower_id=? ORDER BY u.pen_name LIMIT 500';
  return { poet: { id: u.slug, name: u.pen_name }, items: qa(sql, u.id).map(poetOut) };
});
route('POST', '/api/poets/:slug/follow', (ctx) => {
  const me = needUser(ctx), u = poetBySlug(ctx);
  if (u.id === me.id) throw bad('You cannot follow yourself.');
  if (u.famous) throw bad('Classic poets cannot be followed.');
  const had = run('DELETE FROM follows WHERE follower_id=? AND followee_id=?', me.id, u.id).changes > 0;
  if (!had) { run(`INSERT INTO follows(follower_id, followee_id, created_at) VALUES (?,?,datetime('now'))`, me.id, u.id); notify(u.id, me.id, 'follow', me.slug, ''); }
  else unnotify(u.id, me.id, 'follow', me.slug);
  return { following: !had, followers: q1('SELECT COUNT(*) n FROM follows WHERE followee_id=?', u.id).n };
});

/* ---------- contests ---------- */
route('GET', '/api/contests', () => ({ items: qa('SELECT * FROM contests ORDER BY deadline').map(contestOut) }));
route('GET', '/api/contests/:slug', ({ uid, user, params }) => {
  const c = q1('SELECT * FROM contests WHERE slug=?', params.slug);
  if (!c) throw new HttpError(404, 'Contest not found.');
  const out = contestOut(c);
  const pick = slug => { const p = poemRaw(uid, slug); return p ? noBody(poemOut(p)) : null; };
  out.winners = c.winners ? JSON.parse(c.winners).map(pick).filter(Boolean) : null;
  out.winnerSlugs = c.winners ? JSON.parse(c.winners) : [];
  out.myEntry = null; out.myPoems = [];
  if (user) {
    const e = q1('SELECT p.slug FROM entries e JOIN poems p ON p.id=e.poem_id WHERE e.contest_id=? AND e.user_id=?', c.id, user.id);
    if (e) out.myEntry = pick(e.slug);
    out.myPoems = qa('SELECT slug AS id, title, form, body FROM poems WHERE user_id=? ORDER BY created_at DESC', user.id)
      .map(p => ({ id: p.id, title: p.title, form: p.form, eligible: lineCount(plainPoem(p.body)) <= c.max_lines && contestAllowsForm(c, p.form) }));
  }
  if (isStaff(user)) out.entryList = qa('SELECT p.slug FROM entries e JOIN poems p ON p.id=e.poem_id WHERE e.contest_id=? ORDER BY e.created_at', c.id).map(r => pick(r.slug));
  return out;
});
route('POST', '/api/contests/:slug/enter', (ctx) => {
  const u = needUser(ctx);
  const c = q1('SELECT * FROM contests WHERE slug=?', ctx.params.slug);
  if (!c) throw new HttpError(404, 'Contest not found.');
  const p = q1('SELECT * FROM poems WHERE slug=?', String(ctx.body.poem || ''));
  if (!p) throw new HttpError(404, 'Poem not found.');
  tx(() => enterContest(u, c, p));
  return { ok: true };
});

/* ---------- weekly challenges ---------- */
route('GET', '/api/challenges', () => {
  const current = currentChallenge();
  const past = qa('SELECT * FROM challenges WHERE ends<? ORDER BY starts DESC LIMIT 12', today()).map(challengeOut);
  const upcoming = qa('SELECT * FROM challenges WHERE starts>? ORDER BY starts LIMIT 6', today()).map(challengeOut);
  return { current, past, upcoming };
});
route('GET', '/api/challenges/:id', ({ uid, user, params }) => {
  const c = q1('SELECT * FROM challenges WHERE id=?', Number(params.id) || 0);
  if (!c) throw new HttpError(404, 'Challenge not found.');
  const out = challengeOut(c);
  out.poems = qa(`SELECT ${POEM_COLS} FROM challenge_entries e JOIN poems p ON p.id=e.poem_id JOIN users u ON u.id=p.user_id WHERE e.challenge_id=? ORDER BY e.created_at DESC`, uid, uid, c.id).map(r => poemOut(r));
  out.myEntry = user ? (out.poems.find(p => p.mine) || null) : null;
  out.myPoems = user ? qa('SELECT slug AS id, title FROM poems WHERE user_id=? ORDER BY created_at DESC LIMIT 100', user.id) : [];
  return out;
});
route('POST', '/api/challenges/:id/enter', (ctx) => {
  const u = needUser(ctx);
  const c = q1('SELECT * FROM challenges WHERE id=?', Number(ctx.params.id) || 0);
  if (!c) throw new HttpError(404, 'Challenge not found.');
  const p = q1('SELECT * FROM poems WHERE slug=?', String(ctx.body.poem || ''));
  if (!p) throw new HttpError(404, 'Poem not found.');
  tx(() => enterChallenge(u, c, p));
  return { ok: true };
});

/* ---------- library: books & anthologies ---------- */
function bookOut(b) {
  const u = q1('SELECT slug, pen_name, premium FROM users WHERE id=?', b.user_id);
  return {
    id: b.slug, kind: b.kind, title: b.title, title_ro: b.title_ro, description: b.description, description_ro: b.description_ro,
    date: b.created_at.slice(0, 10), author: u.slug, author_name: u.pen_name,
    poems: q1('SELECT COUNT(*) n FROM book_poems WHERE book_id=?', b.id).n,
  };
}
route('GET', '/api/books', ({ query }) => {
  const kind = query.get('kind');
  const rows = kind === 'book' || kind === 'anthology'
    ? qa('SELECT b.* FROM books b JOIN users u ON u.id=b.user_id WHERE u.banned=0 AND b.kind=? ORDER BY b.created_at DESC', kind)
    : qa('SELECT b.* FROM books b JOIN users u ON u.id=b.user_id WHERE u.banned=0 ORDER BY b.created_at DESC');
  return { items: rows.map(bookOut) };
});
route('GET', '/api/books/:slug', ({ uid, user, params }) => {
  const b = q1('SELECT * FROM books WHERE slug=?', params.slug);
  if (!b || (q1('SELECT banned FROM users WHERE id=?', b.user_id).banned && !isStaff(user))) throw new HttpError(404, 'Book not found.');
  const poems = qa(`SELECT ${POEM_COLS} FROM book_poems bp JOIN poems p ON p.id=bp.poem_id JOIN users u ON u.id=p.user_id WHERE bp.book_id=? AND u.banned=0 ORDER BY bp.position`, uid, uid, b.id).map(r => poemOut(r, true));
  return { book: { ...bookOut(b), canEdit: !!user && (user.id === b.user_id || isStaff(user)) }, poems };
});
function bookInput(ctx, existing) {
  const u = needUser(ctx), b = ctx.body;
  const kind = existing ? existing.kind : (b.kind === 'anthology' ? 'anthology' : 'book');
  if (kind === 'anthology' && !isStaff(u)) throw new HttpError(403, 'Only editors can create anthologies.');
  const title = optText(b.title, 'Title (English)', { max: 120 });
  const title_ro = optText(b.title_ro, 'Title (Romanian)', { max: 120 });
  if (!title && !title_ro) throw bad('{field} is required.', { field: 'Title' });
  const description = text(b.description, 'Description', { max: 1000, multiline: true });
  const description_ro = optText(b.description_ro, 'Description (Romanian)', { max: 1000, multiline: true });
  const slugs = Array.isArray(b.poems) ? [...new Set(b.poems.map(String))].slice(0, 200) : [];
  if (!slugs.length) throw bad('Choose at least one poem.');
  const ids = slugs.map(s => {
    const p = q1('SELECT id, user_id FROM poems WHERE slug=?', s);
    if (!p) throw bad('Poem not found: {slug}', { slug: s });
    if (kind === 'book' && p.user_id !== (existing ? existing.user_id : u.id)) throw new HttpError(403, 'A book can only contain your own poems.');
    return p.id;
  });
  return { u, kind, title: title || title_ro, title_ro, description, description_ro, ids };
}
function saveBookPoems(bookId, ids) {
  run('DELETE FROM book_poems WHERE book_id=?', bookId);
  ids.forEach((id, i) => run('INSERT INTO book_poems(book_id, poem_id, position) VALUES (?,?,?)', bookId, id, i));
}
route('POST', '/api/books', (ctx) => {
  const d = bookInput(ctx);
  limit('book:' + d.u.id, 20, 3600e3);
  if (d.kind === 'book' && !d.u.premium && !isStaff(d.u) && q1("SELECT COUNT(*) n FROM books WHERE user_id=? AND kind='book'", d.u.id).n >= FREE_BOOK_LIMIT)
    throw new HttpError(402, 'Free accounts can publish {n} book. Upgrade to Premium for unlimited books.', { n: FREE_BOOK_LIMIT });
  const slug = uniqueSlug('books', d.title);
  tx(() => {
    const r = run('INSERT INTO books(slug, user_id, kind, title, title_ro, description, description_ro) VALUES (?,?,?,?,?,?,?)', slug, d.u.id, d.kind, d.title, d.title_ro, d.description, d.description_ro);
    saveBookPoems(r.lastInsertRowid, d.ids);
  });
  return { id: slug };
});
function editableBook(ctx) {
  const u = needUser(ctx);
  const b = q1('SELECT * FROM books WHERE slug=?', ctx.params.slug);
  if (!b) throw new HttpError(404, 'Book not found.');
  if (b.user_id !== u.id && !isStaff(u)) throw new HttpError(403, 'You cannot edit this book.');
  return b;
}
route('PUT', '/api/books/:slug', (ctx) => {
  const b = editableBook(ctx), d = bookInput(ctx, b);
  tx(() => {
    run(`UPDATE books SET title=?, title_ro=?, description=?, description_ro=?, updated_at=datetime('now') WHERE id=?`, d.title, d.title_ro, d.description, d.description_ro, b.id);
    saveBookPoems(b.id, d.ids);
  });
  return { id: b.slug };
});
route('DELETE', '/api/books/:slug', (ctx) => { run('DELETE FROM books WHERE id=?', editableBook(ctx).id); return { ok: true }; });

/* ---------- forum ---------- */
route('GET', '/api/forum', () => ({
  categories: FORUM.map(f => {
    const T = `t.category=? AND ${NOT_BANNED('t.user_id')}`;
    const last = q1(`SELECT t.id, t.title, substr(t.last_at,1,10) AS date FROM threads t WHERE ${T} ORDER BY t.last_at DESC LIMIT 1`, f.id);
    const threads = q1(`SELECT COUNT(*) n FROM threads t WHERE ${T}`, f.id).n;
    return { ...f, threads,
      posts: q1(`SELECT COUNT(*) n FROM replies r JOIN threads t ON t.id=r.thread_id WHERE ${T} AND ${NOT_BANNED('r.user_id')}`, f.id).n + threads, last: last || null };
  }),
}));
route('GET', '/api/forum/:cat', ({ params, query }) => {
  const f = FORUM.find(x => x.id === params.cat);
  if (!f) throw new HttpError(404, 'Forum not found.');
  const offset = Math.max(parseInt(query.get('offset'), 10) || 0, 0);
  const items = qa(`SELECT t.id, t.title, t.pinned, t.locked, substr(t.created_at,1,10) AS date, substr(t.last_at,1,10) AS last,
      u.slug AS poet, u.pen_name AS name, ${REPLY_COUNT} AS replies
      FROM threads t JOIN users u ON u.id=t.user_id WHERE t.category=? AND u.banned=0 ORDER BY t.pinned DESC, t.last_at DESC LIMIT 30 OFFSET ?`, f.id, offset)
    .map(t => ({ ...t, pinned: !!t.pinned, locked: !!t.locked }));
  return { forum: f, items, total: q1(`SELECT COUNT(*) n FROM threads t WHERE t.category=? AND ${NOT_BANNED('t.user_id')}`, f.id).n };
});
route('POST', '/api/forum/:cat/threads', (ctx) => {
  const u = needUser(ctx);
  if (!FORUM_IDS.has(ctx.params.cat)) throw new HttpError(404, 'Forum not found.');
  limit('thread:' + u.id, 10, 3600e3);
  const title = text(ctx.body.title, 'Title', { required: true, min: 3, max: 150 });
  const body = text(ctx.body.body, 'Message', { required: true, max: 10000, multiline: true });
  const r = run('INSERT INTO threads(category, user_id, title, body) VALUES (?,?,?,?)', ctx.params.cat, u.id, title, body);
  return { id: Number(r.lastInsertRowid) };
});
route('GET', '/api/threads/:id', ({ uid, user, params }) => {
  const t = q1(`SELECT t.*, u.slug AS poet, u.pen_name AS name, u.premium, u.role, u.banned AS author_banned, ${SAMPLE_SQL('u')} AS sample FROM threads t JOIN users u ON u.id=t.user_id WHERE t.id=?`, Number(params.id) || 0);
  const staff = isStaff(user);
  if (!t || (t.author_banned && !staff)) throw new HttpError(404, 'Thread not found.');
  const replies = qa(`SELECT r.id, r.body, substr(r.created_at,1,16) AS date, u.slug AS poet, u.pen_name AS name, u.premium, u.role, ${SAMPLE_SQL('u')} AS sample, r.user_id
      FROM replies r JOIN users u ON u.id=r.user_id WHERE r.thread_id=? AND (u.banned=0 OR ?=1) ORDER BY r.created_at, r.id`, t.id, staff ? 1 : 0)
    .map(({ user_id, ...r }) => ({ ...r, premium: !!r.premium, sample: !!r.sample, canDelete: user_id === uid || staff }));
  return {
    thread: { id: t.id, category: t.category, title: t.title, body: t.body, date: t.created_at.slice(0, 16), poet: t.poet, name: t.name,
      premium: !!t.premium, role: t.role, sample: !!t.sample, pinned: !!t.pinned, locked: !!t.locked, canDelete: t.user_id === uid || staff, canModerate: staff },
    forum: FORUM.find(f => f.id === t.category), replies,
  };
});
route('POST', '/api/threads/:id/replies', (ctx) => {
  const u = needUser(ctx);
  limit('reply:' + u.id, 60, 3600e3);
  const t = q1(`SELECT t.*, u.banned AS author_banned FROM threads t JOIN users u ON u.id=t.user_id WHERE t.id=?`, Number(ctx.params.id) || 0);
  if (!t || (t.author_banned && !isStaff(u))) throw new HttpError(404, 'Thread not found.');
  if (t.locked && !isStaff(u)) throw new HttpError(403, 'This thread is locked.');
  run('INSERT INTO replies(thread_id, user_id, body) VALUES (?,?,?)', t.id, u.id, text(ctx.body.body, 'Message', { required: true, max: 10000, multiline: true }));
  run(`UPDATE threads SET last_at=datetime('now') WHERE id=?`, t.id);
  const people = new Set([t.user_id, ...qa('SELECT DISTINCT user_id FROM replies WHERE thread_id=? LIMIT 200', t.id).map(r => r.user_id)]);
  for (const id of people) notify(id, u.id, 'reply', t.id, t.title);
  return { ok: true };
});
route('PUT', '/api/threads/:id', (ctx) => {
  needStaff(ctx);
  const t = q1('SELECT * FROM threads WHERE id=?', Number(ctx.params.id) || 0);
  if (!t) throw new HttpError(404, 'Thread not found.');
  run('UPDATE threads SET pinned=?, locked=? WHERE id=?', 'pinned' in ctx.body ? (bool(ctx.body.pinned) ? 1 : 0) : t.pinned, 'locked' in ctx.body ? (bool(ctx.body.locked) ? 1 : 0) : t.locked, t.id);
  return { ok: true };
});
route('DELETE', '/api/threads/:id', (ctx) => {
  const u = needUser(ctx);
  const t = q1('SELECT * FROM threads WHERE id=?', Number(ctx.params.id) || 0);
  if (!t) throw new HttpError(404, 'Thread not found.');
  if (t.user_id !== u.id && !isStaff(u)) throw new HttpError(403, 'You cannot delete this thread.');
  run('DELETE FROM threads WHERE id=?', t.id);
  return { ok: true, category: t.category };
});
route('DELETE', '/api/replies/:id', (ctx) => {
  const u = needUser(ctx);
  const r = q1('SELECT * FROM replies WHERE id=?', Number(ctx.params.id) || 0);
  if (!r) throw new HttpError(404, 'Reply not found.');
  if (r.user_id !== u.id && !isStaff(u)) throw new HttpError(403, 'You cannot delete this reply.');
  run('DELETE FROM replies WHERE id=?', r.id);
  return { ok: true };
});

/* ---------- blog ---------- */
const postOut = p => ({
  id: p.slug, title: p.title, title_ro: p.title_ro, body: p.body, body_ro: p.body_ro, date: p.created_at.slice(0, 10),
  author: p.author, author_name: p.author_name, comments: q1(`SELECT COUNT(*) n FROM post_comments WHERE post_id=? AND ${NOT_BANNED('user_id')}`, p.id).n,
});
const POST_SQL = 'SELECT p.*, u.slug AS author, u.pen_name AS author_name FROM posts p JOIN users u ON u.id=p.user_id';
route('GET', '/api/blog', () => ({ items: qa(`${POST_SQL} ORDER BY p.created_at DESC LIMIT 100`).map(postOut) }));
route('GET', '/api/blog/:slug', ({ uid, user, params }) => {
  const p = q1(`${POST_SQL} WHERE p.slug=?`, params.slug);
  if (!p) throw new HttpError(404, 'Post not found.');
  const staff = isStaff(user);
  const comments = qa(`SELECT c.id, c.body AS text, substr(c.created_at,1,10) AS date, u.slug AS poet, u.pen_name AS name, u.premium, c.user_id
      FROM post_comments c JOIN users u ON u.id=c.user_id WHERE c.post_id=? AND (u.banned=0 OR ?=1) ORDER BY c.created_at, c.id`, p.id, staff ? 1 : 0)
    .map(({ user_id, ...c }) => ({ ...c, premium: !!c.premium, canDelete: user_id === uid || staff }));
  return { post: { ...postOut(p), canEdit: staff }, comments };
});
route('POST', '/api/blog/:slug/comments', (ctx) => {
  const u = needUser(ctx);
  limit('comment:' + u.id, 60, 3600e3);
  const p = q1('SELECT id FROM posts WHERE slug=?', ctx.params.slug);
  if (!p) throw new HttpError(404, 'Post not found.');
  run('INSERT INTO post_comments(post_id, user_id, body) VALUES (?,?,?)', p.id, u.id, text(ctx.body.text, 'Comment', { required: true, max: 2000, multiline: true }));
  return { ok: true };
});
route('DELETE', '/api/blog-comments/:id', (ctx) => {
  const u = needUser(ctx);
  const c = q1('SELECT * FROM post_comments WHERE id=?', Number(ctx.params.id) || 0);
  if (!c) throw new HttpError(404, 'Comment not found.');
  if (c.user_id !== u.id && !isStaff(u)) throw new HttpError(403, 'You cannot delete this comment.');
  run('DELETE FROM post_comments WHERE id=?', c.id);
  return { ok: true };
});
function postInput(b) {
  const title = optText(b.title, 'Title (English)', { max: 160 }), title_ro = optText(b.title_ro, 'Title (Romanian)', { max: 160 });
  const body = optText(b.body, 'Text (English)', { max: 50000, multiline: true }), body_ro = optText(b.body_ro, 'Text (Romanian)', { max: 50000, multiline: true });
  if (!(title && body) && !(title_ro && body_ro)) throw bad('Write the title and text in at least one language.');
  return { title: title || title_ro, title_ro, body: body || body_ro, body_ro };
}
route('POST', '/api/blog', (ctx) => {
  const u = needStaff(ctx), d = postInput(ctx.body), slug = uniqueSlug('posts', d.title);
  run('INSERT INTO posts(slug, user_id, title, title_ro, body, body_ro) VALUES (?,?,?,?,?,?)', slug, u.id, d.title, d.title_ro, d.body, d.body_ro);
  return { id: slug };
});
route('PUT', '/api/blog/:slug', (ctx) => {
  needStaff(ctx);
  const p = q1('SELECT * FROM posts WHERE slug=?', ctx.params.slug);
  if (!p) throw new HttpError(404, 'Post not found.');
  const d = postInput(ctx.body);
  run(`UPDATE posts SET title=?, title_ro=?, body=?, body_ro=?, updated_at=datetime('now') WHERE id=?`, d.title, d.title_ro, d.body, d.body_ro, p.id);
  return { id: p.slug };
});
route('DELETE', '/api/blog/:slug', (ctx) => {
  needStaff(ctx);
  if (!run('DELETE FROM posts WHERE slug=?', ctx.params.slug).changes) throw new HttpError(404, 'Post not found.');
  return { ok: true };
});

/* ---------- community ---------- */
route('GET', '/api/community', () => {
  const activity = qa(`
    SELECT * FROM (
      SELECT 'poem' AS type, p.slug AS target, p.title AS title, u.slug AS poet, u.pen_name AS name, p.created_at AS at
        FROM poems p JOIN users u ON u.id=p.user_id WHERE u.famous=0 AND u.banned=0
      UNION ALL SELECT 'comment', p.slug, p.title, u.slug, u.pen_name, c.created_at
        FROM comments c JOIN poems p ON p.id=c.poem_id JOIN users u ON u.id=c.user_id WHERE u.banned=0 AND ${NOT_BANNED('p.user_id')}
      UNION ALL SELECT 'thread', CAST(t.id AS TEXT), t.title, u.slug, u.pen_name, t.created_at
        FROM threads t JOIN users u ON u.id=t.user_id WHERE u.banned=0
      UNION ALL SELECT 'reply', CAST(t.id AS TEXT), t.title, u.slug, u.pen_name, r.created_at
        FROM replies r JOIN threads t ON t.id=r.thread_id JOIN users u ON u.id=r.user_id WHERE u.banned=0 AND ${NOT_BANNED('t.user_id')}
      UNION ALL SELECT 'book', b.slug, b.title, u.slug, u.pen_name, b.created_at
        FROM books b JOIN users u ON u.id=b.user_id WHERE u.banned=0
      UNION ALL SELECT 'join', u.slug, '', u.slug, u.pen_name, u.created_at
        FROM users u WHERE u.famous=0 AND u.username IS NOT NULL AND u.banned=0 AND u.hide_dir=0
    ) ORDER BY at DESC LIMIT 40`).map(a => ({ ...a, at: a.at.slice(0, 10) }));
  const newest = qa('SELECT * FROM users WHERE famous=0 AND banned=0 AND hide_dir=0 AND username IS NOT NULL ORDER BY created_at DESC LIMIT 8').map(poetOut);
  const topPoets = qa(`SELECT u.*, COALESCE((SELECT SUM(${LIKES_EXPR}) FROM poems p WHERE p.user_id=u.id),0) AS score FROM users u
      WHERE u.famous=0 AND u.banned=0 ORDER BY score DESC LIMIT 8`).map(u => ({ ...poetOut(u), likes: u.score }));
  return {
    stats: {
      members: q1(REAL_MEMBERS_SQL).n, poems: q1('SELECT COUNT(*) n FROM poems').n,
      comments: q1('SELECT COUNT(*) n FROM comments').n + q1('SELECT COUNT(*) n FROM replies').n,
      threads: q1('SELECT COUNT(*) n FROM threads').n,
    },
    activity, newest, topPoets,
  };
});

/* ---------- search ---------- */
route('GET', '/api/search', ({ uid, query }) => {
  const q = String(query.get('q') || '').trim().slice(0, 100);
  if (!q) return { poems: [], poets: [], threads: [], books: [], posts: [] };
  const l = likeEsc(q);
  return {
    poems: listPoems(uid, { q, limit: 50 }).items,
    poets: qa(`SELECT * FROM users WHERE banned=0 AND (pen_name LIKE ? ESCAPE '\\' OR (bio LIKE ? ESCAPE '\\' AND (famous=1 OR id IN (SELECT user_id FROM poems)))) LIMIT 20`, l, l).map(poetOut),
    threads: qa(`SELECT id, title, category FROM threads WHERE ${NOT_BANNED('user_id')} AND (title LIKE ? ESCAPE '\\' OR body LIKE ? ESCAPE '\\') ORDER BY last_at DESC LIMIT 20`, l, l),
    books: qa(`SELECT b.* FROM books b JOIN users u ON u.id=b.user_id WHERE u.banned=0 AND (b.title LIKE ? ESCAPE '\\' OR b.title_ro LIKE ? ESCAPE '\\' OR b.description LIKE ? ESCAPE '\\') LIMIT 20`, l, l, l).map(bookOut),
    posts: qa(`SELECT slug AS id, title, title_ro, substr(created_at,1,10) AS date FROM posts WHERE title LIKE ? ESCAPE '\\' OR title_ro LIKE ? ESCAPE '\\' OR body LIKE ? ESCAPE '\\' OR body_ro LIKE ? ESCAPE '\\' LIMIT 20`, l, l, l, l),
  };
});

/* ---------- tools: rhyme finder over the words used in POETIO poems ---------- */
let corpus = null, corpusAt = 0;
const plain = w => w.normalize('NFKD').replace(/[̀-ͯ]/g, '');
function rhymeKey(word, lang) {
  let w = plain(word.toLowerCase()).replace(/[^a-z]/g, '');
  if (!w) return '';
  if (lang !== 'ro' && w.length > 3 && /[^aeiouy]e$/.test(w) && !/le$/.test(w)) w = w.slice(0, -1) + '·'; // silent e
  const groups = [...w.matchAll(/[aeiouy]+/g)];
  if (!groups.length) return w;
  let g = groups[groups.length - 1];
  if (lang === 'ro' && /[aeiouy]$/.test(w) && groups.length > 1) g = groups[groups.length - 2];
  return w.slice(g.index).replace(/y/g, 'i').replace('·', 'e');
}
function getCorpus() {
  if (corpus && Date.now() - corpusAt < 600e3) return corpus;
  const freq = new Map();
  for (const p of qa('SELECT title, body, lang FROM poems')) {
    for (const m of (p.title + '\n' + plainPoem(p.body)).toLowerCase().matchAll(/[\p{L}]+(?:['’][\p{L}]+)?/gu)) {
      const w = m[0].replace(/['’]/g, '');
      if (w.length < 2) continue;
      const k = w + '|' + (p.lang === 'ro' ? 'ro' : 'en');
      freq.set(k, (freq.get(k) || 0) + 1);
    }
  }
  corpus = [...freq].map(([k, n]) => { const [w, lang] = k.split('|'); return { w, lang, n }; });
  corpusAt = Date.now();
  return corpus;
}
route('GET', '/api/tools/rhymes', ({ query, ip }) => {
  limit('rhyme:' + ip, 120, 600e3);
  const word = String(query.get('w') || '').trim().toLowerCase().slice(0, 40);
  const lang = query.get('lang') === 'ro' ? 'ro' : 'en';
  if (!/^[\p{L}'’-]{1,40}$/u.test(word)) throw bad('Type a single word.');
  const key = rhymeKey(word, lang), near = key.slice(-2);
  const words = getCorpus().filter(c => c.lang === lang && plain(c.w) !== plain(word));
  const seen = new Set();
  const uniq = arr => arr.filter(c => (seen.has(c.w) ? false : seen.add(c.w))).sort((a, b) => b.n - a.n).map(c => c.w);
  const rhymes = uniq(words.filter(c => rhymeKey(c.w, lang) === key)).slice(0, 80);
  const nearR = uniq(words.filter(c => rhymeKey(c.w, lang).endsWith(near))).slice(0, 60);
  return { word, key, rhymes, near: nearR };
});

/* ---------- notifications ---------- */
route('GET', '/api/notifications', (ctx) => {
  const u = needUser(ctx);
  const items = qa(`SELECT n.id, n.kind, n.target, n.title, n.extra, n.created_at AS at, n.read_at IS NOT NULL AS read, a.slug AS actor, a.pen_name AS actor_name
      FROM notifications n LEFT JOIN users a ON a.id=n.actor_id WHERE n.user_id=? AND (a.id IS NULL OR a.banned=0) ORDER BY n.id DESC LIMIT 100`, u.id)
    .map(n => ({ ...n, read: !!n.read, extra: n.extra ? JSON.parse(n.extra) : null }));
  return { items, unread: unreadCount(u.id) };
});
route('GET', '/api/notifications/count', (ctx) => ({ unread: unreadCount(needUser(ctx).id) }));
route('POST', '/api/notifications/read', (ctx) => {
  const u = needUser(ctx), id = Number(ctx.body.id) || 0;
  if (id) run(`UPDATE notifications SET read_at=datetime('now') WHERE id=? AND user_id=? AND read_at IS NULL`, id, u.id);
  else run(`UPDATE notifications SET read_at=datetime('now') WHERE user_id=? AND read_at IS NULL`, u.id);
  return { unread: unreadCount(u.id) };
});

/* ---------- premium ---------- */
/* member home (/my): counts and lists for the member's own dashboard */
/* My Poems: the member's own management grid (sortable, searchable, 50 per page) */
const MY_POEMS_PAGE = 50;
route('GET', '/api/me/poems', (ctx) => {
  const u = needUser(ctx), q = ctx.query;
  const where = ['p.user_id=?'], args = [u.id];
  const raw = String(q.get('q') || '').trim().slice(0, 100);
  if (raw) {   // "exact phrase" in quotation marks, otherwise every word somewhere in the title or the poem
    const m = raw.match(/^["“„](.+)["”]$/);
    const words = m ? [m[1]] : [...new Set(raw.split(/\s+/))].slice(0, 8);
    const plain = ['b', 'i', 'center'].reduce((e, tg) => `replace(replace(${e},'<${tg}>',''),'</${tg}>','')`, 'p.body');   // ignore the formatting tags
    for (const w of words) { where.push(`(p.title LIKE ? ESCAPE '\\' OR ${plain} LIKE ? ESCAPE '\\')`); const l = likeEsc(w); args.push(l, l); }
  }
  const COLS = { title: 'p.title COLLATE NOCASE', views: 'p.views', comments: 'ncom', likes: 'nlik', date: 'p.created_at', featured: 'p.featured', form: 'p.form COLLATE NOCASE' };
  const sort = COLS[q.get('sort')] ? q.get('sort') : 'date', dir = q.get('dir') === 'asc' ? 'ASC' : q.get('dir') === 'desc' ? 'DESC' : (sort === 'title' || sort === 'form' ? 'ASC' : 'DESC');
  const page = Math.max(1, parseInt(q.get('page'), 10) || 1);
  const W = where.join(' AND ');
  const items = qa(`SELECT p.slug AS id, p.title, p.views, substr(p.created_at,1,10) AS date, p.featured, p.form, p.pinned,
      (SELECT COUNT(*) FROM comments c WHERE c.poem_id=p.id AND ${NOT_BANNED('c.user_id')}) AS ncom,
      (SELECT COUNT(*) FROM likes l WHERE l.poem_id=p.id) AS nlik
    FROM poems p WHERE ${W} ORDER BY ${COLS[sort]} ${dir}, p.id DESC LIMIT ? OFFSET ?`, ...args, MY_POEMS_PAGE, (page - 1) * MY_POEMS_PAGE)
    .map(r => ({ id: r.id, title: r.title, views: r.views, date: r.date, featured: !!r.featured, form: r.form, pinned: !!r.pinned, comments: r.ncom, likes: r.nlik }));
  return { items, total: q1(`SELECT COUNT(*) n FROM poems p WHERE ${W}`, ...args).n, all: q1('SELECT COUNT(*) n FROM poems WHERE user_id=?', u.id).n,
    perPage: MY_POEMS_PAGE, sort, dir: dir.toLowerCase(), url: `${SITE_URL}/poet/${u.slug}` };
});
/* pin or unpin one of my poems (pinned poems come first on my public page) */
route('POST', '/api/me/poems/:slug/pin', (ctx) => {
  const u = needUser(ctx);
  const p = q1('SELECT id, pinned FROM poems WHERE slug=? AND user_id=?', ctx.params.slug, u.id);
  if (!p) throw new HttpError(404, 'Poem not found.');
  const pinned = ctx.body.pinned === undefined ? !p.pinned : bool(ctx.body.pinned);
  run('UPDATE poems SET pinned=? WHERE id=?', pinned ? 1 : 0, p.id);
  return { pinned };
});

/* My Favorite Poems (poems I liked) and My Poems that are Member Favorites (my poems liked by others) */
route('GET', '/api/me/favorites', (ctx) => {
  const u = needUser(ctx), q = ctx.query;
  return listPoems(u.id, { limit: 30, offset: q.get('offset') }, { likedBy: u.id });
});
route('GET', '/api/me/favorited', (ctx) => {
  const u = needUser(ctx), q = ctx.query;
  return listPoems(u.id, { sort: 'liked', limit: 30, offset: q.get('offset'), includeBanned: true }, { favoritedOf: u.id });
});
/* My Inbox = comments other members left on my poems; My Outbox = comments I wrote */
route('GET', '/api/me/comments', (ctx) => {
  const u = needUser(ctx), out = ctx.query.get('box') === 'out';
  const lim = 30, off = Math.max(0, parseInt(ctx.query.get('offset'), 10) || 0);
  const cond = out ? 'c.user_id=? AND a.banned=0' : `p.user_id=? AND c.user_id<>p.user_id AND ${NOT_BANNED('c.user_id')}`;
  const from = 'FROM comments c JOIN poems p ON p.id=c.poem_id JOIN users w ON w.id=c.user_id JOIN users a ON a.id=p.user_id';
  const items = qa(`SELECT c.id, c.body AS text, substr(c.created_at,1,10) AS date, p.slug AS poem, p.title AS poem_title,
      w.slug AS poet, w.pen_name AS name, a.slug AS author, a.pen_name AS author_name ${from} WHERE ${cond} ORDER BY c.created_at DESC, c.id DESC LIMIT ? OFFSET ?`, u.id, lim, off);
  return { items, total: q1(`SELECT COUNT(*) n ${from} WHERE ${cond}`, u.id).n };
});

route('GET', '/api/me/home', (ctx) => {
  const u = needUser(ctx), id = u.id;
  const n = (sql, ...a) => q1(sql, ...a).n;
  return {
    poems: n('SELECT COUNT(*) n FROM poems WHERE user_id=?', id),
    pinned: n('SELECT COUNT(*) n FROM poems WHERE user_id=? AND pinned=1', id),
    followers: n('SELECT COUNT(*) n FROM follows WHERE followee_id=?', id),
    following: n('SELECT COUNT(*) n FROM follows WHERE follower_id=?', id),
    books: n('SELECT COUNT(*) n FROM books WHERE user_id=?', id),
    likes: n('SELECT COUNT(*) n FROM likes l JOIN poems p ON p.id=l.poem_id WHERE p.user_id=? AND l.user_id<>?', id, id),
    comments: n(`SELECT COUNT(*) n FROM comments c JOIN poems p ON p.id=c.poem_id WHERE p.user_id=? AND c.user_id<>? AND ${NOT_BANNED('c.user_id')}`, id, id),
    entries: qa(`SELECT c.slug AS contest, c.title, c.title_ro, p.slug AS poem, p.title AS poem_title FROM entries e
      JOIN contests c ON c.id=e.contest_id JOIN poems p ON p.id=e.poem_id WHERE e.user_id=? ORDER BY c.deadline DESC LIMIT 10`, id),
    premiumRequest: q1('SELECT status, substr(created_at,1,10) AS date FROM premium_requests WHERE user_id=? ORDER BY id DESC LIMIT 1', id) || null,
    unread: unreadCount(id),
    inbox: n(`SELECT COUNT(*) n FROM comments c JOIN poems p ON p.id=c.poem_id WHERE p.user_id=? AND c.user_id<>? AND ${NOT_BANNED('c.user_id')}`, id, id),
    outbox: n('SELECT COUNT(*) n FROM comments WHERE user_id=?', id),
    favorites: n('SELECT COUNT(*) n FROM likes l JOIN poems p ON p.id=l.poem_id JOIN users a ON a.id=p.user_id WHERE l.user_id=? AND a.banned=0', id),
    favorited: n('SELECT COUNT(*) n FROM poems p WHERE p.user_id=? AND EXISTS(SELECT 1 FROM likes l WHERE l.poem_id=p.id AND l.user_id<>p.user_id)', id),
    url: `${SITE_URL}/poet/${u.slug}`,   // SITE_URL is defined further down; handlers run after load
  };
});
route('GET', '/api/premium', (ctx) => {
  const u = ctx.user;
  const req = u ? q1('SELECT id, status, substr(created_at,1,10) AS date FROM premium_requests WHERE user_id=? ORDER BY id DESC LIMIT 1', u.id) : null;
  const members = qa('SELECT slug AS id, pen_name AS name FROM users WHERE premium=1 AND banned=0 AND hide_dir=0 ORDER BY pen_name COLLATE NOCASE LIMIT 1000');
  return { premium: !!(u && u.premium), request: req || null, freeBookLimit: FREE_BOOK_LIMIT, poemsPerDay: POEMS_PER_DAY, members };
});
route('POST', '/api/premium/request', (ctx) => {
  const u = needUser(ctx);
  if (u.premium) throw bad('You are already Premium.');
  if (q1("SELECT 1 FROM premium_requests WHERE user_id=? AND status='pending'", u.id)) throw new HttpError(409, 'Your request is already pending.');
  limit('prem:' + u.id, 3, 864e5);
  run('INSERT INTO premium_requests(user_id, message) VALUES (?,?)', u.id, text(ctx.body.message, 'Message', { max: 1000, multiline: true }));
  return { ok: true };
});
route('GET', '/api/me/stats', (ctx) => {
  const u = needUser(ctx);
  if (!u.premium && !isStaff(u)) throw new HttpError(402, 'Statistics are a Premium feature.');
  const poems = qa(`SELECT p.slug AS id, p.title, substr(p.created_at,1,10) AS date, p.views, ${LIKES_EXPR} AS likes,
      (SELECT COUNT(*) FROM comments c WHERE c.poem_id=p.id) AS comments,
      (SELECT COUNT(*) FROM book_poems bp WHERE bp.poem_id=p.id) AS books
      FROM poems p WHERE p.user_id=? ORDER BY p.created_at DESC`, u.id);
  const sum = k => poems.reduce((s, p) => s + p[k], 0);
  return {
    totals: { poems: poems.length, views: sum('views'), likes: sum('likes'), comments: sum('comments'),
      followers: q1('SELECT COUNT(*) n FROM follows WHERE followee_id=?', u.id).n,
      followers30: q1(`SELECT COUNT(*) n FROM follows WHERE followee_id=? AND created_at >= datetime('now','-30 days')`, u.id).n },
    poems,
  };
});

/* ---------- admin ---------- */
route('GET', '/api/admin/overview', (ctx) => {
  needStaff(ctx);
  const n = sql => q1(sql).n;
  return {
    counts: {
      members: n('SELECT COUNT(*) n FROM users WHERE famous=0 AND username IS NOT NULL'), premium: n('SELECT COUNT(*) n FROM users WHERE premium=1'),
      banned: n('SELECT COUNT(*) n FROM users WHERE banned=1'), poems: n('SELECT COUNT(*) n FROM poems'),
      comments: n('SELECT COUNT(*) n FROM comments'), threads: n('SELECT COUNT(*) n FROM threads'), replies: n('SELECT COUNT(*) n FROM replies'),
      books: n('SELECT COUNT(*) n FROM books'), posts: n('SELECT COUNT(*) n FROM posts'),
      reports: n('SELECT COUNT(*) n FROM reports WHERE resolved=0'), messages: n('SELECT COUNT(*) n FROM contact_messages WHERE handled=0'), premiumRequests: n("SELECT COUNT(*) n FROM premium_requests WHERE status='pending'"),
      signups7: n(`SELECT COUNT(*) n FROM users WHERE username IS NOT NULL AND created_at >= datetime('now','-7 days')`),
      poems7: n(`SELECT COUNT(*) n FROM poems WHERE created_at >= datetime('now','-7 days')`),
    },
  };
});
route('GET', '/api/admin/users', (ctx) => {
  needAdmin(ctx);
  const q = String(ctx.query.get('q') || '').trim();
  const l = likeEsc(q);
  const rows = qa(`SELECT u.*, (SELECT COUNT(*) FROM poems WHERE user_id=u.id) AS n FROM users u WHERE u.famous=0
      ${q ? "AND (u.username LIKE ? ESCAPE '\\' OR u.pen_name LIKE ? ESCAPE '\\')" : ''} ORDER BY u.created_at DESC LIMIT 200`, ...(q ? [l, l] : []));
  return { items: rows.map(u => ({ id: u.slug, username: u.username, name: u.pen_name, role: u.role, premium: !!u.premium, banned: !!u.banned, poems: u.n, joined: u.created_at.slice(0, 10), canLogin: !!u.password_hash, photo: !!u.photo })) };
});
route('PUT', '/api/admin/users/:slug', (ctx) => {
  const me = needAdmin(ctx);
  const u = q1('SELECT * FROM users WHERE slug=?', ctx.params.slug);
  if (!u) throw new HttpError(404, 'Poet not found.');
  const b = ctx.body;
  if (u.id === me.id && (('role' in b && b.role !== 'admin') || bool(b.banned))) throw bad('You cannot demote or ban yourself.');
  const role = 'role' in b ? (ROLES.includes(b.role) ? b.role : (() => { throw bad('Invalid role.'); })()) : u.role;
  const premium = 'premium' in b ? (bool(b.premium) ? 1 : 0) : u.premium;
  const banned = 'banned' in b ? (bool(b.banned) ? 1 : 0) : u.banned;
  tx(() => {
    run('UPDATE users SET role=?, premium=?, banned=? WHERE id=?', role, premium, banned, u.id);
    if (banned) run('DELETE FROM sessions WHERE user_id=?', u.id);
    if (bool(b.removePhoto) && u.photo) { run('UPDATE users SET photo=NULL WHERE id=?', u.id); dropPhotoFile(u.photo); }
    if (premium && !u.premium) run(`UPDATE premium_requests SET status='approved', decided_at=datetime('now') WHERE user_id=? AND status='pending'`, u.id);
    if (premium && !u.premium) notify(u.id, null, 'premium_approved', 'premium', '');
  });
  return { ok: true };
});
/* admin password reset: there is no e-mail, so an admin hands the member a temporary password */
const tempPassword = () => crypto.randomBytes(12).toString('base64url').replace(/[-_]/g, '').slice(0, 12) || crypto.randomBytes(8).toString('hex');
route('POST', '/api/admin/users/:slug/password', async (ctx) => {
  needAdmin(ctx);
  const u = q1('SELECT * FROM users WHERE slug=?', ctx.params.slug);
  if (!u || !u.username) throw new HttpError(404, 'Poet not found.');
  const password = tempPassword();
  run('UPDATE users SET password_hash=? WHERE id=?', await hashPassword(password), u.id);
  run('DELETE FROM sessions WHERE user_id=?', u.id);
  return { password };
});
route('GET', '/api/admin/poems', (ctx) => { needStaff(ctx); return listPoems(ctx.uid, { q: ctx.query.get('q') || '', featured: ctx.query.get('featured'), limit: 60, offset: ctx.query.get('offset'), includeBanned: true }); });
route('PUT', '/api/admin/poems/:slug', (ctx) => {
  needStaff(ctx);
  const on = bool(ctx.body.featured);
  if (!run(`UPDATE poems SET featured=?, featured_at=${on ? "datetime('now')" : 'NULL'} WHERE slug=?`, on ? 1 : 0, ctx.params.slug).changes) throw new HttpError(404, 'Poem not found.');
  return { ok: true };
});
route('GET', '/api/admin/comments', (ctx) => {
  needStaff(ctx);
  return {
    items: qa(`SELECT * FROM (
        SELECT 'poem' AS kind, c.id, c.body AS text, c.created_at AS at, u.slug AS poet, u.pen_name AS name, p.slug AS target, p.title AS target_title
          FROM comments c JOIN users u ON u.id=c.user_id JOIN poems p ON p.id=c.poem_id
        UNION ALL SELECT 'reply', r.id, r.body, r.created_at, u.slug, u.pen_name, CAST(t.id AS TEXT), t.title
          FROM replies r JOIN users u ON u.id=r.user_id JOIN threads t ON t.id=r.thread_id
        UNION ALL SELECT 'post', c.id, c.body, c.created_at, u.slug, u.pen_name, p.slug, p.title
          FROM post_comments c JOIN users u ON u.id=c.user_id JOIN posts p ON p.id=c.post_id
      ) ORDER BY at DESC LIMIT 100`).map(c => ({ ...c, at: c.at.slice(0, 16) })),
  };
});
route('GET', '/api/admin/reports', (ctx) => {
  needStaff(ctx);
  return { items: qa(`SELECT r.id, r.kind, r.target, r.reason, r.resolved, substr(r.created_at,1,16) AS at, u.slug AS poet, u.pen_name AS name
      FROM reports r JOIN users u ON u.id=r.user_id ORDER BY r.resolved, r.created_at DESC LIMIT 200`).map(r => ({ ...r, resolved: !!r.resolved })) };
});
route('PUT', '/api/admin/reports/:id', (ctx) => {
  needStaff(ctx);
  run('UPDATE reports SET resolved=? WHERE id=?', bool(ctx.body.resolved) ? 1 : 0, Number(ctx.params.id) || 0);
  return { ok: true };
});
route('GET', '/api/admin/messages', (ctx) => {
  needAdmin(ctx);
  return { items: qa(`SELECT m.id, m.name, m.email, m.message, m.handled, substr(m.created_at,1,16) AS at, u.slug AS poet, u.username
      FROM contact_messages m LEFT JOIN users u ON u.id=m.user_id ORDER BY m.handled, m.created_at DESC LIMIT 200`).map(m => ({ ...m, handled: !!m.handled })) };
});
route('PUT', '/api/admin/messages/:id', (ctx) => {
  needAdmin(ctx);
  run('UPDATE contact_messages SET handled=? WHERE id=?', bool(ctx.body.handled) ? 1 : 0, Number(ctx.params.id) || 0);
  return { ok: true };
});
route('GET', '/api/admin/premium', (ctx) => {
  needAdmin(ctx);
  return { items: qa(`SELECT r.id, r.message, r.status, substr(r.created_at,1,10) AS date, u.slug AS poet, u.pen_name AS name, u.username
      FROM premium_requests r JOIN users u ON u.id=r.user_id ORDER BY (r.status='pending') DESC, r.created_at DESC LIMIT 200`) };
});
route('PUT', '/api/admin/premium/:id', (ctx) => {
  needAdmin(ctx);
  const r = q1('SELECT * FROM premium_requests WHERE id=?', Number(ctx.params.id) || 0);
  if (!r) throw new HttpError(404, 'Not found.');
  const approve = bool(ctx.body.approve);
  tx(() => {
    run(`UPDATE premium_requests SET status=?, decided_at=datetime('now') WHERE id=?`, approve ? 'approved' : 'denied', r.id);
    if (approve) run('UPDATE users SET premium=1 WHERE id=?', r.user_id);
    if (r.status === 'pending') notify(r.user_id, null, approve ? 'premium_approved' : 'premium_denied', 'premium', '');
  });
  return { ok: true };
});
function contestInput(b) {
  const title = optText(b.title, 'Title (English)', { max: 120 }), title_ro = optText(b.title_ro, 'Title (Romanian)', { max: 120 });
  if (!title && !title_ro) throw bad('{field} is required.', { field: 'Title' });
  const description = optText(b.description, 'Description (English)', { max: 2000, multiline: true }), description_ro = optText(b.description_ro, 'Description (Romanian)', { max: 2000, multiline: true });
  if (!description && !description_ro) throw bad('{field} is required.', { field: 'Description' });
  const opens = isoDate(b.opens, 'Opens'), deadline = isoDate(b.deadline, 'Deadline');
  if (deadline < opens) throw bad('The deadline must be after the opening date.');
  const maxLines = parseInt(b.maxLines, 10);
  if (!(maxLines >= 1 && maxLines <= 400)) throw bad('Max lines must be between 1 and 400.');
  const forms = text(b.forms, 'Form', { required: true, max: 120 });
  if (!/any form/i.test(forms)) for (const f of forms.split(',').map(s => s.trim())) if (!FORMS.has(f)) throw bad('Unknown form: {form}', { form: f });
  const winners = Array.isArray(b.winners) ? b.winners.map(String).filter(Boolean).slice(0, 10) : [];
  for (const w of winners) if (!q1('SELECT 1 FROM poems WHERE slug=?', w)) throw bad('Poem not found: {slug}', { slug: w });
  return {
    title: title || title_ro, title_ro, description: description || description_ro, description_ro, opens, deadline, maxLines, forms,
    prize: text(b.prize, 'Prize', { required: true, max: 120 }), judge: text(b.judge, 'Judge', { required: true, max: 80 }),
    winners: winners.length ? JSON.stringify(winners) : null,
  };
}
route('POST', '/api/admin/contests', (ctx) => {
  needAdmin(ctx);
  const d = contestInput(ctx.body), slug = uniqueSlug('contests', d.title);
  run(`INSERT INTO contests(slug, title, title_ro, description, description_ro, opens, deadline, prize, judge, forms, max_lines, winners) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    slug, d.title, d.title_ro, d.description, d.description_ro, d.opens, d.deadline, d.prize, d.judge, d.forms, d.maxLines, d.winners);
  notifyWinners({ slug, title: d.title, title_ro: d.title_ro }, null, d.winners);
  return { id: slug };
});
route('PUT', '/api/admin/contests/:slug', (ctx) => {
  needAdmin(ctx);
  const c = q1('SELECT * FROM contests WHERE slug=?', ctx.params.slug);
  if (!c) throw new HttpError(404, 'Contest not found.');
  const d = contestInput(ctx.body);
  run(`UPDATE contests SET title=?, title_ro=?, description=?, description_ro=?, opens=?, deadline=?, prize=?, judge=?, forms=?, max_lines=?, winners=? WHERE id=?`,
    d.title, d.title_ro, d.description, d.description_ro, d.opens, d.deadline, d.prize, d.judge, d.forms, d.maxLines, d.winners, c.id);
  notifyWinners({ slug: c.slug, title: d.title, title_ro: d.title_ro }, c.winners, d.winners);
  return { id: c.slug };
});
route('DELETE', '/api/admin/contests/:slug', (ctx) => {
  needAdmin(ctx);
  if (!run('DELETE FROM contests WHERE slug=?', ctx.params.slug).changes) throw new HttpError(404, 'Contest not found.');
  return { ok: true };
});
route('POST', '/api/admin/challenges', (ctx) => {
  needStaff(ctx);
  const b = ctx.body;
  const title = optText(b.title, 'Title (English)', { max: 120 }), title_ro = optText(b.title_ro, 'Title (Romanian)', { max: 120 });
  const prompt = optText(b.prompt, 'Prompt (English)', { max: 1000, multiline: true }), prompt_ro = optText(b.prompt_ro, 'Prompt (Romanian)', { max: 1000, multiline: true });
  if (!(title || title_ro) || !(prompt || prompt_ro)) throw bad('Write the title and prompt in at least one language.');
  const starts = isoDate(b.starts, 'Starts'), ends = isoDate(b.ends, 'Ends');
  if (ends < starts) throw bad('The end date must be after the start date.');
  const r = run('INSERT INTO challenges(title, title_ro, prompt, prompt_ro, starts, ends) VALUES (?,?,?,?,?,?)', title || title_ro, title_ro, prompt || prompt_ro, prompt_ro, starts, ends);
  return { id: Number(r.lastInsertRowid) };
});
route('DELETE', '/api/admin/challenges/:id', (ctx) => {
  needStaff(ctx);
  if (!run('DELETE FROM challenges WHERE id=?', Number(ctx.params.id) || 0).changes) throw new HttpError(404, 'Challenge not found.');
  return { ok: true };
});

/* ================================================================== pages for browsers & search engines
   nginx serves real files (css/js/fonts) itself and sends every other GET here (location @app).
   We answer with the SPA shell (index.html) plus, per URL: <title>, description, canonical, Open Graph tags,
   the main content as plain HTML (for crawlers and link previews) and a real 404 status for unknown pages. */
const WEB_ROOT = process.env.WEB_ROOT || '/var/www/html';
const SITE_URL = (process.env.SITE_URL || 'https://contabo.space').replace(/\/$/, '');
const he = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let shell = null, shellMtime = 0;
function getShell() {
  const f = path.join(WEB_ROOT, 'index.html'), m = fs.statSync(f).mtimeMs;
  if (!shell || m !== shellMtime) { shell = fs.readFileSync(f, 'utf8'); shellMtime = m; }
  return shell;
}
const SPA_PAGES = new Set(['', 'poems', 'poem', 'poets', 'poet', 'write', 'join', 'account', 'search', 'forms', 'form', 'quotes', 'about',
  'contests', 'contest', 'challenges', 'challenge', 'library', 'book', 'books', 'forum', 'thread', 'blog', 'post', 'community',
  'tools', 'game', 'premium', 'stats', 'admin', 'privacy', 'terms', 'contact', 'notifications', 'links', 'my', 'featured', 'potd', 'recover', 'top']);
const PRIVATE_PAGES = new Set(['write', 'join', 'recover', 'account', 'search', 'stats', 'admin', 'books', 'notifications', 'my']);
const GENERIC = {
  '': ['POETIO – Poems, Poets, Contests & Community', 'POETIO – Poezii, poeți, concursuri și comunitate',
    'An international poetry community: publish and read poems, follow poets, enter contests and weekly challenges. In Romanian and English.',
    'O comunitate internațională de poezie: publică și citește poezii, urmărește poeți, participă la concursuri și provocări săptămânale.'],
  poems: ['Poems by Form, Theme & Occasion', 'Poezii pe forme, teme și ocazii', 'Search and read poems by POETIO members and classic poets: by form, theme, length, language and words.', 'Caută și citește poezii ale membrilor POETIO și ale poeților clasici: după formă, temă, lungime, limbă și cuvinte.'],
  poets: ['Poets', 'Poeți', 'Member poets and classic poets on POETIO.', 'Poeții membri și poeții clasici de pe POETIO.'],
  contests: ['Poetry Contests', 'Concursuri de poezie', 'Free poetry contests on POETIO: one entry per member.', 'Concursuri de poezie gratuite pe POETIO: o înscriere de membru.'],
  challenges: ['Weekly Challenges', 'Provocări săptămânale', 'A new writing prompt every Monday.', 'O temă nouă în fiecare luni.'],
  library: ['Library', 'Bibliotecă', "Members' books and editors' anthologies.", 'Cărțile membrilor și antologiile editorilor.'],
  forum: ['Forum', 'Forum', 'Talk craft, ask for feedback and meet other poets.', 'Discuții despre tehnică, feedback și poeți.'],
  blog: ['Blog', 'Blog', 'News, craft notes and announcements from the POETIO team.', 'Noutăți, note de tehnică și anunțuri de la echipa POETIO.'],
  community: ['Community', 'Comunitate', "What's happening on POETIO right now.", 'Ce se întâmplă acum pe POETIO.'],
  tools: ['Tools & Games', 'Unelte și jocuri', 'Syllable counter, rhyme finder, writing prompts and poetry games.', 'Numărător de silabe, căutător de rime, idei de scris și jocuri.'],
  forms: ['Types of Poems: 30 Popular Poetry Forms With Examples', 'Tipuri de poezii: 30 de forme poetice populare, cu exemple',
    'The main types of poems and poetic forms, from haiku and sonnet to sestina and free verse: definition, length, rhyme scheme or meter and a famous example for each, plus an A–Z guide.',
    'Principalele tipuri de poezii și forme poetice, de la haiku și sonet la sestină și vers liber: definiție, lungime, schemă de rimă sau metru și un exemplu celebru pentru fiecare, plus un ghid de la A la Z.'],
  quotes: ['Poetry Quotes', 'Citate despre poezie', 'What poets have said about poetry.', 'Ce au spus poeții despre poezie.'],
  about: ['About POETIO', 'Despre POETIO', 'An international home for poets and poetry readers.', 'O casă internațională pentru poeți și cititori de poezie.'],
  premium: ['POETIO Premium', 'POETIO Premium', 'Unlimited books, statistics and the poem analysis tool.', 'Cărți nelimitate, statistici și analiza poeziei.'],
  privacy: ['Privacy Policy', 'Politica de confidențialitate', 'What personal data POETIO keeps and your rights.', 'Ce date personale păstrează POETIO și drepturile tale.'],
  terms: ['Terms of Use', 'Termeni de utilizare', 'The rules of the POETIO community.', 'Regulile comunității POETIO.'],
  contact: ['Contact', 'Contact', 'Write to the POETIO team.', 'Scrie echipei POETIO.'],
  featured: ['Recommended Poems of the Week', 'Poeziile recomandate ale săptămânii',
    'Poems by POETIO members chosen by the editors for their craft, originality and feeling.',
    'Poezii ale membrilor POETIO alese de editori pentru meșteșug, originalitate și emoție.'],
  potd: ['Poem of the Day', 'Poezia zilei', 'A poem chosen every day from the poems recommended by the POETIO editors.',
    'O poezie aleasă în fiecare zi dintre poeziile recomandate de editorii POETIO.'],
  links: ['Site Links', 'Linkuri', 'Every section of POETIO on one page: member area, poems, poets, classics, resources and games.',
    'Toate secțiunile POETIO pe o singură pagină: zona membrilor, poezii, poeți, clasici, resurse și jocuri.'],
};
const snippet = (s, n = 160) => { const t = String(s || '').replace(/\s*\n\s*/g, ' / ').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : t; };
const paras = s => String(s || '').split(/\n{2,}/).map(p => `<p>${he(p).replace(/\n/g, '<br>')}</p>`).join('');
const linkList = items => items.length ? `<ul>${items.map(([href, text]) => `<li><a href="${he(href)}">${he(text)}</a></li>`).join('')}</ul>` : '';

function pageFor(parts, ro) {
  const [name = '', a] = parts;
  const L = (o, f) => (ro ? o[f + '_ro'] || o[f] : o[f] || o[f + '_ro']) || '';
  if (!SPA_PAGES.has(name)) return null;
  if (name === 'poem' && a) {
    const p = q1(`SELECT p.*, u.slug AS poet, u.pen_name, u.famous, u.years, u.banned, ${SAMPLE_SQL('u')} AS sample FROM poems p JOIN users u ON u.id=p.user_id WHERE p.slug=?`, a);
    if (!p || p.banned) return null;
    return { title: `${p.title} – ${p.pen_name}`, desc: snippet(plainPoem(p.body)), type: 'article', lang: p.lang, noindex: !!p.sample,
      html: `<article class="card"><h1>${he(p.title)}</h1><p>${ro ? 'de' : 'by'} <a href="/poet/${he(p.poet)}">${he(p.pen_name)}</a>${p.famous && p.years ? ` (${he(p.years)})` : ''}</p><div class="poem-full" lang="${he(p.lang)}">${he(plainPoem(p.body))}</div>${p.notes ? `<h2>${ro ? 'Note' : 'Notes'}</h2>${paras(p.notes)}` : ''}</article>` };
  }
  if (name === 'poet' && a && a !== 'me') {
    const u = q1('SELECT * FROM users WHERE slug=?', a);
    if (!u || u.banned) return null;
    const poems = qa('SELECT slug, title FROM poems WHERE user_id=? ORDER BY created_at DESC LIMIT 100', u.id);
    return { title: u.pen_name, desc: snippet(L(u, 'bio') || `${u.pen_name} – ${poems.length} poems on POETIO`), type: 'profile', image: photoUrl(u), noindex: isSample(u),
      html: `<h1>${he(u.pen_name)}</h1>${u.years ? `<p>${he(u.years)}</p>` : ''}<p>${he(L(u, 'bio'))}</p>${linkList(poems.map(p => ['/poem/' + p.slug, p.title]))}` };
  }
  if (name === 'book' && a) {
    const b = q1('SELECT b.*, u.pen_name, u.slug AS author, u.banned FROM books b JOIN users u ON u.id=b.user_id WHERE b.slug=?', a);
    if (!b || b.banned) return null;
    const poems = qa('SELECT p.slug, p.title FROM book_poems bp JOIN poems p ON p.id=bp.poem_id WHERE bp.book_id=? ORDER BY bp.position', b.id);
    return { title: `${L(b, 'title')} – ${b.pen_name}`, desc: snippet(L(b, 'description') || L(b, 'title')), type: 'book',
      html: `<h1>${he(L(b, 'title'))}</h1><p><a href="/poet/${he(b.author)}">${he(b.pen_name)}</a></p>${paras(L(b, 'description'))}${linkList(poems.map(p => ['/poem/' + p.slug, p.title]))}` };
  }
  if (name === 'contest' && a) {
    const c = q1('SELECT * FROM contests WHERE slug=?', a);
    if (!c) return null;
    return { title: L(c, 'title'), desc: snippet(L(c, 'description')), html: `<h1>${he(L(c, 'title'))}</h1>${paras(L(c, 'description'))}` };
  }
  if (name === 'challenge' && a) {
    const c = q1('SELECT * FROM challenges WHERE id=?', Number(a) || 0);
    if (!c) return null;
    return { title: L(c, 'title'), desc: snippet(L(c, 'prompt')), html: `<h1>${he(L(c, 'title'))}</h1>${paras(L(c, 'prompt'))}` };
  }
  if (name === 'post' && a) {
    const p = q1('SELECT * FROM posts WHERE slug=?', a);
    if (!p) return null;
    return { title: L(p, 'title'), desc: snippet(L(p, 'body')), type: 'article', html: `<article class="card"><h1>${he(L(p, 'title'))}</h1>${paras(L(p, 'body'))}</article>` };
  }
  if (name === 'thread' && a) {
    const t = q1('SELECT t.*, u.banned FROM threads t JOIN users u ON u.id=t.user_id WHERE t.id=?', Number(a) || 0);
    if (!t || t.banned) return null;
    return { title: t.title, desc: snippet(t.body), html: `<h1>${he(t.title)}</h1>${paras(t.body)}` };
  }
  if (name === 'form' && a) {
    const f = [...FORMS].find(x => formSlug(x) === a);
    return f ? { title: f, desc: GENERIC.forms[ro ? 3 : 2], html: `<h1>${he(f)}</h1><p><a href="/forms">${ro ? 'Tipuri de poezii' : 'Types of Poems'}</a></p>` } : null;
  }
  if (name === 'top') {   // /top/new (also /top) and /top/all-time
    const all = a === 'all-time';
    if (a && !all && a !== 'new') return null;
    const title = all ? (ro ? 'Top 100 poezii din toate timpurile' : 'Top 100 Poems All-time') : (ro ? 'Cele mai bune 100 de poezii noi' : '100 Best New Poems');
    const desc = all ? (ro ? 'Cele mai apreciate, comentate și citite 100 de poezii publicate vreodată de membrii POETIO.' : 'The 100 most liked, commented and read poems ever posted by POETIO members.')
      : (ro ? `Cele mai apreciate, comentate și citite 100 de poezii publicate pe POETIO în ultimele ${TOP_NEW_DAYS / 7} săptămâni.` : `The 100 most liked, commented and read poems posted on POETIO in the past ${TOP_NEW_DAYS / 7} weeks.`);
    const list = topPoems(all ? 'all' : 'new', true);
    return { title, desc, html: `<h1>${he(title)}</h1><p>${he(desc)}</p>${linkList(list.map(p => ['/poem/' + p.id, `${p.title} – ${p.poet_name}`]))}` };
  }
  const g = GENERIC[name];
  const base = { title: g ? g[ro ? 1 : 0] : 'POETIO', desc: g ? g[ro ? 3 : 2] : GENERIC[''][ro ? 3 : 2], noindex: PRIVATE_PAGES.has(name) };
  if (name === '' || name === 'poems') {   // a crawlable list of recent poems
    const recent = qa(`SELECT p.slug, p.title, u.pen_name FROM poems p JOIN users u ON u.id=p.user_id WHERE u.banned=0 AND NOT ${SAMPLE_SQL('u')} ORDER BY p.created_at DESC LIMIT 40`);
    base.html = `<h1>${he(name ? base.title : 'POETIO')}</h1><p>${he(base.desc)}</p>${linkList(recent.map(p => ['/poem/' + p.slug, `${p.title} – ${p.pen_name}`]))}`;
  } else if (name === 'featured') {
    const rec = qa(`SELECT p.slug, p.title, u.pen_name FROM poems p JOIN users u ON u.id=p.user_id WHERE u.banned=0 AND p.featured=1
      ORDER BY p.featured_at IS NULL, p.featured_at DESC, p.created_at DESC LIMIT 60`);
    base.html = `<h1>${he(base.title)}</h1><p>${he(base.desc)}</p>${linkList(rec.map(p => ['/poem/' + p.slug, `${p.title} – ${p.pen_name}`]))}`;
  } else if (name === 'forms') {
    base.html = `<h1>${he(base.title)}</h1><p>${he(base.desc)}</p>${linkList([...FORMS].map(f => ['/form/' + formSlug(f), f]))}`;
  } else base.html = `<h1>${he(base.title)}</h1><p>${he(base.desc)}</p>`;
  return base;
}

function sendPage(req, res, url) {
  const ro = /^ro\b/i.test(String(req.headers['accept-language'] || ''));
  let parts; try { parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent); } catch { parts = ['\u0000']; }
  let page = null;
  try { page = pageFor(parts, ro); } catch (e) { console.error('page', url.pathname, e); }
  const status = page ? 200 : 404;
  page = page || { title: ro ? 'Pagina nu a fost găsită' : 'Page not found', desc: '', noindex: true, html: `<h1>${ro ? 'Pagina nu a fost găsită' : 'Page not found'}</h1><p><a href="/">POETIO</a></p>` };
  const fullTitle = parts.length ? `${page.title} – POETIO` : page.title;
  const canonical = SITE_URL + (parts.length ? '/' + parts.map(encodeURIComponent).join('/') : '/');
  const head = [
    `<title>${he(fullTitle)}</title>`,
    `<meta name="description" content="${he(page.desc)}">`,
    page.noindex || status !== 200 ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${he(canonical)}">`,
    `<meta property="og:site_name" content="POETIO">`, `<meta property="og:type" content="${he(page.type || 'website')}">`,
    `<meta property="og:title" content="${he(page.title)}">`, `<meta property="og:description" content="${he(page.desc)}">`,
    `<meta property="og:url" content="${he(canonical)}">`, `<meta property="og:locale" content="${ro ? 'ro_RO' : 'en_US'}">`,
    `<meta name="twitter:card" content="summary">`,
    page.image ? `<meta property="og:image" content="${he(SITE_URL + page.image)}">` : '',
  ].filter(Boolean).join('\n');
  const html = getShell()
    .replace(/<html lang="[^"]*">/, `<html lang="${ro ? 'ro' : 'en'}">`)
    .replace(/<title>[\s\S]*?<\/title>\s*<meta name="description"[^>]*>/, head)
    .replace(/(<main [^>]*id="app"[^>]*>)/, `$1<div class="ssr">${page.html || ''}</div>`);
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'Vary': 'Accept-Language' });
  res.end(html);
}

function serveAvatar(req, res, name) {
  const u = AVATAR_RE.test(name) && q1('SELECT 1 FROM users WHERE photo=? AND banned=0', name);
  let data = null;
  if (u) { try { data = fs.readFileSync(path.join(AVATAR_DIR, name)); } catch { /* missing file */ } }
  if (!data) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-cache' }); return res.end('Not found'); }
  const type = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[name.split('.').pop()];
  // the name changes with every upload, so the picture can be cached for good
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': data.length, 'Cache-Control': 'public, max-age=31536000, immutable' });
  res.end(req.method === 'HEAD' ? undefined : data);
}

function sendSitemap(res) {
  const rows = [['/', null], ...['poems', 'poets', 'contests', 'challenges', 'library', 'forum', 'blog', 'community', 'tools', 'forms', 'quotes', 'about', 'premium', 'privacy', 'terms', 'contact', 'links', 'featured', 'potd', 'top/new', 'top/all-time'].map(p => ['/' + p, null])];
  for (const p of qa(`SELECT p.slug, COALESCE(p.updated_at, p.created_at) AS d FROM poems p JOIN users u ON u.id=p.user_id WHERE u.banned=0 AND NOT ${SAMPLE_SQL('u')} ORDER BY p.id`)) rows.push(['/poem/' + p.slug, p.d]);
  for (const u of qa(`SELECT slug FROM users u WHERE banned=0 AND NOT ${SAMPLE_SQL('u')} AND (famous=1 OR EXISTS(SELECT 1 FROM poems WHERE user_id=u.id))`)) rows.push(['/poet/' + u.slug, null]);
  for (const b of qa('SELECT b.slug, COALESCE(b.updated_at, b.created_at) AS d FROM books b JOIN users u ON u.id=b.user_id WHERE u.banned=0')) rows.push(['/book/' + b.slug, b.d]);
  for (const f of FORMS) rows.push(['/form/' + formSlug(f), null]);
  for (const c of qa('SELECT slug FROM contests')) rows.push(['/contest/' + c.slug, null]);
  for (const p of qa('SELECT slug, COALESCE(updated_at, created_at) AS d FROM posts')) rows.push(['/post/' + p.slug, p.d]);
  for (const t of qa(`SELECT id, last_at AS d FROM threads WHERE ${NOT_BANNED('user_id')}`)) rows.push(['/thread/' + t.id, t.d]);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    rows.map(([loc, d]) => `<url><loc>${he(SITE_URL + loc)}</loc>${d ? `<lastmod>${he(String(d).slice(0, 10))}</lastmod>` : ''}</url>`).join('\n') + '\n</urlset>\n';
  res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' });
  res.end(xml);
}

/* ================================================================== server */
function send(res, status, obj) {
  const data = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(data),
  });
  res.end(data);
}
function readBody(req, max = MAX_BODY) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size <= max) chunks.push(c); });   // keep reading (and dropping) so we can answer 413
    req.on('end', () => {
      if (size > max) return reject(new HttpError(413, 'Request too large.'));
      if (!chunks.length) return resolve({});
      try { const v = JSON.parse(Buffer.concat(chunks).toString('utf8')); resolve(v && typeof v === 'object' && !Array.isArray(v) ? v : {}); }
      catch { reject(bad('Invalid JSON.')); }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const started = Date.now();
  try {
    const url = new URL(req.url, 'http://localhost');
    if ((req.method === 'GET' || req.method === 'HEAD') && !url.pathname.startsWith('/api/')) {
      if (url.pathname === '/sitemap.xml') return sendSitemap(res);
      if (url.pathname.startsWith('/media/avatars/')) return serveAvatar(req, res, url.pathname.slice(15));
      return sendPage(req, res, url);
    }
    const r = routes.find(r => r.method === req.method && r.re.test(url.pathname));
    if (!r) {
      const exists = routes.some(r => r.re.test(url.pathname));
      throw new HttpError(exists ? 405 : 404, exists ? 'Method not allowed.' : 'Not found.');
    }
    // CSRF guard: state-changing requests must carry the custom header (forces a CORS preflight cross-site).
    if (req.method !== 'GET' && req.headers['x-pn'] !== '1') throw new HttpError(403, 'Forbidden.');
    const params = { ...(url.pathname.match(r.re).groups || {}) };
    try { for (const k in params) params[k] = decodeURIComponent(params[k]); } catch { throw bad('Invalid address.'); }
    const user = currentUser(req);
    const ctx = {
      req, res, user, uid: user ? user.id : -1, params, query: url.searchParams,
      body: req.method === 'GET' ? {} : await readBody(req, r.maxBody),
      ip: req.headers['x-real-ip'] || req.socket.remoteAddress,
    };
    send(res, 200, await r.fn(ctx));
  } catch (e) {
    if (e instanceof HttpError) send(res, e.status, { error: e.message, key: e.key, params: e.params });
    else { console.error(new Date().toISOString(), req.method, req.url, e); send(res, 500, { error: 'Server error, please try again.', key: 'Server error, please try again.' }); }
  }
  if (Date.now() - started > 1000) console.warn('slow', req.method, req.url, Date.now() - started + 'ms');
});
server.listen(PORT, HOST, () => console.log(`POETIO API on http://${HOST}:${PORT}`));
const stop = () => server.close(() => { db.close(); process.exit(0); });
process.on('SIGTERM', stop); process.on('SIGINT', stop);
