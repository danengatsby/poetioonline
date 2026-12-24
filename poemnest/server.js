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
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { DatabaseSync } = require('node:sqlite');

const PORT = Number(process.env.PORT) || 3400;
const HOST = '127.0.0.1';
const WEB_ROOT = process.env.WEB_ROOT || '/var/www/html';
const PN = require(path.join(WEB_ROOT, 'js', 'data.js'));
const { searchKey } = PN;
const ROMANIAN = require(path.join(WEB_ROOT,'js','i18n.js')).RO;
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
const LANGS = ['en', 'ro', 'fr', 'de', 'es', 'it', 'other'];
const ROLES = ['member', 'editor', 'admin'];
const FORUM = [
  ...[
    ['collaboration','Colaborări','Collaboration','Propune un proiect, descrie contribuțiile și stabiliți împreună cum semnați lucrarea.','Find a writing partner and agree on contributions and credit.'],
    ['ai-ethics','Poezia și etica IA','AI and poetry ethics','Discută despre transparență, atribuire și rolul autorului în scrierea asistată de IA.','Discuss transparency, attribution and the author’s role in AI-assisted writing.'],
    ['first-feedback','Primele lecturi','Gentle critique','Spune ce ți-a plăcut și propune o singură îmbunătățire concretă.','Share what worked and suggest one concrete improvement.'],
    ['close-critique','Critică aprofundată','Close critique','Cere o lectură vers cu vers, cu exemple despre ritm, sintaxă și imagini.','Request line-by-line feedback on rhythm, syntax and imagery.'],
    ['experiments','Forme experimentale','Experimental forms','Prezintă o regulă nouă de compoziție și un exemplu.','Introduce a new writing constraint and an example.'],
    ['book-reviews','Recenzii de carte','Book reviews','Scrie despre o carte și recomandă un poem pentru început.','Review a book and recommend a first poem to read.'],
    ['poetry-art','Poezie și artă','Poetry and art','Discută relația dintre imagine, poezie și ilustrație.','Discuss how images, poems and illustrations work together.'],
    ['introductions','Prezintă-te','Introductions','Povestește despre prima ta întâlnire cu poezia.','Tell us how you came to poetry.'],
    ['humor','Umor','Humor','Joacă-te cu rime și jocuri de cuvinte.','Try your hand at rhyme and wordplay.']
  ].map(([id,name_ro,name,desc_ro,desc])=>({id,name_ro,name,desc_ro,desc})),
  { id:'wall', name:'Community wall', name_ro:'Peretele comunității', desc:'Share news and short notes with other poets. Posts and replies are public.', desc_ro:'Scrie noutăți și gânduri pentru ceilalți poeți. Postările și răspunsurile sunt publice.' },
  { id:'quotes', name:'Member quotes', name_ro:'Citatele membrilor', desc:'Original thoughts and quotes by members.', desc_ro:'Gânduri și citate originale scrise de membri.' },
  { id:'stories', name:'Short stories', name_ro:'Povestiri', desc:'Read and discuss short stories by community members.', desc_ro:'Citește și comentează povestirile membrilor comunității.' },
  { id:'memorial', name:'Community tributes', name_ro:'Omagii din comunitate', desc:'The editorial team publishes tributes here. Members can share memories in the replies.', desc_ro:'Redacția publică aici texte comemorative. Membrii pot împărtăși amintiri în răspunsuri.' },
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
PRAGMA synchronous=NORMAL; PRAGMA cache_size=-16000; PRAGMA temp_store=MEMORY;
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

// Prepared-statement cache: db.prepare() re-parses SQL on every call, which is pure
// event-loop cost on hot paths (home, listings, search). Bounded LRU; entries are
// evicted oldest-first so dynamic SQL (filters/orders) cannot grow it without limit.
const stmtCache = new Map(), STMT_CACHE_MAX = 512;
function stmt(sql) {
  let s = stmtCache.get(sql);
  if (s) { stmtCache.delete(sql); stmtCache.set(sql, s); return s; }
  s = db.prepare(sql);
  stmtCache.set(sql, s);
  if (stmtCache.size > STMT_CACHE_MAX) stmtCache.delete(stmtCache.keys().next().value);
  return s;
}
const q1 = (sql, ...a) => stmt(sql).get(...a);
const qa = (sql, ...a) => stmt(sql).all(...a);
const run = (sql, ...a) => { const r = stmt(sql).run(...a); bumpContent(sql, r.changes); return r; };
// Content clock for derived caches (sitemap). Bumped only by writes that can change
// the public URL set; high-frequency writes that never enter the sitemap (poem views,
// session churn) must NOT bump it, or the cache would rebuild constantly.
// Local writes through run()/tx() are observed here; imports from other SQLite
// connections are caught by the TTL fallback in cachedSitemap().
let contentVersion = 1;
const URL_WRITE_RE = /^\s*(INSERT INTO|UPDATE|DELETE FROM)\s+(poems|users|books|book_poems|threads|posts|challenges|contests|poem_translations|entries|challenge_entries)\b/i;
// Counter-only writes never change the URL set: a viewed poem keeps its slug,
// lastmod comes from updated_at (untouched here), and views are not in the sitemap.
const NO_URL_CHANGE_RE = /^\s*UPDATE\s+poems\s+SET\s+views\s*=/i;
function bumpContent(sql, changes) {
  if (changes > 0 && typeof sql === 'string' && URL_WRITE_RE.test(sql) && !NO_URL_CHANGE_RE.test(sql)) contentVersion++;
}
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
addCol('contests','max_entries','INTEGER');
addCol('contests', 'description_ro', 'TEXT');
addCol('follows', 'created_at', 'TEXT');
db.exec(`
CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS external_poems(
  poet_slug TEXT NOT NULL,
  slug TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  source_url TEXT NOT NULL,
  likes INTEGER NOT NULL DEFAULT 0,
  position INTEGER NOT NULL DEFAULT 0);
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
addCol('poems', 'source_url', 'TEXT');
addCol('poems', 'external_text', 'INTEGER NOT NULL DEFAULT 0');
addCol('threads', 'title_ro', 'TEXT');
addCol('threads', 'body_ro', 'TEXT');
addCol('threads', 'reading_links', 'TEXT');
const AVATAR_DIR = path.join(DATA_DIR, 'media', 'avatars');
fs.mkdirSync(AVATAR_DIR, { recursive: true, mode: 0o700 });
const THUMB_DIR = path.join(DATA_DIR, 'media', 'thumbs');
fs.mkdirSync(THUMB_DIR, { recursive: true, mode: 0o700 });
const thumbPath = name => path.join(THUMB_DIR, name + '.webp');
const AVATAR_RE = /^[a-z0-9_-]{1,60}-[a-f0-9]{16}\.(jpg|png|webp)$/;
const AVATAR_MAX = 600 * 1024;
const photoUrl = u => (u && u.photo && !u.banned ? '/media/avatars/' + u.photo : null);
function dropPhotoFile(name) {
  if (!name || !AVATAR_RE.test(name)) return;
  for (const file of [path.join(AVATAR_DIR, name), thumbPath(name)]) fs.rm(file, {force:true}, () => {});
}

// One background job at a time, only on upload or startup. A missing encoder
// leaves the original available, and a public request can never trigger a conversion.
const transcode = promisify(execFile);
const photoExists = name => q1('SELECT 1 FROM users WHERE photo=?', name);
let thumbQueue = Promise.resolve();
function makeThumb(name, pending=false) {
  // A new administrator upload must decode successfully before it can replace the old photo.
  const job = thumbQueue.then(async () => {
    const target = thumbPath(name);
    if (!pending && (fs.existsSync(target) || !photoExists(name))) return;
    const format = {jpg:'jpeg_pipe',png:'png_pipe',webp:'webp_pipe'}[name.split('.').pop()];
    const {stdout} = await transcode('/usr/bin/ffmpeg', [
      '-v','error','-nostdin','-threads','1','-filter_threads','1','-max_pixels','16000000',
      '-protocol_whitelist','file','-f',format,'-i',path.join(AVATAR_DIR,name),
      '-frames:v','1','-vf','scale=96:96:force_original_aspect_ratio=increase:flags=lanczos,crop=96:96',
      '-c:v','libwebp','-quality','80','-threads','1','-f','webp','pipe:1'
    ], {encoding:'buffer', timeout:5000, killSignal:'SIGKILL', maxBuffer:128*1024});
    if (!stdout.length) throw new Error('Empty image');
    if (pending || photoExists(name)) fs.writeFileSync(target, stdout, {mode:0o600});
  });
  thumbQueue = job.catch(() => {}); // keep processing subsequent photos after a failed conversion
  return job;
}
function queueThumb(name) {
  if (AVATAR_RE.test(name)) makeThumb(name).catch(err => console.warn('Avatar preview unavailable:', err.code || 'conversion failed'));
}
for (const row of qa('SELECT photo FROM users WHERE photo IS NOT NULL')) queueThumb(row.photo);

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
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || isNaN(Date.parse(s + 'T00:00:00Z')) || new Date(s+'T00:00:00Z').toISOString().slice(0,10)!==s) throw bad('{field} must be a valid date.', { field: name });
  return s;
}
const lineCount = body => body.split('\n').filter(l => l.trim()).length;
const bool = v => v === true || v === 1 || v === '1' || v === 'true';

/* rate limiter — persistent (survives restarts, shared if the process is ever
   split). One row per counted hit; a periodic sweep drops rows older than the
   longest window any caller uses (24 h). Keys are opaque strings built by callers
   ('login:<ip>', 'comment:<uid>', ...), so no schema change is needed to add one. */
db.exec(`CREATE TABLE IF NOT EXISTS rate_hits(key TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS rate_hits_key_at ON rate_hits(key, at);`);
const rateCount = (key, since) => q1('SELECT COUNT(*) n FROM rate_hits WHERE key=? AND at>?', key, since).n;
const rateHit = (key, at = Date.now()) => run('INSERT INTO rate_hits(key, at) VALUES (?,?)', key, at);
const rateClear = key => run('DELETE FROM rate_hits WHERE key=?', key);
function limit(key, max, windowMs) {
  const now = Date.now();
  // Count-then-insert inside one transaction so concurrent requests cannot both
  // slip under the cap (single process today, but correct under any topology).
  const over = tx(() => {
    const n = rateCount(key, now - windowMs);
    if (n >= max) return true;
    rateHit(key, now);
    return false;
  });
  if (over) throw new HttpError(429, 'Too many requests, please slow down and try again later.');
}
setInterval(() => run('DELETE FROM rate_hits WHERE at < ?', Date.now() - 86400e3), 3600e3).unref();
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
/* __Host- prefix: browser-enforced Secure + Path=/ + no Domain, so a subdomain
   (or a misbehaving proxy) can neither set nor overwrite this cookie. Secure is
   unconditional — the app is only ever served over HTTPS through nginx; the old
   x-forwarded-proto sniff could silently drop it behind a wrong proxy. */
const SESSION_COOKIE = '__Host-pn_sid';
function sessionCookie(req, value, maxAge) {
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Secure${maxAge == null ? '' : `; Max-Age=${maxAge}`}`;
}
function sessionToken(req) {
  const c = cookies(req);
  return c[SESSION_COOKIE] || c.pn_sid || '';
}
/* remember=false: the cookie ends when the browser closes and the session lasts at most one day */
function startSession(req, res, userId, remember = true) {
  const token = crypto.randomBytes(32).toString('base64url');
  // A fresh sign-in supersedes every older session of this account (stolen-cookie
  // hygiene): the previous session, if any, dies here instead of living 30 days.
  run('DELETE FROM sessions WHERE user_id=?', userId);
  run('INSERT INTO sessions(token_hash, user_id, expires_at) VALUES (?,?,?)', sha256(token), userId, Date.now() + (remember ? SESSION_DAYS : 1) * 864e5);
  res.setHeader('Set-Cookie', sessionCookie(req, token, remember ? SESSION_DAYS * 86400 : null));
}
function currentUser(req) {
  const t = sessionToken(req); if (!t) return null;
  return q1('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?', sha256(t), Date.now()) || null;
}
const isStaff = u => !!u && (u.role === 'editor' || u.role === 'admin');
/* sample (demo) members created by the seed: no login, not classic poets, not the staff account */
const isSample = u => !!u && !u.username && !u.famous && u.role === 'member';
const SAMPLE_SQL = a => `(${a}.username IS NULL AND ${a}.famous=0 AND ${a}.role='member')`;
// Shared by the API and the initial HTML. Keep samples in the general catalogue only.
const ELIGIBLE_SQL = `u.banned=0 AND NOT ${SAMPLE_SQL('u')}`;
const LISTED_POET = 'u.username IS NOT NULL AND u.famous=0 AND u.hide_dir=0 AND u.banned=0';
const RECOMMENDED_SQL = `${LISTED_POET} AND p.featured=1`;
db.function('site_today',()=>today());
const UNEXPIRED = '(t.expires IS NULL OR t.expires>=site_today())';
const REGISTERED_MEMBER = "username IS NOT NULL AND famous=0 AND banned=0";
const REAL_MEMBERS_SQL = `SELECT COUNT(*) n FROM users WHERE ${REGISTERED_MEMBER}`;
const isAdmin = u => !!u && u.role === 'admin';
/* content of banned members is hidden from the public (staff still see it where noted) */
const NOT_BANNED = col => `${col} NOT IN (SELECT id FROM users WHERE banned=1)`;
// Editorial topics have parallel texts. Member discussions keep their original language.
const threadTitle = ui => ui === 'ro' ? 'coalesce(t.title_ro,t.title)' : 't.title';
const readingLinks = t => t.reading_links ? JSON.parse(t.reading_links) : [];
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
  visibleOnline: !!(u.show_online && !u.hide_dir), joined: u.created_at.slice(0, 10), role: u.role, premium: !!u.premium, banned: !!u.banned, photo: photoUrl(u),
});

/* ================================================================== poems */
// Reading a translation never creates a second poem. Writes always target the original.
db.exec(`
CREATE TABLE IF NOT EXISTS poem_translations (
  poem_id INTEGER NOT NULL REFERENCES poems(id) ON DELETE CASCADE,
  lang TEXT NOT NULL CHECK(lang IN ('ro','en')),
  title TEXT NOT NULL, body TEXT NOT NULL, lines INTEGER NOT NULL,
  current INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY(poem_id,lang)
) WITHOUT ROWID;
CREATE TRIGGER IF NOT EXISTS poem_original_changed
AFTER UPDATE OF title,body,lang ON poems
WHEN NEW.body <> OLD.body OR NEW.title <> OLD.title OR NEW.lang <> OLD.lang
BEGIN
  UPDATE poem_translations SET current=0 WHERE poem_id=OLD.id;
END;
`);
for (const lang of ['ro', 'en']) {
  db.exec(`CREATE TEMP VIEW poems_${lang} AS
    SELECT p.id, p.slug, p.user_id, coalesce(t.title,p.title) AS title, coalesce(t.body,p.body) AS body,
      p.category, p.form, p.base_likes, p.views, p.created_at, p.updated_at, coalesce(t.lang,p.lang) AS lang,
      p.featured, p.cats, p.keywords, p.notes, p.source_url, p.external_text, p.pinned, p.featured_at, coalesce(t.lines,p.lines) AS lines
    FROM poems p LEFT JOIN poem_translations t
      ON t.poem_id=p.id AND t.lang='${lang}' AND t.current=1;`);
}
// Only these fixed identifiers can be used as SQL sources.
const textLanguage = (params, fallback) => ['ro','en'].includes(params.get('lang')) ? params.get('lang') : fallback;
const poemSource = ui => ui === 'ro' ? 'poems_ro' : ui === 'en' ? 'poems_en' : 'poems';
// The catalog uses the selected language. A direct link still opens the original when no translation exists.
const catalog = ui => ui === 'ro' ? "(SELECT * FROM poems_ro WHERE lang='ro')"
  : ui === 'en' ? "(SELECT * FROM poems_en WHERE lang='en')" : 'poems';
const hasTranslation = id => !!q1('SELECT 1 FROM poem_translations WHERE poem_id=? AND current=1', id);

