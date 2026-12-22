'use strict';
// Store only transcoded voice recordings. The poem foreign key also covers account erasure.
const { execFile } = require('node:child_process');
const maxBytes = 4 * 1024 * 1024;
const rate = 64000 / 8;
let active = 0;
function encode(mp3) {
  return new Promise((resolve, reject) => {
    const child = execFile(
      '/usr/bin/ffmpeg',
      [
        '-nostdin',
        '-hide_banner',
        '-v',
        'error',
        '-xerror',
        '-protocol_whitelist',
        'pipe',
        '-threads',
        '1',
        '-f',
        'mp3',
        '-i',
        'pipe:0',
        '-map',
        '0:a:0',
        '-vn',
        '-sn',
        '-map_metadata',
        '-1',
        '-t',
        '301',
        '-ac',
        '1',
        '-ar',
        '24000',
        '-codec:a',
        'libmp3lame',
        '-b:a',
        '64k',
        '-f',
        'mp3',
        'pipe:1',
      ],
      { timeout: 14000, maxBuffer: rate * 302, encoding: 'buffer' },
      (err, data) => {
        if (err || data.length < rate / 2 || data.length > rate * 300.2)
          reject(new Error('Invalid recording'));
        else resolve(data);
      },
    );
    child.stdin.on('error', () => {});
    child.stdin.end(mp3);
  });
}
module.exports = ({ db, q1, run, route, limit, HttpError, needUser, isStaff }) => {
  db.exec(`CREATE TABLE IF NOT EXISTS poem_recordings(
   poem INTEGER PRIMARY KEY REFERENCES poems(id) ON DELETE CASCADE,
   mp3 BLOB NOT NULL, updated TEXT NOT NULL DEFAULT (datetime('now')))`);
  function owner(ctx, moderation = false) {
    const u = needUser(ctx);
    const p = q1('SELECT id,user_id FROM poems WHERE slug=?', ctx.params.slug);
    if (!p) throw new HttpError(404, 'Poem not found.');
    if (p.user_id !== u.id && !(moderation && isStaff(u))) throw new HttpError(403, 'Permission denied.');
    return p;
  }
  route(
    'POST',
    '/api/me/recordings/:slug',
    async (ctx) => {
      const p = owner(ctx);
      limit('audio:' + ctx.uid, 12, 3600000);
      const raw = ctx.body.mp3;
      const invalid = () => new HttpError(400, 'Choose an MP3 file up to 4 MB and 5 minutes.');
      if (typeof raw !== 'string' || raw.length > Math.ceil(maxBytes / 3) * 4) throw invalid();
      const mp3 = Buffer.from(raw, 'base64');
      if (
        mp3.length > maxBytes ||
        mp3.length < 128 ||
        !(mp3.toString('ascii', 0, 3) === 'ID3' || (mp3[0] === 255 && (mp3[1] & 224) === 224))
      )
        throw invalid();
      if (active >= 2) throw new HttpError(429, 'Try again later.');
      let data;
      active++;
      try {
        data = await encode(mp3);
      } catch {
        throw invalid();
      } finally {
        active--;
      }
      if (owner(ctx).id !== p.id) throw new HttpError(409, 'Poem not found.');
      const total = q1(
        'SELECT coalesce(sum(length(mp3)),0) n FROM poem_recordings r JOIN poems p ON p.id=r.poem WHERE p.user_id=? AND p.id<>?',
        ctx.uid,
        p.id,
      ).n;
      if (total + data.length > 50 * 1024 * 1024) throw new HttpError(400, 'Audio storage limit reached.');
      run('INSERT OR REPLACE INTO poem_recordings(poem,mp3) VALUES(?,?)', p.id, data);
      return { ok: true };
    },
    { maxBody: Math.ceil(maxBytes / 3) * 4 + 1024 },
  );
  route('DELETE', '/api/me/recordings/:slug', (ctx) => {
    run('DELETE FROM poem_recordings WHERE poem=?', owner(ctx, true).id);
    return { ok: true };
  });
  route('GET', '/api/recordings/:slug', ({ req, res, params }) => {
    const from = `FROM poem_recordings r JOIN poems p ON p.id=r.poem JOIN users u ON u.id=p.user_id WHERE p.slug=? AND u.banned=0`;
    const n = q1('SELECT length(mp3) n ' + from, params.slug)?.n;
    if (!n) throw new HttpError(404, 'Recording unavailable.');
    const range = req.headers.range;
    let start = 0,
      end = n - 1;
    if (range) {
      const parts = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (parts) {
        start = parts[1] ? Number(parts[1]) : Math.max(0, n - Number(parts[2]));
        if (parts[1] && parts[2]) end = Math.min(end, Number(parts[2]));
      }
      if (!parts || start > end) {
        res.writeHead(416, { 'Content-Range': 'bytes */' + n });
        res.end();
        return;
      }
    }
    const size = end - start + 1;
    const bytes = q1('SELECT substr(mp3,?,?) data ' + from, start + 1, size, params.slug).data;
    res.writeHead(range ? 206 : 200, {
      'Content-Type': 'audio/mpeg',
      'Content-Length': size,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
      'Accept-Ranges': 'bytes',
      ...(range ? { 'Content-Range': `bytes ${start}-${end}/${n}` } : {}),
    });
    res.end(bytes);
  });
};
