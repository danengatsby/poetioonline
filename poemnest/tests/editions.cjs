'use strict';
// A fake outbox and a database in RAM. The test never opens a mail transport.
const assert = require('node:assert/strict');
const db = new (require('node:sqlite').DatabaseSync)(':memory:');
db.exec(`CREATE TABLE users(id INTEGER PRIMARY KEY,banned INTEGER,username TEXT,famous INTEGER,slug TEXT,pen_name TEXT);
 INSERT INTO users VALUES(1,0,null,1,'author','Author');
 CREATE TABLE poems(id INTEGER,slug TEXT,user_id INTEGER,title TEXT,lang TEXT,body TEXT,created_at TEXT);
 INSERT INTO poems VALUES(1,'weekly',1,'Classic','en','Lorem','2026-12-01');
 CREATE TABLE portal_daily_votes(poem INTEGER,voter INTEGER,day TEXT);`);
const q1 = (q, ...p) => db.prepare(q).get(...p),
  qa = (q, ...p) => db.prepare(q).all(...p),
  run = (q, ...p) => db.prepare(q).run(...p);
let action,
  day = 20808;
const outbox = [];
const transport = async (...data) => {
  outbox.push(data);
};
const handler = require('../editions')({
  db,
  q1,
  qa,
  run,
  siteDay: () => day,
  catalog: () => 'poems',
  potdFor: () => 'daily',
  LISTED_POET: '0',
  route: (m, path, f) => (action = f),
  limit: () => {},
  needUser: () => ({ id: 1 }),
  HttpError: Error,
  SITE_URL: 'https://example.invalid',
  transport,
});
const submit = (body) => action({ body, ui: 'ro' });
(async () => {
  await submit({ action: 'request', address: 'test@example.invalid', daily: true, weekly: true });
  assert.equal(handler.status(1).pending, true);
  await handler.dispatch();
  assert.equal(outbox.length, 1);
  const code = outbox[0][2].match(/\d{6}/)[0];
  await assert.rejects(submit({ action: 'verify', code: 'wrong' }));
  await submit({ action: 'verify', code });
  await handler.dispatch();
  await handler.dispatch();
  assert.equal(outbox.length, 3);
  assert.match(outbox[1][2], /\/poem\/daily/);
  assert.match(outbox[2][2], /\/poem\/weekly/);
  await submit({ action: 'change', weekly: true });
  assert.equal(handler.status(1).daily, false);
  day += 7;
  await handler.dispatch();
  assert.equal(outbox.length, 4);
  assert.match(outbox[3][2], /\/poem\/weekly/);
  await submit({ action: 'change', weekly: true, daily: true });
  await handler.dispatch();
  assert.equal(outbox.length, 5);
  await submit({ action: 'remove' });
  assert.equal(handler.status(1), null);
  day += 7;
  await handler.dispatch();
  assert.equal(outbox.length, 5);
  console.log('PASS offline verification, daily and weekly dispatch, duplicate suppression and unsubscribe');
})()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => db.close());