const POEM_COLS = `p.id AS _id, p.user_id AS _uid, p.slug AS id, p.title, p.body, p.category, p.form, p.lang, p.featured,
  p.cats AS _cats, p.keywords AS _kw, p.notes, p.source_url, p.external_text, p.pinned, p.lines, CASE WHEN u.banned=0 THEN u.photo END AS _photo,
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
const plainPoem = PN.plainPoem; // shared strip helper (js/data.js); see note there
function clip(body, n = 14) { const l = body.split('\n'); return l.length > n ? l.slice(0, n).join('\n') + '\n…' : body; }
function poemOut(r, full = false) {
  if (!r) return r;
  const { _id, _uid, _cats, _kw, _photo, ...o } = r;
  o.poet_photo = _photo ? '/media/avatars/' + _photo : null;
  for (const k of ['famous', 'liked', 'mine', 'featured', 'pinned', 'poet_premium', 'poet_sample', 'external_text']) o[k] = !!o[k];
  if (o.poet_sample) o.featured = false;
  o.categories = _cats ? _cats.split('|').filter(Boolean) : [o.category];
  o.keywords = _kw ? _kw.split(',') : [];
  if (!full) { o.body = clip(o.body); delete o.notes; delete o.source_url; }
  return o;
}
const noBody = ({ body, ...p }) => p;
const likeEsc = s => '%' + s.replace(/[\\%_]/g, m => '\\' + m) + '%';

// SQLite's LIKE only folds ASCII. Search normalized copies, never the displayed text.
// Separate fields with a control character so a phrase cannot straddle two columns.
db.function('search_contains', { deterministic: true }, (value, key) => Number(PN.searchContains(value, key)));
// Name filters also accept short prefixes, for example "Mi" for "Mihai".
db.function('name_contains', { deterministic: true }, (value, key) => Number(!!key && searchKey(value).includes(key)));
const searchIn = (...fields) => `search_contains(${fields.map(f => `coalesce(${f},'')`).join(' || char(31) || ')}, ?)`;
const poemMatch = searchIn('p.title', 'p.body', 'u.pen_name', 'p.category', 'p.form', 'p.keywords');

// Rank the complete match set before paging, including accent-insensitive author names.
db.function('poem_rank', { deterministic: true }, (title, author, q) => {
  const name = searchKey(author), text = searchKey(title);
  if (text === q) return 0;
  if (name === q || name.split(/[^\p{L}\p{N}]+/u).includes(q)) return 1;
  if (text.startsWith(q)) return 2;
  if (name.includes(q)) return 3;
  return text.includes(q) ? 4 : 5;
});

// Monday-based rotation in the site's calendar. Pick one work per visible author.
// Suggestions are computed at read time and never change editorial flags or the daily poem.
function weeklyIds(lang) {
  const week = Math.floor((siteDay() + 3) / 7);
  const candidates = qa(`SELECT p.id,p.user_id FROM ${catalog(lang)} p JOIN users u ON u.id=p.user_id
      WHERE ${LISTED_POET} ORDER BY p.user_id,p.id`);
  const authors=new Map();
  for(const p of candidates){
    if(!authors.has(p.user_id)) authors.set(p.user_id,[]);
    authors.get(p.user_id).push(p.id);
  }
  const groups=[...authors.values()];
  return groups.slice(0,6).map((_,i)=>{
    const poems=groups[(week+i)%groups.length];
    return poems[week%poems.length];
  });
}
// Index the translated titles and verses once per language. The cache holds IDs
// and collection names, never the texts. Local writes clear it, data_version
// also catches imports (e.g. new translations) from other SQLite connections.
const topicCache = new Map();
function readingIndex(lang) {
  const version = q1('PRAGMA data_version').data_version;
  const cached = topicCache.get(lang);
  if (cached?.version === version) return cached;
  const topics = new Map(), terms = new Map();
  for (const [name, words] of Object.entries(PN.readingTopics)) {
    topics.set(name, []);
    for (const word of searchKey(words[lang]).split(' ')) terms.set(word, name);
  }
  // Match whole words only, so “vară” never matches “primăvară”.
  const pattern = new RegExp('\\b(?:' + [...terms.keys()].join('|') + ')\\b', 'g');
  const categories = new Set(), forms = new Set();
  const titleCounts = new Map(), repeatedTitles = new Map(), authorCounts = new Map();
  let total = 0, classics = 0;
  const rows = db.prepare(`SELECT p.id, p.user_id, p.title, p.body, p.category, p.cats, p.form, u.famous, ${SAMPLE_SQL('u')} AS sample
      FROM ${catalog(lang)} p JOIN users u ON u.id=p.user_id WHERE u.banned=0 ORDER BY p.id`);
  for (const p of rows.iterate()) {
    total++;
    classics += p.famous;
    if (p.sample) continue;
    authorCounts.set(p.user_id,(authorCounts.get(p.user_id) || 0) + 1);
    // Distinguish identically titled pieces by the same author in the HTML
    // title only. The poem, heading and original name are left untouched.
    const key = p.user_id + ':' + p.title;
    const occurrence = (titleCounts.get(key) || 0) + 1;
    titleCounts.set(key,occurrence);
    if (occurrence > 1) repeatedTitles.set(p.id,occurrence);
    forms.add(p.form);
    categories.add(p.category);
    for (const category of (p.cats || '').split('|')) if (category) categories.add(category);
    const words = searchKey(p.title + ' ' + plainPoem(p.body)).match(pattern);
    if (words) for (const name of new Set(words.map(word => terms.get(word)))) topics.get(name).push(p.id);
  }
  for (const [name, matches] of topics) if (matches.length) categories.add(name);
  const collections = {total, classics, categories: [...categories], forms: [...forms]};
  const index = {version, topics, collections, repeatedTitles, authorCounts};
  topicCache.set(lang, index);
  return index;
}

function listPoems(uid, f = {}, x = {}) {
  const topic = Object.hasOwn(PN.readingTopics, f.cat);
  const ui = f.ui || (topic ? 'en' : undefined);
  // Author and country reading links can show originals without translations.
  // An explicit language filter still limits results to the requested language.
  const multilingual = f.lang==='all' || (!f.lang && (f.country || f.poet));
  if(f.lang==='all')f={...f,lang:''};
  const source = f.lang || multilingual ? poemSource(f.lang || ui) : catalog(ui);
  const where = [], args = [];
  if (!multilingual && f.sort==='new' && (!f.type || f.type==='all') && !f.cat && !f.form && !f.q && !f.minl && !f.maxl &&
      !f.following && !f.poet && !x.unread && !x.likedBy && !x.favoritedOf && !bool(f.featured)) {
    where.push(`p.id IN (SELECT id FROM (
        SELECT p.id,p.created_at,row_number() OVER (PARTITION BY p.user_id ORDER BY p.created_at DESC,p.id DESC) AS pos
        FROM ${catalog(f.lang||ui)} p JOIN users u ON u.id=p.user_id WHERE ${LISTED_POET}
      ) WHERE pos=1 ORDER BY created_at DESC,id DESC LIMIT 200)`);
  }
  if (x.unread) {
    where.push('p.user_id<>? AND NOT EXISTS(SELECT 1 FROM poem_reads r WHERE r.reader=? AND r.poem=p.id)');
    args.push(uid,uid);
  }
  if (x.likedBy) { where.push('p.id IN (SELECT poem_id FROM likes WHERE user_id=?)'); args.push(x.likedBy); }   // My Favorite Poems
  if (x.favoritedOf) { where.push('p.user_id=? AND EXISTS(SELECT 1 FROM likes l WHERE l.poem_id=p.id AND l.user_id<>p.user_id)'); args.push(x.favoritedOf); }   // my poems other members liked
  if (!x.includeBanned) where.push('u.banned=0');
  if (f.type === 'member') where.push('u.famous=0 AND u.username IS NOT NULL');
  if (f.type === 'famous') where.push('u.famous=1');
  if (topic) {
    const lang = f.lang || ui;
    const matches = ['ro','en'].includes(lang) ? readingIndex(lang).topics.get(f.cat) : [];
    where.push(ELIGIBLE_SQL, 'p.id IN (SELECT value FROM json_each(?))');
    args.push(JSON.stringify(matches));
  } else if (f.cat) { where.push(`(p.category=? OR p.cats LIKE ? ESCAPE '\\')`); args.push(f.cat, likeEsc('|' + f.cat + '|')); }
  if (f.form) { where.push('p.form=?'); args.push(f.form); }
  if (f.lang) { where.push('p.lang=?'); args.push(f.lang); }
  if (f.poet) { where.push('u.slug=?'); args.push(f.poet); }
  if (f.country) {
    where.push('u.hide_dir=0',ELIGIBLE_SQL);
    if(f.country==='United Kingdom') where.push("u.country IN ('United Kingdom','England','Scotland','Wales','Northern Ireland')");
    else { where.push('u.country=?');args.push(f.country); }
  }
  if(bool(f.premium)) where.push(LISTED_POET,'u.premium=1');
  if (f.exclude) { where.push('p.slug<>?'); args.push(f.exclude); }
  let automatic = false;
  if (bool(f.featured)) where.push(RECOMMENDED_SQL);
  else if (f.sort === 'featured' || f.sort === 'recommended') {
    const lang = f.lang || f.ui || '';
    if (q1(`SELECT 1 FROM ${source} p JOIN users u ON u.id=p.user_id WHERE ${RECOMMENDED_SQL} AND (?='' OR p.lang=?) LIMIT 1`, lang, lang)) {
      where.push(RECOMMENDED_SQL);
    } else {
      automatic = true;
      const ids = weeklyIds(lang);
      where.push(ids.length ? `p.id IN (${ids.map(() => '?').join(',')})` : '0');
      args.push(...ids);
    }
  } else if (f.sort === 'liked' || f.sort === 'views' || x.eligible) where.push(ELIGIBLE_SQL);
  if (bool(f.following)) { where.push('p.user_id IN (SELECT followee_id FROM follows WHERE follower_id=?)'); args.push(uid); }
  const minl = parseInt(f.minl, 10), maxl = parseInt(f.maxl, 10);
  if (minl > 0) { where.push('p.lines>=?'); args.push(minl); }
  if (maxl > 0) { where.push('p.lines<=?'); args.push(maxl); }
  let rankQuery;
  if (f.q) {
    // mode: exact = the whole phrase; all = every word somewhere (default); any = at least one word
    const q = searchKey(f.q).trim().slice(0, 100);
    const words = f.mode === 'exact' && q ? [q] : [...new Set(q.split(/\s+/).filter(Boolean))].slice(0, 8);
    if (words.length) {
      where.push('(' + words.map(() => poemMatch).join(f.mode === 'any' ? ' OR ' : ' AND ') + ')');
      args.push(...words);
      if (!f.sort || f.sort === 'relevance') rankQuery = q;
    } else if (String(f.q).trim()) where.push('0');
  }
  const W = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const order = rankQuery ? 'poem_rank(p.title,u.pen_name,?), p.created_at DESC, p.id DESC'
    : f.sort === 'recommended' ? 'p.featured_at IS NULL, p.featured_at DESC, p.created_at DESC, p.id DESC'   // newest recommendations first
    : f.sort === 'short' ? 'p.lines, p.id DESC' : f.sort === 'long' ? 'p.lines DESC, p.id DESC' : f.sort === 'random' ? 'RANDOM()'
    : f.sort === 'liked' ? `${LIKES_EXPR} DESC, p.id DESC` : f.sort === 'title' ? 'p.title COLLATE NOCASE' : f.sort === 'views' ? 'p.views DESC'
    : (f.poet ? 'p.pinned DESC, ' : '') + 'p.created_at DESC, p.id DESC';   // on a poet's own list, poems they chose to show first
  const lim = Math.min(Math.max(parseInt(f.limit, 10) || 24, 1), 60), offset = Math.max(parseInt(f.offset, 10) || 0, 0);
  const total = q1(`SELECT COUNT(*) n FROM ${source} p JOIN users u ON u.id=p.user_id ${W}`, ...args).n;
  const items = qa(`SELECT ${POEM_COLS} FROM ${source} p JOIN users u ON u.id=p.user_id ${W} ORDER BY ${order} LIMIT ? OFFSET ?`, uid, uid, ...args, ...(rankQuery ? [rankQuery] : []), lim, offset).map(r => poemOut(r, bool(f.full)));
  return { items, total, ...(automatic ? { automatic: true } : {}) };
}
const poemRaw = (uid, slug, ui) => q1(`SELECT ${POEM_COLS} FROM ${poemSource(ui)} p JOIN users u ON u.id=p.user_id WHERE p.slug=?`, uid, uid, slug);

function poetOut(u) {
  const topPoems = u.famous ? qa(`SELECT p.slug,p.title,(p.base_likes+(SELECT count(*) FROM likes l WHERE l.poem_id=p.id)) AS likes
    FROM poems p WHERE p.user_id=? ORDER BY likes DESC,p.id LIMIT 3`, u.id).map(p => ({ id:p.slug,title:p.title,likes:p.likes,external:false })) : [];
  return {
    id: u.slug, name: u.pen_name, famous: !!u.famous, years: u.years, country: u.country, bio: u.bio, bio_ro: u.bio_ro || null,
    joined: u.created_at.slice(0, 10), role: u.role, premium: !!u.premium, sample: isSample(u), photo: photoUrl(u),
    poems: q1('SELECT COUNT(*) n FROM poems WHERE user_id=?', u.id).n,
    topPoems: topPoems.slice(0,3),
  };
}

/* ================================================================== contests & challenges */
function contestStatus(c) { const t = today(); return t < c.opens ? 'soon' : t > c.deadline ? 'closed' : 'open'; }
function contestOut(c) {
  return {
    id: c.slug, title: c.title, title_ro: c.title_ro, desc: c.description, desc_ro: c.description_ro,
    opens: c.opens, deadline: c.deadline, prize: c.prize, judge: c.judge, forms: c.forms, maxLines: c.max_lines, maxEntries:c.max_entries,
    status: contestStatus(c), entries: c.base_entries + q1('SELECT COUNT(*) n FROM entries WHERE contest_id=?', c.id).n,
  };
}
function contestAllowsForm(c, form) {
  if (/any form/i.test(c.forms)) return true;
  return c.forms.split(',').map(s => s.trim().toLowerCase()).includes(String(form).toLowerCase());
}
function enterContest(user, contest, poem) {
  if(q1('SELECT 1 FROM portal_hosts WHERE contest=? AND host=?',contest.id,user.id)) throw new HttpError(403,'The judge cannot compete.');
  if (contestStatus(contest) !== 'open') throw bad('This contest is not open for entries.');
  if (poem.user_id !== user.id) throw new HttpError(403, 'You can only enter your own poems.');
  if (lineCount(plainPoem(poem.body)) > contest.max_lines) throw bad('This contest allows at most {n} lines.', { n: contest.max_lines });
  if (!contestAllowsForm(contest, poem.form)) throw bad('This contest only accepts: {forms}.', { forms: contest.forms });
  if (q1('SELECT 1 FROM entries WHERE contest_id=? AND user_id=?', contest.id, user.id)) throw new HttpError(409, 'You have already entered this contest (one entry per member).');
  if(contest.max_entries && contest.base_entries+q1('SELECT COUNT(*) AS n FROM entries WHERE contest_id=?',contest.id).n>=contest.max_entries)
    throw new HttpError(409,'This contest is full.');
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

/* CSP violation reports (report-uri in the nginx CSP). Browsers POST a JSON
   document; we keep only the violated directive + blocked URI host, rate-limited
   per IP, and log it. No page content or personal data is stored. */
db.exec(`CREATE TABLE IF NOT EXISTS csp_reports(at INTEGER NOT NULL, directive TEXT, blocked TEXT, ip TEXT);
CREATE INDEX IF NOT EXISTS csp_reports_at ON csp_reports(at);`);
setInterval(() => run('DELETE FROM csp_reports WHERE at < ?', Date.now() - 30 * 86400e3), 86400e3).unref();
route('POST', '/api/csp-report', ({ body, ip, req }) => {
  limit('csp:' + ip, 30, 3600e3);
  const doc = body && typeof body === 'object' ? (body['csp-report'] || body) : {};
  const directive = String(doc['violated-directive'] || doc.effectiveDirective || '').slice(0, 80);
  let blocked = String(doc['blocked-uri'] || doc.blockedURI || '').slice(0, 200);
  try { blocked = new URL(blocked).host || blocked.slice(0, 60); } catch { blocked = blocked.slice(0, 60); }
  run('INSERT INTO csp_reports(at, directive, blocked, ip) VALUES (?,?,?,?)', Date.now(), directive, blocked, String(ip || '').slice(0, 64));
  return { ok: true };
});

/* ---------- auth ---------- */
route('GET', '/api/me', ({ user }) => ({ user: publicUser(user), unread: user ? unreadCount(user.id) : 0,
  recovery: user ? { email: user.email || '', question: user.sec_q || '' } : null, settings: user ? settingsOut(user) : null }));
const settingsOut = u => ({ showOnline:!!u.show_online, allowMessages:!!u.allow_messages, notifyComments: u.notify_comments !== 0, notifyReplies: u.notify_replies !== 0,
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
  // Lockout is keyed by (ip, account), not account alone: an attacker who sprays
  // wrong passwords at a victim only locks their own IP out of that account, the
  // victim signing in from another address is unaffected. Distributed guessing is
  // still bounded by the per-IP login cap above and the scrypt cost per attempt.
  const failKey = 'loginfail:' + ip + ':' + (u ? u.id : '');
  if (u && rateCount(failKey, Date.now() - LOGIN_LOCK_MS) >= LOGIN_FAILS)
    throw new HttpError(429, 'This account is locked for 15 minutes after {n} failed sign-in attempts.', { n: LOGIN_FAILS });
  const ok = await checkPassword(password, u && u.password_hash);
  if (!u || !ok) {
    if (u) rateHit(failKey);
    throw new HttpError(401, 'Wrong username or password.');
  }
  if (u.banned) throw new HttpError(403, 'Your account is suspended.');
  rateClear(failKey);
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
  const failKey = 'loginfail:' + ip + ':' + u.id;   // same (ip, account) lock as login
  if (rateCount(failKey, Date.now() - LOGIN_LOCK_MS) >= LOGIN_FAILS) throw new HttpError(429, 'This account is locked for 15 minutes after {n} failed sign-in attempts.', { n: LOGIN_FAILS });
  const pw = String(body.password || '');
  if (pw.length < 8 || pw.length > 200) throw bad('Password must be 8–200 characters.');
  if (!(await checkPassword(secAnswer(body.answer), u.sec_a_hash))) {
    rateHit(failKey);
    throw new HttpError(403, 'The answer is wrong.');
  }
  rateClear(failKey);
  run('UPDATE users SET password_hash=? WHERE id=?', await hashPassword(pw), u.id);
  run('DELETE FROM sessions WHERE user_id=?', u.id);
  startSession(req, res, u.id, true);
  return { user: publicUser(q1('SELECT * FROM users WHERE id=?', u.id)) };
});

route('POST', '/api/logout', ({ req, res }) => {
  const t = sessionToken(req); if (t) run('DELETE FROM sessions WHERE token_hash=?', sha256(t));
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
    run('UPDATE users SET show_online=?,allow_messages=? WHERE id=?',
      yes(st.showOnline,u.show_online),yes(st.allowMessages,u.allow_messages),u.id);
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
  run('DELETE FROM sessions WHERE user_id=? AND token_hash<>?', u.id, sha256(sessionToken(ctx.req)));
  return { ok: true };
});

/* profile photo: the browser resizes the picture and sends it as a data: URL (JPEG, PNG or WebP, at most 600 KB) */
const MAGIC = { jpg: b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff, png: b => b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
  webp: b => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP' };
function storePhoto(u, data) {
  if (typeof data !== 'string') throw bad('Choose a JPG, PNG or WebP image.');
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(data);
  if (!m) throw bad('Choose a JPG, PNG or WebP image.');
  const ext = m[1] === 'jpeg' ? 'jpg' : m[1], buf = Buffer.from(m[2], 'base64');
  if (buf.length > AVATAR_MAX) throw new HttpError(413, 'That image is too large.');
  if (buf.length < 100 || !MAGIC[ext](buf)) throw bad('Choose a JPG, PNG or WebP image.');
  const name = `${u.slug.replace(/[^a-z0-9_-]/g, '').slice(0, 60) || 'user'}-${crypto.randomBytes(8).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(AVATAR_DIR, name), buf, { mode: 0o600, flag: 'wx' });
  return name;
}
route('PUT', '/api/me/photo', (ctx) => {
  const u = needUser(ctx);
  limit('photo:' + u.id, 20, 3600e3);
  const name = storePhoto(u, ctx.body.data);
  run('UPDATE users SET photo=? WHERE id=?', name, u.id);
  queueThumb(name);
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
    ...members.exportData(id),
    ...participation.exportData(id),
    subscription:editions.status(id),
    profile_cover:extra.meta('cover',id).revision?SITE_URL+'/api/art/cover/'+encodeURIComponent(u.slug):null,
    attachments:qa('SELECT p.slug,a.caption,a.video,a.image IS NOT NULL has_image FROM poem_attachments a JOIN poems p ON p.id=a.poem_id WHERE p.user_id=?',id).map(a=>({...a,url:a.has_image?SITE_URL+'/api/art/poem/'+encodeURIComponent(a.slug):null})),
    featured_selection:q1('SELECT p.slug FROM premium_selections s JOIN poems p ON s.poem_id=p.id WHERE s.user_id=?',id)?.slug||null,
    quiz_history:qa('SELECT day,topic,score,step,done FROM daily_quizzes WHERE user_id=?',id),
    campaign_requests:qa('SELECT brand,title,body,link,starts,ends,status FROM sponsor_requests WHERE owner=?',id),
    recordings:qa('SELECT p.slug,r.updated FROM poem_recordings r JOIN poems p ON p.id=r.poem WHERE p.user_id=?',id)
      .map(x=>({...x,url:SITE_URL+'/api/recordings/'+encodeURIComponent(x.slug)})),
    blog_posts:qa('SELECT slug,title,title_ro,body,body_ro,created_at FROM posts WHERE user_id=?',id),
    exported_at: new Date().toISOString(), site: `POETIO (${new URL(SITE_URL).host})`,
    profile: { ...profile, sec_a_hash: undefined, security_answer: profile.sec_a_hash ? '(stored only as a scrypt hash)' : null, password: password_hash ? '(stored only as a scrypt hash)' : null },
    poems: qa('SELECT slug, title, body, category, form, lang, views, created_at, updated_at FROM poems WHERE user_id=?', id),
    comments: qa('SELECT p.slug AS poem, c.body, c.created_at FROM comments c JOIN poems p ON p.id=c.poem_id WHERE c.user_id=?', id),
    blog_comments: qa('SELECT p.slug AS post, c.body, c.created_at FROM post_comments c JOIN posts p ON p.id=c.post_id WHERE c.user_id=?', id),
    forum_topics: qa('SELECT id, category, title, body, created_at FROM threads WHERE user_id=?', id),
    forum_replies: qa('SELECT thread_id, body, created_at FROM replies WHERE user_id=?', id),
    books: qa('SELECT id, slug, kind, title, title_ro, description, description_ro, buy_url, created_at FROM books WHERE user_id=?', id)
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
  access.forget(u.slug);
  corpus = null;
  topicCache.clear();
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
function dailyPoem(uid = -1, ui) {
  const slug = potdFor(siteDay(), ui);
  return slug ? poemOut(poemRaw(uid, slug, ui), true) : null;
}
// Newest publication from each listed member.
function homePoems(ui, dailyAuthor = '') {
  return qa(`SELECT id, title, poet, poet_name, lang, famous FROM (
    SELECT p.slug AS id, p.title, u.slug AS poet, u.pen_name AS poet_name, p.lang, u.famous, p.created_at, p.id AS seq,
      row_number() OVER (PARTITION BY p.user_id ORDER BY p.created_at DESC, p.id DESC) AS position
    FROM ${catalog(ui)} p JOIN users u ON u.id=p.user_id WHERE ${LISTED_POET}
  ) WHERE position=1 ORDER BY poet=?, famous, created_at DESC, seq DESC LIMIT 3`, dailyAuthor);
}
route('GET', '/api/home', ({ uid, ui }) => {
  const potd = dailyPoem(uid, ui);
  const featured = listPoems(uid, { ui, sort: 'recommended', limit: 6 });
  const members = qa(`SELECT slug, pen_name, photo, premium FROM users
    WHERE ${REGISTERED_MEMBER} AND hide_dir=0 ORDER BY id DESC`);
  return {
    stats: {
      poems: q1('SELECT COUNT(*) n FROM poems').n,
      members: q1(REAL_MEMBERS_SQL).n,
      contests: qa('SELECT * FROM contests').filter(c => contestStatus(c) !== 'closed').length,
      books: q1('SELECT COUNT(*) n FROM books').n,
    },
    potd,
    challenge: currentChallenge(),
    ...extra.home(uid),
    featured: featured.items,
    automatic: !!featured.automatic,
    newMember: homePoems(ui, potd?.poet),
    famousPoets: qa('SELECT * FROM users WHERE famous=1 AND banned=0 AND hide_dir=0 ORDER BY id LIMIT 6').map(poetOut),
    threads: qa(`SELECT t.id, ${threadTitle(ui)} AS title, t.category, u.pen_name AS name, substr(t.last_at,1,10) AS last,
        ${REPLY_COUNT} AS replies FROM threads t JOIN users u ON u.id=t.user_id WHERE ${UNEXPIRED} AND ${ELIGIBLE_SQL} AND u.hide_dir=0 ORDER BY t.last_at DESC, t.id DESC LIMIT 5`),
    posts: qa(`SELECT p.slug AS id, p.title, p.title_ro, substr(p.created_at,1,10) AS date,
        substr(p.body,1,200) AS excerpt, substr(p.body_ro,1,200) AS excerpt_ro, u.pen_name AS author_name
        FROM posts p JOIN users u ON u.id=p.user_id WHERE u.banned=0 AND u.role IN ('editor','admin')
        ORDER BY p.created_at DESC, p.id DESC LIMIT 3`),
    faces: qa(`SELECT slug, pen_name, photo, banned FROM users WHERE ${REGISTERED_MEMBER} AND hide_dir=0 ORDER BY photo IS NULL, created_at DESC, id DESC LIMIT 14`)
      .map(u => ({ id: u.slug, name: u.pen_name, photo: photoUrl(u) })),
    winners: qa('SELECT * FROM contests WHERE winners IS NOT NULL ORDER BY deadline DESC LIMIT 6').flatMap(c =>
      JSON.parse(c.winners).map((slug, i) => {
        const w = q1(`SELECT p.slug, p.title, u.slug AS poet, u.pen_name AS name FROM ${catalog(ui)} p JOIN users u ON u.id=p.user_id WHERE p.slug=? AND ${ELIGIBLE_SQL}`, slug);
        return w && { id: w.slug, title: w.title, poet: w.poet, name: w.name, place: i + 1, contest: c.slug, contest_title: c.title, contest_title_ro: c.title_ro };
      }).filter(Boolean)).slice(0, 6),
    books: qa(`SELECT b.* FROM books b JOIN users u ON u.id=b.user_id WHERE ${ELIGIBLE_SQL} AND u.hide_dir=0 ORDER BY b.kind='book' DESC, b.created_at DESC LIMIT 4`).map(bookOut),
    members: members.map(u => ({ id: u.slug, name: u.pen_name, photo: photoUrl(u) })),
    // Older open tabs still read the Premium list on returning to the home page.
    premium: members.filter(u => u.premium).map(u => ({ id: u.slug, name: u.pen_name })),
  };
});
route('GET', '/api/sidebar', ({ uid, ui }) => ({
  challenge: currentChallenge(),
  openContests: qa('SELECT * FROM contests ORDER BY deadline').filter(c => contestStatus(c) === 'open').slice(0, 4).map(contestOut),
  topPoems: listPoems(uid, { ui, sort: 'liked', limit: 5 }).items.map(noBody),
  comment: (() => {
    const n = q1(`SELECT COUNT(*) n FROM comments c JOIN users u ON u.id=c.user_id JOIN poems p ON p.id=c.poem_id JOIN users author ON author.id=p.user_id WHERE ${ELIGIBLE_SQL} AND u.hide_dir=0 AND author.banned=0 AND NOT ${SAMPLE_SQL('author')} AND length(c.body)>=20`).n;
    if (!n) return null;
    return q1(`SELECT c.body AS text, u.pen_name AS name, u.slug AS poet, p.slug AS poem, p.title FROM comments c JOIN users u ON u.id=c.user_id
      JOIN ${poemSource(ui)} p ON p.id=c.poem_id JOIN users author ON author.id=p.user_id WHERE ${ELIGIBLE_SQL} AND u.hide_dir=0 AND author.banned=0 AND NOT ${SAMPLE_SQL('author')} AND length(c.body)>=20 ORDER BY c.id LIMIT 1 OFFSET ?`, Math.floor(Date.now() / 36e5) % n);
  })(),
  threads: qa(`SELECT t.id, ${threadTitle(ui)} AS title, u.pen_name AS name, ${REPLY_COUNT} AS replies
      FROM threads t JOIN users u ON u.id=t.user_id WHERE ${UNEXPIRED} AND ${ELIGIBLE_SQL} AND u.hide_dir=0 ORDER BY t.last_at DESC, t.id DESC LIMIT 8`),
  posts: qa('SELECT p.slug AS id, p.title, p.title_ro, u.pen_name AS name FROM posts p JOIN users u ON u.id=p.user_id WHERE u.banned=0 ORDER BY p.created_at DESC LIMIT 4'),
}));

/* ---------- poems ---------- */
// All editions use the same source, language and catalog checks inside their transaction.
function insertClassicPoems(poems) {
  const ids = new Map();
  for (const p of poems) {
    // Insert-only (same guard as v11-v15): a duplicate slug in a seed file, or a
    // poem already imported by an earlier seed, must not abort the whole edition.
    if (ids.has(p.slug)) continue;
    const existing = q1('SELECT id FROM poems WHERE slug=?', p.slug);
    if (existing) { ids.set(p.slug, existing.id); continue; }
    const author = q1('SELECT id FROM users WHERE slug=? AND famous=1 AND banned=0', p.poet);
    if (!author || !CATEGORIES.has(p.category) || !FORMS.has(p.form)     || !LANGS.includes(p.lang)
        || !p.source.startsWith(`https://${p.lang}.wikisource.org/wiki/`) || !p.body.trim())
      throw new Error('Invalid classic poem: ' + p.slug);
    const row = run(`INSERT INTO poems(slug,user_id,title,body,lang,category,form,source_url,lines,base_likes)
      VALUES (?,?,?,?,?,?,?,?,?,?)`, p.slug, author.id, p.title, p.body, p.lang, p.category, p.form, p.source, lineCount(p.body), p.likes || 0);
    ids.set(p.slug, row.lastInsertRowid);
  }
  return ids;
}

// v7 — public-domain readings, anthology additions and bilingual editorial discussions.
// Commit the edition and its version together. Later restarts respect moderation and deletions.
function seedReadings() {
  if (Number(metaGet('seed_version')) >= 7) return;
  const edition = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed-readings.json'), 'utf8'));
  tx(() => {
    if (Number(metaGet('seed_version')) >= 7) return;
    const staff = q1("SELECT id FROM users WHERE slug=? AND username IS NULL AND role='admin' AND banned=0", SEED2.staff.slug);
    if (!staff) throw new Error('Missing POETIO editorial account');
    const ids = insertClassicPoems(edition.poems);
    const book = q1("SELECT id FROM books WHERE slug='classics-of-world-poetry' AND user_id=? AND kind='anthology'", staff.id);
    if (book) {
      let pos = q1('SELECT coalesce(max(position),-1) AS pos FROM book_poems WHERE book_id=?', book.id).pos;
      for (const slug of edition.anthology)
        run('INSERT INTO book_poems(book_id,poem_id,position) VALUES (?,?,?)', book.id, ids.get(slug), ++pos);
    }
    for (const t of edition.threads) {
      if (!['articles','classifieds'].includes(t.category) || t.links.some(l => !/^\/[a-z][a-z0-9/?&=_-]*$/.test(l.href)))
        throw new Error('Invalid editorial topic: ' + t.title);
      run(`INSERT INTO threads(category,user_id,title,body,title_ro,body_ro,reading_links) VALUES (?,?,?,?,?,?,?)`,
        t.category, staff.id, t.title, t.body, t.title_ro, t.body_ro, JSON.stringify(t.links));
    }
    metaSet('seed_version', 7);
  });
}
// v8 — English classics. Insert only, so a slug conflict never overwrites a member or a poem.
function seedEnglishClassics() {
  if (Number(metaGet('seed_version')) >= 8) return;
  const edition = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed-english.json'), 'utf8'));
  tx(() => {
    if (Number(metaGet('seed_version')) >= 8) return;
    const addPoet = db.prepare(`INSERT INTO users(slug,pen_name,famous,years,country,bio,bio_ro,created_at)
      VALUES (?,?,1,?,?,?,?,'2020-01-01 12:00:00')`);
    for (const p of edition.poets) addPoet.run(p.id, p.name, p.years, p.country, p.bio, p.bio_ro);
    insertClassicPoems(edition.poems);
    metaSet('seed_version', 8);
  });
}
function seedExpandedClassics() {
  if (Number(metaGet('seed_version')) >= 11) return;
  const edition = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed-english.json'), 'utf8'));
  tx(() => {
    if (Number(metaGet('seed_version')) >= 11) return;
    const addPoet = db.prepare(`INSERT INTO users(slug,pen_name,famous,years,country,bio,bio_ro,created_at)
      VALUES (?,?,1,?,?,?,?,'2020-01-01 12:00:00')`);
    for (const p of edition.poets) {
      if (!q1('SELECT 1 FROM users WHERE slug=?', p.id))
        addPoet.run(p.id, p.name, p.years, p.country, p.bio, p.bio_ro);
    }
    for (const p of edition.poems) {
      if (q1('SELECT 1 FROM poems WHERE slug=?', p.slug)) continue;
      const author = q1('SELECT id FROM users WHERE slug=? AND famous=1 AND banned=0', p.poet);
      if (!author || !CATEGORIES.has(p.category) || !FORMS.has(p.form)       || !LANGS.includes(p.lang)
          || !p.source.startsWith(`https://${p.lang}.wikisource.org/wiki/`) || !p.body.trim())
        throw new Error('Invalid classic poem: ' + p.slug);
      run(`INSERT INTO poems(slug,user_id,title,body,lang,category,form,source_url,lines,base_likes)
        VALUES (?,?,?,?,?,?,?,?,?,?)`, p.slug, author.id, p.title, p.body, p.lang, p.category, p.form, p.source, lineCount(p.body), p.likes || 0);
    }
    metaSet('seed_version', 11);
  });
}
seedSamples();   // after the poems columns above exist
seedReadings();
seedEnglishClassics();
seedExpandedClassics();

/* v12 — ensure famous poets have a curated top three, using all public-domain poems
   already present in the site's seed editions. Existing slugs are never overwritten. */
function seedClassicTopPoems() {
  if (Number(metaGet('seed_version')) >= 12) return;
  const sources = [
    JSON.parse(fs.readFileSync(path.join(__dirname, 'seed-data.json'), 'utf8')),
    JSON.parse(fs.readFileSync(path.join(__dirname, 'seed-community.json'), 'utf8')),
    JSON.parse(fs.readFileSync(path.join(__dirname, 'seed-classics.json'), 'utf8')),
    JSON.parse(fs.readFileSync(path.join(__dirname, 'seed-readings.json'), 'utf8')),
    JSON.parse(fs.readFileSync(path.join(__dirname, 'seed-english.json'), 'utf8'))
  ];
  tx(() => {
    if (Number(metaGet('seed_version')) >= 12) return;
    for (const edition of sources) {
      for (const p of edition.poems || []) {
        const poet = p.poet;
        const slug = p.slug || p.src || p.id;
        if (!slug || q1('SELECT 1 FROM poems WHERE slug=?', slug)) continue;
        const author = q1('SELECT id FROM users WHERE slug=? AND famous=1 AND banned=0', poet);
        if (!author || !CATEGORIES.has(p.category) || !FORMS.has(p.form)) continue;
        const lang = LANGS.includes(p.lang) ? p.lang : 'en';
        const title = p.title;
        const body = p.body;
        if (!title || !body) continue;
        const date = p.date || '2020-01-01';
        const source = p.source || null;
        const likes = Number.isFinite(p.likes) ? p.likes : 0;
        run(`INSERT INTO poems(slug,user_id,title,body,lang,category,form,source_url,lines,base_likes,created_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
          slug, author.id, title, body, lang, p.category, p.form, source, lineCount(body),
          likes, date.slice(0,10)+' 12:00:00');
      }
    }
    metaSet('seed_version', 12);
  });
}
seedClassicTopPoems();

/* v13 — preserve the complete three-poem famous-poet catalogue across clean restores.
   Additions are insert-only, never overwriting moderation or existing poem slugs. */
function seedCompleteFamousCatalogue() {
  if (Number(metaGet('seed_version')) >= 13) return;
  const edition = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed-english.json'), 'utf8'));
  tx(() => {
    if (Number(metaGet('seed_version')) >= 13) return;
    for (const p of edition.poems || []) {
      if (!p.slug || q1('SELECT 1 FROM poems WHERE slug=?', p.slug)) continue;
      const author = q1('SELECT id FROM users WHERE slug=? AND famous=1 AND banned=0', p.poet);
      if (!author || !p.title || !p.body) continue;
      const lang = LANGS.includes(p.lang) ? p.lang : 'en';
      const category = CATEGORIES.has(p.category) ? p.category : 'Life';
      const form = FORMS.has(p.form) ? p.form : 'Lyric';
      const source = typeof p.source === 'string' ? p.source : null;
      const likes = Number.isFinite(p.likes) ? p.likes : 0;
      run(`INSERT INTO poems(slug,user_id,title,body,lang,category,form,source_url,lines,base_likes,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        p.slug, author.id, p.title, p.body, lang, category, form, source, lineCount(p.body), likes,
        '2020-01-01 12:00:00');
    }
    metaSet('seed_version', 13);
  });
}
seedCompleteFamousCatalogue();

/* v14 — twentieth-century famous poets, 20 poets with three curated poems each.
   Insert-only: existing poems and moderation choices are never overwritten. */
function seedTwentiethCenturyClassics() {
  if (Number(metaGet('seed_version')) >= 14) return;
  const edition = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed-century-xx.json'), 'utf8'));
  tx(() => {
    if (Number(metaGet('seed_version')) >= 14) return;
    const addPoet = db.prepare(`INSERT INTO users(slug,pen_name,famous,years,country,bio,bio_ro,created_at)
      VALUES (?,?,1,?,?,?,?,'2020-01-01 12:00:00')`);
    for (const p of edition.poets || []) {
      if (!q1('SELECT 1 FROM users WHERE slug=?', p.id))
        addPoet.run(p.id, p.name, p.years, p.country, p.bio, p.bio_ro || '');
    }
    for (const p of edition.poems || []) {
      if (!p.slug || q1('SELECT 1 FROM poems WHERE slug=?', p.slug)) continue;
      const author = q1('SELECT id FROM users WHERE slug=? AND famous=1 AND banned=0', p.poet);
      if (!author || !p.title || !p.body) continue;
      const lang = LANGS.includes(p.lang) ? p.lang : 'en';
      const category = CATEGORIES.has(p.category) ? p.category : 'Life';
      const form = FORMS.has(p.form) ? p.form : 'Lyric';
      const source = typeof p.source === 'string' ? p.source : null;
      const likes = Number.isFinite(p.likes) ? p.likes : 300;
      run(`INSERT INTO poems(slug,user_id,title,body,lang,category,form,source_url,lines,base_likes,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        p.slug, author.id, p.title, p.body, lang, category, form, source, lineCount(p.body), likes,
        '2020-01-01 12:00:00');
    }
    metaSet('seed_version', 14);
  });
}
seedTwentiethCenturyClassics();

/* v15 — second twentieth-century catalogue: 20 poets, three poems each.
   This is insert-only and preserves existing public data and moderation choices. */
function seedTwentiethCenturySecondBatch() {
  if (Number(metaGet('seed_version')) >= 15) return;
  const edition = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed-century-xx-second.json'), 'utf8'));
  tx(() => {
    if (Number(metaGet('seed_version')) >= 15) return;
    const addPoet = db.prepare(`INSERT INTO users(slug,pen_name,famous,years,country,bio,bio_ro,created_at)
      VALUES (?,?,1,?,?,?,?,'2020-01-01 12:00:00')`);
    for (const p of edition.poets || []) {
      if (!q1('SELECT 1 FROM users WHERE slug=?', p.id))
        addPoet.run(p.id, p.name, p.years, p.country, p.bio, p.bio_ro || '');
    }
    for (const p of edition.poems || []) {
      if (!p.slug || q1('SELECT 1 FROM poems WHERE slug=?', p.slug)) continue;
      const author = q1('SELECT id FROM users WHERE slug=? AND famous=1 AND banned=0', p.poet);
      if (!author || !p.title || !p.body) continue;
      const lang = LANGS.includes(p.lang) ? p.lang : 'en';
      const category = CATEGORIES.has(p.category) ? p.category : 'Life';
      const form = FORMS.has(p.form) ? p.form : 'Lyric';
      const source = typeof p.source === 'string' ? p.source : null;
      const likes = Number.isFinite(p.likes) ? p.likes : 300;
      run(`INSERT INTO poems(slug,user_id,title,body,lang,category,form,source_url,lines,base_likes,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        p.slug, author.id, p.title, p.body, lang, category, form, source, lineCount(p.body), likes,
        '2020-01-01 12:00:00');
    }
    metaSet('seed_version', 15);
  });
}
seedTwentiethCenturySecondBatch();

/* v16 — poets born after 1903: poet profiles and three external, copyrighted/linked poem selections.
   Inserts only descriptions and links; no copyrighted poem text is stored. */
function seedPost1903Poets() {
  if (Number(metaGet('seed_version')) >= 16) return;
  const edition = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed-post-1903.json'), 'utf8'));
  tx(() => {
    if (Number(metaGet('seed_version')) >= 16) return;
    const addPoet = db.prepare(`INSERT INTO users(slug,pen_name,famous,years,country,bio,bio_ro,created_at)
      VALUES (?,?,1,?,?,?,?,'2020-01-01 12:00:00')`);
    for (const p of edition.poets || []) {
      if (!q1('SELECT 1 FROM users WHERE slug=?', p.id))
        addPoet.run(p.id, p.name, p.years, p.country, p.bio, p.bio_ro || '');
    }
    for (const p of edition.poems || []) {
      if (!p.poet || !p.title || !p.source) continue;
      const slug = p.poet+'-'+p.title.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,80);
      if (q1('SELECT 1 FROM external_poems WHERE slug=?', slug)) continue;
      const position = q1('SELECT count(*) n FROM external_poems WHERE poet_slug=?', p.poet).n;
      run(`INSERT INTO external_poems(poet_slug,slug,title,description,source_url,likes,position)
        VALUES (?,?,?,?,?,?,?)`, p.poet, slug, p.title, p.description || '', p.source, 300-position, position);
    }
    metaSet('seed_version', 16);
  });
}
seedPost1903Poets();

/* v17 — poets born after 1933: 20 poets, three internal poem selections each.
   Stored content is a description, not copyrighted poem text. */
function seedPost1933Poets() {
  if (Number(metaGet('seed_version')) >= 17) return;
  const edition = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed-post-1933.json'), 'utf8'));
  tx(() => {
    if (Number(metaGet('seed_version')) >= 17) return;
    const addPoet = db.prepare(`INSERT INTO users(slug,pen_name,famous,years,country,bio,bio_ro,created_at)
      VALUES (?,?,1,?,?,?,?,'2020-01-01 12:00:00')`);
    for (const p of edition.poets || []) {
      if (!q1('SELECT 1 FROM users WHERE slug=?', p.id))
        addPoet.run(p.id, p.name, p.years, p.country, p.bio, p.bio_ro || '');
    }
    for (const p of edition.poems || []) {
      if (!p.poet || !p.title || !p.description || !p.source) continue;
      const slug = p.poet+'-'+p.title.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,80);
      if (q1('SELECT 1 FROM poems WHERE slug=?', slug)) continue;
      const author = q1('SELECT id FROM users WHERE slug=? AND famous=1 AND banned=0', p.poet);
      if (!author) continue;
      run(`INSERT INTO poems(slug,user_id,title,body,lang,category,form,source_url,external_text,lines,base_likes,featured,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,1,300,0,datetime('now'))`,
        slug, author.id, p.title, p.description, 'en', 'Life', 'Lyric', p.source,
        lineCount(p.description));
    }
    metaSet('seed_version', 17);
  });
}
seedPost1933Poets();

/* v18 — poets born after 1943: 20 poet profiles with three internal selections each.
   Protected poem text is not stored; pages display a description and external source. */
function seedPost1943Poets() {
  if (Number(metaGet('seed_version')) >= 18) return;
  const edition = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed-post-1943.json'), 'utf8'));
  tx(() => {
    if (Number(metaGet('seed_version')) >= 18) return;
    const addPoet = db.prepare(`INSERT INTO users(slug,pen_name,famous,years,country,bio,bio_ro,created_at)
      VALUES (?,?,1,?,?,?,?,'2020-01-01 12:00:00')`);
    for (const p of edition.poets || []) {
      if (!q1('SELECT 1 FROM users WHERE slug=?', p.id))
        addPoet.run(p.id, p.name, p.years, p.country, p.bio, p.bio_ro || '');
    }
    for (const p of edition.poems || []) {
      if (!p.poet || !p.title || !p.description) continue;
      const slug = p.poet+'-'+p.title.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,80);
      if (q1('SELECT 1 FROM poems WHERE slug=?', slug)) continue;
      const author = q1('SELECT id FROM users WHERE slug=? AND famous=1 AND banned=0', p.poet);
      if (!author) continue;
      run(`INSERT INTO poems(slug,user_id,title,body,lang,category,form,source_url,lines,base_likes,featured,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,300,0,datetime('now'))`,
        slug, author.id, p.title, p.description, 'en', 'Life', 'Lyric',
        typeof p.source === 'string' ? p.source : null, lineCount(p.description));
    }
    metaSet('seed_version', 18);
  });
}
seedPost1943Poets();

/* v19 — poets born after 1953 plus Enache Dan: 21 poet profiles and 63 internal selections.
   Inserts descriptions and external sources only; no protected poem text is stored. */
function seedPost1953Poets() {
  if (Number(metaGet('seed_version')) >= 19) return;
  const edition = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed-post-1953.json'), 'utf8'));
  tx(() => {
    if (Number(metaGet('seed_version')) >= 19) return;
    const addPoet = db.prepare(`INSERT INTO users(slug,pen_name,famous,years,country,bio,bio_ro,created_at)
      VALUES (?,?,1,?,?,?,?,'2020-01-01 12:00:00')`);
    for (const p of edition.poets || []) {
      if (!q1('SELECT 1 FROM users WHERE slug=?', p.id))
        addPoet.run(p.id, p.name, p.years, p.country, p.bio, p.bio_ro || '');
    }
    for (const p of edition.poems || []) {
      if (!p.poet || !p.title || !p.description) continue;
      const slug = p.poet+'-'+p.title.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,80);
      if (q1('SELECT 1 FROM poems WHERE slug=?', slug)) continue;
      const author = q1('SELECT id FROM users WHERE slug=? AND famous=1 AND banned=0', p.poet);
      if (!author) continue;
      run(`INSERT INTO poems(slug,user_id,title,body,lang,category,form,source_url,lines,base_likes,featured,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,300,0,datetime('now'))`,
        slug, author.id, p.title, p.description, 'en', 'Life', 'Lyric',
        typeof p.source === 'string' ? p.source : null, lineCount(p.description));
    }
    metaSet('seed_version', 19);
  });
}
seedPost1953Poets();

/* v20 — correct the public Dan Enache identity and retain all three internal selections.
   Existing slug enache-dan is normalized to dan-enache. */
function seedDanEnacheIdentity() {
  if (Number(metaGet('seed_version')) >= 20) return;
  tx(() => {
    if (Number(metaGet('seed_version')) >= 20) return;
    const old = q1('SELECT id FROM users WHERE slug=?', 'enache-dan');
    if (old) run(`UPDATE users SET slug='dan-enache', pen_name='Dan Enache', years='1953 –',
      country='Romania', bio='Poet contemporan român, născut în 1953.',
      bio_ro='Poet contemporan român, născut în 1953.' WHERE id=?`, old.id);
    let u = q1('SELECT id FROM users WHERE slug=?', 'dan-enache');
    if (!u) {
      const r = run(`INSERT INTO users(slug,pen_name,famous,years,country,bio,bio_ro,created_at)
        VALUES ('dan-enache','Dan Enache',1,'1953 –','Romania',
          'Poet contemporan român, născut în 1953.',
          'Poet contemporan român, născut în 1953.','2020-01-01 12:00:00')`);
      u = { id: Number(r.lastInsertRowid) };
    }
    const items = [
      ['1','Căutare poem 1','https://www.google.com/search?q=%22Dan+Enache%22+poezie'],
      ['2','Căutare poem 2','https://www.bing.com/search?q=%22Dan+Enache%22+poezie'],
      ['3','Căutare poem 3','https://duckduckgo.com/?q=%22Dan+Enache%22+poezie']
    ];
    for (const [n,title,source] of items) {
      const slug='dan-enache-'+n;
      if (q1('SELECT 1 FROM poems WHERE slug=?', slug)) continue;
      run(`INSERT INTO poems(slug,user_id,title,body,lang,category,form,source_url,lines,base_likes,featured,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,300,0,datetime('now'))`,
        slug, u.id, title, 'Profil Dan Enache: selecție de titlu verificabilă pentru poetul contemporan român.',
        'en','Life','Lyric',source,1);
    }
    metaSet('seed_version', 20);
  });
}
seedDanEnacheIdentity();

/* v21 — poets born after 1957: 20 poet profiles with three internal selections each.
   Inserts descriptions and sources only; no protected poem text is stored. */
function seedPost1957Poets() {
  if (Number(metaGet('seed_version')) >= 21) return;
  const edition = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed-post-1957.json'), 'utf8'));
  tx(() => {
    if (Number(metaGet('seed_version')) >= 21) return;
    const addPoet = db.prepare(`INSERT INTO users(slug,pen_name,famous,years,country,bio,bio_ro,created_at)
      VALUES (?,?,1,?,?,?,?,'2020-01-01 12:00:00')`);
    for (const p of edition.poets || []) {
      if (!q1('SELECT 1 FROM users WHERE slug=?', p.id))
        addPoet.run(p.id, p.name, p.years, p.country, p.bio, p.bio_ro || '');
    }
    for (const p of edition.poems || []) {
      if (!p.poet || !p.title || !p.description) continue;
      const slug = p.poet+'-'+p.title.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,80);
      if (q1('SELECT 1 FROM poems WHERE slug=?', slug)) continue;
      const author = q1('SELECT id FROM users WHERE slug=? AND famous=1 AND banned=0', p.poet);
      if (!author) continue;
      run(`INSERT INTO poems(slug,user_id,title,body,lang,category,form,source_url,lines,base_likes,featured,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,300,0,datetime('now'))`,
        slug, author.id, p.title, p.description, 'en', 'Life', 'Lyric',
        typeof p.source === 'string' ? p.source : null, lineCount(p.description));
    }
    metaSet('seed_version', 21);
  });
}
seedPost1957Poets();

