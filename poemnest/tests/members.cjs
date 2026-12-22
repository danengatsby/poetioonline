// Node 22 + Playwright. Isolated fixture, no real users or messages.
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const {DatabaseSync}=require('node:sqlite');
const {randomBytes,createHash}=require('node:crypto');
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'), web=path.resolve(process.env.WEB_ROOT||root+'/../html');
const storage=fs.mkdtempSync(path.join(os.tmpdir(),'poetio-members-test-'));
const port=String(51000+Math.floor(Math.random()*5000)),origin='http://127.0.0.1:'+port;
const service=spawn(process.execPath,['--no-warnings',root+'/server.js'],{cwd:root,env:{
  ...process.env,PORT:port,DATA_DIR:storage,WEB_ROOT:web,SITE_URL:origin},stdio:['ignore','pipe','inherit']});
const errors=[];
const tokens={};
let db,browser;
async function api(user,method,url,body,status=200){
  const headers={'X-PN':'1','Content-Type':'application/json'};
  if(user) headers.Cookie='pn_sid='+tokens[user];
  const response=await fetch(origin+'/api/'+url,{method,headers,body:JSON.stringify(body)});
  const data=await response.json();
  assert.equal(response.status,status,method+' '+url+' '+String(data.error||response.status));
  return data;
}
const get=(user,url,status)=>api(user,'GET',url,undefined,status);
const post=(user,url,data={},status)=>api(user,'POST',url,data,status);
async function run(){
  await Promise.race([once(service.stdout,'data'),once(service,'exit').then(()=>{throw Error('startup failed');})]);
  db=new DatabaseSync(path.join(storage,'poemnest.db'));
  const ids={};
  for(const name of ['alice','bob','chris','editor']){
    ids[name]=db.prepare('INSERT INTO users(slug,username,pen_name,country,role) VALUES(?,?,?,?,?)').run(
      name,name,name.toUpperCase(),'Romania',name==='editor'?'editor':'member').lastInsertRowid;
    const token=tokens[name]=randomBytes(32).toString('hex');
    db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(createHash('sha256').update(token).digest('hex'),ids[name],Date.now()+3600e3);
  }
  for(const [name,form] of [['bob','Sonnet'],['alice','Haiku'],['chris','Ode']]){
    const id=db.prepare(`INSERT INTO poems(slug,user_id,title,body,category,form,lang,lines) VALUES(?,?,?,'Visible text','Love',?,'en',1)`)
      .run('work-'+name,ids[name],'Title '+name,form).lastInsertRowid;
    db.prepare(`INSERT INTO poem_translations(poem_id,lang,title,body,lines) VALUES(?,'ro',?,'Text vizibil',1)`).run(id,'Titlu '+name);
  }
  const msg='me/messages/', secret='Unique private text <img src=x>';
  await get(null,'me/messages',401);
  await post('alice',msg+'alice',{body:secret},404);
  await post('alice',msg+'mihai-eminescu',{body:secret},404);
  await post('alice',msg+'bob',{body:'   '},400);
  const sent=await post('alice',msg+'bob',{body:secret, sender:'chris'});
  assert.equal((await get('bob','me/messages')).items[0].unread,1);
  assert.equal((await get('bob',msg+'alice')).items[0].body,secret);
  for (const other of ['alice','bob']) assert.deepEqual((await get('chris',msg+other)).items,[]);
  for (const url of ['notifications','me/export','me/home','community','me/messages']) {
    assert(!JSON.stringify(await get('chris',url)).includes(secret));
  }
  assert(!JSON.stringify(await get('bob','notifications')).includes(secret));
  await post('chris',msg+'alice/read',{through:sent.id});
  assert.equal((await get('bob','me/home')).unreadMessages,1);
  await post('bob',msg+'alice/read',{through:sent.id});
  assert.equal((await get('bob','me/home')).unreadMessages,0);
  await api('bob','PUT',msg+'alice/block',{blocked:true});
  await post('alice',msg+'bob',{body:'blocked'},403);
  await api('bob','PUT',msg+'alice/block',{blocked:false});
  const update=settings=>api('bob','PUT','me',{name:'BOB',country:'Romania',bio:'',settings});
  await update({allowMessages:false});
  await post('alice',msg+'bob',{body:'disabled'},403);
  await update({allowMessages:true});
  console.log('PASS Private conversations, recipient checks, blocking and read receipts');
  const ping=()=>post('bob','me/presence',{visible:true});
  const online=async()=> (await get('alice','me/online')).items.map(u=>u.id);
  await ping(); assert.deepEqual(await online(),[]);
  await update({showOnline:true}); await ping(); assert.deepEqual(await online(),['bob']);
  await update({showInDirectory:false}); assert.deepEqual(await online(),[]);
  assert.equal((await get('alice','me/friends?q=bob')).items.length,0);
  await update({showInDirectory:true}); await ping();
  await post('bob','poets/alice/follow');
  await post('alice','poets/bob/follow');
  assert.equal((await get('alice','me/friends?mutual=1')).items[0].id,'bob');
  console.log('PASS Presence opt-in, hidden members and mutual follows');
  for(const category of ['articles','stories','quotes','wall']){
    const th=await post('alice','forum/'+category+'/threads',{title:'Original title',body:'Original text'});
    const url='me/writing/'+th.id;
    assert.equal((await get('alice','me/writing/'+category)).items[0].id,th.id);
    await api('chris','PUT',url,{title:'Changed',body:'changed'},404);
    await api('chris','DELETE','threads/'+th.id,undefined,403);
    await api('alice','PUT',url,{title:'Changed',body:'changed'});
    assert.equal((await get(null,'threads/'+th.id)).thread.body,'changed');
    await api('alice','DELETE','threads/'+th.id);
  }
  const tribute={title:'Tribute',body:'Memories'};
  await post('chris','forum/memorial/threads',tribute,403);
  await post('editor','forum/memorial/threads',tribute);
  assert((await get(null,'explore/memorial')).html.includes('Tribute'));
  const duel=await post('alice','me/duels',{prompt:'Prompt',first:'Verse A',second:'Verse B'});
  assert.equal((await get('bob','me/duels')).items.length,0);
  await api('bob','DELETE','me/duels/'+duel.id,undefined,404);
  assert.equal((await get('alice','me/export')).duels[0].first,'Verse A');
  await api('alice','DELETE','me/duels/'+duel.id);
  console.log('PASS Writing ownership, editorial tributes, duel isolation, export and deletion');
  const unread=async(lang)=> (await get('alice','me/unread?type=member&ui='+lang)).items.map(p=>p.id);
  assert((await unread('en')).includes('work-bob'));
  assert(!(await unread('en')).includes('work-alice'));
  await post('alice','me/reads/work-bob');
  for(const lang of ['ro','en']) assert(!(await unread(lang)).includes('work-bob'));
  await api('alice','DELETE','me/reads');
  assert((await unread('ro')).includes('work-bob'));
  db.exec(`UPDATE contests SET winners=NULL;
    UPDATE contests SET deadline='2020-02-01',winners='["work-bob","work-bob","work-alice"]' WHERE id=(SELECT min(id) FROM contests);
    UPDATE contests SET deadline='2030-02-01',winners='["work-chris"]' WHERE id=(SELECT max(id) FROM contests);
    UPDATE poems SET created_at='2020-01-01' WHERE slug='work-chris';`);
  const win=(await get(null,'explore/winners')).html;
  assert(win.includes('BOB') && win.includes('ALICE') && !win.includes('CHRIS') && !win.includes('2 contests'));
  const recent=(await get(null,'explore/recent')).html;
  assert(recent.includes('ALICE') && !recent.includes('CHRIS'));
  for(const [section,name] of [['women','Emily Dickinson'],['haiku','ALICE'],['sonnet','BOB'],['classics','Mihai Eminescu'],['periods','Mihai Eminescu'],['movements','Mihai Eminescu']]){
    const html=await (await fetch(origin+'/explore/'+section+'?ui=ro')).text();
    assert(html.includes('rel="canonical"')&&html.includes(name),section);
  }
  console.log('PASS Unread languages, distinct competitions, date window and public collections');
  browser=await chromium.launch();
  const ctx=await browser.newContext({locale:'ro-RO',viewport:{width:375,height:820}});
  const password=randomBytes(16).toString('hex'),salt=randomBytes(16);
  const hash='scrypt$'+salt.toString('base64')+'$'+require('node:crypto').scryptSync(password,salt,64).toString('base64');
  db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(hash,ids.alice);
  await ctx.route('**/*',r=>{
    const url=new URL(r.request().url()),file=url.pathname;
    if(url.origin!==origin) return r.abort();
    if(/^\/(?:js|css|fonts|images)\/[a-zA-Z0-9._-]+$/.test(file)||/^\/favicon\./.test(file))return r.fulfill({path:web+file});
    return r.continue();
  });
  const pg=await ctx.newPage();
  pg.setDefaultTimeout(7500);
  pg.on('pageerror',e=>errors.push(e.message));
  pg.on('response',r=>{if(r.status()>=500) errors.push(r.url())});
  const go=async path=>{
    await pg.evaluate(path=>P.go(path),path);
    assert.equal(await pg.locator('#reload-btn,#session-retry').count(),0,path);
    assert.equal(await pg.locator('main h1').count(),1,path);
    if(path.startsWith('/my/')) assert.equal(await pg.locator('meta[name=robots][content=noindex]').count(),1,path);
    assert.equal(await pg.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0,'Page overflow '+path);
  };
  await pg.goto(origin+'/my/messages?to=bob');
  await pg.waitForSelector('#auth-form');
  assert.match(await pg.innerText('.login-next'),/Mesaje private/);
  await pg.fill('#a-user','alice');
  await pg.fill('#a-pass',password);
  await pg.click('#auth-form button[type=submit]');
  await pg.waitForSelector('#send-message');
  assert.equal(new URL(pg.url()).searchParams.get('to'),'bob');
  console.log('PASS Sign-in returns to the selected conversation');
  await go('/my/online');
  await pg.click('#toggle-online');
  await pg.waitForSelector('#toggle-online[aria-pressed=true]');
  assert((await online()).includes('alice'));
  await pg.click('#toggle-online');
  await pg.waitForSelector('#toggle-online[aria-pressed=false]');
  assert(!(await online()).includes('alice'));
  await update({showOnline:false});
  await pg.waitForFunction(()=>!document.querySelector('#online-list').innerText.includes('BOB'));
  await update({showOnline:true});await ping();
  await pg.waitForSelector('#online-list :text("BOB")');
  await go('/my/friends');
  await pg.fill('#friend-search input[type=search]','România');
  await pg.click('#friend-search button');
  await pg.waitForSelector('[data-friend=bob]');
  await go('/my/messages');
  await post('chris',msg+'alice',{body:'New conversation'});
  await pg.waitForSelector('#inbox :text("New conversation")');
  console.log('PASS Live presence, Romanian member search and automatic inbox refresh');
  for(const path of ['/my','/my/messages','/my/messages?to=bob','/my/online','/my/friends','/my/unread','/my/duels','/my/quotes','/my/stories','/my/articles','/forum/wall','/forum/stories','/explore/classics','/explore/movements','/explore/memorial','/explore/winners','/explore/recent','/explore/women','/explore/forms','/explore/sonnet','/explore/haiku','/community','/poets','/links']){
    await go(path);
  }
  await go('/my/messages?to=bob');
  assert.equal(await pg.locator('#conversation img').count(),0);
  await pg.fill('#message-body','Mesaj în browser');
  await pg.click('#send-message button');
  await pg.waitForSelector('#conversation :text("Mesaj în browser")');
  await post('bob',msg+'alice',{body:'Răspuns în timp real'});
  await pg.waitForSelector('#conversation :text("Răspuns în timp real")');
  await pg.fill('#message-body','Text netrimis');
  await api('bob','PUT',msg+'alice/block',{blocked:true});
  await pg.waitForSelector('#chat-unavailable');
  assert(!await pg.isVisible('#send-message'));
  await api('bob','PUT',msg+'alice/block',{blocked:false});
  await pg.waitForSelector('#send-message');
  assert.equal(await pg.inputValue('#message-body'),'Text netrimis');
  const insert=db.prepare('INSERT INTO member_messages(sender,recipient,body) VALUES(?,?,?)');
  for(let i=1;i<=55;i++) insert.run(ids.bob,ids.alice,'Batch '+i);
  await pg.waitForSelector('#conversation :text("Batch 55")');
  assert.equal(await pg.locator('#conversation .chat-line').count(),58);
  await go('/my/messages?to=bob');
  assert.equal(await pg.locator('#conversation .chat-line').count(),50);
  await pg.click('#earlier');
  await pg.waitForFunction(()=>document.querySelectorAll('#conversation .chat-line').length===58);
  console.log('PASS Messaging permission changes, unsent draft and pagination');
  await go('/poem/work-bob?lang=ro');
  await pg.waitForFunction(()=>P.api('GET','/me/unread?type=member').then(r=>!r.items.some(p=>p.id==='work-bob')));
  await go('/forum/wall');await pg.fill('#wall-text','Pe perete');await pg.click('#wall-form button');
  await pg.waitForSelector('.wall-text:text("Pe perete")');
  await go('/forum/stories/new');await pg.fill('#th-title','O povestire');await pg.fill('#th-body','Prima versiune');
  await pg.click('#th-form button');await pg.waitForSelector('.forum-post');
  await go('/my/stories');await pg.click('a[href*="stories?edit="]');await pg.fill('#work-body','Versiunea finală');
  await pg.click('#edit-writing button');await pg.waitForSelector('[data-delete-work]');
  const id=await pg.getAttribute('[data-delete-work]','data-delete-work');
  assert.equal((await get('alice','threads/'+id)).thread.body,'Versiunea finală');
  await go('/game/duel');
  await pg.click('#duel-start button:not([type])');
  await pg.fill('#duel-text','Unu');await pg.click('#game form button');
  await pg.click('#duel-next');await pg.fill('#duel-text','Doi');await pg.click('#game form button');
  pg.once('dialog',d=>d.accept());await pg.click('#duel-history');
  await pg.waitForSelector('#duel-history:text("Salvat")');
  await go('/my/duels');assert.equal(await pg.locator('.saved-duel').count(),1);
  const addThread=db.prepare("INSERT INTO threads(user_id,category,title,body) VALUES(?,'stories',?,'Fiction')");
  for(let i=1;i<=31;i++) addThread.run(ids.bob,'Story '+i);
  const page2=await (await fetch(origin+'/forum/stories?page=2&ui=ro')).text();
  assert(page2.includes('rel="canonical" href="'+origin+'/forum/stories?page=2&amp;ui=ro"'));
  assert((await (await fetch(origin+'/sitemap.xml')).text()).includes('/forum/stories?page=2&amp;ui=ro'));
  await go('/forum/stories?page=2&ui=ro');
  assert.match(await pg.innerText('main h1'),/2/);
  assert.match(await pg.innerText('main'),/O povestire/);
  await pg.setViewportSize({width:1366,height:900});
  await go('/explore/women?ui=en');
  assert.equal(await pg.innerText('main h1'),'Women poets');
  assert.deepEqual(errors,[]);
  console.log('PASS Mobile navigation, real-time reply, wall, story editing, read tracking, saved duel and English page');
  await post('bob','logout');assert.deepEqual(await online(),[]);
  db.prepare('DELETE FROM users WHERE id=?').run(ids.alice);
  for(const table of ['saved_duels','member_messages','poem_reads'])
    assert.equal(db.prepare('SELECT count(*) n FROM '+table).get().n,0,table);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
  console.log('PASS Logout and cascading account deletion');
}
run().catch(e=>{console.error(e,errors);process.exitCode=1;}).finally(async()=>{
  if(browser) await browser.close();
  db?.close();
  if(service.exitCode===null && !service.signalCode){const stop=once(service,'exit');service.kill('SIGTERM');await stop;}
  fs.rmSync(storage,{recursive:true,force:true});
});
