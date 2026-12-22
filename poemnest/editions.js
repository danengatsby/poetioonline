'use strict';
const { randomInt, createHash } = require('node:crypto');
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const digest = (text) => createHash('sha256').update(text).digest('hex');
const valid = (address) =>
  typeof address === 'string' &&
  address.length <= 160 &&
  /^[a-z0-9][a-z0-9._%+-]*@[a-z0-9.-]+\.[a-z]{2,}$/i.test(address);
const sendmail = '/usr/sbin/sendmail';
const envelope = process.env.POETIO_MAIL_FROM;
const smtp =
  process.env.CREDENTIALS_DIRECTORY && fs.existsSync(process.env.CREDENTIALS_DIRECTORY + '/edition-smtp');
function smtpDeliver(to, subject, text) {
  return new Promise((resolve, reject) => {
    if (!valid(to)) return reject(new Error('Invalid address'));
    const child = execFile(
      '/usr/bin/python3',
      ['-I', __dirname + '/edition-mail.py'],
      { timeout: 30000 },
      (e) => (e ? reject(e) : resolve()),
    );
    child.stdin.on('error', reject);
    child.stdin.end(JSON.stringify([to, subject, text]));
  });
}
function deliver(to, subject, text) {
  return new Promise((resolve, reject) => {
    if (!valid(to) || !valid(envelope)) return reject(new Error('Invalid address'));
    const process = execFile(sendmail, ['-i', '-f', envelope, '--', to], { timeout: 15000 }, (e) =>
      e ? reject(e) : resolve(),
    );
    process.stdin.on('error', reject);
    const title = '=?UTF-8?B?' + Buffer.from(subject).toString('base64') + '?=';
    process.stdin.end(
      `From: POETIO <${envelope}>\r\nTo: ${to}\r\nSubject: ${title}\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${Buffer.from(
        text,
      )
        .toString('base64')
        .match(/.{1,76}/g)
        .join('\r\n')}\r\n`,
    );
  });
}
module.exports = ({
  db,
  q1,
  qa,
  run,
  siteDay,
  catalog,
  potdFor,
  LISTED_POET,
  route,
  limit,
  needUser,
  HttpError,
  SITE_URL,
  transport,
}) => {
  const send =
    transport || (smtp ? smtpDeliver : null) || (valid(envelope) && fs.existsSync(sendmail) ? deliver : null);
  db.exec(`CREATE TABLE IF NOT EXISTS poetry_editions(
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    address TEXT NOT NULL,lang TEXT NOT NULL,daily INTEGER NOT NULL,weekly INTEGER NOT NULL,
    code TEXT,expires INTEGER,attempts INTEGER NOT NULL DEFAULT 0,last_daily TEXT,last_weekly TEXT);
    CREATE UNIQUE INDEX IF NOT EXISTS edition_active ON poetry_editions(address COLLATE NOCASE) WHERE code IS NULL;`);
  const iso = (day) => new Date(day * 864e5).toISOString().slice(0, 10);
  const week = (day) => day - ((day + 3) % 7);
  function weekly(lang) {
    const monday = week(siteDay()),
      source = catalog(lang);
    const pick = q1(
      `SELECT p.slug AS poem,p.title,p.lang,p.body,u.slug,u.pen_name,count(DISTINCT v.voter) AS votes
      FROM portal_daily_votes v JOIN ${source} p ON v.poem=p.id JOIN users u ON u.id=p.user_id JOIN users reader ON reader.id=v.voter
      WHERE ${LISTED_POET} AND v.day>=? AND v.day<? AND reader.banned=0 AND reader.username IS NOT NULL AND reader.id<>u.id
      GROUP BY p.id ORDER BY votes DESC,p.created_at DESC,p.id DESC LIMIT 1`,
      iso(monday - 7),
      iso(monday),
    );
    const work =
      pick ||
      q1(
        `SELECT p.slug poem,p.title,p.lang,p.body,u.slug,u.pen_name FROM ${source} p JOIN users u ON u.id=p.user_id
      WHERE u.famous=1 AND u.banned=0 ORDER BY p.slug LIMIT 1 OFFSET (SELECT CAST(? AS INTEGER)%max(1,count(*)) FROM ${source} p JOIN users u ON u.id=p.user_id WHERE u.famous=1 AND u.banned=0)`,
        Math.floor(monday / 7),
      );
    return { work, pick, monday, date: iso };
  }
  const get = (id) => q1('SELECT * FROM poetry_editions WHERE user_id=?', id);
  const enabled = Boolean(send);
  const clean = () => run('DELETE FROM poetry_editions WHERE code IS NOT NULL AND expires<=?', Date.now());
  const status = (id) => {
    const row = get(id);
    return row && (!row.code || row.expires > Date.now())
      ? {
          address: row.address,
          daily: !!row.daily,
          weekly: !!row.weekly,
          pending: !!row.code,
          lang: row.lang,
        }
      : null;
  };
  route('POST', '/api/me/portal/subscription', async (ctx) => {
    const user = needUser(ctx),
      id = user.id,
      body = ctx.body,
      ro = ctx.ui === 'ro',
      L = (a, b) => (ro ? a : b);
    const reject = (a, b) => {
      throw new HttpError(400, L(a, b));
    };
    clean();
    if (body.action === 'remove') {
      run('DELETE FROM poetry_editions WHERE user_id=?', id);
      return { ok: true };
    }
    const row = get(id);
    if (body.action === 'verify') {
      if (!row?.code || row.attempts >= 5 || !send) reject('Solicită un nou cod.', 'Request a new code.');
      if (digest(String(body.code || '')) !== row.code) {
        run('UPDATE poetry_editions SET attempts=attempts+1 WHERE user_id=?', id);
        reject('Cod incorect.', 'Incorrect code.');
      }
      if (q1('SELECT 1 FROM poetry_editions WHERE address=? COLLATE NOCASE AND code IS NULL', row.address))
        reject('Adresa este deja abonată.', 'Already subscribed.');
      run('UPDATE poetry_editions SET code=NULL,expires=NULL,attempts=0 WHERE user_id=?', id);
      return { ok: true };
    }
    if (body.action === 'change' && row && !row.code && (body.daily || body.weekly)) {
      run(
        'UPDATE poetry_editions SET daily=?,weekly=?,lang=? WHERE user_id=?',
        +!!body.daily,
        +!!body.weekly,
        ro ? 'ro' : 'en',
        id,
      );
      return { ok: true };
    }
    if (!send) throw new HttpError(503, L('Expedierea nu este activă.', 'Mail delivery is disabled.'));
    if (
      body.action !== 'request' ||
      (row && !row.code) ||
      !valid(body.address) ||
      (!body.daily && !body.weekly)
    )
      reject('Alege o frecvență și verifică adresa.', 'Choose a frequency and check your address.');
    limit('edition:' + id, 3, 3600e3);
    limit('edition-ip:' + ctx.ip, 10, 3600e3);
    limit('edition-address:' + digest(body.address.toLowerCase()), 3, 86400e3);
    const code = String(randomInt(100000, 1000000));
    run(
      `INSERT INTO poetry_editions(user_id,address,lang,daily,weekly,code,expires) VALUES(?,?,?,?,?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET address=excluded.address,lang=excluded.lang,daily=excluded.daily,weekly=excluded.weekly,code=excluded.code,expires=excluded.expires,attempts=0`,
      id,
      body.address,
      ro ? 'ro' : 'en',
      +!!body.daily,
      +!!body.weekly,
      digest(code),
      Date.now() + 15 * 60e3,
    );
    try {
      await send(
        body.address,
        'POETIO · ' + L('Confirmă abonarea', 'Confirm subscription'),
        L('Cod valabil 15 minute', 'Code valid for 15 minutes') +
          ' · ' +
          code +
          '\n' +
          L(
            'Dacă nu ai solicitat abonarea, ignoră acest mesaj.',
            'Ignore this message if you did not sign up.',
          ),
      );
    } catch {
      run('DELETE FROM poetry_editions WHERE user_id=? AND code=?', id, digest(code));
      throw new HttpError(503, L('Nu am putut expedia codul.', 'Could not deliver the code.'));
    }
    return { ok: true };
  });
  let active = false;
  async function dispatch() {
    if (!send || active) return;
    active = true;
    try {
      clean();
      const day = siteDay(),
        cache = new Map();
      for (const row of qa(
        'SELECT e.* FROM poetry_editions e JOIN users u ON u.id=e.user_id WHERE e.code IS NULL AND u.banned=0',
      )) {
        for (const kind of ['daily', 'weekly']) {
          const daily = kind === 'daily',
            stamp = iso(daily ? day : week(day));
          if (!row[kind] || row['last_' + kind] === stamp) continue;
          const current = get(row.user_id);
          if (!current || current.code || current.address !== row.address || current.lang !== row.lang) break;
          if (!current[kind]) continue;
          const key = kind + row.lang;
          if (!cache.has(key)) cache.set(key, daily ? potdFor(day, row.lang) : weekly(row.lang).work?.poem);
          const slug = cache.get(key);
          if (!slug) continue;
          const subject =
            row.lang === 'ro'
              ? daily
                ? 'Poezia zilei'
                : 'Poezia săptămânii'
              : daily
                ? 'Poem of the day'
                : 'Poem of the week';
          const body =
            subject +
            ' · ' +
            stamp +
            '\n' +
            SITE_URL +
            '/poem/' +
            encodeURIComponent(slug) +
            '?lang=' +
            row.lang +
            '\n\n' +
            (row.lang === 'ro' ? 'Dezabonare' : 'Unsubscribe') +
            '\n' +
            SITE_URL +
            '/poetry/subscriptions?ui=' +
            row.lang;
          try {
            await send(row.address, 'POETIO · ' + subject, body);
          } catch {
            console.warn('Poetry edition delivery failed');
            continue;
          }
          run(
            'UPDATE poetry_editions SET last_' + kind + '=? WHERE user_id=? AND address=? AND code IS NULL',
            stamp,
            row.user_id,
            row.address,
          );
        }
      }
    } finally {
      active = false;
    }
  }
  if (send && !transport) {
    const tick = () => dispatch().catch(() => console.warn('Edition check failed'));
    setTimeout(tick, 60000).unref();
    setInterval(tick, 3600000).unref();
  }
  return { enabled, status, weekly, dispatch };
};