/* v22 — poets born after 1965: 20 poet profiles with three internal selections each.
   Inserts descriptions and sources only; no protected poem text is stored. */
function seedPost1965Poets() {
  if (Number(metaGet('seed_version')) >= 22) return;
  const edition = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed-post-1965.json'), 'utf8'));
  tx(() => {
    if (Number(metaGet('seed_version')) >= 22) return;
    const addPoet = db.prepare(`INSERT INTO users(slug,pen_name,famous,years,country,bio,bio_ro,created_at)
      VALUES (?,?,1,?,?,?,?,'2020-01-01 12:00:00')`);
    for (const p of edition.poets || []) {
      if (!q1('SELECT 1 FROM users WHERE slug=?', p.id))
        addPoet.run(p.id, p.name, p.years, p.country, p.bio, p.bio_ro || '');
    }
    for (const p of edition.poems || []) {
      if (!p.poet || !p.title || !p.description) continue;
      const slug = p.poet+'-'+p.title.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,80);
      if (q1('SELECT 1 FROM poems WHERE slug=?', slug)) continue;
      const author = q1('SELECT id FROM users WHERE slug=? AND famous=1 AND banned=0', p.poet);
      if (!author) continue;
      run(`INSERT INTO poems(slug,user_id,title,body,lang,category,form,source_url,lines,base_likes,featured,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,300,0,datetime('now'))`,
        slug, author.id, p.title, p.description, 'en', 'Life', 'Lyric',
        typeof p.source === 'string' ? p.source : null, lineCount(p.description));
    }
    metaSet('seed_version', 22);
  });
}
seedPost1965Poets();

