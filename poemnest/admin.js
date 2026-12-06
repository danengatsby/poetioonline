'use strict';
/*
 * POETIO admin CLI (run on the server, as the ubuntu user):
 *   node --disable-warning=ExperimentalWarning admin.js role <username> <member|editor|admin>
 *   node --disable-warning=ExperimentalWarning admin.js premium <username> <on|off>
 *   node --disable-warning=ExperimentalWarning admin.js list
 *   node --disable-warning=ExperimentalWarning admin.js password <username>     (prints a new temporary password)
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
} else {
  if (username && !user) console.error(`No account with username "${username}".`);
  console.error('Usage: admin.js list | role <username> <member|editor|admin> | premium <username> <on|off> | password <username>');
  process.exit(1);
}
