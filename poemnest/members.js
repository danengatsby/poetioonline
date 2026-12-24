'use strict';

// Member-only features. These routes never accept a "current user" from a form.
module.exports = function registerMembers({
  db, q1, qa, run, tx, addCol, route, needUser, isStaff, text, bool, limit, bad, HttpError,
  notify, listPoems, photoUrl, searchKey, cookies, sessionToken, sha256
}) {
  addCol('users', 'show_online', 'INTEGER NOT NULL DEFAULT 0');
  addCol('users', 'allow_messages', 'INTEGER NOT NULL DEFAULT 1');
  db.exec(`
    CREATE TABLE IF NOT EXISTS member_messages(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sender INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      recipient INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')), read_at TEXT,
      CHECK(sender<>recipient));
    CREATE INDEX IF NOT EXISTS messages_pair ON member_messages(sender,recipient,id);
    CREATE INDEX IF NOT EXISTS messages_inbox ON member_messages(recipient,read_at,id);
    CREATE TABLE IF NOT EXISTS message_blocks(
      owner INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      blocked INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      PRIMARY KEY(owner,blocked));
    CREATE TABLE IF NOT EXISTS poem_reads(
      reader INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      poem INTEGER NOT NULL REFERENCES poems(id) ON DELETE CASCADE,
      PRIMARY KEY(reader,poem));
    CREATE TABLE IF NOT EXISTS saved_duels(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      prompt TEXT NOT NULL, first TEXT NOT NULL, second TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')));
    CREATE INDEX IF NOT EXISTS duels_owner ON saved_duels(owner,id);
  `);

  const member = 'u.username IS NOT NULL AND u.famous=0 AND u.banned=0';
  const notFound = () => new HttpError(404,'Not found.');
  const brief = u => ({id:u.slug, name:u.pen_name, country:u.country, photo:photoUrl(u)});
  const cursor = q => {
    const n = Number(q.get('before'));
    return Number.isSafeInteger(n) && n>0 ? n : Number.MAX_SAFE_INTEGER;
  };
  const page = q => Math.min(100000, Math.max(1,parseInt(q.get('page'),10)||1));
  const contact = (me,slug) => {
    const u=q1(`SELECT u.* FROM users u WHERE u.slug=? AND ${member} AND u.id<>?`,slug,me.id);
    if (!u) throw notFound();
    const blocked=!!q1('SELECT 1 FROM message_blocks WHERE owner=? AND blocked=?',me.id,u.id);
    const enabled=!!(me.allow_messages && u.allow_messages && !blocked &&
      !q1('SELECT 1 FROM message_blocks WHERE owner=? AND blocked=?',u.id,me.id));
    return {u,blocked,enabled};
  };
  const conversation = '(sender=? AND recipient=?) OR (sender=? AND recipient=?)';
  route('GET','/api/me/messages', ctx => {
    const me=needUser(ctx), id=me.id;
    const items=qa(`WITH inbox AS (
      SELECT CASE WHEN sender=? THEN recipient ELSE sender END AS peer, id, recipient, read_at
      FROM member_messages WHERE sender=? OR recipient=?
    ), latest AS (
      SELECT peer, max(id) AS last, sum(recipient=? AND read_at IS NULL) AS unread FROM inbox GROUP BY peer
    ) SELECT u.slug,u.pen_name,u.photo,u.country,m.created_at,l.unread,substr(m.body,1,100) AS preview
      FROM latest l JOIN member_messages m ON m.id=l.last JOIN users u ON u.id=l.peer
      WHERE ${member} ORDER BY m.id DESC LIMIT 31 OFFSET ?`,id,id,id,id,(page(ctx.query)-1)*30);
    const blocked=qa(`SELECT u.* FROM message_blocks b JOIN users u ON b.blocked=u.id
      WHERE b.owner=? AND ${member} ORDER BY u.pen_name`,id).map(brief);
    return {enabled:!!me.allow_messages,blocked,more:items.length>30,items:items.slice(0,30).map(u=>({
      ...brief(u),at:u.created_at,unread:u.unread,preview:u.preview
    }))};
  });
  route('GET','/api/me/messages/:slug', ctx => {
    const me=needUser(ctx), {u,blocked,enabled}=contact(me,ctx.params.slug);
    const after=Number(ctx.query.get('after'));
    const newer=ctx.query.has('after') && Number.isSafeInteger(after) && after>=0;
    const items=qa(`SELECT id,sender=? AS mine,body,created_at AS at, recipient=? AND read_at IS NULL AS unread
      FROM member_messages WHERE (${conversation}) AND id${newer?'>':'<'}? ORDER BY id ${newer?'ASC':'DESC'} LIMIT 51`,
      me.id,me.id,me.id,u.id,u.id,me.id,newer?after:cursor(ctx.query));
    const batch=items.slice(0,50);
    return {peer:brief(u),blocked,enabled,more:items.length>50,items:newer?batch:batch.reverse()};
  });
  route('POST','/api/me/messages/:slug', ctx => {
    const me=needUser(ctx), {u,enabled}=contact(me,ctx.params.slug);
    if (!enabled) throw new HttpError(403,'Messaging is unavailable.');
    limit('dm:'+me.id,30,60e3);
    limit('dm-hour:'+me.id,200,3600e3);
    const body=text(ctx.body.body,'Message',{required:true,max:4000,multiline:true});
    return tx(()=>{
      const r=run('INSERT INTO member_messages(sender,recipient,body) VALUES(?,?,?)',me.id,u.id,body);
      // Do not copy private text to general notifications.
      notify(u.id,me.id,'message',me.slug,'');
      return {id:Number(r.lastInsertRowid)};
    });
  });
  route('POST','/api/me/messages/:slug/read', ctx => {
    const me=needUser(ctx), {u}=contact(me,ctx.params.slug);
    const through=Number(ctx.body.through);
    if (!Number.isSafeInteger(through) || through<1) throw bad('Invalid address.');
    run(`UPDATE member_messages SET read_at=datetime('now') WHERE sender=? AND recipient=? AND id<=? AND read_at IS NULL`,u.id,me.id,through);
    if (!q1('SELECT 1 FROM member_messages WHERE sender=? AND recipient=? AND read_at IS NULL',u.id,me.id))
      run(`UPDATE notifications SET read_at=datetime('now') WHERE user_id=? AND actor_id=? AND kind='message' AND read_at IS NULL`,me.id,u.id);
    return {ok:true};
  });
  route('PUT','/api/me/messages/:slug/block', ctx => {
    const me=needUser(ctx), {u}=contact(me,ctx.params.slug);
    if (bool(ctx.body.blocked)) run('INSERT OR IGNORE INTO message_blocks(owner,blocked) VALUES(?,?)',me.id,u.id);
    else run('DELETE FROM message_blocks WHERE owner=? AND blocked=?',me.id,u.id);
    return {ok:true};
  });

  // Presence is transient, tied to a valid session and public only after a separate opt-in.
  const seen=new Map();
  function prune() {
    for (const [hash,at] of seen) if (at<=Date.now()-60000) seen.delete(hash);
  }
  setInterval(prune,20000).unref();
  route('POST','/api/me/presence',ctx=>{
    const u=needUser(ctx), hash=sha256(sessionToken(ctx.req));
    if (u.show_online && !u.hide_dir && ctx.body.visible===true) seen.set(hash,Date.now());
    else seen.delete(hash);
    return {ok:true};
  });
  route('PUT','/api/me/presence',ctx=>{
    const u=needUser(ctx);
    if(typeof ctx.body.visible!=='boolean') throw bad('Invalid address.');
    if (u.hide_dir && ctx.body.visible) throw new HttpError(403,'Check your directory settings.');
    run('UPDATE users SET show_online=? WHERE id=?',Number(ctx.body.visible),u.id);
    const hash=sha256(sessionToken(ctx.req));
    if(ctx.body.visible) seen.set(hash,Date.now());
    else seen.delete(hash);
    return {visible:ctx.body.visible};
  });
  function online(publicOnly=false){
    prune();
    return qa(`SELECT u.* FROM users u WHERE u.id IN (
      SELECT user_id FROM sessions WHERE token_hash IN (SELECT value FROM json_each(?)) AND expires_at>?
    ) AND ${member} AND u.show_online=1 AND u.hide_dir=0 ${publicOnly?"AND u.public_online=1":""} ORDER BY u.pen_name COLLATE NOCASE`,
      JSON.stringify([...seen.keys()]),Date.now()).map(brief);
  }
  route('GET','/api/me/online',ctx=>{
    const me=needUser(ctx),items=online();
    return {listed:!me.hide_dir,visible:!!(me.show_online && !me.hide_dir),items};
  });
  route('GET','/api/me/friends',ctx=>{
    const me=needUser(ctx), q=ctx.query;
    const needle=searchKey((q.get('q')||'').trim().slice(0,80));
    const items=qa(`SELECT u.*,
      EXISTS(SELECT 1 FROM follows WHERE follower_id=? AND followee_id=u.id) AS following,
      EXISTS(SELECT 1 FROM follows WHERE follower_id=u.id AND followee_id=?) AS followsMe
      FROM users u WHERE ${member} AND u.hide_dir=0 AND u.id<>?
        AND (?='' OR name_contains(u.pen_name,?) OR name_contains(u.slug,?) OR name_contains(u.country,?) OR name_contains(u.username,?))
        AND (?=0 OR (following=1 AND followsMe=1))
      ORDER BY (following AND followsMe) DESC, followsMe DESC, u.pen_name COLLATE NOCASE,u.id LIMIT 31 OFFSET ?`,
      me.id,me.id,me.id,needle,needle,needle,needle,needle,Number(q.get('mutual')==='1'),(page(q)-1)*30);
    return {more:items.length>30,items:items.slice(0,30).map(u=>({...brief(u),following:!!u.following,followsMe:!!u.followsMe}))};
  });

  // Register only a rendered poem, not list previews, crawler visits or editor loads.
  route('POST','/api/me/reads/:slug',ctx=>{
    const me=needUser(ctx);
    run(`INSERT OR IGNORE INTO poem_reads(reader,poem)
      SELECT ?,p.id FROM poems p JOIN users u ON u.id=p.user_id
      WHERE p.slug=? AND u.id<>? AND u.banned=0 AND (u.famous=1 OR u.username IS NOT NULL)`,me.id,ctx.params.slug,me.id);
    return {ok:true};
  });
  route('DELETE','/api/me/reads',ctx=>{
    run('DELETE FROM poem_reads WHERE reader=?',needUser(ctx).id);
    return {ok:true};
  });
  route('GET','/api/me/unread',ctx=>{
    const me=needUser(ctx);
    return listPoems(me.id,{ui:ctx.ui==='ro'?'ro':'en',limit:24,offset:(page(ctx.query)-1)*24,
      type:ctx.query.get('type')},{eligible:true,unread:true});
  });
  route('POST','/api/me/duels',ctx=>{
    const me=needUser(ctx);
    limit('duel:'+me.id,30,3600e3);
    const field=(k,max)=>text(ctx.body[k],'Text',{required:true,max,multiline:true});
    const result=run('INSERT INTO saved_duels(owner,prompt,first,second) VALUES(?,?,?,?)',
      me.id,field('prompt',160),field('first',4000),field('second',4000));
    return {id:Number(result.lastInsertRowid)};
  });
  route('GET','/api/me/duels',ctx=>{
    const items=qa('SELECT id,prompt,first,second,created_at AS at FROM saved_duels WHERE owner=? ORDER BY id DESC LIMIT 11 OFFSET ?',
      needUser(ctx).id,(page(ctx.query)-1)*10);
    return {more:items.length>10,items:items.slice(0,10)};
  });
  route('DELETE','/api/me/duels/:id',ctx=>{
    if (!run('DELETE FROM saved_duels WHERE owner=? AND id=?',needUser(ctx).id,Number(ctx.params.id)||0).changes) throw notFound();
    return {ok:true};
  });

  // Reuse public threads, their replies, moderation and existing articles.
  const wallTitle=body=>Array.from(body.trim().replace(/\s+/g,' ')).slice(0,90).join('');
  const writing = new Set(['quotes','stories','articles','wall','memorial']);
  route('GET','/api/me/writing/:category',ctx=>{
    const me=needUser(ctx), category=ctx.params.category;
    if (!writing.has(category)) throw notFound();
    const items=qa(`SELECT id,title,created_at AS at,locked FROM threads WHERE user_id=? AND category=?
      ORDER BY id DESC LIMIT 31 OFFSET ?`,me.id,category,(page(ctx.query)-1)*30);
    return {items:items.slice(0,30),more:items.length>30};
  });
  route('PUT','/api/me/writing/:id',ctx=>{
    const me=needUser(ctx);
    const th=q1('SELECT * FROM threads WHERE user_id=? AND id=?',me.id,Number(ctx.params.id)||0);
    if (!th || !writing.has(th.category)) throw notFound();
    if (th.locked || (th.category==='memorial' && !isStaff(me))) throw new HttpError(403,'This topic is locked.');
    const body=text(ctx.body.body,'Message',{required:true,max:th.category==='wall'?1200:10000,multiline:true});
    const title=th.category==='wall'?wallTitle(body):text(ctx.body.title,'Title',{required:true,min:3,max:150});
    run('UPDATE threads SET title=?,body=? WHERE id=? AND user_id=?',title,body,th.id,me.id);
    return {id:th.id};
  });
  function exportData(id) {
    return {
      messages:qa(`SELECT sender=? AS sent,u.slug AS other_member,m.body,m.created_at FROM member_messages m
        JOIN users u ON u.id=CASE WHEN sender=? THEN recipient ELSE sender END
        WHERE sender=? OR recipient=? ORDER BY m.id`,id,id,id,id),
      blocked_members:qa('SELECT u.slug FROM message_blocks b JOIN users u ON u.id=b.blocked WHERE b.owner=?',id).map(r=>r.slug),
      read_poems:qa('SELECT p.slug FROM poem_reads r JOIN poems p ON p.id=r.poem WHERE reader=?',id).map(r=>r.slug),
      duels:qa('SELECT prompt,first,second,created_at FROM saved_duels WHERE owner=? ORDER BY id',id)
    };
  }
  return {exportData,wallTitle,publicOnline:()=>online(true)};
};