/* v23 — poets born after 1970: 20 poet profiles with three internal selections each.
   Inserts descriptions and sources only; no protected poem text is stored. */
function seedPost1970Poets() {
  if (Number(metaGet('seed_version')) >= 23) return;
  const edition = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed-post-1970.json'), 'utf8'));
  tx(() => {
    if (Number(metaGet('seed_version')) >= 23) return;
    const addPoet = db.prepare(`INSERT INTO users(slug,pen_name,famous,years,country,bio,bio_ro,created_at)
      VALUES (?,?,1,?,?,?,?,'2020-01-01 12:00:00')`);
    for (const p of edition.poets || []) {
      if (!q1('SELECT 1 FROM users WHERE slug=?', p.id))
        addPoet.run(p.id, p.name, p.years, p.country, p.bio, p.bio_ro || '');
    }
    for (const p of edition.poems || []) {
      if (!p.poet || !p.title || !p.description) continue;
      const slug = p.poet+'-'+p.title.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,80);
      if (q1('SELECT 1 FROM poems WHERE slug=?', slug)) continue;
      const author = q1('SELECT id FROM users WHERE slug=? AND famous=1 AND banned=0', p.poet);
      if (!author) continue;
      run(`INSERT INTO poems(slug,user_id,title,body,lang,category,form,source_url,external_text,lines,base_likes,featured,created_at)
        VALUES (?,?,?,?,?,?,?, ?,1,?,300,0,datetime('now'))`,
        slug, author.id, p.title, p.description, 'en', 'Life', 'Lyric',
        typeof p.source === 'string' ? p.source : null, lineCount(p.description));
    }
    metaSet('seed_version', 23);
  });
}
seedPost1970Poets();

/* v24 — poets born after 1975: 20 poet profiles with three internal selections each.
   Inserts descriptions and sources only; no protected poem text is stored. */
function seedPost1975Poets() {
  if (Number(metaGet('seed_version')) >= 24) return;
  const edition = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed-post-1975.json'), 'utf8'));
  tx(() => {
    if (Number(metaGet('seed_version')) >= 24) return;
    const addPoet = db.prepare(`INSERT INTO users(slug,pen_name,famous,years,country,bio,bio_ro,created_at)
      VALUES (?,?,1,?,?,?,?,'2020-01-01 12:00:00')`);
    for (const p of edition.poets || []) {
      if (!q1('SELECT 1 FROM users WHERE slug=?', p.id))
        addPoet.run(p.id, p.name, p.years, p.country, p.bio, p.bio_ro || '');
    }
    for (const p of edition.poems || []) {
      if (!p.poet || !p.title || !p.description) continue;
      const slug = p.poet+'-'+p.title.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,80);
      if (q1('SELECT 1 FROM poems WHERE slug=?', slug)) continue;
      const author = q1('SELECT id FROM users WHERE slug=? AND famous=1 AND banned=0', p.poet);
      if (!author) continue;
      run(`INSERT INTO poems(slug,user_id,title,body,lang,category,form,source_url,external_text,lines,base_likes,featured,created_at)
        VALUES (?,?,?,?,?,?,?, ?,1,?,300,0,datetime('now'))`,
        slug, author.id, p.title, p.description, 'en', 'Life', 'Lyric',
        typeof p.source === 'string' ? p.source : null, lineCount(p.description));
    }
    metaSet('seed_version', 24);
  });
}
seedPost1975Poets();
// Protectively mark descriptions from recent-born-poet selections. Their poem pages
// show the title and source rather than treating a description as the poem text.
for (const seedFile of ['seed-post-1970.json','seed-post-1975.json']) {
  const edition = JSON.parse(fs.readFileSync(path.join(__dirname, seedFile), 'utf8'));
  for (const p of edition.poems || []) {
    const slug = p.poet+'-'+p.title.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,80);
    run('UPDATE poems SET external_text=1 WHERE slug=?', slug);
  }
}
// Retire the demo selections from older releases without removing any poems.
run(`UPDATE poems SET featured=0, featured_at=NULL WHERE featured=1
     AND user_id IN (SELECT u.id FROM users u WHERE ${SAMPLE_SQL('u')})`);
for (const r of qa('SELECT id, body FROM poems WHERE lines IS NULL')) run('UPDATE poems SET lines=? WHERE id=?', lineCount(plainPoem(r.body)), r.id);
route('GET', '/api/poem-collections', ({ query }) => readingIndex(textLanguage(query, 'en')).collections);
route('GET','/api/poem-authors',()=>({
  authors:qa(`SELECT u.slug,u.pen_name AS name,u.country FROM users u WHERE ${ELIGIBLE_SQL} AND u.hide_dir=0
    AND (u.famous=1 OR u.username IS NOT NULL) AND EXISTS(SELECT 1 FROM poems p WHERE p.user_id=u.id)
    ORDER BY u.pen_name COLLATE NOCASE,u.slug`)
}));
route('GET', '/api/poems', ({ uid, query }) => listPoems(uid, Object.fromEntries(query)));
/* Top 100 lists ("100 Best New Poems" and "Top 100 Poems All-time"): member poems ranked by what members did with them:
   likes first, then comments, then reads, then the newest. "New" means posted in the last TOP_NEW_DAYS days. */
