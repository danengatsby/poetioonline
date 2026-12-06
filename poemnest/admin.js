'use strict';
/*
 * POETIO admin CLI (run on the server, as the ubuntu user):
 *   node --disable-warning=ExperimentalWarning admin.js role <username> <member|editor|admin>
 *   node --disable-warning=ExperimentalWarning admin.js premium <username> <on|off>
 *   node --disable-warning=ExperimentalWarning admin.js list
 *   node --disable-warning=ExperimentalWarning admin.js password <username>     (prints a new temporary password)
 *   node --disable-warning=ExperimentalWarning admin.js samples [remove]       (counts, or deletes, the invented SAMPLE poets and their poems)
 */
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync(path.join(process.env.DATA_DIR || path.join(__dirname, 'data'), 'poemnest.db'));
db.exec('PRAGMA busy_timeout=5000');
const [cmd, username, value] = process.argv.slice(2);
const user = username && db.prepare('SELECT * FROM users WHERE username=?').get(username);

if (cmd === 'list') {
  for (const u of db.prepare("SELECT username, pen_name, role, premium, banned FROM users WHERE username IS NOT NULL ORDER BY created_at").all())
    console.log(`${u.username.padEnd(24)} ${u.role.padEnd(7)} ${u.premium ? 'premium' : '       '} ${u.banned ? 'BANNED' : ''}  ${u.pen_name}`);
} else if (cmd === 'role' && user && ['member', 'editor', 'admin'].includes(value)) {
  db.prepare('UPDATE users SET role=? WHERE id=?').run(value, user.id);
  console.log(`${username} is now ${value}`);
} else if (cmd === 'premium' && user && ['on', 'off'].includes(value)) {
  db.prepare('UPDATE users SET premium=? WHERE id=?').run(value === 'on' ? 1 : 0, user.id);
  console.log(`${username} premium: ${value}`);
} else if (cmd === 'password' && user) {
  // same format as server.js hashPassword(): scrypt$salt$key (base64)
  const pw = crypto.randomBytes(12).toString('base64url').replace(/[-_]/g, '').slice(0, 12);
  const salt = crypto.randomBytes(16), key = crypto.scryptSync(pw, salt, 64);
  db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(`scrypt$${salt.toString('base64')}$${key.toString('base64')}`, user.id);
  db.prepare('DELETE FROM sessions WHERE user_id=?').run(user.id);
  console.log(`New temporary password for ${username}: ${pw}`);
} else if (cmd === 'samples' && (!username || username === 'remove')) {
  // same rule as server.js SAMPLE_SQL: no login, not a classic poet, plain member
  const SAMPLE = "username IS NULL AND famous=0 AND role='member'";
  const n = db.prepare(`SELECT COUNT(*) n FROM users WHERE ${SAMPLE}`).get().n;
  const p = db.prepare(`SELECT COUNT(*) n FROM poems WHERE user_id IN (SELECT id FROM users WHERE ${SAMPLE})`).get().n;
  if (username !== 'remove') console.log(`${n} sample poets, ${p} sample poems. Run "admin.js samples remove" to delete them.`);
  else {
    db.exec('PRAGMA foreign_keys=ON');   // poems, likes and comments of the samples go with them (ON DELETE CASCADE)
    db.prepare(`DELETE FROM users WHERE ${SAMPLE}`).run();
    console.log(`Deleted ${n} sample poets and ${p} sample poems. Restart the site: sudo systemctl restart poemnest`);
  }
} else {
  if (username && !user) console.error(`No account with username "${username}".`);
  console.error('Usage: admin.js list | role <username> <member|editor|admin> | premium <username> <on|off> | password <username> | samples [remove]');
  process.exit(1);
}
