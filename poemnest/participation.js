'use strict';
const { randomInt } = require('node:crypto');

module.exports = function participation(d) {
  const {
    db,
    qa,
    q1,
    run,
    tx,
    route,
    needUser,
    needStaff,
    needAdmin,
    isStaff,
    limit,
    HttpError,
    bad,
    text,
    isoDate,
    today,
    contestInput,
    uniqueSlug,
    notifyWinners,
    addCol,
    metaGet,
    metaSet,
    plainPoem,
  } = d;
  const invalid = () => {
    throw bad('Invalid request.');
  };
  const forbidden = () => {
    throw new HttpError(403, 'Permission denied.');
  };
  const missing = () => {
    throw new HttpError(404, 'Not found.');
  };
  const check = (v, ok) => (ok.includes(v) ? v : invalid());
  const str = (s, max = 120, min = 1) =>
    text(String(s ?? '').trim(), 'Text', { required: true, min, max, multiline: true }).trim();
  const member = 'u.username IS NOT NULL AND u.famous=0 AND u.hide_dir=0 AND u.banned=0';
  const userFor = (slug) =>
    q1(
      `SELECT u.id,u.slug,u.pen_name,u.premium,u.allow_messages FROM users u WHERE ${member} AND u.slug=?`,
      String(slug),
    ) || missing();
  const idOf = (x) => (Number.isSafeInteger(Number(x)) && Number(x) > 0 ? Number(x) : invalid());
  const noContact = (a, b) =>
    q1('SELECT 1 FROM message_blocks WHERE (owner=? AND blocked=?) OR (owner=? AND blocked=?)', a, b, b, a);
  const message = (ctx, ro, en) => (ctx.ui === 'ro' ? ro : en);
  function reject(ctx, ro, en) {
    throw new HttpError(409, message(ctx, ro, en));
  }
  tx(() => {
    addCol('users', 'public_online', 'INTEGER NOT NULL DEFAULT 0');
    addCol('books', 'buy_url', "TEXT NOT NULL DEFAULT ''");
    addCol('threads', 'genre', "TEXT NOT NULL DEFAULT ''");
    addCol('threads', 'expires', 'TEXT');
    db.exec(`
    CREATE TABLE IF NOT EXISTS portal_ideas(
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      idea TEXT NOT NULL, PRIMARY KEY(user_id,idea));
    CREATE TABLE IF NOT EXISTS portal_hosts(
      contest INTEGER PRIMARY KEY REFERENCES contests(id) ON DELETE CASCADE,
      host INTEGER REFERENCES users(id) ON DELETE SET NULL);
    CREATE TABLE IF NOT EXISTS portal_daily_votes(
      voter INTEGER NOT NULL, poem INTEGER NOT NULL, day TEXT NOT NULL,
      PRIMARY KEY(voter,poem), FOREIGN KEY(voter,poem) REFERENCES likes(user_id,poem_id) ON DELETE CASCADE);
    CREATE INDEX IF NOT EXISTS portal_vote_day ON portal_daily_votes(day,poem);
    CREATE TABLE IF NOT EXISTS portal_daily_choice(
      day TEXT NOT NULL,lang TEXT NOT NULL,poem INTEGER NOT NULL REFERENCES poems(id) ON DELETE CASCADE,PRIMARY KEY(day,lang));
    CREATE TABLE IF NOT EXISTS portal_duels(
      id INTEGER PRIMARY KEY AUTOINCREMENT,host INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      guest INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,topic TEXT NOT NULL,
      state TEXT NOT NULL DEFAULT 'invited', first_text TEXT,second_text TEXT,flip INTEGER NOT NULL,
      created INTEGER NOT NULL,until INTEGER NOT NULL,CHECK(host<>guest));
    CREATE INDEX IF NOT EXISTS portal_duel_state ON portal_duels(state,until);
    CREATE TABLE IF NOT EXISTS portal_ballots(
      duel INTEGER NOT NULL REFERENCES portal_duels(id) ON DELETE CASCADE,
      voter INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,pick INTEGER NOT NULL CHECK(pick IN (0,1)),
      created TEXT NOT NULL DEFAULT (datetime('now')),PRIMARY KEY(duel,voter));
    CREATE TABLE IF NOT EXISTS portal_calls(
      id INTEGER PRIMARY KEY AUTOINCREMENT,title TEXT NOT NULL,rules TEXT NOT NULL,deadline TEXT NOT NULL,
      book INTEGER REFERENCES books(id) ON DELETE SET NULL, closed INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS portal_submissions(
      id INTEGER PRIMARY KEY AUTOINCREMENT,call_id INTEGER NOT NULL REFERENCES portal_calls(id) ON DELETE CASCADE,
      poem INTEGER NOT NULL REFERENCES poems(id) ON DELETE CASCADE,
      creator INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'pending',UNIQUE(call_id,creator));
    CREATE TABLE IF NOT EXISTS portal_tributes(
      id INTEGER PRIMARY KEY AUTOINCREMENT,subject INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      proposer INTEGER REFERENCES users(id) ON DELETE CASCADE,details TEXT NOT NULL,tribute TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending');
    CREATE TABLE IF NOT EXISTS portal_gifts(
      id INTEGER PRIMARY KEY AUTOINCREMENT,sender INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      recipient INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,status TEXT NOT NULL DEFAULT 'invited');
    CREATE TABLE IF NOT EXISTS portal_quote_likes(
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,quote TEXT NOT NULL,
      PRIMARY KEY(user_id,quote));
    CREATE TRIGGER IF NOT EXISTS portal_contact_stop AFTER INSERT ON message_blocks BEGIN
      UPDATE portal_duels SET state='cancelled',first_text=NULL,second_text=NULL
        WHERE state IN ('invited','writing') AND ((host=NEW.owner AND guest=NEW.blocked) OR (host=NEW.blocked AND guest=NEW.owner));
      UPDATE portal_gifts SET status='declined'
        WHERE status='invited' AND ((sender=NEW.owner AND recipient=NEW.blocked) OR (sender=NEW.blocked AND recipient=NEW.owner));
    END;
    CREATE TRIGGER IF NOT EXISTS portal_quote_removed AFTER DELETE ON threads
      WHEN OLD.category='quotes' BEGIN DELETE FROM portal_quote_likes WHERE quote='m'||OLD.id; END;
    CREATE TRIGGER IF NOT EXISTS portal_quote_changed AFTER UPDATE OF body ON threads
      WHEN OLD.category='quotes' AND NEW.body<>OLD.body BEGIN DELETE FROM portal_quote_likes WHERE quote='m'||OLD.id; END;
    CREATE TRIGGER IF NOT EXISTS portal_visibility AFTER UPDATE OF show_online,hide_dir,banned ON users
      WHEN NEW.show_online=0 OR NEW.hide_dir=1 OR NEW.banned=1 BEGIN UPDATE users SET public_online=0 WHERE id=NEW.id; END;
  `);
    if (!metaGet('portal_editorial_1')) {
      const categories = [
        ['Workshop invitation for two endings to one poem', 'workshop'],
        ['Letters Home and limericks. January and February 2027 deadlines', 'call', '2027-02-01'],
        ['Winter Light and Haiku Moment on the contest calendar', 'call', '2027-01-10'],
        ['12 additions to Classics of World Poetry', 'book'],
        ['30 new additions to the classics collection', 'book'],
        ['Where does a sonnet turn?', 'craft'],
        ['How to ask for a close reading', 'craft'],
        ['A moment in three lines. A haiku exercise', 'craft'],
        ['Hearing the train before we see it in “Acceleratul”', 'essay'],
        ['Light arriving late in “La steaua”', 'essay'],
      ];
      for (const [title, genre, expires = null] of categories)
        run(
          `UPDATE threads SET genre=?,expires=? WHERE title=? AND genre=''
      AND category IN ('classifieds','articles') AND user_id IN (SELECT id FROM users WHERE slug='poetio' AND username IS NULL)`,
          genre,
          expires,
          title,
        );
      metaSet('portal_editorial_1', 1);
    }
    if (!metaGet('portal_classics_2')) {
      require('./short-classics')({ q1, run, additional: true });
      metaSet('portal_classics_2', 1);
    }
    if (!metaGet('portal_classics_1')) {
      require('./short-classics')({ q1, run });
      metaSet('portal_classics_1', 1);
    }
  });
  const { genres } = d.portalData;
  function listing(cat, b) {
    const genre = genres[cat] ? check(b.genre || 'other', genres[cat]) : '';
    const expires =
      cat === 'classifieds'
        ? b.expires
          ? isoDate(b.expires, 'Deadline')
          : q1("SELECT date(?,'+30 days') AS d", today()).d
        : null;
    if (expires && expires < today()) throw bad('Invalid date.');
    return { genre, expires };
  }
  function buyUrl(value) {
    if (!value) return '';
    const raw = str(value, 500);
    let url;
    try {
      url = new URL(raw);
    } catch {
      invalid();
    }
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      !url.hostname.includes('.') ||
      /[\r\n]/.test(raw)
    )
      invalid();
    return url.href;
  }
  function choice(day, lang) {
    if (!['en', 'ro'].includes(lang)) lang = '';
    const date = new Date(day * 864e5).toISOString().slice(0, 10);
    const from = d.catalog(lang);
    const selected = q1(
      `SELECT p.slug FROM portal_daily_choice c JOIN ${from} p ON p.id=c.poem
     JOIN users u ON u.id=p.user_id WHERE c.day=? AND c.lang=? AND ${member}`,
      date,
      lang || '',
    );
    if (selected) return selected.slug;
    const pick = q1(
      `SELECT p.id,p.slug FROM portal_daily_votes v JOIN ${from} p ON p.id=v.poem
     JOIN users u ON u.id=p.user_id JOIN users reader ON reader.id=v.voter
     WHERE ${member} AND reader.banned=0 AND reader.username IS NOT NULL AND reader.id<>u.id AND v.day=date(?,'-1 day')
     GROUP BY p.id ORDER BY count(*) DESC,p.created_at DESC,p.id DESC LIMIT 1`,
      date,
    );
    if (pick)
      run(
        'INSERT OR REPLACE INTO portal_daily_choice(day,lang,poem) VALUES(?,?,?)',
        date,
        lang || '',
        pick.id,
      );
    return pick?.slug;
  }
  function newContest(ctx, u, b) {
    if (!u.premium && !isStaff(u)) forbidden();
    limit('host:' + u.id, 3, 864e5);
    const c = contestInput({ ...b, judge: u.pen_name, winners: [] });
    if (c.opens < today() || c.deadline < today())
      reject(ctx, 'Alege o perioadă începând de azi.', 'Select dates starting today or later.');
    const cap = b.maxEntries ? Number(b.maxEntries) : null;
    if (cap !== null && (!Number.isInteger(cap) || cap < 1 || cap > 10000))
      reject(ctx, 'Alege între 1 și 10.000 de înscrieri.', 'Allow 1–10,000 entries.');
    const slug = uniqueSlug('contests', c.title);
    const created = run(
      `INSERT INTO contests(slug,title,title_ro,description,description_ro,opens,deadline,prize,judge,forms,max_lines,max_entries)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
      slug,
      c.title,
      c.title_ro,
      c.description,
      c.description_ro,
      c.opens,
      c.deadline,
      c.prize,
      c.judge,
      c.forms,
      c.maxLines,
      cap,
    );
    run('INSERT INTO portal_hosts VALUES(?,?)', created.lastInsertRowid, u.id);
    return { to: '/contest/' + slug };
  }
  function awards(ctx, u, b) {
    const c =
      q1(
        'SELECT c.* FROM contests c JOIN portal_hosts h ON h.contest=c.id WHERE c.id=? AND h.host=?',
        idOf(b.id),
        u.id,
      ) || forbidden();
    if (c.deadline >= today() || c.winners) forbidden();
    const winners = [b.first, b.second, b.third].filter(Boolean).map(String);
    if (!b.first || (!b.second && b.third) || new Set(winners).size !== winners.length) invalid();
    for (const slug of winners)
      if (
        !q1(
          'SELECT 1 FROM entries e JOIN poems p ON e.poem_id=p.id JOIN users u ON u.id=p.user_id WHERE e.contest_id=? AND p.slug=? AND p.user_id<>? AND u.banned=0',
          c.id,
          slug,
          u.id,
        )
      )
        invalid();
    const json = JSON.stringify(winners);
    run('UPDATE contests SET winners=? WHERE id=?', json, c.id);
    notifyWinners(c, null, json);
    return { to: '/contest/' + c.slug };
  }
  function createCall(ctx, b) {
    needStaff(ctx);
    const deadline = isoDate(b.deadline, 'Deadline');
    if (deadline < today()) invalid();
    const book = b.book ? idOf(b.book) : null;
    if (book && !q1("SELECT 1 FROM books WHERE id=? AND kind='anthology'", book)) invalid();
    run(
      'INSERT INTO portal_calls(title,rules,deadline,book) VALUES(?,?,?,?)',
      str(b.title),
      str(b.rules, 2000),
      deadline,
      book,
    );
  }
  function propose(ctx, u, b) {
    const call = idOf(b.id);
    if (!q1('SELECT 1 FROM portal_calls WHERE id=? AND deadline>=? AND closed=0', call, today())) forbidden();
    const p = q1('SELECT id FROM poems WHERE user_id=? AND slug=?', u.id, String(b.poem));
    if (!p) forbidden();
    if (q1('SELECT 1 FROM portal_submissions WHERE call_id=? AND creator=?', call, u.id))
      reject(ctx, 'Ai trimis deja un text.', 'You already submitted a poem.');
    run('INSERT INTO portal_submissions(call_id,poem,creator) VALUES(?,?,?)', call, p.id, u.id);
  }
  function editSubmission(ctx, b) {
    const s =
      q1(
        `SELECT s.*,c.book FROM portal_submissions s JOIN portal_calls c ON s.call_id=c.id JOIN users u ON s.creator=u.id
     WHERE s.id=? AND u.banned=0 AND s.status='pending'`,
        idOf(b.id),
      ) || missing();
    if (b.status === 'withdrawn') {
      if (s.creator !== ctx.uid) forbidden();
    } else {
      needStaff(ctx);
      check(b.status, ['accepted', 'declined']);
      if (b.status === 'accepted' && s.book) {
        run(
          'INSERT OR IGNORE INTO book_poems(book_id,poem_id,position) SELECT ?,?,coalesce(max(position),0)+1 FROM book_poems WHERE book_id=?',
          s.book,
          s.poem,
          s.book,
        );
        run("UPDATE books SET updated_at=datetime('now') WHERE id=?", s.book);
      }
    }
    if (b.status === 'withdrawn') run('DELETE FROM portal_submissions WHERE id=?', s.id);
    else {
      run('UPDATE portal_submissions SET status=? WHERE id=?', b.status, s.id);
      d.notify(s.creator, null, 'anthology_review', s.id, '');
    }
  }
  function state(row) {
    if (row.until > Date.now()) return row.state;
    return row.state === 'voting'
      ? 'finished'
      : ['invited', 'writing'].includes(row.state)
        ? 'expired'
        : row.state;
  }
  const hour = 3600000;
  const duelBase = `FROM portal_duels d JOIN users a ON d.host=a.id JOIN users b ON d.guest=b.id
     WHERE a.banned=0 AND b.banned=0 AND a.hide_dir=0 AND b.hide_dir=0`;
  function duel(ctx, u, b) {
    const now = Date.now();
    if (b.action === 'invite') {
      limit('duel:' + u.id, 10, 864e5);
      const other = userFor(b.poet);
      if (
        u.hide_dir ||
        other.id === u.id ||
        !u.allow_messages ||
        !other.allow_messages ||
        noContact(u.id, other.id)
      )
        forbidden();
      if (
        q1(
          "SELECT 1 FROM portal_duels WHERE host=? AND guest=? AND until>? AND state IN ('invited','writing')",
          u.id,
          other.id,
          now,
        )
      )
        reject(ctx, 'Există deja o invitație activă.', 'You already have an active invitation.');
      const entry = run(
        'INSERT INTO portal_duels(host,guest,topic,flip,created,until) VALUES(?,?,?,?,?,?)',
        u.id,
        other.id,
        str(b.topic, 180, 3),
        randomInt(2),
        now,
        now + 48 * hour,
      );
      d.notify(other.id, u.id, 'duel_invite', entry.lastInsertRowid, '');
      return;
    }
    const row = q1(`SELECT d.* ${duelBase} AND d.id=?`, idOf(b.id)) || missing();
    const side = row.host === u.id ? 0 : row.guest === u.id ? 1 : -1;
    const current = state(row);
    if (b.action === 'remove') {
      needStaff(ctx);
      if (!['voting', 'finished'].includes(current)) forbidden();
      run('DELETE FROM portal_duels WHERE id=?', row.id);
      return;
    }
    if (b.action === 'vote') {
      if (current !== 'voting' || side !== -1) forbidden();
      const option = check(String(b.pick), ['0', '1']);
      if (
        !run(
          'INSERT OR IGNORE INTO portal_ballots(duel,voter,pick) VALUES(?,?,?)',
          row.id,
          u.id,
          Number(option),
        ).changes
      )
        reject(ctx, 'Ai votat deja.', 'You already voted.');
      return;
    }
    if (side < 0) forbidden();
    if (b.action === 'cancel') {
      if (!['invited', 'writing'].includes(current)) forbidden();
      run("UPDATE portal_duels SET state='cancelled',first_text=NULL,second_text=NULL WHERE id=?", row.id);
    } else if (b.action === 'accept') {
      if (side !== 1 || current !== 'invited' || noContact(row.host, row.guest)) forbidden();
      run("UPDATE portal_duels SET state='writing',until=? WHERE id=?", now + hour, row.id);
      d.notify(row.host, u.id, 'duel_start', row.id, '');
    } else if (b.action === 'submit') {
      const column = side === 0 ? 'first_text' : 'second_text';
      if (current !== 'writing' || row[column] || noContact(row.host, row.guest)) forbidden();
      run(`UPDATE portal_duels SET ${column}=? WHERE id=?`, str(b.verse, 3500, 5), row.id);
      if (row.first_text || row.second_text)
        run("UPDATE portal_duels SET state='voting',until=? WHERE id=?", now + 24 * hour, row.id);
    } else invalid();
  }
  function perform(ctx) {
    const u = needUser(ctx),
      b = ctx.body;
    limit('participate:' + u.id, 240, 3600e3);
    switch (ctx.params.key) {
      case 'idea': {
        if (typeof b.idea !== 'string' || !Object.hasOwn(d.portalData.ideas, b.idea)) invalid();
        if (!run('DELETE FROM portal_ideas WHERE user_id=? AND idea=?', u.id, b.idea).changes) {
          if (q1('SELECT count(*) n FROM portal_ideas WHERE user_id=?', u.id).n >= 5)
            reject(
              ctx,
              'Ai folosit cele cinci voturi. Retrage unul înainte de a vota din nou.',
              'Withdraw a vote before voting for another idea.',
            );
          run('INSERT INTO portal_ideas VALUES(?,?)', u.id, b.idea);
        }
        break;
      }
      case 'contest':
        return newContest(ctx, u, b);
      case 'awards':
        return awards(ctx, u, b);
      case 'call':
        createCall(ctx, b);
        break;
      case 'close':
        needStaff(ctx);
        run('UPDATE portal_calls SET closed=1 WHERE id=?', idOf(b.id));
        break;
      case 'offer':
        propose(ctx, u, b);
        break;
      case 'review':
        editSubmission(ctx, b);
        break;
      case 'duel':
        duel(ctx, u, b);
        break;
      case 'presence':
        if (b.visible === '1' && (u.hide_dir || !u.show_online))
          reject(ctx, 'Activează întâi vizibilitatea între membri.', 'Enable presence for members first.');
        run('UPDATE users SET public_online=? WHERE id=?', Number(b.visible === '1'), u.id);
        break;
      case 'tribute': {
        limit('tribute:' + u.id, 3, 864e5);
        const target = userFor(b.poet);
        if (
          target.id === u.id ||
          q1("SELECT 1 FROM portal_tributes WHERE subject=? AND status IN ('pending','published')", target.id)
        )
          invalid();
        run(
          'INSERT INTO portal_tributes(subject,proposer,details,tribute) VALUES(?,?,?,?)',
          target.id,
          u.id,
          str(b.details, 1200, 12),
          str(b.tribute, 2000, 12),
        );
        break;
      }
      case 'moderate': {
        needStaff(ctx);
        const v = q1('SELECT * FROM portal_tributes WHERE id=?', idOf(b.id)) || missing();
        if (
          b.status === 'published' &&
          (v.proposer === u.id || b.confirm !== 'yes' || v.status !== 'pending')
        )
          forbidden();
        run(
          'UPDATE portal_tributes SET status=?,tribute=? WHERE id=?',
          check(b.status, ['published', 'removed']),
          b.status === 'published' ? str(b.tribute, 2000, 12) : v.tribute,
          v.id,
        );
        break;
      }
      case 'gift': {
        limit('gift:' + u.id, 4, 864e5);
        const recipient = userFor(b.poet);
        if (
          recipient.id === u.id ||
          recipient.premium ||
          noContact(u.id, recipient.id) ||
          !recipient.allow_messages ||
          u.hide_dir
        )
          forbidden();
        if (
          q1(
            "SELECT 1 FROM portal_gifts WHERE sender=? AND recipient=? AND status IN ('invited','requested')",
            u.id,
            recipient.id,
          )
        )
          invalid();
        const offer = run('INSERT INTO portal_gifts(sender,recipient) VALUES(?,?)', u.id, recipient.id);
        d.notify(recipient.id, u.id, 'premium_gift', offer.lastInsertRowid, '');
        break;
      }
      case 'gift-answer': {
        const g =
          q1(
            "SELECT * FROM portal_gifts WHERE recipient=? AND id=? AND status='invited'",
            u.id,
            idOf(b.id),
          ) || missing();
        check(b.answer, ['yes', 'no']);
        if (b.answer === 'yes') {
          if (
            noContact(g.sender, g.recipient) ||
            !q1('SELECT 1 FROM users WHERE id=? AND banned=0 AND hide_dir=0', g.sender)
          )
            forbidden();
          if (u.premium || q1("SELECT 1 FROM premium_requests WHERE user_id=? AND status='pending'", u.id))
            reject(
              ctx,
              'Ai deja Premium sau o solicitare în curs.',
              'You already have Premium or a pending request.',
            );
          run(
            'INSERT INTO premium_requests(user_id,message) VALUES(?,?)',
            u.id,
            'Cadou Premium acceptat / Premium gift accepted',
          );
        }
        run(
          'UPDATE portal_gifts SET status=? WHERE id=?',
          b.answer === 'yes' ? 'requested' : 'declined',
          g.id,
        );
        break;
      }
      case 'quote': {
        const key = String(b.key);
        if (key.startsWith('m')) {
          if (
            !q1(
              `SELECT 1 FROM threads t JOIN users u ON t.user_id=u.id WHERE t.category='quotes' AND t.id=? AND t.user_id<>? AND ${member}`,
              idOf(key.slice(1)),
              u.id,
            ) ||
            !/^m[1-9]\d*$/.test(key)
          )
            forbidden();
        } else if (!/^c(?:0|[1-9]\d*)$/.test(key) || !d.PN.quotes[Number(key.slice(1))]) invalid();
        if (!run('DELETE FROM portal_quote_likes WHERE user_id=? AND quote=?', u.id, key).changes)
          run('INSERT INTO portal_quote_likes VALUES(?,?)', u.id, key);
        break;
      }
      default:
        missing();
    }
    return { ok: true };
  }
  route('POST', '/api/me/portal/:key', (ctx) => tx(() => perform(ctx)));
  route('DELETE', '/api/me/reads/:slug', (ctx) => {
    run(
      'DELETE FROM poem_reads WHERE reader=? AND poem=(SELECT id FROM poems WHERE slug=?)',
      needUser(ctx).id,
      ctx.params.slug,
    );
    return { ok: true };
  });
  function exportData(id) {
    return {
      ballots: qa('SELECT duel,pick,created FROM portal_ballots WHERE voter=?', id),
      hosted: qa('SELECT c.slug FROM portal_hosts h JOIN contests c ON h.contest=c.id WHERE h.host=?', id),
      portal_duels: qa(
        'SELECT topic,state,CASE WHEN host=? THEN first_text ELSE second_text END AS my_text,created,until FROM portal_duels WHERE host=? OR guest=?',
        id,
        id,
        id,
      ),
      nominations: qa('SELECT status,details,tribute FROM portal_tributes WHERE proposer=?', id),
      anthology_entries: qa(
        'SELECT p.slug,c.title,s.status FROM portal_submissions s JOIN poems p ON s.poem=p.id JOIN portal_calls c ON c.id=s.call_id WHERE creator=?',
        id,
      ),
      gifts: qa('SELECT sender=? AS sent,status FROM portal_gifts WHERE sender=? OR recipient=?', id, id, id),
      feature_votes: qa('SELECT idea FROM portal_ideas WHERE user_id=?', id),
      liked_quotes: qa('SELECT quote FROM portal_quote_likes WHERE user_id=?', id),
      public_presence: !!q1('SELECT public_online FROM users WHERE id=?', id)?.public_online,
    };
  }
  return { state, duelBase, genres, listing, buyUrl, choice, exportData };
};
