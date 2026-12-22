'use strict';
const { execFile } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const enc = encodeURIComponent;
const premium = (user) => Boolean(user?.premium);
function videoID(value) {
  if (!value) return '';
  const u = new URL(String(value));
  if (u.protocol !== 'https:' || u.port || u.username || u.password) throw Error();
  const parts = u.pathname.split('/');
  const allowed = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'www.youtube-nocookie.com'];
  const id =
    u.hostname === 'youtu.be'
      ? parts[1]
      : allowed.includes(u.hostname)
        ? u.pathname === '/watch'
          ? u.searchParams.get('v')
          : ['shorts', 'embed', 'live'].includes(parts[1])
            ? parts[2]
            : null
        : null;
  if (!id || !/^[a-zA-Z0-9_-]{11}$/.test(id)) throw Error();
  return id;
}
let pending = 0;
function jpeg(data) {
  if (typeof data !== 'string' || data.length > 95000 || !/^\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(data))
    throw Error();
  const bytes = Buffer.from(data, 'base64');
  // Accept only bounded, single-frame JPEGs made by the browser.
  let size = false;
  for (let i = 2; i + 9 < bytes.length && bytes[i] === 255;) {
    const n = bytes.readUInt16BE(i + 2);
    if (n < 2) break;
    if ([192, 194].includes(bytes[i + 1])) {
      const w = bytes.readUInt16BE(i + 7),
        h = bytes.readUInt16BE(i + 5);
      size = w > 0 && h > 0 && w <= 1600 && h <= 1600;
      break;
    }
    i += n + 2;
  }
  if (!size) throw Error();
  return new Promise((ok, fail) => {
    const child = execFile(
      '/usr/bin/ffmpeg',
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-nostdin',
        '-xerror',
        '-protocol_whitelist',
        'pipe',
        '-f',
        'mjpeg',
        '-threads',
        '1',
        '-i',
        'pipe:0',
        '-frames:v',
        '1',
        '-map_metadata',
        '-1',
        '-c:v',
        'libwebp',
        '-quality',
        '80',
        '-f',
        'image2pipe',
        'pipe:1',
      ],
      { timeout: 8000, encoding: 'buffer', maxBuffer: 400000 },
      (e, result) => (e || result.length < 20 ? fail(e || Error()) : ok(result)),
    );
    child.stdin.on('error', fail);
    child.stdin.end(bytes);
  });
}
module.exports = function (env) {
  const {
    db,
    q1,
    qa,
    run,
    route,
    needUser,
    needStaff,
    isStaff,
    limit,
    HttpError,
    text,
    isoDate,
    today,
    siteDay,
    he: h,
    PN,
    explore,
    LIKES_EXPR,
  } = env;
  const error = (n, msg) => {
    throw new HttpError(n, msg);
  };
  db.exec(`CREATE TABLE IF NOT EXISTS profile_banners(
 user_id INTEGER PRIMARY KEY REFERENCES users ON DELETE CASCADE,image BLOB NOT NULL,revision TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS poem_attachments(poem_id INTEGER PRIMARY KEY REFERENCES poems ON DELETE CASCADE,
 image BLOB,revision TEXT NOT NULL,video TEXT NOT NULL DEFAULT '',caption TEXT NOT NULL DEFAULT '');
 CREATE TABLE IF NOT EXISTS premium_selections(user_id INTEGER PRIMARY KEY REFERENCES users ON DELETE CASCADE,
 poem_id INTEGER NOT NULL REFERENCES poems ON DELETE CASCADE);
 CREATE TABLE IF NOT EXISTS sponsor_requests(id INTEGER PRIMARY KEY AUTOINCREMENT,owner INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,
 brand TEXT NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL,link TEXT NOT NULL,starts TEXT NOT NULL,ends TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending',created TEXT DEFAULT CURRENT_TIMESTAMP);
 CREATE INDEX IF NOT EXISTS sponsors_active ON sponsor_requests(status,starts,ends);`);
  const target = (kind, slug) => {
    if (kind === 'cover') return q1('SELECT id,id AS owner,banned FROM users WHERE slug=?', slug);
    if (kind === 'poem')
      return q1(
        'SELECT p.id,p.user_id AS owner,u.banned FROM poems p JOIN users u ON u.id=p.user_id WHERE p.slug=?',
        slug,
      );
  };
  function meta(kind, id) {
    const row =
      kind === 'cover'
        ? q1('SELECT revision FROM profile_banners WHERE user_id=?', id)
        : q1(
            'SELECT CASE WHEN image IS NOT NULL THEN revision END revision,video,caption FROM poem_attachments WHERE poem_id=?',
            id,
          );
    return row || {};
  }
  route('GET', '/api/art/:kind/:slug', (ctx) => {
    const { kind, slug } = ctx.params,
      t = target(kind, slug);
    if (!t || t.banned) error(404, 'Image unavailable.');
    const row =
      kind === 'cover'
        ? q1('SELECT image FROM profile_banners WHERE user_id=?', t.id)
        : q1('SELECT image FROM poem_attachments WHERE poem_id=?', t.id);
    if (!row?.image) error(404, 'Image unavailable.');
    ctx.res.writeHead(200, {
      'Content-Type': 'image/webp',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    ctx.res.end(row.image);
  });
  route('POST', '/api/me/art/:kind/:slug', async (ctx) => {
    const user = needUser(ctx),
      { kind, slug } = ctx.params,
      t = target(kind, slug),
      b = ctx.body,
      cover = kind === 'cover';
    if (!t) error(404, 'Not found.');
    const mine = t.owner === user.id;
    if (!mine && !(isStaff(user) && b.action === 'remove')) error(403, 'Forbidden.');
    if (b.action === 'remove') {
      run(
        cover
          ? 'DELETE FROM profile_banners WHERE user_id=?'
          : 'DELETE FROM poem_attachments WHERE poem_id=?',
        t.id,
      );
      return { ok: true };
    }
    if (t.banned || !premium(user)) error(403, 'Premium required.');
    limit('art:' + user.id, 30, 3600000);
    const caption = text(b.caption, 'Description', { max: 160 });
    let video = '',
      image;
    try {
      if (!cover) video = videoID(b.video);
    } catch {
      error(400, 'Use a valid HTTPS YouTube video link.');
    }
    if (b.image) {
      if (pending >= 3) error(429, 'Please try again.');
      pending++;
      try {
        image = await jpeg(b.image);
      } catch {
        error(400, 'Invalid JPEG.');
      } finally {
        pending--;
      }
    }
    const now = target(kind, slug);
    if (
      now?.id !== t.id ||
      now.owner !== user.id ||
      now.banned ||
      !q1('SELECT premium FROM users WHERE id=?', user.id)?.premium
    )
      error(403, 'Forbidden.');
    if (cover) {
      if (!image) error(400, 'Image required.');
      run(
        'INSERT OR REPLACE INTO profile_banners(user_id,image,revision) VALUES(?,?,?)',
        user.id,
        image,
        randomUUID(),
      );
    } else {
      if (!image && !b.clear) image = q1('SELECT image FROM poem_attachments WHERE poem_id=?', t.id)?.image;
      if (!video && !image) error(400, 'Add a picture or a video.');
      const n = q1(
        'SELECT coalesce(sum(length(a.image)),0) n FROM poem_attachments a JOIN poems p ON a.poem_id=p.id WHERE p.user_id=? AND p.id<>?',
        user.id,
        t.id,
      ).n;
      if (n + (image?.length || 0) > 32 * 1024 * 1024) error(400, 'Image quota exceeded (32 MB).');
      run(
        'INSERT OR REPLACE INTO poem_attachments(poem_id,image,revision,video,caption) VALUES(?,?,?,?,?)',
        t.id,
        image || null,
        randomUUID(),
        video,
        caption,
      );
    }
    return { ok: true };
  });
  route('POST', '/api/me/spotlight/:slug', (ctx) => {
    const user = needUser(ctx),
      p = target('poem', ctx.params.slug);
    if (!p || p.owner !== user.id) error(403, 'Forbidden.');
    if (ctx.body.remove) run('DELETE FROM premium_selections WHERE user_id=? AND poem_id=?', user.id, p.id);
    else {
      if (!premium(user)) error(403, 'Premium required.');
      run('INSERT OR REPLACE INTO premium_selections(user_id,poem_id) VALUES(?,?)', user.id, p.id);
    }
    return { ok: true };
  });
  function home(uid) {
    const active = qa(
      `SELECT s.title,s.body,s.link,s.brand FROM sponsor_requests s JOIN users u ON u.id=s.owner
    WHERE s.status='approved' AND u.banned=0 AND s.starts<=? AND s.ends>=? ORDER BY s.id`,
      today(),
      today(),
    );
    const picks =
      qa(`SELECT p.slug,p.title,u.pen_name FROM premium_selections a JOIN users u ON a.user_id=u.id JOIN poems p ON p.id=a.poem_id
    WHERE u.premium=1 AND u.banned=0 AND u.hide_dir=0 AND u.id=p.user_id ORDER BY u.id`);
    return {
      sponsor: q1('SELECT premium FROM users WHERE id=?', uid)?.premium
        ? null
        : active.length
          ? active[Math.floor(Date.now() / 3600000) % active.length]
          : null,
      selection: picks.length ? picks[siteDay() % picks.length] : null,
    };
  }
  route('POST', '/api/me/sponsors', (ctx) => {
    const user = needUser(ctx),
      b = ctx.body;
    if (b.id) {
      const row = q1('SELECT * FROM sponsor_requests WHERE id=?', Number(b.id));
      if (!row) error(404, 'Not found.');
      if (b.action === 'withdraw' && user.id === row.owner) {
        run('DELETE FROM sponsor_requests WHERE id=?', row.id);
        return { ok: true };
      }
      needStaff(ctx);
      if (
        !['approved', 'rejected', 'stopped'].includes(b.action) ||
        ((row.owner === user.id || row.ends < today()) && b.action === 'approved')
      )
        error(403, 'Forbidden.');
      const from = b.action === 'stopped' ? 'approved' : 'pending';
      if (
        !run('UPDATE sponsor_requests SET status=? WHERE id=? AND status=?', b.action, row.id, from).changes
      )
        error(409, 'Review status changed.');
      return { ok: true };
    }
    limit('proposal:' + user.id, 4, 86400000);
    const starts = isoDate(b.starts, 'Start'),
      ends = isoDate(b.ends, 'End');
    if (starts < today() || ends < starts || Date.parse(ends) - Date.parse(starts) > 89 * 864e5)
      error(400, 'Choose 1–90 days from today or later.');
    const field = (k, max) => text(b[k], k, { required: true, max });
    let link;
    try {
      link = new URL(field('link', 450));
      if (link.protocol !== 'https:' || link.username || link.password) throw Error();
    } catch {
      error(400, 'Use an HTTPS address.');
    }
    run(
      'INSERT INTO sponsor_requests(owner,brand,title,body,link,starts,ends) VALUES(?,?,?,?,?,?,?)',
      user.id,
      field('brand', 80),
      field('title', 100),
      field('body', 260),
      link.href,
      starts,
      ends,
    );
    return { ok: true };
  });
  route('GET', '/api/me/sponsors', (ctx) => {
    const u = needUser(ctx);
    return {
      today: today(),
      staff: isStaff(u),
      rows: qa(
        `SELECT s.id,s.brand,s.title,s.body,s.link,s.starts,s.ends,s.status,s.owner=? mine,u.slug FROM sponsor_requests s JOIN users u ON u.id=s.owner WHERE s.owner=? OR ? ORDER BY s.status='pending' DESC,s.id DESC LIMIT 200`,
        u.id,
        u.id,
        +isStaff(u),
      ),
    };
  });
  const topics = ['collections', 'sponsors', 'rewards', 'quote'];
  const labels = {
    collections: ['Clasamente de poeți', 'Poet rankings'],
    sponsors: ['Mesaje sponsorizate', 'Sponsored messages'],
    rewards: ['Jocul zilei și recompense', 'Daily quiz and rewards'],
  };
  function render(name, id, ro, q) {
    const L = (a, b) => (ro ? a : b);
    if (name === 'quote') {
      const i = Number(id) - 1,
        x = PN.quotes[i];
      if (!x || String(i + 1) !== id) return null;
      const excerpt = ro ? x.text_ro : x.text,
        title = x.by + ' · ' + excerpt.slice(0, 55);
      const author = q1('SELECT slug FROM users WHERE famous=1 AND banned=0 AND pen_name=?', x.by);
      return {
        title,
        desc: excerpt,
        html: `<article class="card narrow extra"><a href="/quotes">${L('Citate', 'Quotes')}</a><h1>${h(x.by)}</h1>
   <blockquote>${h(excerpt)}</blockquote><p><cite>${h(x.src)}</cite></p>
   <nav class="res-nav"><a href="/poetry/quotes?type=classic&amp;author=${enc(x.by)}">${L('Citatele autorului', 'More by this author')}</a>
   ${author ? '<a href="/poet/' + enc(author.slug) + '">' + L('Profil', 'Profile') + '</a>' : ''}
   <a href="/quotes?topic=${enc(x.topic)}">${L('Aceeași temă', 'Same topic')}</a>
   <a href="/quote/${((i + 1) % PN.quotes.length) + 1}">${L('Următorul citat', 'Next quote')} →</a></nav><div id="quote-actions"></div></article>`,
      };
    }
    if (id || !topics.includes(name)) return null;
    const title = L(...labels[name]);
    let desc,
      content = '';
    if (name === 'sponsors') {
      desc = L(
        'Propune un mesaj comercial pe pagina principală. Redacția verifică textul și confirmă separat condițiile comerciale înainte de afișare.',
        'Propose a commercial message on the homepage. Editors review the text and agree on commercial terms separately before publication.',
      );
      content = `<a href="/contact?topic=partnership">${L('Cere o ofertă', 'Request a quote')}</a><div id="sponsor-panel"></div>`;
    }
    if (name === 'rewards') {
      desc = L(
        'Alege o temă pe zi. Primești un punct pentru fiecare răspuns corect la încheierea rundei. Insignele se păstrează în cont.',
        'Choose one topic per day. Each correct answer earns one point when you finish the round. Badges stay in your account.',
      );
      content =
        '<div id="daily-quiz"></div><a href="/game/trivia">' +
        L('Antrenament liber', 'Free practice') +
        '</a>';
    }
    if (name === 'collections') {
      desc = L(
        'Primii 100 de autori după aprecieri, vizualizări sau număr de poezii. Filtrele se combină și se păstrează în adresă.',
        'Top 100 poets by likes, views or number of poems. Combine filters and share the resulting link.',
      );
      content = rankings(q, ro, L);
    }
    return {
      title,
      desc,
      noindex: q.has('sort') || q.has('group') || q.has('country') || q.has('form'),
      html: `<section class="extra card"><h1>${h(title)}</h1><p>${h(desc)}</p>${content}</section>`,
    };
  }
  function rankings(q, ro, L) {
    const genres = qa(
      "SELECT DISTINCT p.form FROM poems p JOIN users u ON p.user_id=u.id WHERE u.banned=0 AND u.hide_dir=0 AND p.form<>'' ORDER BY p.form",
    );
    const countries = qa(
      "SELECT DISTINCT country FROM users WHERE banned=0 AND hide_dir=0 AND country<>'' AND (famous=1 OR username IS NOT NULL) ORDER BY country",
    );
    const group = q.get('group') || 'classic',
      style = q.get('form'),
      country = q.get('country');
    const groups = [
      ['classic', L('Clasici', 'Classics')],
      ['member', L('Membri', 'Members')],
      ['women', L('Poete celebre', 'Women poets')],
      ...explore.schools.map(([e, r], i) => ['s' + i, L(r, e)]),
    ];
    const order = [
      ['likes', L('Aprecieri', 'Likes')],
      ['views', L('Vizualizări', 'Views')],
      ['works', L('Poezii', 'Poems')],
    ];
    const sort = order.some(([k]) => k === q.get('sort')) ? q.get('sort') : 'likes';
    const allowed =
      group === 'women'
        ? explore.women
        : /^s\d+$/.test(group)
          ? new Set((explore.schools[+group.slice(1)]?.[2] || '').split(' '))
          : null;
    const rows = qa(
      `SELECT u.slug,u.pen_name,u.country,count(*) works,sum(p.views) views,sum(${LIKES_EXPR}) likes
    FROM users u JOIN poems p ON u.id=p.user_id WHERE u.hide_dir=0 AND u.banned=0 AND ${group === 'member' ? 'u.username IS NOT NULL AND u.famous=0' : 'u.famous=1'}
    AND (? IS NULL OR p.form=?) AND (? IS NULL OR u.country=?) GROUP BY u.id ORDER BY ${sort} DESC,works DESC,u.pen_name,u.id`,
      style || null,
      style || null,
      country || null,
      country || null,
    )
      .filter((x) => !allowed || allowed.has(x.slug))
      .slice(0, 100);
    const sel = (key, label, opts) =>
      `<label>${label}<select name="${key}">${opts.map(([k, v]) => `<option value="${h(k)}" ${q.get(key) === k ? 'selected' : ''}>${h(v)}</option>`).join('')}</select></label>`;
    const any = ['', L('Toate', 'All')];
    return `<form id="rankings" method="get" action="/collections" class="extra-form">
  ${sel('group', L('Colecție', 'Collection'), groups)}${sel('country', L('Țară', 'Country'), [any, ...countries.map((x) => [x.country, x.country])])}
  ${sel('form', L('Formă', 'Form'), [any, ...genres.map(({ form }) => [form, (ro && PN.forms.find((f) => f.name === form)?.name_ro) || form])])}
  ${sel('sort', L('Ordine', 'Rank by'), order)}<button>${L('Aplică filtrele', 'Apply filters')}</button> <a href="/collections">${L('Resetează', 'Reset')}</a></form>
  <nav class="res-nav"><a href="/explore/periods">${L('Perioade', 'Periods')}</a><a href="/poetry/winners">${L('Concursuri', 'Contests')}</a><a href="/explore/recent">${L('Publicări recente', 'Recently published')}</a></nav>
  <ol class="extra-rank">${rows.map((x) => `<li><a href="/poet/${enc(x.slug)}">${h(x.pen_name)}</a> · ${h(x.country)} <small>${x.works} ${L('poezii', 'poems')} · ♥ ${x.likes} · ${x.views} ${L('vizualizări', 'views')}</small></li>`).join('')}</ol>
  ${rows.length ? '' : L('Niciun poet nu corespunde filtrelor.', 'No poets meet these filters.')}`;
  }
  route('GET', '/api/extra/:key', (ctx) => {
    const x = render(ctx.params.key, ctx.query.get('id'), ctx.ui === 'ro', ctx.query);
    if (!x) error(404, 'Not found.');
    if (ctx.params.key === 'quote') {
      const key = 'c' + (Number(ctx.query.get('id')) - 1);
      x.vote = q1(
        'SELECT count(*) n,max(v.user_id=?) mine FROM portal_quote_likes v JOIN users u ON u.id=v.user_id WHERE u.banned=0 AND v.quote=?',
        ctx.uid,
        key,
      );
    }
    return x;
  });
  return { meta, home, render, topics };
};
