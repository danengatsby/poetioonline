// Browser regression tests with a temporary SQLite database. Run with Node 22+,
// Playwright and its Chromium browser installed. No live credentials are used.
// node poemnest/tests/visitor.cjs (WEB_ROOT can override the sibling html folder).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {chromium}=require('playwright');
const backend=path.resolve(__dirname,'..');
const root=path.resolve(process.env.WEB_ROOT || path.join(backend,'../html'));
const isDebug=!!process.env.VISITOR_SCREENSHOTS;
const output=path.resolve(process.env.VISITOR_SCREENSHOTS||'.');
if(isDebug) fs.mkdirSync(output,{recursive:true});
const data=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'poetio-visitor-'));
const PORT=String(41000+Math.floor(Math.random()*10000)), origin='http://127.0.0.1:'+PORT;
const service=spawn(process.execPath,['--no-warnings',path.join(backend,'server.js')],{cwd:backend,env:{...process.env,PORT,DATA_DIR:data,WEB_ROOT:root,SITE_URL:origin},stdio:['ignore','pipe','inherit']});
const errors=[];
const delay=n=>new Promise(resolve=>setTimeout(resolve,n));
let tests=0;
function ok(t){console.log('PASS',++tests,t);}
let browser, main;
const testPassword='Test-Only_2026';
async function newContext(options={}){
 const ctx=await browser.newContext({locale:'ro-RO',viewport:{width:375,height:820},...options});
 ctx.setDefaultTimeout(8000);
 ctx.on('page',pg=>{
   pg.on('pageerror',err=>errors.push(err.stack));
   pg.on('console',m=>{ if(m.type()==='error' && !m.text().startsWith('Failed to load resource:'))errors.push(m.text()) });
 });
 await ctx.route('**/*',r=>{
   const u=new URL(r.request().url()),p=u.pathname;
   if(u.origin!==origin) {errors.push('External URL '+u.origin);return r.abort();}
   if(/^\/(js|css|fonts|images)\/[a-zA-Z0-9._-]+$/.test(p)||/^\/favicon\.(ico|svg)$/.test(p))return r.fulfill({path:path.resolve(root,'.'+p)});
   return r.continue();
 });
 return ctx;
}
async function open(pg,url,wait=true){
 await pg.goto(origin+url,{waitUntil:'domcontentloaded'});
 if(wait) await pg.waitForFunction(()=>window.P?.booted);
}
const {DatabaseSync}=require('node:sqlite');
async function api(url){const res=await fetch(origin+'/api/'+url);assert.equal(res.status,200);return await res.json()}
async function settle(pg){await pg.evaluate(()=>document.fonts.ready);await delay(220);}
async function snap(pg,name,fullPage=false){await settle(pg);if(isDebug)await pg.screenshot({path:output+'/'+name+'.png',fullPage,animations:'disabled'});}
async function checkPage(pg){
 assert.equal(await pg.locator('#reload-btn,#session-retry').count(),0,pg.url());
 const overflow=await pg.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
 assert.equal(overflow,0,'overflow '+pg.url()+' '+pg.viewportSize().width+' '+overflow);
}
const welcome=require('../seed-community.json').posts.find(p=>p.slug==='welcome-to-poetio');
async function checkWelcome(pg,lang){
 const suffix=lang==='ro'?'_ro':'';
 assert.equal(await pg.innerText('.home-main > h1.welcome'),welcome['title'+suffix]);
 assert.deepEqual(await pg.locator('.home-main > p.welcome-intro').allInnerTexts(),welcome['body'+suffix].split('\n\n'));
 assert(await pg.locator('.welcome-intro + .potd-plain').isVisible());
}
// Check both keyboard and visual order, including when the menu wraps on mobile.
const menuOrder=[
 '/contests','/featured','/tools','/poems','/poets','/poems?type=famous','/poets?type=famous','/dictionary',
 '/forms','/library?kind=book','/resources','/blog','/tools/syllables','/forum/articles','/forum','/potd',
 '/poems?sort=new','/library?kind=anthology','/forum/classifieds','/quotes'
];
async function checkMenu(pg){
 const state=await pg.evaluate(()=>{
   const links=[...document.querySelectorAll('#nav-more a')];
   const positions=links.map(a=>a.getBoundingClientRect());
   const ordered=positions.every((p,i)=>!i || p.top>positions[i-1].top ||
     (p.top===positions[i-1].top && p.left>positions[i-1].left));
   return {order:links.map(a=>a.getAttribute('href')),ordered,hidden:links.filter(a=>{
     const r=a.getBoundingClientRect();
     return !r.width || !r.height || r.top<0 || r.bottom>innerHeight || r.left<0 || r.right>innerWidth ||
       a.scrollWidth>a.clientWidth+1 || !a.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
   }).map(a=>a.getAttribute('href'))};
 });
 assert.deepEqual(state,{order:menuOrder,ordered:true,hidden:[]},'Navigation at '+pg.viewportSize().width+'px');
}
(async()=>{
 await Promise.race([once(service.stdout,'data'),once(service,'exit').then(()=>{throw Error('server failed')})]);
 const db=new DatabaseSync(path.join(data,'poemnest.db'));
 db.exec('BEGIN');
 const add=db.prepare('INSERT INTO users(slug,username,pen_name,country,hide_dir) VALUES(?,?,?,?,?)');
 const poem=db.prepare('INSERT INTO poems(slug,user_id,title,body,category,form,lang,lines) VALUES(?,?,?,?,?,?,?,?)');
 const trans=db.prepare("INSERT INTO poem_translations(poem_id,lang,title,body,lines) VALUES(?,'ro',?,?,?)");
 for(let i=0;i<9;i++){
   let name='writer'+i;
   let id=add.run(name,name,i===1?'anextremelylongnamefromanothercountry':'Writer '+i,'Romania',i===0?1:0).lastInsertRowid;
   for(let j=1;j<=(i===8?75:2);j++){
     const pid=poem.run('test-'+i+'-'+j,id,'A long test title '+i+' '+j,'English body for test','Love','Free Verse','en',1).lastInsertRowid;
     trans.run(pid,'Test de prezentare a unui titlu lung al unei poezii '+i+' '+j,'Versuri de probă pentru Eminescu, luceafarul',1);
   }
 }
 db.exec('COMMIT');
 let h=await api('home?ui=ro');
 const recentList=await api('poems?sort=new&ui=ro');
 assert.equal(recentList.total,8);assert.equal(new Set(recentList.items.map(p=>p.poet)).size,8);
 assert(recentList.items.every(p=>p.id==='test-8-75'||p.id.endsWith('-2')));
 assert(h.featured.every(p=>!p.famous));
 assert.equal(h.automatic,true);assert.equal(h.featured.length,6);assert.equal(new Set(h.featured.map(p=>p.poet)).size,6);
 assert(!h.featured.some(p=>p.poet_sample||p.featured||p.poet==='writer0'));
 assert.equal(new Set(h.newMember.map(p=>p.poet)).size,3);
 assert.equal(h.members.length,8);assert.equal(h.faces.length,8);
 assert.deepEqual(h.featured.map(p=>p.id),(await api('poems?sort=featured&ui=ro')).items.map(p=>p.id));
 const samples=(await api('poets?type=sample')).items;assert(samples.length>0&&samples.every(p=>p.sample));
 assert((await api('poets?type=member')).items.every(p=>!p.sample));
 assert.equal((await api('poet-countries')).real,8);
 assert((await api('poems?ui=ro&type=member')).items.every(p=>!p.poet_sample&&!p.famous));
 const community=await api('community?ui=ro');
 const readings=require('../seed-readings.json'), english=require('../seed-english.json');
 assert.equal(community.stats.comments,0);assert.equal(community.stats.threads,db.prepare("SELECT COUNT(*) n FROM threads t JOIN users u ON t.user_id=u.id WHERE u.role='admin' AND (expires IS NULL OR expires>=?)").get(new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Bucharest'})).n);
 const poems=community.activity.filter(a=>a.type==='poem');
 assert.equal(poems.length,8);assert.equal(new Set(poems.map(p=>p.poet)).size,8);
 assert((await api('forum')).categories.some(f=>f.last?.sample));
 assert((await api('forum/workshop')).items.some(t=>t.sample));
 assert((await api('books')).items.some(b=>b.sample));
 ok('Distinct authors, demo separation, weekly suggestions, no hidden profiles');
 for(const lang of ['ro','en']){
   const suffix=lang==='ro'?'_ro':'';
   for(const category of ['articles','classifieds']){
     const topics=await api('forum/'+category+'?ui='+lang);
     const deadlines={'Letters Home and limericks. January and February 2027 deadlines':'2027-02-01','Winter Light and Haiku Moment on the contest calendar':'2027-01-10'};
     const day=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Bucharest'});
     const expected=readings.threads.filter(t=>t.category===category&&(!deadlines[t.title]||deadlines[t.title]>=day));
     assert.equal(topics.total,expected.length);
     for(const t of expected){
       const entry=topics.items.find(item=>item.title===t['title'+suffix]);
       assert(entry && !entry.sample && entry.poet==='poetio');
       const {thread}=await api('threads/'+entry.id+'?ui='+lang);
       assert.equal(thread.body,t['body'+suffix]);assert.deepEqual(thread.links,t.links);
       const markup=await (await fetch(origin+'/thread/'+entry.id+'?ui='+lang)).text();
       assert(markup.includes(t['title'+suffix]));
     }
   }
   const url='poems?type=famous&lang='+lang+'&limit=60';
   const catalog=await api(url);
   for(let offset=60;offset<catalog.total;offset+=60)
     catalog.items.push(...(await api(url+'&offset='+offset)).items);
   assert.equal(new Set(catalog.items.map(p=>p.id)).size,catalog.total);
   assert(catalog.items.every(p=>p.lang===lang && p.famous && !p.poet_sample));
   for(const p of [...readings.poems,...english.poems].filter(p=>p.lang===lang)){
     assert(catalog.items.some(i=>i.id===p.slug && i.poet===p.poet && i.title===p.title));
     const {poem}=await api('poems/'+p.slug+'?lang='+lang);
     assert.equal(poem.source_url,p.source);assert.equal(poem.body,p.body);
     assert.equal(poem.lines,p.body.split('\n').filter(l=>l.trim()).length);
   }
 }
 const anthology=await api('books/classics-of-world-poetry?original=1');
 assert.deepEqual(anthology.poems.slice(-readings.anthology.length).map(p=>p.id),readings.anthology);
 ok('Bilingual editorial topics, complete classics, sources and anthology order');
 assert(english.poems.every(p=>p.lang==='en' && p.source.startsWith('https://en.wikisource.org/wiki/')));
 assert.equal(new Set(english.poems.map(p=>p.body)).size,english.poems.length);
 for(const a of english.poets){
   const {poet}=await api('poets/'+a.id);
   assert(poet.famous && !poet.sample && poet.bio && poet.bio_ro);
   assert.equal(poet.name,a.name);
   const titles=english.poems.filter(p=>p.poet===a.id);
   assert(titles.length>0);
   const profile=await api('poems?poet='+a.id+'&ui=ro');
   assert(titles.every(p=>profile.items.some(i=>i.id===p.slug && i.lang==='en')));
 }
 const bronte=await (await fetch(origin+'/poet/emily-bronte?ui=ro')).text();
 assert(bronte.includes('/poem/love-and-friendship-bronte'));
 assert.equal((await api('poems?poet=emily-bronte&ui=en&lang=ro')).total,0);
 const raven=(await api('poems?ui=ro&type=famous&lang=en&q=The%20Raven')).items[0];
 assert.equal(raven.id,'the-raven-poe');assert.equal(raven.lines,108);
 ok('English classics, bilingual poet profiles and title search with Romanian menus');
 const eminescuCount=db.prepare("SELECT count(*) n FROM poems p JOIN users u ON u.id=p.user_id WHERE u.slug='mihai-eminescu' AND p.lang='ro'").get().n;
 assert.equal(eminescuCount,8+readings.poems.filter(p=>p.poet==='mihai-eminescu').length);
 let q=await api('search?ui=ro&q=Eminescu');assert(q.poemTotal>50);assert(q.poems.slice(0,eminescuCount).every(p=>p.poet==='mihai-eminescu'));
 assert.equal((await api('search?ui=ro&q=Somnoroase%20pasarele')).poems[0].title,'Somnoroase păsărele');
 ok('Exact titles and authors on the first page even with 80+ newer matches');
 const ssr=await (await fetch(origin+'/poem/test-8-74?lang=ro&ui=en')).text();
 assert(ssr.includes('Versuri de probă'));assert(ssr.includes('<html lang="en">'));
 // Test the same poem in two languages, including diacritics and whole words.
 db.exec("UPDATE poems SET title='Summer, summer', form='Pantoum' WHERE slug='test-8-74'");
 const translated=db.prepare("UPDATE poem_translations SET title=?,current=1 WHERE poem_id=(SELECT id FROM poems WHERE slug='test-8-74')");
 translated.run("Primăvară");
 const containsTest=async(lang,cat)=>(await api('poems?lang='+lang+'&cat='+cat+'&form=Pantoum')).items.some(p=>p.id==='test-8-74');
 assert(await containsTest('ro','Spring'));assert(!await containsTest('ro','Summer'));
 assert(await containsTest('en','Summer'));assert(!await containsTest('en','Spring'));
 const available=await api('poem-collections?lang=ro');
 assert(available.forms.includes('Pantoum'));assert(available.categories.includes('Spring'));
 assert.equal(available.total,(await api('poems?ui=ro')).total);
 translated.run("Toamna în oraș");
 assert(!(await containsTest('ro','Spring')));assert(await containsTest('ro','Autumn'));
 db.exec("UPDATE users SET banned=1 WHERE slug='writer8'");
 assert(!(await api('poem-collections?lang=ro')).forms.includes('Pantoum'));assert(!await containsTest('ro','Autumn'));
 db.exec("UPDATE users SET banned=0 WHERE slug='writer8'");
 ok('Collections use current translations, exclude banned authors and match whole words');
 browser=await chromium.launch();
 const dictionary=require(path.join(root,'js','data.js')).dictionary;
 assert(dictionary.length>=800);
 assert.equal(new Set(dictionary.map(d=>d.id)).size,dictionary.length);
 assert.equal((await fetch(origin+'/dictionary/does-not-exist')).status,404);
 const sitemap=await (await fetch(origin+'/sitemap.xml')).text();
 const locs=[...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1].replace(/&amp;/g,'&'));
 assert.equal(new Set(locs).size,locs.length);
 assert(!locs.includes(origin+'/poem/test-8-74'));
 assert(!locs.some(loc=>loc.startsWith(origin+'/poet/writer0')));
 assert(locs.includes(origin+'/poet/writer8?page=3&ui=en'));
 for(const lang of ['ro','en']){
   const url=origin+'/poem/test-8-74?lang='+lang;
   assert(locs.includes(url));
   assert(locs.includes(origin+'/poems?type=famous&lang='+lang));
   const page=await (await fetch(url+'&utm_source=test')).text();
   assert(page.includes('<link rel="canonical" href="'+url+'">'));
   for(const l of ['ro','en']) assert(page.includes('hreflang="'+l+'" href="'+origin+'/poem/test-8-74?lang='+l+'"'));
   const [work,crumbs]=[...page.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map(m=>JSON.parse(m[1]));
   assert.equal(work.url,url);assert.equal(work.inLanguage,lang);
   assert.equal(crumbs['@type'],'BreadcrumbList');assert.equal(crumbs.itemListElement.at(-1).item,url);
 }
 for(const path of ['/poets?type=sample','/poet/writer0','/poems?q=term','/poems?following=1','/dictionary?q=term','/my']){
   const page=await (await fetch(origin+path)).text();
   assert(page.includes('name="robots" content="noindex"'),path);
   assert(!page.includes('rel="canonical"'),path);
 }
 assert.equal((await fetch(origin+'/api/health')).headers.get('x-robots-tag'),'noindex');
 ok('Canonical sitemap, language pairs, structured data and noindex on private, sample and search pages');
 {
   const ctx=await newContext(), pg=await ctx.newPage();
   await open(pg,'/poems?type=famous&lang=ro');
   const canonical=path=>pg.waitForFunction(url=>document.querySelector('link[rel="canonical"]')?.href===url,origin+path);
   await canonical('/poems?type=famous&lang=ro');
   const title=await pg.title();
   await pg.evaluate(()=>P.go('/poems?sort=new&lang=ro'));
   await canonical('/poems?sort=new&lang=ro');
   assert.notEqual(await pg.title(),title);
   assert.equal(await pg.locator('head script[type="application/ld+json"]').count(),2);
   await pg.goBack();await canonical('/poems?type=famous&lang=ro');
   assert.equal(await pg.title(),title);
   await ctx.close();
   ok('Catalog navigation and history update title, canonical and JSON-LD without a reload');
 }
 for(const d of dictionary){
   assert(d.name && d.name_ro && d.def && d.def_ro);
   assert(sitemap.includes('/dictionary/'+d.id+'</loc>'));
 }
 for(const [w,lang,syn,ant] of [['frumos','ro','atrăgător','urât'],['lumina','ro','strălucire','întuneric'],['love','en','affection','hate'],['happy','en','joyful','sad']]){
   const result=await api('tools/words?'+new URLSearchParams({w,lang}));
   assert.equal(result.lang,lang);
   assert(result.senses.some(s=>s.synonyms.includes(syn)));
   assert(result.senses.some(s=>s.antonyms.includes(ant)));
 }
 assert.deepEqual((await api('tools/words?w=zzqxx&lang=ro')).senses,[]);
 assert.equal((await api('search?ui=ro&q=zeugma')).terms[0].name_ro,'Zeugmă');
 ok('Romanian and English word relations, accents and global search');
 for(const width of [390,1178]){
   const mobile=width<500;
   const ctx=await newContext({viewport:{width,height:mobile?844:913},isMobile:mobile,hasTouch:mobile});
   const pg=main=await ctx.newPage();
   await open(pg,'/?ui=ro');
   await pg.click('#nav-more [data-nav=dictionary]');await pg.waitForSelector('#dict-form');
   await checkMenu(pg);await checkPage(pg);
   assert.equal(await pg.locator('.dict-terms a').count(),dictionary.length);
   assert.equal(await pg.locator('.dict-terms').evaluate(g=>getComputedStyle(g).gridTemplateColumns.split(' ').length),mobile?2:4);
   assert.equal(await pg.innerText('.dictionary h1'),'Dicționar de poezie');
   assert(await pg.locator('.dict-page .poem-promo.countries').isVisible());
   await snap(pg,'dictionary-'+width);
   assert.equal(await pg.locator('.dict-alphabet a').count(),26);
   await pg.click('.dict-alphabet a[href="#dict-letter-Z"]');
   await pg.waitForFunction(()=>document.querySelector('#dict-letter-Z').getBoundingClientRect().top<innerHeight);
   await pg.click('.dict-terms a[href^="/dictionary/zeugma#"]');await pg.waitForSelector('#definition');
   assert.match(await pg.innerText('#definition h2'),/Zeugmă/);
   await pg.selectOption('#dict-mode','antonyms');await pg.fill('#dict-word','frumos');await pg.press('#dict-word','Enter');
   await pg.waitForSelector('.dict-senses');assert.match(await pg.innerText('.dict-senses'),/urât/);
   await pg.selectOption('#dict-mode','synonyms');await pg.selectOption('#dict-lang','en');
   await pg.fill('#dict-word','beautiful');await pg.press('#dict-word','Enter');
   await pg.waitForSelector('.dict-senses a[href*="q=lovely"]');
   await pg.click('.dict-senses a[href*="q=lovely"]');await pg.waitForURL(/q=lovely/);
   await pg.goBack();await pg.waitForSelector('.dict-senses a[href*="q=lovely"]');
   assert.equal(await pg.inputValue('#dict-lang'),'en');
   assert.equal(await pg.inputValue('#dict-word'),'beautiful');
   await pg.reload();await pg.waitForSelector('.dict-senses a[href*="q=lovely"]');await checkPage(pg);
   await open(pg,'/dictionary?ui=ro');await pg.waitForSelector('#dict-form');
   await pg.fill('#dict-word','metafora');await pg.press('#dict-word','Enter');
   await pg.waitForSelector('#definition blockquote');
   assert.equal(new URL(pg.url()).pathname,'/dictionary/metaphor');
   assert.match(await pg.innerText('#definition blockquote'),/Luna e un ban de argint/);
   await settle(pg);await checkMenu(pg);await checkPage(pg);
   await pg.click('[data-lang=en]');await pg.waitForSelector('html[lang=en] #definition');
   assert.match(await pg.innerText('#definition blockquote'),/The moon/);
   assert.equal(await pg.inputValue('#dict-word'),'Metaphor');
   await pg.reload();await pg.waitForFunction(()=>window.P?.booted);
   assert.match(await pg.title(),/^Metaphor/);
   await pg.click('[data-lang=ro]');await pg.waitForSelector('html[lang=ro] #definition');
   await pg.click('.dict-close');await pg.waitForSelector('#definition',{state:'detached'});
   await pg.fill('#dict-word','son');await pg.press('#dict-word','Enter');
   await pg.click('#definition a[href="/dictionary/sonnet#definition"]');await pg.waitForSelector('#definition a[href="/form/sonnet"]');
   await pg.goBack();await pg.waitForSelector('#definition a[href="/dictionary/sonnet#definition"]');
   assert.equal(await pg.inputValue('#dict-word'),'son');
   await pg.click('.dict-close');await pg.waitForSelector('#definition',{state:'detached'});
   await pg.locator('.dict-terms a').last().scrollIntoViewIfNeeded();
   await settle(pg);const pos=await pg.evaluate(()=>scrollY);
   await pg.locator('.dict-terms a').last().click();await pg.waitForSelector('#definition');await settle(pg);
   await pg.goBack();await pg.waitForSelector('#definition',{state:'detached'});await settle(pg);
   assert(Math.abs(await pg.evaluate(()=>scrollY)-pos)<6);
   await pg.fill('#dict-word','lună');await pg.selectOption('#dict-mode','syllables');
   await pg.click('#dict-form button');await pg.waitForSelector('#definition b');
   assert.equal(await pg.innerText('#definition b'),'2 silabe');
   await pg.selectOption('#dict-mode','rhymes');await pg.selectOption('#dict-lang','en');
   await pg.fill('#dict-word','moon');await pg.click('#dict-form button');await pg.waitForSelector('#rh-out h3');
   assert.equal(await pg.inputValue('#rh-lang'),'en');assert.equal(await pg.inputValue('#rh-word'),'moon');
   assert.equal(await pg.innerText('#app h1'),'Căutător de rime');
   await pg.goBack();await pg.waitForSelector('#dict-form');
   assert.equal(await pg.inputValue('#dict-mode'),'rhymes');assert.equal(await pg.inputValue('#dict-word'),'moon');
   assert.equal(await pg.inputValue('#dict-lang'),'en');
   await open(pg,'/tools/rhymes');
   await pg.fill('#rh-word','lună');await pg.press('#rh-word','Enter');await pg.waitForSelector('#rh-out h3');
   const results=await pg.innerText('#rh-out');
   await pg.click('#nav-more a[href="/tools/syllables"]');await pg.waitForSelector('#sy-text');
   await pg.goBack();await pg.waitForSelector('#rh-out h3');
   assert.equal(await pg.inputValue('#rh-word'),'lună');assert.equal(await pg.innerText('#rh-out'),results);
   await ctx.close();
   ok('Dictionary, search, language, Back, syllables and rhyme history '+width);
 }
 // The server-rendered page must be navigable while startup is pending or unavailable.
 for(const width of [390,1440]){
   const mobile=width<500;
   const opts={viewport:{width,height:844},isMobile:mobile,hasTouch:mobile};
   const plain=await newContext({...opts,javaScriptEnabled:false});
   const html=main=await plain.newPage();
   await open(html,'/?ui=en',false);
   await checkWelcome(html,'en');
   assert(await html.locator('#site-header .logo').isVisible());
   await checkMenu(html);
   const poems=html.locator('nav [data-nav=poems]');
   assert.equal(await poems.innerText(),'Poems');
   assert(await html.locator('#extra-links [data-nav=forum]').isVisible());
   await poems.click();await html.waitForURL(origin+'/poems');
   assert(await html.locator('#mainnav').isVisible());
   await open(html,'/dictionary?ui=ro',false);
   assert.equal(await html.locator('.dict-terms a').count(),dictionary.length);
   await checkMenu(html);
   await html.click('.dict-terms a[href^="/dictionary/metaphor"]');
   await html.waitForSelector('#definition blockquote');
   assert.match(await html.innerText('#definition blockquote'),/Luna e un ban de argint/);
   await open(html,'/dictionary?ui=en',false);
   await html.click('.dict-terms a[href^="/dictionary/metaphor"]');
   await html.waitForSelector('html[lang=en] #definition blockquote');
   assert.match(await html.innerText('#definition blockquote'),/The moon/);
   await plain.close();
   const ctx=await newContext(opts),pg=main=await ctx.newPage();
   let resume;
   const hold=new Promise(resolve=>resume=resolve);
   await pg.route('**/js/boot.js*',async req=>{await hold;await req.fallback()});
   try{
     await pg.goto(origin+'/',{waitUntil:'commit'});
     await pg.waitForSelector('main h1');
     await checkWelcome(pg,'ro');
     await pg.waitForSelector('#mainnav a[href="/write"]');
     await checkMenu(pg);
     assert.equal(await pg.innerText('#mainnav [data-nav=poems]'),'Poezii');
     assert(await pg.locator('#nav-more [data-nav=poems]').isVisible());
     assert.equal(await pg.evaluate(()=>!!window.P?.booted),false);
     await pg.fill('#search-input','Eminescu');
     await checkPage(pg);
   }finally{resume()}
   await pg.waitForFunction(()=>window.P?.booted);
   await checkWelcome(pg,'ro');
   await checkMenu(pg);
   assert.equal(await pg.inputValue('#search-input'),'Eminescu');
   assert(await pg.locator('#nav-more [data-nav=poems]').isVisible());
   assert.equal(await pg.locator('#mainnav').count(),1);
   await pg.click('#mainnav [data-nav=poems]');
   await pg.waitForSelector('#poem-search');
   assert.equal(await pg.locator('#mainnav').count(),1);
   await ctx.close();
   ok('Usable top menu before boot, after boot and with JavaScript disabled '+width);
 }
 for(const width of [390,1440]){
   const mobile=width<500;
   const ctx=await newContext({viewport:{width,height:mobile?844:900},isMobile:mobile,hasTouch:mobile});
   const pg=main=await ctx.newPage();
   await open(pg,'/poems?ui=ro');await pg.waitForSelector('#poem-search');await settle(pg);
   await checkMenu(pg);await checkPage(pg);
   const galleries=pg.locator('.poems-hub .type-grid');
   assert.equal(await galleries.count(),2);
   assert.equal(await galleries.last().locator('a[href^="/form/"]').count(),31);
   assert.equal(await galleries.first().locator('a:not([href^="/poems?"])').count(),0);
   assert.equal(await galleries.first().locator('a[href*="form=Pantoum"]').count(),1);
   assert(await pg.locator('.poem-discover a[href="/library?kind=anthology"]').first().isVisible());
   assert(await pg.locator('.poem-discover a[href="/poets#countries"]').first().isVisible());
   assert(await pg.locator('.poem-discover a[href*="country=Romania"]').isVisible());
   for(const w of (mobile?[320,390,575,740]:[768,901,1193,1440])){
     await pg.setViewportSize({width:w,height:844});await checkPage(pg);
     for(const grid of await galleries.all()){
       assert.equal(await grid.evaluate(g=>[...g.children].filter(a=>a.offsetTop===g.firstElementChild.offsetTop).length),mobile?2:4);
     }
   }
   if(mobile){
     await pg.setViewportSize({width:844,height:390});
     await pg.evaluate(()=>scrollTo({top:800,behavior:'instant'}));await settle(pg);
     await checkMenu(pg);await checkPage(pg);
     await pg.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
   }
   await pg.setViewportSize({width,height:mobile?844:900});
   await pg.evaluate(async()=>{for(const img of document.querySelectorAll('.tt-art,.poem-discover img')){img.loading="eager";await img.decode()}});
   await pg.check('input[name="ps-type"][value=member]');
   for(const [id,value] of Object.entries({minl:'1',maxl:'20',sort:'short',form:'Pantoum',cat:'Summer',lang:'en',mode:'exact'}))await pg.selectOption('#ps-'+id,value);
   await pg.fill('#ps-q','  Summer, summer  ');
   const filters=()=>pg.evaluate(()=>[...document.querySelectorAll('#poem-search :is(select,input:not([type=radio]),input:checked)')].map(e=>e.value));
   const saved=await filters();assert.equal(saved.length,11);
   assert.equal(await pg.inputValue('#ps-poet'),'');assert.equal(await pg.inputValue('#ps-country'),'');
   await pg.locator('#poem-search button').scrollIntoViewIfNeeded();await settle(pg);await checkMenu(pg);
   const position=await pg.evaluate(()=>scrollY);
   await pg.click('#poem-search button');await pg.waitForSelector('#poem-list');
   assert.equal(await pg.inputValue('#f-cat'),'Summer');assert.equal(await pg.inputValue('#f-lang'),'en');
   assert.match(await pg.innerText('#poem-list'),/Summer, summer/);
   await pg.goBack();await pg.waitForSelector('#poem-search');await settle(pg);
   assert.deepEqual(await filters(),saved);assert(Math.abs(position-await pg.evaluate(()=>scrollY))<4);
   await pg.goForward();await pg.waitForSelector('#poem-list');
   await pg.goBack();await pg.waitForSelector('#poem-search');assert.deepEqual(await filters(),saved);
   await pg.click('.gallery-intro a');await pg.waitForURL('**#form-guides');await settle(pg);
   await pg.locator('.type-tile[href="/form/haiku"]').click();await pg.waitForSelector('main .form-ex,main .form-example');
   await pg.goBack();await pg.waitForSelector('#poem-search');await settle(pg);await checkMenu(pg);
   assert.deepEqual(await filters(),saved);
   await pg.click('[data-lang=en]');await pg.waitForSelector('html[lang=en] .poems-hub h1:text("Poems by Form")');assert.deepEqual(await filters(),saved);
   await pg.click('[data-lang=ro]');await pg.waitForSelector('html[lang=ro] .poems-hub h1:text("Poezii pe forme")');assert.deepEqual(await filters(),saved);
   ok('Illustrated collections and guides, country and anthology links, pinned menu and eleven search controls restored '+width);
   await open(pg,'/');await snap(pg,'home-'+width);if(mobile)await snap(pg,'full-'+width,true);await checkPage(pg);
   const layout=await pg.evaluate(()=>{
     // Keep the existing space budget for everything before discovery other than the three welcome paragraphs.
     const intro=[...document.querySelectorAll('.home-main > .welcome-intro')].reduce((h,p)=>h+p.getBoundingClientRect().height+parseFloat(getComputedStyle(p).marginBottom),0);
     return [document.documentElement.scrollHeight,document.querySelector('.home-reading').getBoundingClientRect().top,intro];
   });
   console.log(width,'height and discovery y',layout);
   assert(layout[1]-layout[2]<860);assert.equal(await pg.locator('.home-reading li').count(),3);
   if(mobile){
     assert(layout[0]<3300);
     await checkMenu(pg);await snap(pg,'menu');
     const viewport=pg.viewportSize();
     for(const w of [320,575,576,780,781,1000,1001]){
       await pg.setViewportSize({...viewport,width:w});
       await checkMenu(pg);
     }
     await pg.setViewportSize(viewport);
     await pg.locator('.home-fold summary').first().click();assert(await pg.locator('.games').isVisible());
     await pg.click('.home-fold .games a');await pg.waitForSelector('.home-reading',{state:'detached'});
     await pg.goBack();await pg.waitForSelector('.home-fold .games');assert(await pg.locator('.games').isVisible());
     await pg.click('.footer-fold summary');assert(await pg.locator('.footer-grid').isVisible());
   }
   await pg.click('.home-actions a[href="/write"]');await pg.waitForSelector('#auth-form');await delay(150);assert.equal(pg.url(),origin+'/join?next=%2Fwrite');
   await pg.goBack();await pg.waitForSelector('.home-reading');assert.equal(pg.url(),origin+'/');
   await pg.goForward();await pg.waitForSelector('#auth-form');await pg.goBack();await pg.waitForSelector('.home-reading');
   ok('Publish -> login -> Back/Forward '+width);
   for(const [layout,path] of [['rows','/poems?type=member'],['cards','/poems?cat=Love']]){
     await open(pg,path);await pg.click('button[data-layout="'+layout+'"]');
     await pg.click('#more-btn');
     const sel=layout==='rows'?'#poem-list tbody tr .catalog-title a':'#poem-list article h3 a';
     const links=pg.locator(sel);const target=links.nth(25);await target.waitFor();await target.scrollIntoViewIfNeeded();await settle(pg);
     const state=async()=>pg.evaluate(sel=>({ids:Array.from(document.querySelectorAll(sel),a=>a.getAttribute('href')),y:scrollY}),sel);
     const before=await state();assert.equal(before.ids.length,48);assert(before.y>100);
     await target.click();await pg.waitForSelector('#like-btn');await settle(pg);await pg.goBack();await pg.waitForSelector(sel);await settle(pg);
     const after=await state();
     console.log('list',layout,before.y,after.y,after.ids.length);
     assert.deepEqual(after.ids,before.ids);assert(Math.abs(before.y-after.y)<4);
     await pg.goForward();await pg.waitForSelector('#like-btn');await pg.goBack();await pg.waitForSelector(sel);await settle(pg);assert.deepEqual((await state()).ids,before.ids);
     if(layout==='rows'){
       await pg.click('[data-lang=en]');await pg.waitForSelector('html[lang=en]');await settle(pg);
       assert.deepEqual((await state()).ids,before.ids);assert.equal(await pg.inputValue('#f-lang'),'ro');
     }
     await pg.click('#more-btn');await links.nth(71).waitFor();assert.equal(await links.count(),72);
     assert((await state()).ids.every(href=>href.includes('lang=ro')));
     if(layout==='rows'){await pg.click('[data-lang=ro]');await settle(pg);}
     ok('List restored '+width+' '+layout);
   }
   await open(pg,'/poems?cat=Love');await pg.selectOption('#f-lang','en');await pg.waitForFunction(()=>document.querySelector('#poem-list .catalog-title')?.innerText.includes('A long'));
   await pg.locator('#poem-list .catalog-title a').first().click();await pg.waitForSelector('.poem-full[lang=en]');assert.equal(await pg.getAttribute('html','lang'),'ro');
   await pg.goBack();await pg.waitForSelector('#f-lang');assert.equal(await pg.inputValue('#f-lang'),'en');assert.equal(await pg.getAttribute('html','lang'),'ro');
   await pg.click('[data-lang=en]');await pg.waitForSelector('html[lang=en]');await settle(pg);assert.equal(await pg.inputValue('#f-lang'),'en');
   await open(pg,'/poem/test-8-74?lang=ro&ui=en');assert.equal(await pg.getAttribute('html','lang'),'en');assert.match(await pg.innerText('.poem-full'),/Versuri/);
   await pg.click('[data-lang=ro]');await settle(pg);assert.match(await pg.innerText('.poem-full'),/Versuri/);
   await pg.click('main a[hreflang="en"]');await pg.waitForSelector('.poem-full[lang=en]');assert.equal(await pg.getAttribute('html','lang'),'ro');
   ok('Text and UI languages independent, history and SSR '+width);
   for(const [link,label] of [['/premium','premium'],['/search?q=Eminescu','search'],['/featured','weekly'],['/poets?type=sample','samples'],['/poems?sort=featured','picks'],['/join?next=%2Fwrite','login']]){
      await open(pg,link);await snap(pg,label+'-'+width);await checkPage(pg);
      if(label==='premium'){assert.equal(await pg.locator('.prem-benefits li').count(),9);assert.match(await pg.innerText('.prem-benefits'),/YouTube/);assert.equal(await pg.locator('.prem-benefits a[href*=profile-cover]').count(),1);assert.equal(await pg.locator('.prem-benefits a[href="/poetry/contests"]').count(),1);assert.match(await pg.innerText('main'),/gratuit/)}
      if(label==='weekly')assert.equal(await pg.locator('.weekly-picks article').count(),6);
      if(label==='search')assert.equal(await pg.locator('.search-results table').first().locator('tbody tr').count(),eminescuCount);
   }
   await pg.click('.login-join a');await pg.waitForSelector('#a-sum');
   for(const [id,value] of Object.entries({'a-user':'newuser_'+width,'a-pass':testPassword,'a-pass2':testPassword,'a-email':'test@example.org','a-email2':'test@example.org','a-q':'Întrebare de test','a-ans':'Răspuns de test','a-sum':'12'}))await pg.fill('#'+id,value);
   await pg.check('#a-accept');const getForm=()=>pg.evaluate(()=>{const f=document.querySelector('#auth-form');return {start:f.dataset.shownAt,token:f.dataset.challenge,inputs:[...f.querySelectorAll('input')].map(e=>[e.id,e.value,e.checked])}});
   const filled=await getForm();
   for(const lang of ['en','ro']){await pg.click('[data-lang='+lang+']');await settle(pg);assert.deepEqual(await getForm(),filled);
    assert.equal(await pg.getAttribute('#a-pass','type'),'password');
    assert.equal(await pg.evaluate(()=>JSON.stringify([history.state,localStorage,sessionStorage]).includes('Test-Only_2026')),false);}
   await pg.fill('#a-pass2','Mismatched');await pg.click('[data-lang=en]');await settle(pg);assert.equal(await pg.evaluate(()=>document.getElementById('a-pass2').checkValidity()),false);
   await pg.fill('#a-pass2',testPassword);
   const sum=await pg.getAttribute('#auth-form','data-question');await pg.fill('#a-sum',String(sum.split('+').reduce((n,v)=>n+Number(v),0)));
   await delay(3100);await pg.click('#auth-form button[type=submit]');await pg.waitForSelector('#write-form');
   ok('Signup fields, validation, challenge, exact return to editor '+width);
   await checkMenu(pg);
   assert.deepEqual(await pg.locator('.nav-start a').evaluateAll(as=>as.map(a=>a.getAttribute('href'))),['/','/write','/','/links','/my']);
   assert.equal(await pg.innerText('#nav-signout'),'Logout');
   await pg.click('[data-lang=ro]');await pg.waitForSelector('html[lang=ro] #write-form');await settle(pg);
   await checkMenu(pg);
   assert.equal(await pg.innerText('#nav-signout'),'Ieșire');
   assert.equal(await pg.innerText('#nav-more a[href="/dictionary"]'),'Dicționar');
   if(isDebug)await pg.locator('#mainnav').screenshot({path:output+'/signed-menu-'+width+'.png'});
   await pg.click('[data-lang=en]');await pg.waitForSelector('html[lang=en] #write-form');await settle(pg);
   ok('Signed-in menu order in both languages '+width);
   await open(pg,'/premium');await pg.click('#prem-form button');await pg.waitForSelector('#prem-form',{state:'detached'});assert.match(await pg.innerText('main'),/awaiting approval/);
   await open(pg,'/poems?type=member&lang=ro');
   await pg.click('button[data-layout="rows"]');await pg.click('#more-btn');
   const links=pg.locator('#poem-list .catalog-title a');
   await links.nth(28).click();await pg.waitForSelector('#like-btn');
   await pg.click('#like-btn');await pg.waitForSelector('#like-btn.on');await pg.goBack();
   await links.nth(28).waitFor();assert.equal(await links.count(),48);
   ok('Catalog after liking a poem '+width);
   await ctx.close();
 }
 db.exec("UPDATE poems SET featured=1 WHERE slug='test-8-74'");
 const manual=await api('poems?sort=recommended&ui=ro');assert(!manual.automatic);assert.deepEqual(manual.items.map(p=>p.id),['test-8-74']);
 const ctx=await newContext();const pg=main=await ctx.newPage();await open(pg,'/featured');assert.equal(await pg.locator('.feat-poem').count(),1);assert.equal(await pg.locator('.weekly-picks').count(),0);
 ok('Editorial recommendations take precedence');
 db.close();assert.deepEqual(errors,[]);console.log('ALL CHECKS PASSED.');
})().catch(async e=>{console.error(e.message.slice(0,780),e.stack?.split('\n').slice(-4),errors);if(main && !main.isClosed()){console.log(main.url(),(await main.innerText('main').catch(()=>'' )).slice(0,220));await snap(main,'error')}process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();if(service.exitCode===null && !service.signalCode){
  const stopped=once(service,'exit');service.kill('SIGTERM');await stopped;
 }
 fs.rmSync(data,{recursive:true,force:true});});