const TOP_NEW_DAYS = 14;
function topPoems(period, ui) {
  const where = ['u.famous=0', ELIGIBLE_SQL];
  if (period === 'new') where.push(`p.created_at >= datetime('now', '-${TOP_NEW_DAYS} days')`);
  return qa(`SELECT p.slug AS id, p.title, u.slug AS poet, u.pen_name AS poet_name, ${SAMPLE_SQL('u')} AS sample, ${LIKES_EXPR} AS likes,
      (SELECT COUNT(*) FROM comments c WHERE c.poem_id=p.id AND c.user_id NOT IN (SELECT id FROM users WHERE banned=1)) AS comments, p.views
    FROM ${catalog(ui)} p JOIN users u ON u.id=p.user_id WHERE ${where.join(' AND ')}
    ORDER BY likes DESC, comments DESC, p.views DESC, p.created_at DESC, p.id DESC LIMIT 100`)
    .map((r, i) => ({ rank: i + 1, ...r, sample: !!r.sample }));
}
route('GET', '/api/top', ({ query, ui }) => {
  const period = query.get('period') === 'all' ? 'all' : 'new';
  return { period, days: TOP_NEW_DAYS, items: topPoems(period, ui) };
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
const siteDay = () => Date.parse(today() + 'T00:00:00Z') / 864e5;
function potdFor(day, ui) {
  const winner=participation.choice(day,ui);
  if(winner)return winner;
  let pool = qa(`SELECT p.slug FROM ${catalog(ui)} p JOIN users u ON u.id=p.user_id WHERE ${RECOMMENDED_SQL}`);
  if (!pool.length) pool = qa(`SELECT p.slug FROM ${catalog(ui)} p JOIN users u ON u.id=p.user_id WHERE ${ELIGIBLE_SQL} AND u.famous=1`);
  if (!pool.length) return null;
  pool.sort((a, b) => sha256(a.slug) < sha256(b.slug) ? -1 : 1);
  return pool[((day % pool.length) + pool.length) % pool.length].slug;
}
route('GET', '/api/potd', ({ uid, ui }) => {
  const today = siteDay();
  const iso = d => new Date(d * 864e5).toISOString().slice(0, 10);
  const slug = potdFor(today, ui);
  if (!slug) return { date: iso(today), poem: null, previous: [] };
  const previous = [];
  for (let d = today - 1; d >= today - 7; d--) {
    const r = poemRaw(uid, potdFor(d, ui), ui);
    if (r) previous.push({ date: iso(d), poem: poemOut(r) });
  }
  return { date:iso(today), byVotes:!!participation.choice(today,ui), poem: poemOut(poemRaw(uid, slug, ui), true), previous };
});
route('GET', '/api/poems/:slug', ({ uid, user, params, ip, req, ui, query }) => {
  const r = poemRaw(uid, params.slug, query.get('original') === '1' ? null : textLanguage(query, ui));
  if (!r) throw new HttpError(404, 'Poem not found.');
  const poemId = r._id, owner = r._uid;
  const author = q1('SELECT * FROM users WHERE id=?', owner);
  if (author.banned && !isStaff(user)) throw new HttpError(404, 'Poem not found.');
  if (countView(poemId, owner, uid, ip, req)) r.views++;
  const poem = poemOut(r, true);
  poem.art=extra.meta('poem',poemId);
  poem.selected=owner===uid && !!q1('SELECT 1 FROM premium_selections WHERE poem_id=?',poemId);
  poem.audio = !!q1('SELECT 1 FROM poem_recordings WHERE poem=?',poemId);
  poem.bilingual = hasTranslation(poemId);
  if(author.famous)poem.analysis=require('./interpretations').render(poem.id,ui==='ro',he);
  const staff = isStaff(user) ? 1 : 0;
  const comments = qa(`SELECT c.id, c.body AS text, substr(c.created_at,1,10) AS date, u.pen_name AS name, u.slug AS poet, u.premium, ${SAMPLE_SQL('u')} AS sample,
      (c.user_id=? OR ?=? OR ?=1) AS canDelete FROM comments c JOIN users u ON u.id=c.user_id WHERE c.poem_id=? AND (u.banned=0 OR ?=1) ORDER BY c.created_at, c.id`,
    uid, owner, uid, staff, poemId, staff).map(c => ({ ...c, canDelete: !!c.canDelete, premium: !!c.premium, sample: !!c.sample }));
  const related = listPoems(uid, { lang: poem.lang, poet: author.slug, exclude: poem.id, sort: 'liked', limit: 3 }).items
    .concat(listPoems(uid, { lang: poem.lang, cat: poem.category, exclude: poem.id, sort: 'liked', limit: 5 }).items)
    .filter((p, i, a) => a.findIndex(x => x.id === p.id) === i).slice(0, 5).map(noBody);
  const contests = qa('SELECT c.slug AS id, c.title, c.title_ro FROM entries e JOIN contests c ON c.id=e.contest_id WHERE e.poem_id=?', poemId);
  const challenges = qa('SELECT c.id, c.title, c.title_ro FROM challenge_entries e JOIN challenges c ON c.id=e.challenge_id WHERE e.poem_id=?', poemId);
  const books = qa('SELECT b.slug AS id, b.title, b.title_ro, b.kind FROM book_poems bp JOIN books b ON b.id=bp.book_id WHERE bp.poem_id=?', poemId);
  return { poem, poet: poetOut(author), comments, related, contests, challenges, books, canModerate: !!staff, commentsOff: commentsClosed(author) };
});

const MAX_CATS = 6, MAX_KEYWORDS = 7, POEMS_PER_DAY = 5;
function poemInput(b, titleLimit = 120) {
  const title = text(b.title, 'Title', { required: true, max: titleLimit });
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
    topicCache.clear();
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
  // Imported first lines can exceed the normal new-poem limit. Keep them editable.
  const n = poemInput(ctx.body, Math.max(120, p.title.length));
  for (const c of qa('SELECT c.* FROM entries e JOIN contests c ON c.id=e.contest_id WHERE e.poem_id=?', p.id)) {
    const st = contestStatus(c);
    if (st === 'closed' && !c.winners) throw new HttpError(409, 'This poem is being judged in {contest} and cannot be changed until the results are out.', { contest: c.title });
    if (st !== 'closed' && (lineCount(plainPoem(n.body)) > c.max_lines || !contestAllowsForm(c, n.form)))
      throw bad('This poem is entered in {contest}: it must keep to at most {n} lines and the form {forms}.', { contest: c.title, n: c.max_lines, forms: c.forms });
  }
  run(`UPDATE poems SET title=?, body=?, category=?, cats=?, form=?, lang=?, keywords=?, notes=?, pinned=?, lines=?, updated_at=datetime('now') WHERE id=?`,
    n.title, n.body, n.category, n.cats, n.form, n.lang, n.keywords, n.notes, n.pinned, lineCount(plainPoem(n.body)), p.id);
  topicCache.clear();
  return { id: p.slug };
});
route('DELETE', '/api/poems/:slug', (ctx) => {
  const { u, p } = editablePoem(ctx);
  if (p.user_id !== u.id && !isStaff(u)) throw new HttpError(403, 'You can only change your own poems.');
  topicCache.clear();
  run('DELETE FROM poems WHERE id=?', p.id);
  return { ok: true };
});
route('POST', '/api/poems/:slug/like', (ctx) => {
  const u = needUser(ctx);
  limit('like:' + u.id, 300, 3600e3);
  const p = q1(`SELECT p.id, p.user_id, p.slug, p.title FROM poems p JOIN users u ON u.id=p.user_id WHERE p.slug=? AND u.banned=0`, ctx.params.slug);
  if (!p) throw new HttpError(404, 'Poem not found.');
  const had = run('DELETE FROM likes WHERE user_id=? AND poem_id=?', u.id, p.id).changes > 0;
  if (!had) { run('INSERT INTO likes(user_id, poem_id) VALUES (?,?)', u.id, p.id);
    run('INSERT INTO portal_daily_votes(voter,poem,day) VALUES(?,?,?)',u.id,p.id,today());
    notify(p.user_id, u.id, 'like', p.slug, p.title); }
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
route('GET', '/api/poets', ({query}) => poetList(query));
function poetList(query) {
  const type = query.get('type'), country = String(query.get('country') || '').slice(0, 60), q = String(query.get('q') || '').trim().slice(0, 60);
  const where = [type === 'famous' ? 'u.famous=1' : type === 'member' ? 'u.famous=0 AND u.username IS NOT NULL' : '1'], args = [];
  where.push(type === 'sample' ? SAMPLE_SQL('u') : 'NOT ' + SAMPLE_SQL('u'));
  if (country) {   // classic poets from England/Scotland/Wales also count as United Kingdom
    if (country === 'United Kingdom') where.push(`u.country IN ('United Kingdom','England','Scotland','Wales','Northern Ireland')`);
    else { where.push('u.country=?'); args.push(country); }
  }
  if (q) { where.push('name_contains(u.pen_name, ?)'); args.push(searchKey(q)); }
  const sort = query.get('sort');
  if (['poems', 'liked', 'active'].includes(sort)) where.push(ELIGIBLE_SQL);
  const order = type === 'famous' ? "CASE WHEN u.years IS NULL OR u.years='' THEN 1 ELSE 0 END, CAST(SUBSTR(u.years,1,4) AS INTEGER), u.id"
    : sort === 'new' ? 'u.famous, u.created_at DESC, u.id DESC'   // newest members first
    : sort === 'liked' ? '(SELECT COUNT(*) FROM likes l JOIN poems p ON p.id=l.poem_id WHERE p.user_id=u.id AND l.user_id<>u.id) DESC, n DESC, u.id'
    : sort === 'active' ? '((SELECT COUNT(*) FROM comments c WHERE c.user_id=u.id) + (SELECT COUNT(*) FROM replies r WHERE r.user_id=u.id)) DESC, n DESC, u.id'
    : sort === 'poems' ? 'n DESC, u.id' : 'u.famous DESC, n DESC, u.id';
  const cond = `${where.join(' AND ')} AND u.banned=0 AND u.hide_dir=0 AND (u.famous=1 OR u.username IS NOT NULL OR EXISTS(SELECT 1 FROM poems WHERE user_id=u.id))`;
  const lim = Math.min(300, Math.max(1, parseInt(query.get('limit'), 10) || 300)), off = Math.max(0, parseInt(query.get('offset'), 10) || 0);
  const rows = qa(`SELECT u.*, (SELECT COUNT(*) FROM poems WHERE user_id=u.id) AS n FROM users u WHERE ${cond} ORDER BY ${order} LIMIT ? OFFSET ?`, ...args, lim, off);
  return { items: rows.map(poetOut), total: q1(`SELECT COUNT(*) n FROM users u WHERE ${cond}`, ...args).n };
}
/* member poets per country (for the poets hub table), and how many of them are real members, not samples */
route('GET', '/api/poet-countries', () => {
  const rows = qa(`SELECT country, COUNT(*) n FROM users WHERE ${REGISTERED_MEMBER} AND hide_dir=0 GROUP BY country`);
  return { countries: Object.fromEntries(rows.filter(r => r.country).map(r => [r.country, r.n])), real: rows.reduce((a, r) => a + r.n, 0) };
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
      badges:u.username&&!u.hide_dir&&!u.banned?q1('SELECT count(*) games,sum(score) points,max(score=json_array_length(questions)) perfect FROM daily_quizzes WHERE user_id=? AND done=1',u.id):null,
      cover: extra.meta('cover',u.id),
      hasQuotes: u.famous ? PN.quotes.some(x=>x.by===u.pen_name) : false,
      publications: u.username&&!u.hide_dir&&!u.banned ? qa("SELECT DISTINCT category FROM threads WHERE user_id=? AND category IN ('quotes','stories','articles')",u.id).map(x=>x.category) : [],
      ...poetOut(u), canMessage: !!(u.username && !u.famous && !u.banned && u.allow_messages && ctx.uid !== u.id), me: ctx.uid === u.id, banned: !!u.banned, canManage: canManagePoet(ctx.user, u),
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
route('GET', '/api/contests/:slug', ({ uid, user, params, ui }) => {
  const c = q1('SELECT * FROM contests WHERE slug=?', params.slug);
  if (!c) throw new HttpError(404, 'Contest not found.');
  const out = contestOut(c);
  out.hosting=!!q1('SELECT 1 FROM portal_hosts WHERE contest=? AND host=?',c.id,uid);
  const pick = slug => { const p = poemRaw(uid, slug, ui); return p && !p.poet_sample ? noBody(poemOut(p)) : null; };
  out.winners = c.winners ? JSON.parse(c.winners).map(pick).filter(Boolean) : null;
  out.winnerSlugs = (out.winners || []).map(p => p.id);
  out.myEntry = null; out.myPoems = [];
  if (user) {
    const e = q1('SELECT p.slug FROM entries e JOIN poems p ON p.id=e.poem_id WHERE e.contest_id=? AND e.user_id=?', c.id, user.id);
    if (e) out.myEntry = pick(e.slug);
    out.myPoems = qa(`SELECT t.slug AS id, t.title, t.form, p.body FROM ${catalog(ui)} t JOIN poems p ON p.id=t.id WHERE t.user_id=? ORDER BY t.created_at DESC`, user.id)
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
route('GET', '/api/challenges/:id', ({ uid, user, params, ui }) => {
  const c = q1('SELECT * FROM challenges WHERE id=?', Number(params.id) || 0);
  if (!c) throw new HttpError(404, 'Challenge not found.');
  const out = challengeOut(c);
  out.poems = qa(`SELECT ${POEM_COLS} FROM challenge_entries e JOIN ${poemSource(ui)} p ON p.id=e.poem_id JOIN users u ON u.id=p.user_id WHERE e.challenge_id=? ORDER BY e.created_at DESC`, uid, uid, c.id).map(r => poemOut(r));
  out.myEntry = user ? (out.poems.find(p => p.mine) || null) : null;
  if (ui === 'en' || ui === 'ro') out.poems = out.poems.filter(p => p.lang === ui);
  out.myPoems = user ? qa(`SELECT slug AS id, title FROM ${catalog(ui)} WHERE user_id=? ORDER BY created_at DESC LIMIT 100`, user.id) : [];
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
  const u = q1(`SELECT slug, pen_name, ${SAMPLE_SQL('u')} AS sample FROM users u WHERE id=?`, b.user_id);
  return {
    id: b.slug, buyUrl:b.buy_url||'', kind: b.kind, title: b.title, title_ro: b.title_ro, description: b.description, description_ro: b.description_ro,
    date: b.created_at.slice(0, 10), author: u.slug, author_name: u.pen_name, sample: !!u.sample,
    poems: q1('SELECT COUNT(*) n FROM book_poems WHERE book_id=?', b.id).n,
  };
}
route('GET', '/api/books', ({ query }) => {
  const kind = query.get('kind');
  const rows = kind === 'book' || kind === 'anthology'
    ? qa('SELECT b.* FROM books b JOIN users u ON u.id=b.user_id WHERE u.banned=0 AND b.kind=? AND (b.kind<>\'book\' OR (u.username IS NOT NULL AND u.hide_dir=0)) ORDER BY b.created_at DESC', kind)
    : qa('SELECT b.* FROM books b JOIN users u ON u.id=b.user_id WHERE u.banned=0 AND (b.kind<>\'book\' OR u.hide_dir=0) ORDER BY b.created_at DESC');
  return { items: rows.map(bookOut) };
});
route('GET', '/api/books/:slug', ({ uid, user, params, ui, query }) => {
  const b = q1('SELECT * FROM books WHERE slug=?', params.slug);
  if (!b || (q1('SELECT banned FROM users WHERE id=?', b.user_id).banned && !isStaff(user))) throw new HttpError(404, 'Book not found.');
  const poems = qa(`SELECT ${POEM_COLS} FROM book_poems bp JOIN ${query.get('original') === '1' ? 'poems' : catalog(ui)} p ON p.id=bp.poem_id JOIN users u ON u.id=p.user_id WHERE bp.book_id=? AND u.banned=0 ORDER BY bp.position`, uid, uid, b.id).map(r => poemOut(r, true));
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
  return { u, kind, title: title || title_ro, title_ro, description, description_ro, ids,
    buyUrl:kind==='book'?participation.buyUrl(b.buyUrl??existing?.buy_url):'' };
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
    run('UPDATE books SET buy_url=? WHERE id=?',d.buyUrl,r.lastInsertRowid);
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
    run('UPDATE books SET buy_url=? WHERE id=?',d.buyUrl,b.id);
  });
  return { id: b.slug };
});
route('DELETE', '/api/books/:slug', (ctx) => { run('DELETE FROM books WHERE id=?', editableBook(ctx).id); return { ok: true }; });

/* ---------- forum ---------- */
route('GET', '/api/forum', ({ ui }) => ({
  categories: FORUM.map(f => {
    const T = `t.category=? AND ${UNEXPIRED} AND ${NOT_BANNED('t.user_id')}`;
    const last = q1(`SELECT t.id, ${threadTitle(ui)} AS title, ${SAMPLE_SQL('u')} AS sample, substr(t.last_at,1,10) AS date FROM threads t JOIN users u ON u.id=t.user_id WHERE ${T} ORDER BY t.last_at DESC, t.id DESC LIMIT 1`, f.id);
    const threads = q1(`SELECT COUNT(*) n FROM threads t WHERE ${T}`, f.id).n;
    return { ...f, threads,
      posts: q1(`SELECT COUNT(*) n FROM replies r JOIN threads t ON t.id=r.thread_id WHERE ${T} AND ${NOT_BANNED('r.user_id')}`, f.id).n + threads, last: last || null };
  }),
}));
route('GET', '/api/forum/:cat', ({ params, query, ui }) => {
  const f = FORUM.find(x => x.id === params.cat);
  if (!f) throw new HttpError(404, 'Forum not found.');
  const offset = Math.max(parseInt(query.get('offset'), 10) || 0, 0);
  const items = qa(`SELECT t.id, ${threadTitle(ui)} AS title,
      CASE WHEN t.category IN ('wall','quotes') THEN t.body END AS text, t.pinned, t.locked, substr(t.created_at,1,10) AS date, substr(t.last_at,1,10) AS last,
      u.slug AS poet, u.pen_name AS name, ${SAMPLE_SQL('u')} AS sample, ${REPLY_COUNT} AS replies
      FROM threads t JOIN users u ON u.id=t.user_id WHERE t.category=? AND ${UNEXPIRED} AND u.banned=0 ORDER BY t.pinned DESC, t.last_at DESC, t.id DESC LIMIT 30 OFFSET ?`, f.id, offset)
    .map(t => ({ ...t, pinned: !!t.pinned, locked: !!t.locked }));
  return { forum: f, items, total: q1(`SELECT COUNT(*) n FROM threads t WHERE t.category=? AND ${UNEXPIRED} AND ${NOT_BANNED('t.user_id')}`, f.id).n };
});
route('POST', '/api/forum/:cat/threads', (ctx) => {
  const u = needUser(ctx);
  if (!FORUM_IDS.has(ctx.params.cat)) throw new HttpError(404, 'Forum not found.');
  if (ctx.params.cat==='memorial') needStaff(ctx);
  limit('thread:' + u.id, 10, 3600e3);
  const body = text(ctx.body.body,'Message',{required:true,max:ctx.params.cat==='wall'?1200:10000,multiline:true});
  const title = ctx.params.cat==='wall' ? members.wallTitle(body)
    : text(ctx.body.title, 'Title', { required: true, min: 3, max: 150 });
  const {genre,expires}=participation.listing(ctx.params.cat,ctx.body);
  const r = run('INSERT INTO threads(category,user_id,title,body,genre,expires) VALUES (?,?,?,?,?,?)',ctx.params.cat,u.id,title,body,genre,expires);
  return { id: Number(r.lastInsertRowid) };
});
route('GET', '/api/threads/:id', ({ uid, user, params, ui }) => {
  const t = q1(`SELECT t.*, u.slug AS poet, u.pen_name AS name, u.premium, u.role, u.banned AS author_banned, ${SAMPLE_SQL('u')} AS sample FROM threads t JOIN users u ON u.id=t.user_id WHERE t.id=?`, Number(params.id) || 0);
  const staff = isStaff(user);
  if (!t || (t.expires && t.expires<today()) || (t.author_banned && !staff)) throw new HttpError(404, 'Thread not found.');
  const replies = qa(`SELECT r.id, r.body, substr(r.created_at,1,16) AS date, u.slug AS poet, u.pen_name AS name, u.premium, u.role, ${SAMPLE_SQL('u')} AS sample, r.user_id
      FROM replies r JOIN users u ON u.id=r.user_id WHERE r.thread_id=? AND (u.banned=0 OR ?=1) ORDER BY r.created_at, r.id`, t.id, staff ? 1 : 0)
    .map(({ user_id, ...r }) => ({ ...r, premium: !!r.premium, sample: !!r.sample, canDelete: user_id === uid || staff }));
  return {
    thread: { id: t.id, category: t.category, title: (ui === 'ro' && t.title_ro) || t.title,
      body: (ui === 'ro' && t.body_ro) || t.body, links: readingLinks(t), date: t.created_at.slice(0, 16), poet: t.poet, name: t.name,
      premium: !!t.premium, role: t.role, sample: !!t.sample, pinned: !!t.pinned, locked: !!t.locked, canDelete: t.user_id === uid || staff, canModerate: staff },
    forum: FORUM.find(f => f.id === t.category), replies,
  };
});
route('POST', '/api/threads/:id/replies', (ctx) => {
  const u = needUser(ctx);
  limit('reply:' + u.id, 60, 3600e3);
  const t = q1(`SELECT t.*, u.banned AS author_banned FROM threads t JOIN users u ON u.id=t.user_id WHERE t.id=?`, Number(ctx.params.id) || 0);
  if (!t || (t.expires && t.expires<today()) || (t.author_banned && !isStaff(u))) throw new HttpError(404, 'Thread not found.');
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
  author: p.author, author_name: p.author_name, role:p.role, comments: q1(`SELECT COUNT(*) n FROM post_comments WHERE post_id=? AND ${NOT_BANNED('user_id')}`, p.id).n,
});
const POST_SQL = 'SELECT p.*, u.slug AS author, u.pen_name AS author_name,u.role FROM posts p JOIN users u ON u.id=p.user_id';
function blogPosts(query){
  const author=query.get('author')||'';
  return qa(`${POST_SQL} WHERE u.banned=0 AND (?='' OR u.slug=?) ORDER BY p.created_at DESC,p.id DESC LIMIT 100`,author,author);
}
route('GET','/api/blog',({query})=>({items:blogPosts(query).map(postOut)}));
route('GET', '/api/blog/:slug', ({ uid, user, params }) => {
  const p = q1(`${POST_SQL} WHERE u.banned=0 AND p.slug=?`, params.slug);
  if (!p) throw new HttpError(404, 'Post not found.');
  const staff = isStaff(user);
  const comments = qa(`SELECT c.id, c.body AS text, substr(c.created_at,1,10) AS date, u.slug AS poet, u.pen_name AS name, u.premium, c.user_id
      FROM post_comments c JOIN users u ON u.id=c.user_id WHERE c.post_id=? AND (u.banned=0 OR ?=1) ORDER BY c.created_at, c.id`, p.id, staff ? 1 : 0)
    .map(({ user_id, ...c }) => ({ ...c, premium: !!c.premium, canDelete: user_id === uid || staff }));
  return { post: { ...postOut(p), canEdit: staff || p.user_id===uid }, comments };
});
route('POST', '/api/blog/:slug/comments', (ctx) => {
  const u = needUser(ctx);
  limit('comment:' + u.id, 60, 3600e3);
  const p = q1('SELECT p.id FROM posts p JOIN users u ON p.user_id=u.id WHERE u.banned=0 AND p.slug=?', ctx.params.slug);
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
  const u = needUser(ctx), d = postInput(ctx.body), slug = uniqueSlug('posts',d.title);
  limit('blog:'+u.id,12,864e5);
  run('INSERT INTO posts(slug, user_id, title, title_ro, body, body_ro) VALUES (?,?,?,?,?,?)', slug, u.id, d.title, d.title_ro, d.body, d.body_ro);
  return { id: slug };
});
route('PUT', '/api/blog/:slug', (ctx) => {
  const u=needUser(ctx);
  const p = q1('SELECT * FROM posts WHERE slug=?', ctx.params.slug);
  if (!p) throw new HttpError(404, 'Post not found.');
  if(p.user_id!==u.id&&!isStaff(u))throw new HttpError(403,'Permission denied.');
  const d = postInput(ctx.body);
  run(`UPDATE posts SET title=?, title_ro=?, body=?, body_ro=?, updated_at=datetime('now') WHERE id=?`, d.title, d.title_ro, d.body, d.body_ro, p.id);
  return { id: p.slug };
});
route('DELETE', '/api/blog/:slug', (ctx) => {
  const u=needUser(ctx);
  if(!isStaff(u)&&!q1('SELECT 1 FROM posts WHERE slug=? AND user_id=?',ctx.params.slug,u.id))throw new HttpError(403,'Permission denied.');
  if (!run('DELETE FROM posts WHERE slug=?', ctx.params.slug).changes) throw new HttpError(404, 'Post not found.');
  return { ok: true };
});

/* ---------- community ---------- */
route('GET', '/api/community', ({ ui }) => {
  // One recent poem per author leaves room for conversations and new members.
  const activity = qa(`
    WITH recent AS (
      SELECT p.slug, p.title, u.slug AS poet, u.pen_name, p.created_at,
        row_number() OVER (PARTITION BY p.user_id ORDER BY p.created_at DESC, p.id DESC) AS position
      FROM ${catalog(ui)} p JOIN users u ON u.id=p.user_id WHERE u.famous=0 AND ${ELIGIBLE_SQL} AND u.hide_dir=0
    )
    SELECT * FROM (
      SELECT 'poem' AS type, slug AS target, title, poet, pen_name AS name, created_at AS at FROM recent WHERE position=1
      UNION ALL SELECT 'comment', p.slug, p.title, u.slug, u.pen_name, c.created_at
        FROM comments c JOIN ${catalog(ui)} p ON p.id=c.poem_id JOIN users u ON u.id=c.user_id WHERE ${ELIGIBLE_SQL} AND u.hide_dir=0 AND ${NOT_BANNED('p.user_id')}
      UNION ALL SELECT 'thread', CAST(t.id AS TEXT), ${threadTitle(ui)}, u.slug, u.pen_name, t.created_at
        FROM threads t JOIN users u ON u.id=t.user_id WHERE ${UNEXPIRED} AND ${ELIGIBLE_SQL} AND u.hide_dir=0
      UNION ALL SELECT 'reply', CAST(t.id AS TEXT), ${threadTitle(ui)}, u.slug, u.pen_name, r.created_at
        FROM replies r JOIN threads t ON t.id=r.thread_id JOIN users u ON u.id=r.user_id WHERE ${ELIGIBLE_SQL} AND u.hide_dir=0 AND ${UNEXPIRED} AND ${NOT_BANNED('t.user_id')}
      UNION ALL SELECT 'book', b.slug, b.title, u.slug, u.pen_name, b.created_at
        FROM books b JOIN users u ON u.id=b.user_id WHERE ${ELIGIBLE_SQL} AND u.hide_dir=0
      UNION ALL SELECT 'join', u.slug, '', u.slug, u.pen_name, u.created_at
        FROM users u WHERE u.famous=0 AND u.username IS NOT NULL AND ${ELIGIBLE_SQL} AND u.hide_dir=0
    ) ORDER BY at DESC LIMIT 40`).map(a => ({ ...a, at: a.at.slice(0, 10) }));
  const newest = qa('SELECT * FROM users WHERE famous=0 AND banned=0 AND hide_dir=0 AND username IS NOT NULL ORDER BY created_at DESC LIMIT 8').map(poetOut);
  const topPoets = qa(`SELECT u.*, COALESCE((SELECT SUM(${LIKES_EXPR}) FROM poems p WHERE p.user_id=u.id),0) AS score FROM users u
      WHERE u.famous=0 AND u.hide_dir=0 AND u.username IS NOT NULL AND u.banned=0 ORDER BY score DESC, u.id LIMIT 8`).map(u => ({ ...poetOut(u), likes: u.score }));
  return {
    stats: {
      members: q1(REAL_MEMBERS_SQL).n,
      poems: q1(`SELECT COUNT(*) n FROM poems p JOIN users u ON u.id=p.user_id WHERE ${ELIGIBLE_SQL} AND u.famous=0`).n,
      comments: q1(`SELECT COUNT(*) n FROM comments c JOIN users u ON u.id=c.user_id WHERE ${ELIGIBLE_SQL}`).n
        + q1(`SELECT COUNT(*) n FROM replies r JOIN users u ON u.id=r.user_id WHERE ${ELIGIBLE_SQL}`).n,
      threads: q1(`SELECT COUNT(*) n FROM threads t JOIN users u ON u.id=t.user_id WHERE ${UNEXPIRED} AND ${ELIGIBLE_SQL}`).n,
    },
    activity, newest, topPoets,
  };
});

/* ---------- search ---------- */
route('GET', '/api/search', ({ uid, query, ui }) => {
  const q = searchKey(query.get('q')).trim().slice(0, 100);
  if (!q) return { poems: [], poemTotal: 0, poets: [], threads: [], books: [], posts: [] };
  const poems = listPoems(uid, { ui, q, limit: 50 });
  return {
    poems: poems.items, poemTotal: poems.total,
    terms: PN.dictionary.filter(d=>PN.dictionaryKeys(d).includes(q)),
    poets: qa(`SELECT * FROM users u WHERE ${ELIGIBLE_SQL} AND hide_dir=0 AND (${searchIn('pen_name')} OR (${searchIn('bio','bio_ro')} AND (famous=1 OR id IN (SELECT user_id FROM poems))))
      ORDER BY name_contains(pen_name, ?) DESC, length(pen_name), id LIMIT 20`, q, q, q).map(poetOut),
    threads: qa(`SELECT t.id, ${threadTitle(ui)} AS title, t.category, ${SAMPLE_SQL('u')} AS sample FROM threads t JOIN users u ON u.id=t.user_id WHERE u.banned=0 AND ${UNEXPIRED} AND ${searchIn('t.title','t.body','t.title_ro','t.body_ro')} ORDER BY t.last_at DESC, t.id DESC LIMIT 20`, q),
    books: qa(`SELECT b.* FROM books b JOIN users u ON u.id=b.user_id WHERE u.banned=0 AND ${searchIn('b.title','b.title_ro','b.description','b.description_ro')} LIMIT 20`, q).map(bookOut),
    posts: qa(`SELECT slug AS id, title, title_ro, substr(created_at,1,10) AS date FROM posts WHERE ${NOT_BANNED("user_id")} AND ${searchIn('title','title_ro','body','body_ro')} LIMIT 20`, q),
  };
});

/* Read-only lexical index, independent of user data. See build-lexicon.py.
   Fold accents for lookup but prefer the exact spelling for ambiguous words. */
const lexicon = new DatabaseSync(path.join(__dirname,'lexicon.sqlite'),{readOnly:true});
const lookupWord = lexicon.prepare('SELECT word,pos,meaning,syn,ant FROM lex WHERE lang=? AND k=? ORDER BY priority,rowid LIMIT 100');
route('GET','/api/tools/words', ({query,ip}) => {
  limit('words:'+ip,180,600e3);
  const lang=query.get('lang')==='ro'?'ro':'en';
  const word=(query.get('w')||'').trim().normalize('NFC').replace(/’/g,"'").replace(/\s+/g,' ');
  if (!/^[\p{L}][\p{L}\p{M} '-]{0,69}$/u.test(word)) throw bad('Enter a word.');
  const rows=lookupWord.all(lang,searchKey(word));
  const exact=rows.filter(row=>row.word.toLowerCase()===word.toLowerCase());
  const senses=[], seen=new Set();
  const variants=exact.length && searchKey(word)===word.toLowerCase()
    ? [...exact,...rows.filter(row=>!exact.includes(row))] : exact.length?exact:rows;
  for(const row of variants){
    const different=w=>w && w.toLowerCase()!==row.word.toLowerCase();
    const synonyms=row.syn.split(',').filter(different);
    const antonyms=row.ant.split(',').filter(different);
    const key=JSON.stringify([row.word,row.pos,synonyms,antonyms]);
    if(seen.has(key) || (!synonyms.length && !antonyms.length)) continue;
    seen.add(key);
    senses.push({word:row.word,pos:row.pos,meaning:row.meaning,synonyms,antonyms});
  }
  return {word,lang,senses};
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
    for (const w of words) { where.push(searchIn('p.title', plain)); args.push(searchKey(w)); }
  }
  const COLS = { title: 'p.title COLLATE NOCASE', views: 'p.views', comments: 'ncom', likes: 'nlik', date: 'p.created_at', featured: 'p.featured', form: 'p.form COLLATE NOCASE' };
  const sort = COLS[q.get('sort')] ? q.get('sort') : 'date', dir = q.get('dir') === 'asc' ? 'ASC' : q.get('dir') === 'desc' ? 'DESC' : (sort === 'title' || sort === 'form' ? 'ASC' : 'DESC');
  const page = Math.max(1, parseInt(q.get('page'), 10) || 1);
  const W = where.join(' AND ');
  const items = qa(`SELECT p.slug AS id, p.title, p.views, substr(p.created_at,1,10) AS date, p.featured, p.form, p.pinned,
      (SELECT COUNT(*) FROM comments c WHERE c.poem_id=p.id AND ${NOT_BANNED('c.user_id')}) AS ncom,
      (SELECT COUNT(*) FROM likes l WHERE l.poem_id=p.id) AS nlik
    FROM ${catalog(ctx.ui)} p WHERE ${W} ORDER BY ${COLS[sort]} ${dir}, p.id DESC LIMIT ? OFFSET ?`, ...args, MY_POEMS_PAGE, (page - 1) * MY_POEMS_PAGE)
    .map(r => ({ id: r.id, title: r.title, views: r.views, date: r.date, featured: !!r.featured, form: r.form, pinned: !!r.pinned, comments: r.ncom, likes: r.nlik }));
  return { items, total: q1(`SELECT COUNT(*) n FROM ${catalog(ctx.ui)} p WHERE ${W}`, ...args).n, all: q1('SELECT COUNT(*) n FROM poems WHERE user_id=?', u.id).n,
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
  return listPoems(u.id, { ui: ctx.ui, limit: 30, offset: q.get('offset') }, { likedBy: u.id });
});
route('GET', '/api/me/favorited', (ctx) => {
  const u = needUser(ctx), q = ctx.query;
  return listPoems(u.id, { ui: ctx.ui, sort: 'liked', limit: 30, offset: q.get('offset') }, { favoritedOf: u.id });
});
/* My Inbox = comments other members left on my poems; My Outbox = comments I wrote */
route('GET', '/api/me/comments', (ctx) => {
  const u = needUser(ctx), out = ctx.query.get('box') === 'out';
  const lim = 30, off = Math.max(0, parseInt(ctx.query.get('offset'), 10) || 0);
  const cond = out ? 'c.user_id=? AND a.banned=0' : `p.user_id=? AND c.user_id<>p.user_id AND ${NOT_BANNED('c.user_id')}`;
  const from = `FROM comments c JOIN ${poemSource(ctx.ui)} p ON p.id=c.poem_id JOIN users w ON w.id=c.user_id JOIN users a ON a.id=p.user_id`;
  const items = qa(`SELECT c.id, c.body AS text, substr(c.created_at,1,10) AS date, p.slug AS poem, p.title AS poem_title,
      w.slug AS poet, w.pen_name AS name, a.slug AS author, a.pen_name AS author_name ${from} WHERE ${cond} ORDER BY c.created_at DESC, c.id DESC LIMIT ? OFFSET ?`, u.id, lim, off);
  return { items, total: q1(`SELECT COUNT(*) n ${from} WHERE ${cond}`, u.id).n };
});

route('GET', '/api/me/home', (ctx) => {
  const u = needUser(ctx), id = u.id;
  const n = (sql, ...a) => q1(sql, ...a).n;
  return {
    poems: n('SELECT COUNT(*) n FROM poems WHERE user_id=?', id),
    unreadMessages: n('SELECT COUNT(*) n FROM member_messages m JOIN users u ON u.id=m.sender WHERE m.recipient=? AND m.read_at IS NULL AND u.banned=0',id),
    pinned: n('SELECT COUNT(*) n FROM poems WHERE user_id=? AND pinned=1', id),
    followers: n('SELECT COUNT(*) n FROM follows WHERE followee_id=?', id),
    following: n('SELECT COUNT(*) n FROM follows WHERE follower_id=?', id),
    books: n('SELECT COUNT(*) n FROM books WHERE user_id=?', id),
    likes: n('SELECT COUNT(*) n FROM likes l JOIN poems p ON p.id=l.poem_id WHERE p.user_id=? AND l.user_id<>?', id, id),
    comments: n(`SELECT COUNT(*) n FROM comments c JOIN poems p ON p.id=c.poem_id WHERE p.user_id=? AND c.user_id<>? AND ${NOT_BANNED('c.user_id')}`, id, id),
    entries: qa(`SELECT c.slug AS contest, c.title, c.title_ro, p.slug AS poem, p.title AS poem_title FROM entries e
      JOIN contests c ON c.id=e.contest_id JOIN ${poemSource(ctx.ui)} p ON p.id=e.poem_id WHERE e.user_id=? ORDER BY c.deadline DESC LIMIT 10`, id),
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
  if (ctx.query.get('status') === '1') return { premium: !!u?.premium, request: req };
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
      FROM ${poemSource(ctx.ui)} p WHERE p.user_id=? ORDER BY p.created_at DESC`, u.id);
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
// The owner can manage registered poets, including suspended accounts. No public name grants access.
const ownerAccount = u => u.slug === 'danenache' && u.username === 'DanEnache';
const managesPoets = actor => isAdmin(actor) && !actor.banned && ownerAccount(actor);
const canManagePoet = (actor, target) => managesPoets(actor) && actor.id !== target.id &&
  !!target.username && !ownerAccount(target) && !target.famous && target.role !== 'admin';

function poetAccount(ctx) {
  const actor = needAdmin(ctx);
  if (!managesPoets(actor)) throw new HttpError(403, 'Only the site owner can manage poet accounts.');
  const u = q1(`SELECT id, slug, username, pen_name, bio, country, role, famous, photo, created_at, banned, premium
    FROM users WHERE slug=?`, ctx.params.slug);
  if (!u) throw new HttpError(404, 'Poet not found.');
  if (!canManagePoet(actor, u)) throw new HttpError(403, 'This account is protected.');
  return u;
}

function accountSummary(u) {
  const counts = q1(`SELECT
    (SELECT COUNT(*) FROM poems WHERE user_id=?) AS poems,
    (SELECT COUNT(*) FROM books WHERE user_id=?) AS books,
    (SELECT COUNT(*) FROM threads WHERE user_id=?) AS topics,
    (SELECT COUNT(*) FROM posts WHERE user_id=?) AS posts`, u.id, u.id, u.id, u.id);
  return { id: u.slug, name: u.pen_name, username: u.username, country: u.country, bio: u.bio,
    photo: photoUrl(u), hasPhoto: !!u.photo, counts, revision: sha256(JSON.stringify([u, counts])) };
}
function checkAccountRevision(ctx, u) {
  if (accountSummary(u).revision !== ctx.body.revision)
    throw new HttpError(409, 'This account has changed. Reopen it and check the details.');
}
route('GET', '/api/admin/users/:slug', ctx => accountSummary(poetAccount(ctx)));

route('PUT', '/api/admin/users/:slug/profile', async ctx => {
  const activeAccount = () => {
    const u = poetAccount({ ...ctx, user: currentUser(ctx.req) });
    checkAccountRevision(ctx, u);
    return u;
  };
  const u = activeAccount(), b = ctx.body;
  if (typeof b.name !== 'string' || typeof b.country !== 'string' || typeof b.bio !== 'string')
    throw bad('Check the profile fields and try again.');
  const fields = [penName(b.name), text(b.country, 'Country', { max: 40 }), text(b.bio, 'Bio', { max: 300 })];
  if (!Object.hasOwn(b, 'photo')) {
    run('UPDATE users SET pen_name=?, country=?, bio=? WHERE id=?', ...fields, u.id);
    return { ok: true };
  }

  limit('admin-photo:' + ctx.uid, 60, 3600e3);
  const name = storePhoto(u, b.photo);
  try {
    try { await makeThumb(name, true); }
    catch { throw bad('This image could not be read.'); }
    // Access or the member's own photo may have changed while decoding.
    tx(() => {
      activeAccount();
      if (run('UPDATE users SET pen_name=?, country=?, bio=?, photo=? WHERE id=?', ...fields, name, u.id).changes !== 1)
        throw new HttpError(404, 'Poet not found.');
    });
  } catch (err) {
    dropPhotoFile(name);
    throw err;
  }
  dropPhotoFile(u.photo);
  return { ok: true };
}, { maxBody: 900 * 1024 });

route('DELETE', '/api/admin/users/:slug', async ctx => {
  const u = poetAccount(ctx);
  const actor = ctx.user;
  if (ctx.body.confirmUsername !== u.username) throw bad('Type the exact username to confirm deletion.');
  checkAccountRevision(ctx, u);
  limit('del:' + actor.id, 10, 900e3);
  if (typeof ctx.body.current !== 'string' || !ctx.body.current || ctx.body.current.length > 200 ||
      !(await checkPassword(ctx.body.current, actor.password_hash))) throw new HttpError(403, 'Current password is wrong.');
  // Recheck identity, privileges and the selected account after the asynchronous password check.
  tx(() => {
    const active = currentUser(ctx.req);
    if (!active || active.id !== actor.id || active.password_hash !== actor.password_hash)
      throw new HttpError(403, 'Please sign in first.');
    const current = poetAccount({ ...ctx, user: active });
    checkAccountRevision(ctx, current);
    if (current.id !== u.id || current.username !== ctx.body.confirmUsername)
      throw new HttpError(409, 'This account has changed. Reopen it and check the details.');
    if (run('DELETE FROM users WHERE id=?', current.id).changes !== 1)
      throw new HttpError(404, 'Poet not found.');
  });
  // Foreign keys remove sessions and account content. Clean up files only after commit.
  access.forget(u.slug);
  dropPhotoFile(u.photo);
  corpus = null;
  topicCache.clear();
  return { ok: true };
});

route('GET', '/api/admin/users', (ctx) => {
  const actor = needAdmin(ctx);
  const scope = ctx.query.get('scope');
  const filter = scope === 'registered' ? 'AND u.username IS NOT NULL' : scope === 'sample' ? 'AND u.username IS NULL' : '';
  const q = String(ctx.query.get('q') || '').trim();
  const rows = qa(`SELECT u.*, (SELECT COUNT(*) FROM poems WHERE user_id=u.id) AS n FROM users u WHERE u.famous=0 ${filter}
      ${q ? 'AND (name_contains(u.username, ?) OR name_contains(u.pen_name, ?))' : ''} ORDER BY u.created_at DESC LIMIT 200`, ...(q ? [searchKey(q),searchKey(q)] : []));
  return { items: rows.map(u => ({ id: u.slug, username: u.username, name: u.pen_name, role: u.role, premium: !!u.premium, banned: !!u.banned, poems: u.n, joined: u.created_at.slice(0, 10), canLogin: !!u.password_hash, photo: !!u.photo, photoUrl: photoUrl(u), canManage: canManagePoet(actor, u), protectedOwner: ownerAccount(u) && u.id !== actor.id, canResetPassword: !!u.username && !ownerAccount(u) })) };
});
route('PUT', '/api/admin/users/:slug', (ctx) => {
  const me = needAdmin(ctx);
  const u = q1('SELECT * FROM users WHERE slug=?', ctx.params.slug);
  if (!u) throw new HttpError(404, 'Poet not found.');
  const b = ctx.body;
  if (ownerAccount(u) && u.id !== me.id) throw new HttpError(403, 'This account is protected.');
  if (u.id === me.id && (('role' in b && b.role !== 'admin') || bool(b.banned))) throw bad('You cannot demote or ban yourself.');
  const role = 'role' in b ? (ROLES.includes(b.role) ? b.role : (() => { throw bad('Invalid role.'); })()) : u.role;
  const premium = 'premium' in b ? (bool(b.premium) ? 1 : 0) : u.premium;
  const banned = 'banned' in b ? (bool(b.banned) ? 1 : 0) : u.banned;
  tx(() => {
    run('UPDATE users SET role=?, premium=?, banned=? WHERE id=?', role, premium, banned, u.id);
    if (banned !== u.banned || role !== u.role) topicCache.clear();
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
  // The owner's password can only be changed through the normal account/recovery flow.
  if (ownerAccount(u)) throw new HttpError(403, 'This account is protected.');
  const password = tempPassword();
  run('UPDATE users SET password_hash=? WHERE id=?', await hashPassword(password), u.id);
  run('DELETE FROM sessions WHERE user_id=?', u.id);
  return { password };
});
route('GET', '/api/admin/poems', (ctx) => { needStaff(ctx); return listPoems(ctx.uid, { q: ctx.query.get('q') || '', featured: ctx.query.get('featured'), limit: 60, offset: ctx.query.get('offset') }, { includeBanned: true }); });
route('PUT', '/api/admin/poems/:slug', (ctx) => {
  needStaff(ctx);
  const on = bool(ctx.body.featured);
  if (on && q1(`SELECT 1 FROM poems p JOIN users u ON u.id=p.user_id WHERE p.slug=? AND NOT (${LISTED_POET})`, ctx.params.slug))
    throw bad('Only poems by listed members can be recommended.');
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
const SITE_URL = (process.env.SITE_URL || 'https://poetio.online').replace(/\/$/, '');
const he = PN.escHtml; // shared with browser P.esc (js/data.js)
let shell = null, shellMtime = 0, assetVersions = null;
// Content-hash cache busting. The shell references assets bare (/js/core.js);
// at serve time each gets ?v=<sha256[:12]> of its current bytes, so an edited file
// busts cache immediately (no manual ?v= bump to forget) and unchanged files keep
// a stable URL that nginx can cache immutably. Recomputed when any asset's
// mtime/size changes; getShell already re-reads on index.html mtime change.
const ASSET_RE = /\/(?:js|css)\/[A-Za-z0-9._-]+\.(?:js|css)(?![A-Za-z0-9._-])/g;
function computeAssetVersions() {
  const versions = {};
  const shellText = fs.readFileSync(path.join(WEB_ROOT, 'index.html'), 'utf8');
  for (const m of shellText.matchAll(ASSET_RE)) {
    const rel = m[0].slice(1);
    if (versions[rel]) continue;
    try { versions[rel] = crypto.createHash('sha256').update(fs.readFileSync(path.join(WEB_ROOT, rel))).digest('hex').slice(0, 12); }
    catch { /* missing asset: leave bare URL, nginx 404s visibly */ }
  }
  // Lazy chunks are not in the shell; hash every js/css file the loader may fetch.
  for (const dir of ['js', 'css']) {
    for (const name of fs.readdirSync(path.join(WEB_ROOT, dir))) {
      if (!/\.(js|css)$/.test(name)) continue;
      const rel = dir + '/' + name;
      if (!versions[rel]) {
        try { versions[rel] = crypto.createHash('sha256').update(fs.readFileSync(path.join(WEB_ROOT, rel))).digest('hex').slice(0, 12); } catch {}
      }
    }
  }
  assetVersions = versions;
  return versions;
}
function getShell() {
  const f = path.join(WEB_ROOT, 'index.html'), m = fs.statSync(f).mtimeMs;
  // Fail loudly on a shell without SSR markers, before caching it.
  if (!shell) {
    const probe = fs.readFileSync(f, 'utf8');
    for (const marker of ['<!--ssr-head-start-->', '<!--ssr-head-end-->', '<!--ssr-app-start-->', '<!--ssr-app-end-->'])
      if (!probe.includes(marker)) throw new Error('index.html is missing SSR marker ' + marker + ' — sendPage injection would silently no-op');
  }
  // Recompute when any tracked asset changed, not only index.html: chunks are
  // edited in place, and a stale hash would keep browsers on the old ?v= URL.
  let assetsMtime = 0;
  if (assetVersions) {
    for (const rel of Object.keys(assetVersions)) {
      try { assetsMtime = Math.max(assetsMtime, fs.statSync(path.join(WEB_ROOT, rel)).mtimeMs); } catch {}
    }
  }
  if (!shell || m !== shellMtime || assetsMtime > shellMtime) { shellMtime = Math.max(m, assetsMtime);
    let text = fs.readFileSync(f, 'utf8');
    const versions = computeAssetVersions();
    text = text.replace(ASSET_RE, u => versions[u.slice(1)] ? u + '?v=' + versions[u.slice(1)] : u);
    // Expose the same map to the lazy loader for dynamically fetched chunks.
    // CSP is script-src 'self' (no inline), so versions travel as a data attribute
    // on <html>; core.js reads it once at boot. Escape quotes for the attribute.
    const assetJson = JSON.stringify(versions).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
    text = text.replace(/<html lang="[^"]*">/, t => t.replace(/>$/, ' data-assets="' + assetJson + '">'));
    shell = text;
  }
  return shell;
}
const SPA_PAGES = new Set(['quote','collections','sponsors','rewards','poetry','resources', 'explore', '', 'poems', 'poem', 'poets', 'poet', 'write', 'join', 'account', 'search', 'forms', 'form', 'dictionary', 'quotes', 'about',
  'contests', 'contest', 'challenges', 'challenge', 'library', 'book', 'books', 'forum', 'thread', 'blog', 'post', 'community',
  'tools', 'game', 'premium', 'stats', 'admin', 'privacy', 'terms', 'contact', 'notifications', 'links', 'my', 'featured', 'potd', 'recover', 'top']);
const PRIVATE_PAGES = new Set(['write', 'join', 'recover', 'account', 'search', 'stats', 'admin', 'books', 'notifications', 'my']);
const RESOURCES = {
  dictionary: ['Poetry Dictionary (Glossary)','Dicționar de poezie',
    'Explore poetic terms in English and Romanian, find synonyms, antonyms and rhymes, and count syllables.',
    'Descoperă termeni poetici în română și engleză, caută sinonime, antonime și rime sau numără silabe.'],
  'tools/syllables': ['Syllable Counter','Numărător de silabe','Count syllables line by line in a poem or check a haiku.','Numără silabele din fiecare vers și verifică ritmul unui haiku.'],
  'tools/rhymes': ['Rhyme Finder','Căutător de rime','Find rhymes from the POETIO collection in several languages.','Găsește rime în versurile din colecția POETIO, în mai multe limbi.'],
  'tools/prompts': ['Poetry Writing Prompts','Idei de scris','Try a new theme, poetic form and word for your next poem.','Alege o temă, o formă poetică și un cuvânt pentru următoarea ta poezie.'],
  'game/trivia': ['Poetry Trivia','Test de poezie','Choose a quiz and test your knowledge of poets and poetry.','Alege unul dintre cele trei niveluri și verifică ce știi despre poeți și poezie.'],
  'game/duel': ['Poetry Duel','Duel poetic','Two poets take turns writing on the same theme.','Doi poeți scriu pe rând despre aceeași temă.'],
  'game/magnetic': ['Magnetic Poetry','Poezie magnetică','Arrange this week’s words into a poem.','Mută cuvintele săptămânii pe tablă și așază-le în versuri.'],
  'game/blackout': ['Blackout Poetry','Poezie prin ștergere','Find a poem by hiding words in a paragraph.','Descoperă poezia dintr-un paragraf ascunzând cuvinte.'],
  'game/wheel': ['Poetry Wheel','Roata poeziei','Spin the wheel for a theme and start writing.','Învârte roata pentru a alege o temă și scrie o poezie.'],
  'game/verse': ['Complete the Verse','Completează versul','Guess the missing word in a classic poem.','Ghicește cuvântul care lipsește dintr-o poezie clasică.'],
  'game/author': ['Who Wrote It?','Cine a scris?','Recognize a poet from two lines of verse.','Recunoaște autorul unei poezii după două versuri.'],
};
const GENERIC = {
  '': ['POETIO – Poems, Poets, Contests & Community', 'POETIO – Poezii, poeți, concursuri și comunitate',
    'Read classic and contemporary poetry, publish your own poems and join free writing contests. Explore a community of poets in English and Romanian.',
    'Citește poezii clasice și contemporane în română și engleză. Publică versurile tale, urmărește poeții preferați și participă la concursuri gratuite.'],
  poems: ['Poems by Form, Theme & Occasion', 'Poezii pe forme, teme și ocazii', 'Search and read poems by POETIO members and classic poets: by form, theme, length, language and words.', 'Caută și citește poezii ale membrilor POETIO și ale poeților clasici: după formă, temă, lungime, limbă și cuvinte.'],
  poets: ['Poets by country and name', 'Poeți după țară și nume', 'Discover contemporary and classic poets from around the world. Browse by country, search by name and read their poems.', 'Descoperă poeți contemporani și clasici. Caută un autor după nume sau țară, citește-i poeziile și urmărește-i activitatea.'],
  contests: ['Free poetry contests', 'Concursuri gratuite de poezie', 'Find poetry contests, read the rules and deadlines, enter an original poem and view the winners of past competitions.', 'Descoperă concursurile de poezie, temele și termenele de înscriere. Participă cu o poezie originală și citește creațiile câștigătoare.'],
  challenges: ['Weekly poetry writing challenges', 'Provocări săptămânale de poezie', 'Write a poem inspired by a new prompt every Monday. Read the responses and explore previous poetry challenges.', 'Descoperă în fiecare luni o temă de scris. Participă cu o poezie, citește răspunsurile și explorează provocările anterioare.'],
  library: ['Poetry books and anthologies', 'Cărți și antologii de poezie', 'Explore poetry books by POETIO members and anthologies curated by our editors. Browse each volume and read the poems online.', 'Citește online cărțile membrilor și antologiile de poezie alcătuite de editorii POETIO. Descoperă autorii și cuprinsul fiecărui volum.'],
  forum: ['Poetry forum and writing workshop', 'Forum și atelier de poezie', 'Discuss poems, exchange writing advice, share drafts in the workshop and read articles by members of the poetry community.', 'Discută despre poezie, cere păreri despre versurile tale în atelier și citește articolele membrilor comunității.'],
  blog: ['Poetry blog and writing tips', 'Blog de poezie și sfaturi de scriere', 'Read about poetic forms, editing a poem and giving useful feedback. Follow the latest news from the POETIO team.', 'Citește despre forme poetice, revizuirea versurilor și felul în care poți ajuta un autor prin comentarii. Află noutățile comunității POETIO.'],
  community: ['Community', 'Comunitate', "What's happening on POETIO right now.", 'Ce se întâmplă acum pe POETIO.'],
  tools: ['Tools & Games', 'Unelte și jocuri', 'Syllable counter, rhyme finder, writing prompts and poetry games.', 'Numărător de silabe, căutător de rime, idei de scris și jocuri.'],
  forms: ['Types of Poems: 30 Popular Poetry Forms With Examples', 'Tipuri de poezii: 30 de forme poetice populare, cu exemple',
    'The main types of poems and poetic forms, from haiku and sonnet to sestina and free verse: definition, length, rhyme scheme or meter and a famous example for each, plus an A–Z guide.',
    'Principalele tipuri de poezii și forme poetice, de la haiku și sonet la sestină și vers liber: definiție, lungime, schemă de rimă sau metru și un exemplu celebru pentru fiecare, plus un ghid de la A la Z.'],
  quotes: ['Poetry Quotes', 'Citate despre poezie', 'What poets have said about poetry.', 'Ce au spus poeții despre poezie.'],
  about: ['About POETIO', 'Despre POETIO', 'An international home for poets and poetry readers.', 'O casă internațională pentru poeți și cititori de poezie.'],
  premium: ['Premium membership request', 'Cerere de membru Premium', 'You become a Premium member once an administrator approves your request.', 'Devii membru Premium după ce un administrator îți aprobă cererea.'],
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

// Only curated catalog views have their own search result. Never put user
// searches, account-specific filters or tracking parameters into public URLs.
const languageURL = (path, lang, key = 'ui') => path + (path.includes('?') ? '&' : '?') + key + '=' + lang;
const pageURL = (path, n) => n > 1 ? path + (path.includes('?') ? '&' : '?') + 'page=' + n : path;
const pageSuffix = (n, ro) => n > 1 ? (ro ? ' – pagina ' : ' – page ') + n : '';
const pageNum = query => Math.max(1, Math.min(100000, parseInt(query.get('page'), 10) || 1));
const localized = (o, field, ro) => ro && o[field + '_ro'] || o[field] || o[field + '_ro'] || '';
const poemPath = (slug, lang) => '/poem/' + encodeURIComponent(slug) + (['ro','en'].includes(lang) ? '?lang=' + lang : '');
const section = (title, items) => items.length ? '<h2>' + he(title) + '</h2>' + linkList(items) : '';
const topicLabel = (k, ro) => ro && Object.hasOwn(ROMANIAN, k) ? ROMANIAN[k] : k;
function pageNavigation(path, n, more, ui) {
  const links = [];
  if (n > 1) links.push([languageURL(pageURL(path,n-1),ui),ui === 'ro' ? 'Pagina anterioară' : 'Previous page']);
  if (more) links.push([languageURL(pageURL(path,n+1),ui),ui === 'ro' ? 'Pagina următoare' : 'Next page']);
  return links.length ? '<nav>' + linkList(links) + '</nav>' : '';
}
function poemCollection(query, ui) {
  const lang = textLanguage(query, ui), ro = lang === 'ro';
  const cat = query.get('cat'), form = query.get('form'), sort = query.get('sort'), type = query.get('type');
  const selected = [cat, form, type && type !== 'all'].filter(Boolean).length;
  const filtered = ['cat','form','type','lang','sort','minl','maxl','following','q','mode','poet','country','premium'].some(k => query.has(k));
  if (!filtered) return null;
  const omit = { noindex:true, title:ro ? 'Selecție de poezii' : 'Poem selection', desc:'', html:'' };
  if (selected > 1 || ['q','following','minl','maxl','mode','poet','country','premium'].some(k=>query.has(k)) ||
      (query.has('lang') && !textLanguage(query)) || (sort && sort !== 'new')) return omit;
  const { collections } = readingIndex(lang);
  let title, desc, path, other = true;
  if (cat || form) {
    const key = cat ? 'cat' : 'form', list = cat ? 'categories' : 'forms';
    const value = cat || form, f = form && PN.forms.find(f => f.name === form);
    if (!collections[list].includes(value) || (form && !f)) return omit;
    other = readingIndex(ro ? 'en' : 'ro').collections[list].includes(value);
    const label = f ? localized(f, 'name', ro) : topicLabel(cat, ro);
    path = '/poems?' + new URLSearchParams({[key]:value});
    if (f) {
      title = ro ? 'Poezii în formă de ' + label.toLowerCase() : label + ' poems';
      desc = snippet(localized(f, 'def', ro));
    } else {
      title = ro ? (cat === 'Inspirational' ? 'Poezii inspiraționale' : 'Poezii despre ' + label.toLowerCase()) : label + ' poems';
      desc = ro ? 'Descoperă colecția „' + label + '”. Citește versurile, află cine le-a scris și explorează alte poezii ale acelorași autori.'
                : 'Explore the ' + label.toLowerCase() + ' collection. Read the poems, meet their authors and discover more of their work.';
    }
  } else if (type === 'famous') {
    path = '/poems?type=famous';
    title = ro ? 'Poezii celebre și clasice' : 'Famous poems by classic poets';
    desc = ro ? 'Citește poezii clasice în limba română. Descoperă autorii și alege versuri după temă, formă sau lungime.'
              : 'Read classic poems in English. Discover the poets behind them and browse the collection by theme, form or length.';
  } else if (type === 'member') {
    path = '/poems?type=member';
    title = ro ? 'Poeziile membrilor POETIO' : 'Poems by POETIO members';
    desc = ro ? 'Descoperă creațiile membrilor comunității. Citește versurile publicate recent și găsește autori de urmărit.'
              : 'Browse original poems from the community, read recent work and find poets to follow.';
  } else if ((!type || type === 'all') && (sort === 'new' || query.has('lang') || type === 'all')) {
    path = '/poems?sort=new';
    title = ro ? 'Poezii noi în limba română' : 'New poems in English';
    desc = ro ? 'Cele mai recente poezii în limba română. Alege un titlu pentru a citi poezia integral și a descoperi autorul.'
              : 'Explore the latest poems in English. Open any title to read the full poem and discover more writing by its author.';
  } else return omit;
  const result = listPoems(-1, {ui:lang,lang,cat,form,type,sort,limit:24}, {eligible:true});
  if (!result.items.length) return omit;
  const links = result.items.map(p=>[poemPath(p.id,p.lang),p.title+' – '+p.poet_name]);
  const guide = form && PN.forms.find(f=>f.name===form);
  return { path, title, desc, lang, languageKey:'lang', translated:other,
    html:'<section lang="'+lang+'"><h1>'+he(title)+'</h1><p>'+he(desc)+'</p>'+
      (guide ? '<a href="/form/'+guide.id+'">'+he(localized(guide,'name',ro))+'</a>' : '')+linkList(links)+'</section>' };
}
function poetDirectory(query, ui, base) {
  const ro = ui === 'ro', type = query.get('type'), n = pageNum(query);
  if (type === 'sample' || query.has('q') || query.has('country') || query.has('sort') ||
      (type && !['all','member','famous'].includes(type))) return {...base,noindex:true};
  const isList = query.has('type');
  if (type === 'famous') {
    base.title = ro ? 'Poeți celebri și poeziile lor' : 'Famous poets and their poems';
    base.desc = ro ? 'Descoperă poeți clasici din România și din întreaga lume. Alege un autor pentru a-i citi biografia și poeziile.'
                   : 'Explore classic poets from around the world. Choose a poet to read a biography and browse their poems.';
  } else if (type === 'member') {
    base.title = ro ? 'Poeții comunității POETIO' : 'Poets in the POETIO community';
    base.desc = ro ? 'Citește poeziile membrilor, descoperă profiluri și urmărește autorii preferați.'
                   : 'Read work by community members, explore their profiles and follow your favourite poets.';
  }
  const route = isList ? '/poets?type='+(type || 'all') : '/poets';
  const page = isList ? n : 1;
  const rows = poetList(new URLSearchParams({type:type || 'member',limit:48,offset:(page-1)*48}));
  if (isList && !rows.items.length) return {...base,noindex:true};
  base.path = pageURL(route,page);
  base.title += pageSuffix(page,ro);
  const links = rows.items.map(p=>['/poet/'+encodeURIComponent(p.id),p.name]);
  base.html = '<h1>'+he(base.title)+'</h1><p>'+he(base.desc)+'</p>' +
    (isList ? '' : linkList([['/poets?type=member',ro?'Poeți membri':'Member poets'],['/poets?type=famous',ro?'Poeți celebri':'Famous poets']])) +
    linkList(links) + (isList ? pageNavigation(route,page,rows.total>page*48,ui) : '');
  if (!isList) base.html += linkList(explore.links(ro))+linkList(resources.links(ro,'reading'));
  return base;
}
function libraryPage(query, ro, base) {
  const kind = query.get('kind');
  if (kind && kind !== 'book' && kind !== 'anthology') return {...base,noindex:true};
  if (kind) {
    base.path = '/library?kind=' + kind;
    base.title = kind === 'book' ? (ro?'Cărțile membrilor':'Books by members') : (ro?'Antologii de poezie':'Poetry anthologies');
    base.desc = kind === 'book' ? (ro?'Explorează cărțile de poezie publicate de membrii POETIO.':'Browse poetry books published by POETIO members.')
      : (ro?'Citește antologiile de poezie alcătuite de editorii POETIO. Descoperă volumele, autorii și cuprinsul fiecărei selecții.'
           :'Read poetry anthologies curated by POETIO editors. Discover the authors and explore the contents of each volume.');
  }
  const books = qa(`SELECT b.*,u.pen_name FROM books b JOIN users u ON u.id=b.user_id
      WHERE ${ELIGIBLE_SQL} AND (b.kind<>'book' OR u.hide_dir=0) AND (?='' OR b.kind=?) ORDER BY b.created_at DESC`,kind||'',kind||'');
  base.noindex = !books.length;
  base.html = '<h1>'+he(base.title)+'</h1><p>'+he(base.desc)+'</p>'+
    linkList(books.map(b=>['/book/'+encodeURIComponent(b.slug),localized(b,'title',ro)+' – '+b.pen_name]));
  return base;
}

// The public profile lists 30 poems per page. A classic author's page can
// include the original when no translation into the selected language exists.
const ORIGINAL_COUNT = '(SELECT COUNT(*) FROM poems p WHERE p.user_id=u.id) AS originals';
function profilePages(u) {
  const minimum = (u.bio || u.bio_ro) ? 1 : 0;
  const count = lang => u.famous ? u.originals : readingIndex(lang).authorCounts.get(u.id) || 0;
  return {ro:Math.max(minimum,Math.ceil(count('ro')/30)), en:Math.max(minimum,Math.ceil(count('en')/30))};
}
function pageFor(parts, ro, query) {
  const reading = textLanguage(query);
  const ui = ro ? 'ro' : 'en';
  const [name = '', a] = parts;
  const L = (o, f) => (ro ? o[f + '_ro'] || o[f] : o[f] || o[f + '_ro']) || '';
  if (!SPA_PAGES.has(name) || parts.some(p=>p.includes('/'))) return null;
  if (!PRIVATE_PAGES.has(name) && parts.length>2 && !(parts.length===3 &&
      ((name==='poet' && ['followers','following'].includes(parts[2])) ||
       (name==='forum' && parts[2]==='new') || (['book','post'].includes(name) && parts[2]==='edit')))) return null;
  if (['thread','challenge'].includes(name) && !/^[1-9][0-9]{0,14}$/.test(a || '')) return null;
  if (PRIVATE_PAGES.has(name) || (name === 'poet' && a === 'me') || parts.length > 2 ||
      (name === 'tools' && a === 'analysis') || (name === 'blog' && a === 'new')) {
    const title = name === 'join' ? (ro ? 'Autentificare și înscriere' : 'Sign in or join') : 'POETIO';
    return { title, desc: GENERIC[''][ro ? 3 : 2], noindex: true, html: `<h1>${title}</h1>` };
  }
  if ((!a && name==='dictionary' && query.has('q')) || (name==='tools' && a==='rhymes' && query.has('w'))) {
    return {title:ro?'Rezultatul căutării':'Search results',desc:'',noindex:true};
  }
  if (extra.topics.includes(name)) return extra.render(name,a,ro,query);
  if (name==='poetry') return portal.render(a||'',ro,query,null);
  if (name === 'resources') return resources.render(a || '',ro);
  if (name === 'explore') return explore.render(a || 'classics',ro);
  if (name === 'dictionary') {
    const term = a && PN.dictionary.find(d => d.id === a);
    if (a && !term) return null;
    const info = RESOURCES.dictionary, heading = info[ro ? 1 : 0];
    const title = term ? L(term,'name') + ' – ' + heading : heading;
    const desc = term ? L(term,'def') : info[ro ? 3 : 2];
    const example = term && L(term,'example');
    const card = term ? `<section id="definition"><h2>${he(L(term,'name'))}</h2><p>${he(desc)}</p>${example ? `<blockquote>${he(example)}</blockquote>` : ''}</section>` : `<p>${he(desc)}</p>`;
    return { title, desc, term:term && L(term,"name"), html: `<div class="grid"><div class="dictionary"><div class="breadcrumb-box"><a href="/">${ro?'Acasă':'Home'}</a> » <a href="/dictionary?ui=${ui}">${he(heading)}</a></div>
      <h1>${he(heading)}</h1>${card}${term ? '<p><a href="/dictionary?ui='+ui+'">'+he(heading)+' A–Z</a></p>'+(term.form ? '<a href="/form/'+he(term.form)+'">'+(ro?'Ghid și exemple':'Guide and examples')+'</a>' : '') : PN.dictionaryIndex(ro,a,he,'?ui='+ui)}</div></div>` };
  }
  if (name === 'game' || (name === 'tools' && a)) {
    const info = RESOURCES[parts.join('/')];
    if (!info) return null;
    const title = info[ro ? 1 : 0], desc = info[ro ? 3 : 2];
    return { title, desc, html: `<h1>${he(title)}</h1><p>${he(desc)}</p><a href="/tools">${ro ? 'Unelte și jocuri' : 'Tools and games'}</a>` };
  }
  if (name === 'forum' && a) {
    const group = FORUM.find(x => x.id === a);
    if (!group) return null;
    const n=pageNum(query), route='/forum/'+group.id;
    const title=L(group,'name')+pageSuffix(n,ro), desc=L(group,'desc');
    const topics=qa(`SELECT t.id, ${threadTitle(ui)} AS title, ${SAMPLE_SQL('u')} AS sample
      FROM threads t JOIN users u ON u.id=t.user_id WHERE t.category=? AND ${UNEXPIRED} AND u.banned=0
      ORDER BY t.pinned DESC,t.last_at DESC,t.id DESC LIMIT 31 OFFSET ?`,group.id,(n-1)*30);
    const links=topics.slice(0,30).filter(t=>!t.sample).map(t=>['/thread/'+t.id,t.title]);
    return {path:pageURL(route,n),title,desc,noindex:n>1 && !links.length,
      html:`<h1>${he(title)}</h1><p>${he(desc)}</p>${linkList(links)}${pageNavigation(route,n,topics.length>30,ui)}<a href="/forum">Forum</a>`};
  }
  if (['poem','poet','book','contest','challenge','post','thread','form'].includes(name) ? !a : a && name !== 'top') return null;
  if (name === 'poem' && a) {
    const p = q1(`SELECT p.*, u.slug AS poet, u.pen_name, u.famous, u.years, u.banned, ${SAMPLE_SQL('u')} AS sample
      FROM ${poemSource(reading || ui)} p JOIN users u ON u.id=p.user_id WHERE p.slug=?`, a);
    if (!p || p.banned) return null;
    const bilingual = hasTranslation(p.id);
    const textRo = p.lang === 'ro';
    const alt = textRo ? 'en' : 'ro';
    const category = '/poems?'+new URLSearchParams({cat:p.category,lang:p.lang});
    const form = PN.forms.find(f=>f.name===p.form);
    const authorPath = '/poet/'+encodeURIComponent(p.poet);
    const about = [[category,topicLabel(p.category,textRo)]];
    if (form) about.push(['/form/'+form.id,localized(form,'name',textRo)]);
    const excerpt = snippet(plainPoem(p.body), 155);
    const occurrence = ['ro','en'].includes(p.lang) && readingIndex(p.lang).repeatedTitles.get(p.id);
    const label = p.title + (occurrence ? ' ('+occurrence+')' : '');
    return { title: label+' – '+p.pen_name, desc: excerpt || p.title+' – '+p.pen_name, type: 'article', lang: p.lang,
      noindex: !!p.sample, translated:bilingual, languageKey:'lang', work:p.title, author:p.pen_name, authorId:p.poet,
      html: `<article class="card" lang="${he(p.lang)}"><h1>${he(p.title)}</h1><p>${textRo?'de':'by'} <a href="${authorPath}">${he(p.pen_name)}</a>${p.famous && p.years ? ' ('+he(p.years)+')' : ''}</p>
        ${p.external_text
          ? `<div class="external-poem-card"><h2>${ro?'Poem complet':'Full poem'}</h2><p>${ro?'Poemul complet este disponibil la sursa originală.':'The complete poem is available from the original source.'}</p>${p.source_url?`<a class="btn" href="${he(p.source_url)}" target="_blank" rel="noopener noreferrer">${ro?'Citește poemul complet':'Read the full poem'} ↗</a>`:''}</div>`
          : `<div class="poem-full" lang="${he(p.lang)}">${he(plainPoem(p.body))}</div>`}
        ${p.famous?require('./interpretations').render(p.slug,ro,he):''}
        ${p.source_url ? '<p><a href="'+he(p.source_url)+'">'+(ro?'Sursa textului':'Text source')+'</a></p>' : ''}
        ${bilingual ? '<p><a hreflang="'+alt+'" href="'+poemPath(p.slug,alt)+'">'+(textRo?'Read in English':'Citește în română')+'</a></p>' : ''}
        ${p.notes ? '<h2>'+(ro?'Note':'Notes')+'</h2>'+paras(p.notes) : ''}${linkList(about)}</article>` };
  }
  if (name === 'poet' && a && a !== 'me') {
    const u = q1(`SELECT u.*, ${ORIGINAL_COUNT} FROM users u WHERE u.slug=?`,a);
    if (!u || u.banned) return null;
    const n = pageNum(query), route = '/poet/'+encodeURIComponent(u.slug);
    const source = u.famous ? poemSource(ui) : catalog(ui);
    const poems = qa(`SELECT slug,title,lang FROM ${source} WHERE user_id=? ORDER BY pinned DESC, created_at DESC, id DESC LIMIT 31 OFFSET ?`,u.id,(n-1)*30);
    const bio = L(u,'bio');
    const pages = profilePages(u);
    const pageTitle = u.pen_name + (bio && n===1 ? (ro?' – poezii și biografie':' – poems and biography') : (ro?' – poezii':' – poems')) + pageSuffix(n,ro);
    const sampleTitles = poems.slice(0,3).map(p=>p.title).join(', ');
    const summary = n===1 && bio ? bio : (ro?'Poezii de ':'Poems by ')+u.pen_name+pageSuffix(n,ro)+(sampleTitles ? '. '+sampleTitles : '');
    return { path:pageURL(route,n), title:pageTitle, work:u.pen_name, desc:snippet(summary), type:'profile', image:photoUrl(u),
      noindex:isSample(u) || !!u.hide_dir || n>pages[ui], translated:n<=Math.min(pages.en,pages.ro),
      localeOnly:n>Math.min(pages.en,pages.ro),
      html: '<h1>'+he(u.pen_name)+'</h1>'+(u.years?'<p>'+he(u.years)+'</p>':'')+(n===1?paras(bio):'')+
        section((ro?'Poezii':'Poems')+pageSuffix(n,ro),poems.slice(0,30).map(p=>[poemPath(p.slug,p.lang),p.title]))+
        pageNavigation(route,n,poems.length>30,ui) };
  }
  if (name === 'book' && a) {
    const b = q1(`SELECT b.*, u.pen_name, u.slug AS author, u.banned, ${SAMPLE_SQL('u')} AS sample FROM books b JOIN users u ON u.id=b.user_id WHERE b.slug=?`, a);
    if (!b || b.banned) return null;
    const poems = qa(`SELECT p.slug, p.title FROM book_poems bp JOIN ${catalog(ui)} p ON p.id=bp.poem_id JOIN users u ON u.id=p.user_id WHERE bp.book_id=? AND ${ELIGIBLE_SQL} ORDER BY bp.position`, b.id);
    return { title: `${L(b, 'title')} – ${b.pen_name}`, desc: snippet(L(b, 'description') || L(b, 'title')), type: 'book', work: L(b,'title'), author: b.pen_name, authorId: b.author,
      noindex:!!b.sample, translated: !!b.description_ro && b.description_ro !== b.description,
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
    const p = q1(POST_SQL + ' WHERE u.banned=0 AND p.slug=?', a);
    if (!p) return null;
    return { title: L(p, 'title'), desc: snippet(L(p, 'body')), type: 'article', author: p.author_name, authorId: p.author, translated: !!p.body_ro && p.body_ro !== p.body, html: `<article class="card"><h1>${he(L(p, 'title'))}</h1>${paras(L(p, 'body'))}</article>` };
  }
  if (name === 'thread' && a) {
    const t = q1(`SELECT t.*, u.banned, ${SAMPLE_SQL('u')} AS sample FROM threads t JOIN users u ON u.id=t.user_id WHERE t.id=?`, Number(a) || 0);
    if (!t || t.banned || (t.expires && t.expires<today())) return null;
    const title = L(t, 'title'), body = L(t, 'body');
    const links = readingLinks(t).map(link => [link.href, L(link, 'label')]);
    return { title, desc:snippet(body), noindex:!!t.sample, translated:!!t.title_ro, html: `<h1>${he(title)}</h1>${paras(body)}${linkList(links)}` };
  }
  if (name === 'form' && a) {
    const f = PN.forms.find(x => x.id === a);
    if (!f) return null;
    const title = L(f,'name'), definition = L(f,'def');
    const examples = listPoems(-1,{ui,form:f.name,sort:'liked',limit:12}).items;
    return { title:title + (ro?' – definiție și exemple':' – definition and examples'), desc:snippet(definition),
      html:'<h1>'+he(title)+'</h1><p>'+he(L(f,'lines'))+'</p><p>'+he(definition)+'</p><p>'+he(L(f,'example'))+
        '</p><p><a href="/forms">'+(ro?'Tipuri de poezii':'Types of poems')+'</a></p>'+
        linkList(examples.map(p=>[poemPath(p.id,p.lang),p.title+' – '+p.poet_name])) };
  }
  if (name === 'top') {   // /top/new (also /top) and /top/all-time
    const all = a === 'all-time';
    if (a && !all && a !== 'new') return null;
    const list = topPoems(all ? 'all' : 'new', ui);
    const label = all ? (ro ? 'Topul poeziilor membrilor' : 'Top Member Poems') : (ro ? 'Topul poeziilor noi' : 'Top New Poems');
    const title = `${label} (${list.length})`;
    const desc = all ? (ro ? 'Poeziile membrilor, în ordinea aprecierilor, comentariilor și lecturilor.' : 'Member poems ranked by likes, comments and reads.')
      : (ro ? `Poeziile membrilor din ultimele ${TOP_NEW_DAYS} zile, în ordinea aprecierilor, comentariilor și lecturilor.` : `Member poems published in the last ${TOP_NEW_DAYS} days, ranked by likes, comments and reads.`);
    return { path:all?'/top/all-time':'/top/new',title, desc, html: `<h1>${he(title)}</h1><p>${he(desc)}</p>${linkList(list.map(p => [poemPath(p.id,ui), `${p.title} – ${p.poet_name}`]))}` };
  }
  const g = GENERIC[name];
  const base = { title: g ? g[ro ? 1 : 0] : 'POETIO', desc: g ? g[ro ? 3 : 2] : GENERIC[''][ro ? 3 : 2], noindex: PRIVATE_PAGES.has(name) };
  if (name === 'poets') return poetDirectory(query,ui,base);
  if (name === 'library') return libraryPage(query,ro,base);
  const intro = '<h1>'+he(base.title)+'</h1><p>'+he(base.desc)+'</p>';
  if (name === 'poems') {
    const selection = poemCollection(query,ui);
    if (selection) return selection;
    const {collections} = readingIndex(ui);
    const categoryLinks = collections.categories.map(c=>['/poems?'+new URLSearchParams({cat:c,lang:ui}),topicLabel(c,ro)]);
    const formLinks = PN.forms.filter(f=>collections.forms.includes(f.name)).map(f=>['/poems?'+new URLSearchParams({form:f.name,lang:ui}),L(f,'name')]);
    const poems = listPoems(-1,{ui,limit:24},{eligible:true}).items;
    base.html = intro + section(ro?'Poezii după temă':'Poems by topic',categoryLinks)+
      section(ro?'Poezii după formă':'Poems by form',formLinks)+
      section(ro?'Poezii recente':'Recent poems',poems.map(p=>[poemPath(p.id,p.lang),p.title+' – '+p.poet_name]));
  } else if (name === '') {
    const daily = dailyPoem(-1, ui);
    const recent = homePoems(ui,daily?.poet).map(p=>[poemPath(p.id,p.lang),p.title+' – '+p.poet_name]);
    const posts = qa('SELECT slug,title,title_ro FROM posts WHERE user_id IN (SELECT id FROM users WHERE banned=0) ORDER BY created_at DESC LIMIT 4');
    base.html = '<div class="grid home"><div class="home-main">'+PN.homeLead(daily,ro,he)+
      section(ro?'Descoperă poeți':'Discover more poets',recent)+section(ro?'Din blog':'From the blog',posts.map(p=>['/post/'+p.slug,L(p,'title')]))+'</div></div>';
  } else if (name === 'community') {
    base.html=intro+linkList(['wall','quotes','stories','articles','memorial'].map(id=>['/forum/'+id,L(FORUM.find(f=>f.id===id),'name')]))+linkList(explore.links(ro));
  } else if (name === 'blog') {
    const posts=blogPosts(query);
    if(query.has('author'))base.noindex=true;
    base.html = intro + posts.map(p=>'<article><h2><a href="/post/'+encodeURIComponent(p.slug)+'">'+he(L(p,'title'))+'</a></h2><p>'+he(snippet(L(p,'body'),240))+'</p></article>').join('');
  } else if (name === 'contests' || name === 'challenges') {
    const contests = name==='contests';
    const rows = contests ? qa('SELECT * FROM contests ORDER BY deadline DESC') : qa('SELECT * FROM challenges ORDER BY starts DESC');
    base.html = intro + rows.map(row=>'<article><h2><a href="'+(contests?'/contest/'+encodeURIComponent(row.slug):'/challenge/'+row.id)+'">'+
      he(L(row,'title'))+'</a></h2><p>'+he(snippet(L(row,contests?'description':'prompt'),225))+'</p></article>').join('');
  } else if (name === 'quotes') {
    if (query.has('topic')) return {...base,noindex:true};
    base.html = intro + PN.quotes.map((q,i)=>'<figure><blockquote><a href="/quote/'+(i+1)+'">'+he(L(q,'text'))+'</a></blockquote><figcaption>'+he(q.by)+' · '+he(q.src)+'</figcaption></figure>').join('');
  } else if (name === 'links') {
    base.html = intro + linkList(Object.entries(GENERIC).filter(([k])=>k && k!=='links').map(([k,v])=>['/'+k,v[ro?1:0]])) +
      linkList([['/sponsors',ro?'Publicitate':'Advertising'],['/rewards',ro?'Jocul zilei':'Daily quiz'],['/collections',ro?'Clasamente de poeți':'Poet rankings']]) +
      section(ro?'Descoperă poeți':'Explore poets',explore.links(ro)) +
      section(ro?'Portal de poezie':'Poetry portal',portal.links(ro)) +
      section(ro?'Resurse și colecții':'Resources and collections',[['/resources',ro?'Toate resursele':'All resources'],...resources.links(ro)]) +
      section(ro?'Resurse pentru poeți':'Poetry resources',Object.entries(RESOURCES).map(([k,v])=>['/'+k,v[ro?1:0]])) +
      section(ro?'Forme poetice':'Poetic forms',PN.forms.map(f=>['/form/'+f.id,L(f,'name')]));
  } else if (name === 'potd') {
    const p = dailyPoem(-1, ui);
    if (p) {
      base.desc = snippet(`${p.title} – ${p.poet_name}. ${plainPoem(p.body)}`);
      base.html = `<h1>${he(base.title)}</h1><article class="potd"><h2><a href="/poem/${he(p.id)}">${he(p.title)}</a></h2><a href="/poet/${he(p.poet)}">${he(p.poet_name)}</a><div class="poem-full" lang="${he(p.lang)}">${he(plainPoem(p.body))}</div></article>`;
    } else base.html = `<h1>${he(base.title)}</h1>`;
  } else if (name === 'featured') {
    const n = pageNum(query);
    const rec = listPoems(-1, {ui,sort:'recommended',limit:10,offset:(n-1)*10});
    if (n>1 && !rec.items.length) return {...base,noindex:true};
    base.path=pageURL('/featured',n);
    base.title+=pageSuffix(n,ro);
    if (n>1) base.translated=false;
    if (rec.automatic) base.desc = ro ? 'Selecție automată săptămânală, cu câte o poezie de la fiecare autor ales.' : 'An automatic weekly selection with one poem per selected poet.';
    base.html = `<h1>${he(base.title)}</h1><p>${he(base.desc)}</p>${linkList(rec.items.map(p => [poemPath(p.id,p.lang), `${p.title} – ${p.poet_name}`]))}`+pageNavigation('/featured',n,rec.total>n*10,ui);
  } else if (name === 'tools' || name === 'forum') {
    const items = name === 'forum' ? FORUM.map(f => ['/forum/'+f.id, L(f,'name')])
      : Object.entries(RESOURCES).map(([route,labels])=>['/'+route, labels[ro ? 1 : 0]]);
    base.html = `<h1>${he(base.title)}</h1><p>${he(base.desc)}</p>${linkList(items)}`;
  } else if (name === 'forms') {
    base.html = `<h1>${he(base.title)}</h1><p>${he(base.desc)}</p>${linkList(PN.forms.map(f => ['/form/' + f.id, L(f,'name')]))}`;
  } else base.html = `<h1>${he(base.title)}</h1><p>${he(base.desc)}</p>`;
  return base;
}

// The same metadata is used for direct visits and navigation within the app.
// Only generated paths enter canonicals, never raw request/search parameters.
const parents = {explore:'poets',poem:'poems',poet:'poets',form:'forms',book:'library',post:'blog',thread:'forum',
  contest:'contests',challenge:'challenges',game:'tools',tools:'tools',dictionary:'dictionary',top:'poems'};
const lists = new Set(['poems','poets','library','forms','tools','blog','forum','contests','challenges','featured','quotes','top']);
const ogLocales = {ro:'ro_RO',en:'en_US',de:'de_DE',es:'es_ES',it:'it_IT',fr:'fr_FR'};
function pageInfo(pathname, explicit, ro, query) {
  let parts;
  try { parts = pathname.split('/').filter(Boolean).map(decodeURIComponent); } catch { parts = ['\u0000']; }
  const name = parts[0] || '';
  const locale = ro ? 'ro' : 'en';
  const missing = ro ? 'Pagina nu a fost găsită' : 'Page not found';
  const result = pageFor(parts, ro, query);
  const page = result || { title: missing, desc: '', noindex: true, html: '<h1>'+missing+'</h1><p><a href="/">POETIO</a></p>' };
  const fullTitle = name && !/\bpoetio\b/i.test(page.title) ? page.title+' – POETIO' : page.title;
  const meta = { description: snippet(page.desc || page.title, 165) };
  const links = [], properties = {};
  if (page.noindex) {
    meta.robots = 'noindex';
    return { status: result ? 200 : 404, html:page.html || '<h1>'+he(page.title)+'</h1>', head:{title:fullTitle,meta,links,properties} };
  }
  const base = SITE_URL + (page.path || '/'+parts.map(encodeURIComponent).join('/'));
  const translated = page.translated !== false;
  const lang = page.lang && page.lang !== 'other' ? page.lang : locale;
  const isText = page.languageKey==='lang' && (translated || name==='poems');
  const alternate = l => languageURL(base,l,isText?'lang':'ui');
  const canonical = isText ? alternate(lang) : (page.localeOnly || (translated && explicit)) ? alternate(locale) : base;
  links.push({rel:'canonical',href:canonical});
  if (translated) {
    for (const l of ['ro','en']) links.push({rel:'alternate',hreflang:l,href:alternate(l)});
    links.push({rel:'alternate',hreflang:'x-default',href:isText ? alternate('en') : base});
  }
  const image = SITE_URL + (page.image || '/images/poetio-share.jpg');
  const alt = page.image ? page.work || page.title : (lang==='ro'?'Poetio – un caiet deschis lângă fereastră':'Poetio – an open notebook by the window');
  Object.assign(properties, {
    'og:site_name':'POETIO', 'og:type':page.type || 'website', 'og:title':page.title,
    'og:description':meta.description, 'og:url':canonical, 'og:locale':ogLocales[lang] || ogLocales[locale],
    'og:image':image, 'og:image:alt':alt
  });
  if (translated) properties['og:locale:alternate'] = lang==='ro' ? 'en_US' : 'ro_RO';
  if (!page.image) Object.assign(properties, {'og:image:width':'1200', 'og:image:height':'630', 'og:image:type':'image/jpeg'});
  Object.assign(meta, {
    'twitter:card':page.image ? 'summary' : 'summary_large_image', 'twitter:title':page.title,
    'twitter:description':meta.description, 'twitter:image':image, 'twitter:image:alt':alt
  });
  const kind = {resources:'CollectionPage',explore:'CollectionPage',poem:'CreativeWork', book:'Book', poet:'ProfilePage', post:'Article',about:'AboutPage',contact:'ContactPage'}[name] ||
    (lists.has(name) && !parts[1] ? 'CollectionPage' : name ? 'WebPage' : 'WebSite');
  const data = {
    '@context':'https://schema.org', '@type':kind, name:name ? page.work || page.title : 'POETIO',
    url:canonical, description:meta.description, image, inLanguage:lang,
    publisher:{'@type':'Organization', name:'POETIO', url:SITE_URL+'/'}
  };
  if (page.author) data.author = {'@type':'Person', name:page.author, url:SITE_URL+'/poet/'+encodeURIComponent(page.authorId)};
  if (name==='poem') data.genre = lang==='ro'?'Poezie':'Poetry';
  if (name==='post') data.headline = page.title;
  if (name==='poet') data.mainEntity = {'@type':'Person',name:page.work,url:canonical};
  if (page.term) data.mainEntity = {'@type':'DefinedTerm',name:page.term,description:page.desc,
    inDefinedTermSet:{'@type':'DefinedTermSet',name:RESOURCES.dictionary[ro?1:0],url:languageURL(SITE_URL+'/dictionary',locale)}};
  let breadcrumbs;
  if (name) {
    const parent = parts[1] ? parents[name] : page.path?.includes('?') ? name : null;
    const steps = [['POETIO',SITE_URL+'/']];
    if (parent) {
      const labels = GENERIC[parent] || RESOURCES[parent];
      steps.push([labels[lang==='ro'?1:0],languageURL(SITE_URL+'/'+parent,lang==='ro'?'ro':'en')]);
    }
    steps.push([page.term || page.work || page.title,canonical]);
    breadcrumbs = {'@context':'https://schema.org','@type':'BreadcrumbList',
      itemListElement:steps.map(([name,item],i)=>({'@type':'ListItem',position:i+1,name,item}))};
  }
  return {status:200,html:page.html,head:{title:fullTitle,meta,links,properties,data,breadcrumbs}};
}

const jsonScript = value => value ? '<script type="application/ld+json">'+JSON.stringify(value).replace(/</g,'\\u003c')+'</script>' : '';
function headHtml({title,meta,links,properties,data,breadcrumbs}) {
  return [
    '<title>'+he(title)+'</title>',
    ...Object.entries(meta).map(([name,value])=>`<meta name="${name}" content="${he(value)}">`),
    ...links.map(l=>`<link rel="${l.rel}"${l.hreflang ? ' hreflang="'+l.hreflang+'"' : ''} href="${he(l.href)}">`),
    ...Object.entries(properties).map(([name,value])=>`<meta property="${name}" content="${he(value)}">`),
    jsonScript(data),jsonScript(breadcrumbs)
  ].filter(Boolean).join('\n');
}

route('GET', '/api/page-meta', ({ query }) => {
  const pathname = query.get('path') || '/';
  if (!pathname.startsWith('/') || pathname.length > 512 || /[?#]/.test(pathname)) throw bad('Invalid address.');
  return pageInfo(pathname, query.get('explicit') === '1', query.get('locale') === 'ro', query).head;
});

function sendPage(req, res, url) {
  const ui = url.searchParams.get('ui');
  const explicit = ui === 'ro' || ui === 'en';
  const ro = explicit ? ui === 'ro' : /^ro\b/i.test(String(req.headers['accept-language'] || ''));
  const info = pageInfo(url.pathname, explicit, ro, url.searchParams);
  const preloads = url.pathname === '/' ? ['home','sidebar'].map(name =>
    `\n<link rel="preload" href="/api/${name}?ui=${ro ? 'ro' : 'en'}" as="fetch" crossorigin>`).join('') : '';
  const html = getShell()
    .replace(/<html lang="[^"]*">/, `<html lang="${ro ? 'ro' : 'en'}">`)
    // Marker-anchored injection (index.html <!--ssr-head-start/end-->,
    // <!--ssr-app-start/end-->): immune to whitespace/attribute reformatting of
    // the shell, unlike the old <title>…<meta description> regex. getShell()
    // refuses shells without the markers, so a broken shell fails loudly here
    // instead of silently serving stageless SEO pages. Fallback regex kept for
    // shells that predate the markers (should not happen after this deploy).
    .replace(/<!--ssr-head-start-->[\s\S]*?<!--ssr-head-end-->/, () => '<!--ssr-head-start-->' + headHtml(info.head) + preloads + '<!--ssr-head-end-->')
    .replace(/<title>[\s\S]*?<\/title>\s*<meta name="description"[^>]*>/, () => headHtml(info.head)+preloads)
    .replace(/<!--ssr-app-start-->[\s\S]*?<!--ssr-app-end-->/, () => '<!--ssr-app-start-->' + (info.html || '') + '<!--ssr-app-end-->')
    .replace(/<main [^>]*id="app"[^>]*>/, tag => tag + (info.html || ''));
  res.writeHead(info.status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'Vary': 'Accept-Language' });
  res.end(html);
  if (req.method==='GET' && info.status===200 && !/prefetch/i.test(req.headers['sec-purpose'] || req.headers.purpose || ''))
    access.record(req,undefined,url.pathname,textLanguage(url.searchParams,ro?'ro':'en'));
}

function serveAvatar(req, res, name, small) {
  const u = AVATAR_RE.test(name) && q1('SELECT 1 FROM users WHERE photo=? AND banned=0', name);
  let data = null, preview = false;
  if (u) {
    if (small) {
      try { data = fs.readFileSync(thumbPath(name)); preview = true; } catch { /* still generating */ }
    }
    if (!data) { try { data = fs.readFileSync(path.join(AVATAR_DIR, name)); } catch { /* missing original */ } }
  }
  if (!data) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-cache' }); return res.end('Not found'); }
  const type = preview ? 'image/webp' : { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[name.split('.').pop()];
  // the name changes with every upload, so the picture can be cached for good
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': data.length, 'Cache-Control': small && !preview ? 'no-cache' : 'public, max-age=31536000, immutable' });
  res.end(req.method === 'HEAD' ? undefined : data);
}

// Sitemap cache. Rebuilding walks every poem/author/book/thread (~280 ms, ~0.9 MB
// XML) synchronously on the event loop; crawlers ask often. The cached body is
// invalidated by contentVersion (URL-relevant writes through run()) with a 1 h TTL
// as fallback for external imports, and served with a strong ETag so repeat
// crawls cost a 304. The bump hook lives next to stmt() above; writes that bypass
// run() (raw db.prepare loops in seeds) are covered by the TTL.
const SITEMAP_TTL_MS = 3600e3;
let sitemapCache = null; // {version, at, etag, xml}
function buildSitemap() {
  // The XML contains only canonical, public destinations. Each localized page
  // advertises its reciprocal language links directly in its HTML head.
  const rows = new Map();
  const add = (path, date) => rows.set(path, date ? String(date).slice(0,10) : '');
  function bilingual(path, date) {
    add(path,date);
    for (const lang of ['ro','en']) add(languageURL(path,lang),date);
  }
  for (const name of Object.keys(GENERIC)) bilingual('/'+name);
  for(const key of extra.topics)if(key!=='quote')bilingual('/'+key);
  PN.quotes.forEach((x,i)=>bilingual('/quote/'+(i+1)));
  for(const [url] of portal.links(false,true)) bilingual(url);
  bilingual('/resources');
  for (const [url] of resources.links(false)) bilingual(url);
  for (const key of explore.sections()) bilingual('/explore/'+key);
  for (const path of ['/top/new','/top/all-time','/poets?type=famous','/poets?type=member']) bilingual(path);
  for (const lang of ['ro','en']) {
    const {collections} = readingIndex(lang);
    for (const filters of [{sort:'new'},{type:'famous'},{type:'member'}]) {
      if (listPoems(-1,{...filters,lang,limit:1},{eligible:true}).items.length)
        add('/poems?'+new URLSearchParams({...filters,lang}));
    }
    for (const cat of collections.categories) add('/poems?'+new URLSearchParams({cat,lang}));
    for (const form of collections.forms) {
      if (PN.forms.some(f=>f.name===form)) add('/poems?'+new URLSearchParams({form,lang}));
    }
  }
  // created_at on historical works can be centuries old. Omit lastmod unless
  // there is an actual change timestamp, never use a work's year of composition.
  for (const p of qa(`SELECT p.slug, p.updated_at, EXISTS(
      SELECT 1 FROM poem_translations t WHERE t.poem_id=p.id AND t.current=1) AS bilingual
      FROM poems p JOIN users u ON u.id=p.user_id WHERE ${ELIGIBLE_SQL} ORDER BY p.id`)) {
    if (p.bilingual) {
      for (const lang of ['ro','en']) add(poemPath(p.slug,lang));
    } else add(poemPath(p.slug),p.updated_at);
  }
  for (const u of qa(`SELECT u.id,u.slug,u.famous,u.bio,u.bio_ro,${ORIGINAL_COUNT} FROM users u WHERE ${ELIGIBLE_SQL} AND u.hide_dir=0 AND
      (u.famous=1 OR EXISTS(SELECT 1 FROM poems p WHERE p.user_id=u.id))`)) {
    const pages = profilePages(u);
    for (let n=1;n<=Math.max(pages.en,pages.ro);n++) {
      const path = pageURL('/poet/'+encodeURIComponent(u.slug),n);
      if (n<=Math.min(pages.en,pages.ro)) bilingual(path);
      else add(languageURL(path,n<=pages.ro?'ro':'en'));
    }
  }
  const kinds = new Set();
  for (const b of qa(`SELECT b.slug,b.kind,b.updated_at,b.description,b.description_ro FROM books b JOIN users u ON u.id=b.user_id WHERE ${ELIGIBLE_SQL}`)) {
    const include = b.description_ro && b.description_ro!==b.description ? bilingual : add;
    include('/book/'+encodeURIComponent(b.slug),b.updated_at);
    kinds.add(b.kind);
  }
  for (const kind of kinds) bilingual('/library?kind='+kind);
  for (const f of PN.forms) bilingual('/form/'+f.id);
  for (const term of PN.dictionary) bilingual('/dictionary/'+term.id);
  for (const resource of Object.keys(RESOURCES)) bilingual('/'+resource);
  for (const category of FORUM) {
    const route='/forum/'+category.id;
    bilingual(route);
    const pages=qa(`SELECT DISTINCT CAST((position-1)/30 AS INTEGER)+1 AS n FROM (
      SELECT row_number() OVER (ORDER BY t.pinned DESC,t.last_at DESC,t.id DESC) AS position,
        ${SAMPLE_SQL('u')} AS sample FROM threads t JOIN users u ON u.id=t.user_id
      WHERE t.category=? AND ${UNEXPIRED} AND u.banned=0
    ) WHERE position>30 AND NOT sample ORDER BY n`,category.id);
    for(const {n} of pages) bilingual(pageURL(route,n));
  }
  for (const c of qa('SELECT id FROM challenges')) bilingual('/challenge/'+c.id);
  for (const c of qa('SELECT slug FROM contests')) bilingual('/contest/'+encodeURIComponent(c.slug));
  for (const p of qa('SELECT slug,updated_at,body_ro<>body AS translated FROM posts WHERE user_id IN (SELECT id FROM users WHERE banned=0)'))
    (p.translated ? bilingual : add)('/post/'+encodeURIComponent(p.slug),p.updated_at);
  for (const t of qa(`SELECT t.id,t.title_ro FROM threads t JOIN users u ON u.id=t.user_id WHERE ${UNEXPIRED} AND ${ELIGIBLE_SQL}`))
    (t.title_ro ? bilingual : add)('/thread/'+t.id);
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    Array.from(rows, ([loc,d]) => '<url><loc>'+he(SITE_URL+loc)+'</loc>'+(d?'<lastmod>'+he(d)+'</lastmod>':'')+'</url>').join('\n') + '\n</urlset>\n';
  return xml;
}
function cachedSitemap() {
  const now = Date.now();
  if (sitemapCache && sitemapCache.version === contentVersion && now - sitemapCache.at < SITEMAP_TTL_MS)
    return sitemapCache;
  const xml = buildSitemap();
  sitemapCache = { version: contentVersion, at: now, etag: '"' + sha256(xml).slice(0, 32) + '"', xml };
  return sitemapCache;
}
function sendSitemap(req, res) {
  const { etag, xml } = cachedSitemap();
  const headers = { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600', ETag: etag };
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); return res.end(); }
  res.writeHead(200, { ...headers, 'Content-Length': Buffer.byteLength(xml) });
  res.end(req.method === 'HEAD' ? undefined : xml);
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

const members = require('./members')({
  db,q1,qa,run,tx,addCol,route,needUser,isStaff,text,bool,limit,bad,HttpError,
  notify,listPoems,photoUrl,searchKey,cookies,sessionToken,sha256
});
require('./recordings')({db,q1,run,route,limit,HttpError,needUser,isStaff});
const portalData=require(path.join(WEB_ROOT,'js','portal-data.js'));
const editions=require('./editions')({db,q1,qa,run,siteDay,catalog,potdFor,LISTED_POET,route,limit,needUser,HttpError,SITE_URL});
const participation=require('./participation')({portalData,db,qa,q1,run,tx,route,needUser,needStaff,needAdmin,isStaff,notify,limit,HttpError,bad,text,isoDate,today,contestInput,uniqueSlug,notifyWinners,addCol,metaGet,metaSet,plainPoem,PN,catalog});
const resources = require('./resources')({
  qa,he,route,bad,limit,HttpError,DATA_DIR,
  registry:require(path.join(WEB_ROOT,'js','resources.js')).resources
});
const explore = require('./explore')({qa,PN,he,localized,searchKey,today,poemSource});
route('GET','/api/explore/:section',({params,ui})=>{
  const result=explore.render(params.section,ui==='ro');
  if (!result) throw new HttpError(404,'Not found.');
  return result;
});

const portal=require('./portal')({qa,q1,editions,he,PN,today,localized,siteDay,plainPoem,catalog,poemSource,isStaff,
  members,participation,route,HttpError,explore,topicLabel,searchKey,LISTED_POET,SITE_URL,
  data:portalData});
const extra=require('./community-extra')({db,q1,qa,run,route,needUser,needStaff,isStaff,limit,HttpError,text,isoDate,today,siteDay,he,PN,explore,LIKES_EXPR})
require('./quiz')({db,q1,qa,run,route,needUser,today,HttpError,limit})
const access = require('./access')({
  DATA_DIR, route, needAdmin, currentUser, SPA_PAGES, PRIVATE_PAGES, q1, qa, isAdmin, poemSource, limit, searchKey, HttpError
});
const server = http.createServer(async (req, res) => {
  const started = Date.now();
  try {
    const url = new URL(req.url, 'http://localhost');
    if ((req.method === 'GET' || req.method === 'HEAD') && !url.pathname.startsWith('/api/')) {
      if (url.pathname === '/sitemap.xml') return sendSitemap(req, res);
      if (url.pathname.startsWith('/media/avatars/')) return serveAvatar(req, res, url.pathname.slice(15), url.searchParams.get('size') === '96');
      return sendPage(req, res, url);
    }
    res.setHeader('X-Robots-Tag','noindex');
    const r = routes.find(r => r.method === req.method && r.re.test(url.pathname));
    if (!r) {
      const exists = routes.some(r => r.re.test(url.pathname));
      throw new HttpError(exists ? 405 : 404, exists ? 'Method not allowed.' : 'Not found.');
    }
    // CSRF guard: state-changing requests must carry the custom header (forces a CORS preflight cross-site).
    // CSP breach reports are browser-automated beacons: they cannot carry X-PN.
    // The route is log-only and rate-limited, so exempt it from the CSRF header.
    if (req.method !== 'GET' && url.pathname !== '/api/csp-report' && req.headers['x-pn'] !== '1') throw new HttpError(403, 'Forbidden.');
    const params = { ...(url.pathname.match(r.re).groups || {}) };
    try { for (const k in params) params[k] = decodeURIComponent(params[k]); } catch { throw bad('Invalid address.'); }
    const user = currentUser(req);
    if(url.pathname.startsWith('/api/me/recordings/') && !user)throw new HttpError(401,'Please sign in first.');
    const ctx = {
      req, res, user, uid: user ? user.id : -1, params, query: url.searchParams,
      ui: url.searchParams.get('ui'),
      body: req.method === 'GET' ? {} : await readBody(req, r.maxBody),
      ip: req.headers['x-real-ip'] || req.socket.remoteAddress,
    };
    // A login in another tab can replace the cookie while a private view is open.
    if (req.headers['x-pn-member'] && req.headers['x-pn-member']!==user?.slug)
      throw new HttpError(401,'Please sign in first.');
    const result=await r.fn(ctx);
    if(!res.writableEnded) send(res,200,result);
  } catch (e) {
    if (e instanceof HttpError) send(res, e.status, { error: e.message, key: e.key, params: e.params });
    else { console.error(new Date().toISOString(), req.method, req.url, e); send(res, 500, { error: 'Server error, please try again.', key: 'Server error, please try again.' }); }
  }
  if (Date.now() - started > 1000) console.warn('slow', req.method, req.url, Date.now() - started + 'ms');
});
server.listen(PORT, HOST, () => console.log(`POETIO API on http://${HOST}:${PORT}`));
const stop = () => server.close(() => { access.close(); db.close(); process.exit(0); });
process.on('SIGTERM', stop); process.on('SIGINT', stop);
