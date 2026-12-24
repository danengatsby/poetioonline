/* POETIO pages: home, poems, poets, write, account, search, forms, quotes, about */
(function(){
"use strict";
const {pages, api, t, tn, L, esc, enc, $, $$} = P;

/* ---------- home ---------- */
const ACTION_ICONS = {
  read:'<path d="M12 6C8.5 3.8 5 3.3 2 4v15c3.4-.7 6.7.1 10 2.2 3.3-2.1 6.6-2.9 10-2.2V4c-3-.7-6.5-.2-10 2v15"/>',
  write:'<path d="M14 5.2 18.8 10M13.2 21H22M2 21.5l4.8-1 14-14a3.4 3.4 0 0 0-4.8-4.8L2.9 15.9z"/>',
  contest:'<path d="M6.5 3h11v8a5.5 5.5 0 0 1-11 0zM6.5 5H2v2a5 5 0 0 0 4.5 5m11-7H22v2a5 5 0 0 1-4.5 5M12 17v4M7.5 22h9"/>',
  join:'<circle cx="8.5" cy="6.5" r="3.6"/><path d="M1 21v-2a7.5 7 0 0 1 15 0v2m-1-18a3.7 3.7 0 0 1 0 7.2m2.8 2.7Q23 14 23 19v2"/>',
  award:'<circle cx="12" cy="8" r="6.6"/><path d="m9.5 8 1.6 1.7L15 6m-7.7 7-2 10 6.7-3.5 6.7 3.5-2-10"/>',
  star:'<path d="m12 2 3.1 6.6 7.1 1-5.1 5 1.2 7.2L12 18.4 5.6 22 7 14.6l-5.2-5 7.1-1z"/>'
};
function homeLink(icon,href,title,description){
  return `<a class="home-link" href="${href}"><h2><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ACTION_ICONS[icon]}</svg>${t(title)}</h2><p>${t(description)}</p></a>`;
}
const banner=(href,title,sub="")=>`<h2 class="banner"><a href="${href}"><span class="banner-title">${title}</span>${sub?`<span class="banner-sub">${sub}</span>`:""}</a></h2>`;
function homeReading(poems){
  if(!poems?.length) return "";
  return `<section class="home-reading">
    <div><h2>${t("Discover more poets")}</h2><a href="#/poems?sort=new">${t("New Poems")} →</a></div>
    <ul>${poems.map(p=>`<li><a href="${P.poemHref(p)}" lang="${esc(p.lang)}">${esc(p.title)}</a>
      <span>${t("by")} <a href="#/poet/${enc(p.poet)}">${esc(p.poet_name)}</a>${p.famous?" · "+t("Classic"):""}</span></li>`).join("")}</ul>
  </section>`;
}
function refrainChart(){
  const scheme=["A₁ b A₂","a b A₁","a b A₂","a b A₁","a b A₂","a b A₁ A₂"];
  return `<div class="refrain" aria-hidden="true">
    <div class="refrain-title">✦ &nbsp;${t("How a villanelle rhymes")} &nbsp;✦</div>
    <div class="refrain-guide"><b>${t("19 lines, two rhymes")}</b>
      <strong>A₁ b A₂</strong>
      <span>${t("Two refrains take turns and come together at the end.")}</span>
      <i><b>A₁</b> ${t("First refrain")}</i><i><b>A₂</b> ${t("Second refrain")}</i>
    </div>
    <div class="refrain-table"><b>${t("Stanza")}</b><b>${t("Rhymes")}</b>
    ${scheme.map((line,i)=>`<span>${i+1}</span><strong>${line}</strong>`).join("")}</div>
  </div>`;
}
function articles(posts){
  const form=PN.forms.find(f=>f.id==="villanelle");
  const reading=[{href:"#/form/villanelle",title:t("What is a villanelle? Two refrains, nineteen lines and a final couplet"),
    by:t("The POETIO team"), art:refrainChart(), excerpt:L(form,"def")}];
  const art={"how-to-give-useful-feedback":"desk","five-forms-for-winter":"winter","welcome-to-poetio":"reader"};
  const reserved=posts.map(p=>Object.hasOwn(art,p.id)?art[p.id]:null);
  const available=["desk","winter","reader","sea"].filter(x=>!reserved.includes(x));
  for (const [i,p] of posts.entries()){
    const picture=reserved[i]||available.shift();
    reading.push({href:"#/post/"+enc(p.id),title:L(p,"title"),by:p.author_name||"POETIO",
      art:`<div aria-hidden="true" class="journal-photo journal-${picture}"></div>`, excerpt:L(p,"excerpt")});
  }
  // Start with guidance on craft and finish with the community introduction.
  const intro=reading.findIndex(x=>x.href==="#/post/welcome-to-poetio");
  if(intro>0) reading.push(...reading.splice(intro,1));
  return `${banner("/poetry/articles",t("This Week’s Featured Articles"))}
    <div class="journal-grid">${reading.map(item=>{
      const text=(item.excerpt||"").trim().split(/\n\s*\n/)[0].replace(/\s+/g," ");
      const first=text.slice(0,125);
      const stop=Math.max(first.lastIndexOf("."),first.lastIndexOf("?"),first.lastIndexOf("!"));
      const excerpt=text.length<=125?text:stop>=70?first.slice(0,stop+1):first.replace(/\s+\S*$/,"").replace(/[,.:—\s]+$/,"")+"…";
      return `<a class="journal-item" href="${item.href}">${item.art}<h3>${esc(item.title)}</h3>
        <p class="journal-by">${t("by")} ${esc(item.by)}</p>${excerpt?`<p>${esc(excerpt)}</p>`:""}</a>`;
    }).join("")}</div>`;
}
function homeMembers(members){
  if(!members.length) return `<p class="names">${t("No public member profiles yet.")}</p>`;
  const order=new Intl.Collator(P.lang,{sensitivity:"base",numeric:true});
  return `<ul class="names" role="list">${members.sort((a,b)=>order.compare(a.name,b.name)).map(m=>
    `<li><a href="#/poet/${enc(m.id)}" aria-label="${esc(m.name)}">${P.avatar(m.name,"",m.photo)}<span>${esc(m.name)}</span></a></li>`
  ).join("")}</ul>`;
}
function homeMore(h){
  const volume=h.books.find(b=>b.kind==="anthology");
  return `    <section class="side-box"><h3><a href="#/poets?type=famous">${t("Classic Poets")}</a></h3>
      ${h.famousPoets.map(poet=>`<a href="#/poet/${esc(poet.id)}">${esc(poet.name)}</a>`).join(" | ")}</section>
    <div class="side-discover">
      ${volume?`<a class="discover-volume" href="#/book/${esc(volume.id)}">
        <span class="journal-photo journal-winter" aria-hidden="true"></span>
        <strong>${esc(L(volume,"title"))}</strong><span>${t("Read the anthology")}</span></a>`:""}
      <a class="discover-poets" href="#/poets#countries">
        <strong>${t("Poets by Country")}</strong><span aria-hidden="true">${["Romania","Moldova","France","Italy","Canada","Germany"].map(P.flag).join("")}</span>
        <span>${t("Meet writers around the world")} →</span>
      </a>
    </div>`;
}
pages.home = async () => {
  const h=await api("GET","/home");
  const p=h.potd;
  return `<div class="grid home">
    <div class="home-main">
      ${PN.homeLead(p,P.lang==="ro",esc)}
      <div class="home-actions">
        ${homeLink("read","#/poems","Read Poetry","Explore poems by theme, form or language.")}
        ${homeLink("write","#/write","Publish Your Poems","Share your own verses with readers.")}
        ${homeLink("contest","#/contests","Enter a Contest","Find a theme and submit a poem.")}
        ${P.ME?homeLink("join","#/forum","Join the Conversation","Meet other poets in the forum."):homeLink("join","#/join?mode=register","Join the Community","Meet fellow poets and readers.")}
      </div>
      ${homeReading(h.newMember)}
      <div class="home-highlights">
        ${homeLink("star","#/featured","Featured Poems of the Week",h.automatic?"Discover this week’s automatic selection.":"Read this week’s selections from the editors.")}
        ${homeLink("award","#/community","Community Activity Board","Meet the poets who keep our community active.")}
      </div>
      ${h.members.length?`<section class="home-people">
        <h2><a href="#/poets?type=member">${t("POETIO Members")}</a></h2>
        ${homeMembers(h.members.slice(0,12))}
      </section>`:""}

      <details class="home-fold"><summary>${t("Poetry Fun & Games")}</summary>
      ${banner("#/tools", t("Poetry Fun & Games"))}
      <div class="games">${P.homeGames.map(([id,ic,title,desc])=>{
        const url=id==="challenge"?(h.challenge?"#/challenge/"+enc(h.challenge.id):"#/challenges"):"#/game/"+id;
        return `<section class="game-card"><h3><span aria-hidden="true">${ic}</span> ${t(title)}</h3><p>${t(desc)}</p>
          <a class="play" href="${url}" aria-label="${esc(t("Play")+" – "+t(title))}">${t("Play")}</a></section>`;
      }).join("")}</div>

      </details>
      ${h.winners.length?`${banner("#/contests",t("Recent Contest Winners"))}
      <div class="winners">${h.winners.map(w=>`<a class="winner" href="#/poem/${esc(w.id)}"><span class="trophy">🏆</span><span><b>${esc(w.title)}</b><span class="w-by">${esc(w.name)}</span><span class="w-c">${esc(L(w,"contest_title"))} · ${t("Place {n}",{n:w.place})}</span></span></a>`).join("")}</div>`:""}

      <details class="home-fold"><summary>${t("Library")}</summary>
      ${banner("#/library", t("Library"))}
      <p>${t("Browse the books and anthologies in our")} <a href="#/library">${t("Library")}</a>. ${P.ME?`<a href="#/books/new">${t("Publish a book from your poems")}</a>`:""}</p>
      ${h.books.length?`<div class="book-row">${h.books.map(b=>`<article class="book-frame">
        <a class="bf-author" href="#/poet/${esc(b.author)}">${esc(b.author_name)}</a>
        <a class="bf-cover" href="#/book/${esc(b.id)}">${P.bookCover(b)}</a>
      </article>`).join("")}</div>`:""}

      </details>
      <details class="home-fold"><summary>${t("This Week’s Featured Articles")}</summary>
      ${P.promotions(h)}
      ${articles(h.posts)}
      </details>
      <details class="home-fold"><summary>${t("Why join the Poetio community?")}</summary>
      <h2 class="plain-h">${t("Connect with Poets Worldwide")}</h2>
      <p>${t("Meet other poets through comments, contests,")} <a href="#/forum">${t("the forum")}</a> ${t("and")} <a href="#/challenges">${t("weekly challenges")}</a>. ${t("Every poem is a chance to meet new readers and exchange ideas.")}</p>

      <h2 class="plain-h why-head">${t("Why join the Poetio community?")}</h2>
      <p>${t("A free account brings readers and writers together.")}</p>
      <ul class="why">
        <li>${t("Publish your original poems, in Romanian, English or any other language")}</li>
        <li>${t("Read poems by classic and contemporary poets from around the world")}</li>
        <li>${t("Follow poets and get a feed of their new poems")}</li>
        <li>${t("Enter")} <a href="#/contests">${t("poetry contests")}</a> ${t("and")} <a href="#/challenges">${t("weekly challenges")}</a></li>
        <li>${t("Get comments and likes from other readers")}</li>
        <li>${t("Explore")} <a href="#/forms">${t("poetic forms")}</a> ${t("and use our")} <a href="#/tools">${t("writing tools")}</a></li>
        <li><a href="#/library">${t("Gather your poems into a book in the Library")}</a></li>
        <li>${t("Exchange ideas with other writers in the")} <a href="#/forum">${t("Forum")}</a></li>
      </ul>
      <h2 class="plain-h">${t("You never write alone")}</h2>
      <p>${t("Every poem deserves a reader. On POETIO your words can reach people in other countries and other languages, and you will find poets who read closely and answer honestly.")}</p>
      </details>
      ${P.ME?"":`<p><a class="btn btn-orange" href="#/join?mode=register">${t("Join Free")}</a></p>`}
    </div>
    <details class="home-fold home-feed"><summary>${t("More from the community")}</summary>
      <aside class="side" aria-busy="true">${homeMore(h)}</aside>
    </details>
  </div>`;
};

// Keep the main column usable even if the optional community feed is slow.
async function fillSidebar(premium=false){
  const side=$("#app .side[aria-busy]");
  if (!side) return;
  try {
    const sections=await P.sidebar({premium,contentOnly:true});
    if (side.isConnected) side.insertAdjacentHTML("afterbegin",sections);
  } finally { side.removeAttribute("aria-busy"); }
}
// The books and articles share one image. Load it as the first cover approaches the viewport.
let artObserver;
pages.home.after = () => {
  fillSidebar(true);
  const home=$(".grid.home");
  artObserver?.disconnect();
  if (!("IntersectionObserver" in window)) { home.classList.add("show-art"); return; }
  artObserver=new IntersectionObserver((entries,observer)=>{
    if (entries.some(entry=>entry.isIntersecting)) {
      observer.disconnect();
      home.classList.add("show-art");
    }
  },{rootMargin:"450px"});
  $$(".journal-photo,.cover-tide,.cover-frost",home).forEach(el=>artObserver.observe(el));
};

/* ---------- poem lists ---------- */
function poemsHash(o){ const u=new URLSearchParams(); Object.entries(o).forEach(([k,v])=>{ if(v&&!(k==="type"&&v==="all")&&!(k==="sort"&&v==="new"&&!o.q)) u.set(k,v); }); const s=u.toString(); return "#/poems?"+(s||"sort=new"); }   // always a list URL: bare /poems is the search page
const PAGE=24;
function readingCategories(lang){
  const topics=["ro","en"].includes(lang) ? Object.keys(PN.readingTopics) : [];
  return [...PN.categories,...topics].sort((a,b)=>P.catName(a).localeCompare(P.catName(b),P.lang));
}
const SEARCH_KEYS = ["q","mode","minl","maxl","poet","country","premium"];
function authorFilters(authors,prefix,params=new URLSearchParams()){
  const ro=P.lang==='ro';
  const select=(key,label,options)=>{
    const value=params.get(key)||"";
    if(value&&!options.some(([k])=>k===value))options.push([value,value]);
    return `<select id="${prefix}-${key}" aria-label="${label}"><option value="">${label}</option>${options.map(([k,n])=>`<option value="${esc(k)}"${k===value?' selected':''}>${esc(n)}</option>`).join("")}</select>`;
  };
  const countries=[...new Set(authors.map(x=>x.country).filter(Boolean))].map(k=>[k,P.countryName(k)]).sort((a,b)=>a[1].localeCompare(b[1],P.lang));
  return select('poet',ro?'Toți autorii':'All poets',authors.map(x=>[x.slug,x.name]))+select('country',ro?'Toate țările':'All countries',countries);
}
function poemQuery(params, offset){
  const o={type:params.get("type")||"all",cat:params.get("cat")||"",form:params.get("form")||"",lang:params.get("lang")||"",sort:params.get("sort")||(params.get("q")?"relevance":"chronological"),limit:PAGE,offset};
  if(params.get("following")) o.following=1;
  SEARCH_KEYS.forEach(k=>{ if(params.get(k)) o[k]=params.get(k); });
  return new URLSearchParams(o);
}
const LIST_KEYS = ["type","cat","form","lang","sort","following",...SEARCH_KEYS];
/* Keep the same set of results when switching between table and excerpts. */
let showRows=true;
function poemRows(items){
  return items.map(p=>`<tr>
    <td class="catalog-pm">${P.premiumBadge(p.poet_premium)}</td>
    <td class="catalog-title"><a href="${P.poemHref(p)}" lang="${esc(p.lang)}">${esc(p.title)}</a>
      ${p.featured?`<span class="badge-featured" title="${esc(t("Recommended"))}">✦</span>`:""}</td>
    <td class="catalog-views"><span class="compact-label">${t("Views")} </span>${Number(p.views)||0}</td>
    <td class="catalog-writer"><a href="#/poet/${esc(p.poet)}">${esc(p.poet_name)}</a>${P.sampleBadge(p.poet_sample)}</td>
    <td class="catalog-cats">${(p.categories?.length?p.categories:[p.category]).map(c=>`<a href="#/poems?cat=${enc(c)}">${esc(P.catName(c))}</a>`).join(", ")}</td>
    <td class="catalog-talk"><a href="${P.poemHref(p)}#comments" aria-label="${esc(t("Comments"))} (${p.comments})"><svg aria-hidden="true" viewBox="0 0 20 18" width="16" height="15"><path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" d="M5 13C0 10 0 5 5 2.5c4-2 10-1 12 2s1 7-3 8.5c-1.6.7-3.6.9-5 .7L4 17z"/></svg> ${p.comments}</a></td>
  </tr>`).join("");
}
function poemTable(items){
  return `<div class="catalog-wrap"><table class="catalog" aria-label="${esc(t("Poems"))}"><thead><tr>
    <th scope="col" class="catalog-pm"><abbr title="${esc(t("Premium"))}">PM</abbr></th>
    <th scope="col">${t("Poem Title")}</th><th scope="col" class="catalog-views">${t("Views")}</th>
    <th scope="col">${t("Poet")}</th><th scope="col">${t("Categories")}</th>
    <th scope="col" class="catalog-talk"><span class="sr-only">${t("Comments")}</span></th>
  </tr></thead><tbody>${poemRows(items)}</tbody></table></div>`;
}
const catalogContent=(items,rows)=>rows?poemTable(items):`<div class="cards">${items.map(p=>P.poemCard(p)).join("")}</div>`;
pages.poems = async (params, sub, arg, view={}) => {
  if(!LIST_KEYS.some(k=>params.has(k))) return poemsHub();   // bare /poems: the search page with topics
  // Keep the original text language for later pages even after the menus change.
  if(view.textLang && !params.get("poet") && !params.get("country")) params.set("lang",view.textLang);
  view.textLang=params.get("lang") || P.lang;
  const type=params.get("type")||"all", cat=params.get("cat")||"", form=params.get("form")||"", lang=params.get("lang")||"", sort=params.get("sort")||(params.get("q")?"relevance":"new"), following=!!params.get("following");
  const extra={}; SEARCH_KEYS.forEach(k=>{ if(params.get(k)) extra[k]=params.get(k); });
  if(following&&!P.ME) return P.needLogin("/poems?following=1");
  const [r, side, directory] = await Promise.all([view.catalog || api("GET","/poems?"+poemQuery(params,0)), P.sidebar(),api("GET","/poem-authors")]);
  view.catalog=r;
  view.rows??=showRows;
  const tab=(k,l)=>`<a href="${poemsHash({type,cat,form,lang,sort:k,...extra})}" class="${sort===k&&!following?"active":""}">${l}</a>`;
  const SORT_NAMES={short:"Shortest first",long:"Longest first",title:"Title A–Z",random:"Random"};
  const searched = extra.q||extra.minl||extra.maxl||SORT_NAMES[sort];
  const summary = searched ? [extra.q?t("words: “{q}” ({mode})",{q:extra.q,mode:t(extra.mode==="exact"?"exact phrase":extra.mode==="any"?"any word":"all words")}):"",
      extra.minl?t("at least {n} lines",{n:extra.minl}):"", extra.maxl?t("at most {n} lines",{n:extra.maxl}):"", SORT_NAMES[sort]?t(SORT_NAMES[sort]):""].filter(Boolean).join(" · ") : "";
  const newList = lang!=="all" && params.get("sort")==="new" && !following && !cat && !form && !extra.q && !extra.poet && !extra.country && !extra.minl && !extra.maxl && type==="all";
  const title = newList ? t("New Poems") : following ? t("Poems from poets you follow") : extra.q ? t("Poems matching “{q}”",{q:extra.q}) : sort==="random" ? t("Random Poems") : cat ? t("{cat} Poems",{cat:P.catName(cat)}) : form ? t("{form} Poems",{form:P.formName(form)}) : type==="famous" ? t("Classic Poems") : t("Poems");
  const modeButton = (table,label) => `<button type="button" data-layout="${table?"rows":"cards"}" aria-pressed="${table===view.rows}">${t(label)}</button>`;
  return `<div class="grid"><div class="poem-index">
    <div class="breadcrumb-box"><a href="#/">${t("Home")}</a> » <a href="#/poems">${t("Poems")}</a></div>
    <h1>${title}</h1>
    <p>${newList?(P.lang==='ro'?'Ultima poezie a fiecărui membru, maximum 200 de autori.':'The newest poem from each member, up to 200 poets.'):t("Read classic poems and new work from our members. Like, comment and share the ones that move you.")} <a href="#/top/new">${t("Top New Poems")}</a> · <a href="#/top/all-time">${t("Top Member Poems")}</a></p>
    ${newList?`<a href="/poems?sort=new${extra.premium?'':'&premium=1'}${lang?'&lang='+enc(lang):''}">${extra.premium?t("All poems"):(P.lang==='ro'?'Doar autori Premium':'Premium poets only')}</a>`:''}
    ${searched?`<p class="search-sum">${summary} · <a href="#/poems">${t("New search")}</a></p>`:""}
    ${r.automatic?`<p class="selection-note">${t("Automatic weekly selection. One poem per poet.")} <a href="#/featured">${t("See the full selection")}</a></p>`:""}
    <div class="tabs">${extra.q?tab("relevance",t("Relevance")):""}${tab("new",t("New"))}${tab("featured","✦ "+t("Recommended"))}${tab("liked",t("Most Liked"))}${tab("views",t("Most Read"))}${P.ME?`<a href="#/poems?following=1" class="${following?"active":""}">${t("Following")}</a>`:""}</div>
    ${following?"":`<div class="filters">
      <select id="f-type" aria-label="${esc(t("Type"))}"><option value="all">${t("All poems")}</option><option value="member" ${type==="member"?"selected":""}>${t("Member poems")}</option><option value="famous" ${type==="famous"?"selected":""}>${t("Classic poems")}</option></select>
      <select id="f-cat" aria-label="${esc(t("Category"))}"><option value="">${t("All categories")}</option>${readingCategories(view.textLang).map(c=>`<option value="${esc(c)}" ${c===cat?"selected":""}>${esc(P.catName(c))}</option>`).join("")}</select>
      <select id="f-form" aria-label="${esc(t("Form"))}"><option value="">${t("All forms")}</option>${PN.forms.map(f=>`<option value="${esc(f.name)}" ${f.name===form?"selected":""}>${esc(L(f,"name"))}</option>`).join("")}</select>
      ${authorFilters(directory.authors,'f',params)}
      <select id="f-maxl" aria-label="${P.lang==='ro'?'Lungime maximă':'Maximum lines'}"><option value="">${P.lang==='ro'?'Orice lungime':'Any length'}</option>${[...new Set(['4','8','14','20','30','50',extra.maxl].filter(Boolean))].map(n=>`<option value="${esc(n)}" ${n===extra.maxl?'selected':''}>≤ ${esc(n)} ${P.lang==='ro'?'versuri':'lines'}</option>`).join('')}</select>
      <select id="f-lang" aria-label="${esc(t("Language"))}"><option value="all" ${lang==="all"||(!lang&&(extra.poet||extra.country))?'selected':''}>${P.lang==='ro'?'Toate limbile':'All languages'}</option>${PN.langs.map(l=>`<option value="${l}" ${l===(lang||(extra.poet||extra.country?'':P.lang))?"selected":""}>${esc(P.langName(l))}</option>`).join("")}</select>
    </div>`}
    ${r.items.length?`<div class="catalog-controls"><strong id="catalog-count">${tn(r.total,"{n} poem","{n} poems")}</strong>
      <span role="group" aria-label="${esc(t("Display"))}">${modeButton(true,"List")}${modeButton(false,"Excerpts")}</span></div>
      <div id="poem-list">${catalogContent(r.items,view.rows)}</div>
      ${r.total>r.items.length?`<p class="center"><button class="btn-ghost" id="more-btn" data-offset="${r.items.length}">${t("Load more poems")}</button></p>`:""}`
      :`<div class="empty card">${following?t("Poets you follow haven't posted yet. Discover poets on the Poets page."):t("No poems match these filters yet.")} <a href="#/write">${t("Write one?")}</a></div>`}
  </div>${side}</div>`;
};
pages.poems.after = (params, sub, arg, view) => {
  const ps=$("#poem-search");
  if(ps){
    const fields=$$("select,input[type=search]",ps);
    const saveSearch=()=>{
      view.search={type:ps.elements["ps-type"].value};
      for(const field of fields) view.search[field.id]=field.value;
    };
    if(view.search){
      ps.elements["ps-type"].value=view.search.type;
      for(const field of fields) field.value=view.search[field.id];
    }
    const adjustTopics=()=>{
      const supported=["ro","en"].includes($("#ps-lang").value);
      const cat=$("#ps-cat");
      if(!supported && Object.hasOwn(PN.readingTopics,cat.value)) cat.value="";
      for(const opt of cat.options) if(Object.hasOwn(PN.readingTopics,opt.value)) opt.disabled=opt.hidden=!supported;
    };
    adjustTopics();
    $("#ps-lang").onchange=adjustTopics;
    ps.oninput=ps.onchange=saveSearch;
    ps.onsubmit=e=>{
      e.preventDefault();
      saveSearch();
      const q=new URLSearchParams({type:view.search.type});
      for(const field of fields){
        const key=field.id.slice(3), value=field.value.trim();
        if(!value || (key==="sort" && value==="relevance") || (key==="mode" && (value==="all" || !$("#ps-q").value.trim()))) continue;
        q.set(key,value);
      }
      P.go("/poems?"+q);
    };
    return;
  }
  const extra={}; SEARCH_KEYS.forEach(k=>{ if(params.get(k)) extra[k]=params.get(k); });
  const go=e=>{
    for(const key of ['poet','country','maxl']) extra[key]=$("#f-"+key).value;
    if(e.target.id==='f-type' && e.target.value==='famous')delete extra.premium;
    const lang=$("#f-lang").value, cat=$("#f-cat").value;
    P.go(poemsHash({type:$("#f-type").value,cat:readingCategories(lang).includes(cat)?cat:"",form:$("#f-form").value,
      lang,sort:params.get("sort")||(params.get("q")?"relevance":"new"),...extra}));
  };
  ["#f-type","#f-cat","#f-form","#f-lang","#f-poet","#f-country","#f-maxl"].forEach(s=>{ const el=$(s); if(el) el.addEventListener("change",go); });
  const list=$("#poem-list"), loaded=view.catalog?.items, modes=$$(".catalog-controls button");
  if(params.get('sort')==='new'&&!params.get('poet')&&!params.get('country')&&!params.get('cat')&&!params.get('form')&&(!params.get('type')||params.get('type')==='all')){
    const marker=$('#app h1');
    const refresh=()=>{
      if(!marker?.isConnected)return;
      if(document.hidden||loaded.length>PAGE||document.activeElement?.matches('input,textarea,select'))setTimeout(refresh,300000);
      else P.route({keepScroll:true});
    };
    setTimeout(refresh,300000);
  }
  if(!list) return;
  modes.forEach(b=>b.onclick=()=>{
    view.rows=showRows=b.dataset.layout==="rows";
    modes.forEach(m=>m.setAttribute("aria-pressed",String(m===b)));
    list.innerHTML=catalogContent(loaded,view.rows);
  });
  const more=$("#more-btn");
  if(more) more.onclick=async()=>{
    P.busy(more,true);
    try{ const off=+more.dataset.offset; const r=await api("GET","/poems?"+poemQuery(params,off));
      if(!more.isConnected) return;
      loaded.push(...r.items);
      const table=$("tbody",list);
      if(table) table.insertAdjacentHTML("beforeend",poemRows(r.items));
      else $(".cards",list).insertAdjacentHTML("beforeend",r.items.map(p=>P.poemCard(p)).join(""));
      more.dataset.offset=off+r.items.length; if(off+r.items.length>=r.total) more.remove();
    }catch(e){ P.toast(e.message); } finally{ P.busy(more,false); }
  };
};

/* ---------- poems hub (/poems): search box, poem types, related pages ---------- */
function collectionGrid(items){
  return `<div class="type-grid">${items.sort((a,b)=>a.label.localeCompare(b.label,P.lang)).map(item=>
    `<a class="type-tile" href="${item.href}"><span class="tt-label">${esc(item.label.toLowerCase())}</span><img class="tt-art" src="/images/poems-${item.art}.webp" width="370" height="240" alt="" loading="lazy" decoding="async"></a>`
  ).join("")}</div>`;
}
async function poemDiscovery(){
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),3000);
  const optional=path=>api("GET",path,undefined,controller.signal).catch(()=>null);
  const [books,places]=await Promise.all([optional("/books?kind=anthology"),optional("/poet-countries")]);
  clearTimeout(timeout);
  const volumes=(books?.items||[]).filter(b=>!b.sample && b.poems).slice(0,3);
  const countries=Object.entries(places?.countries||{}).sort((a,b)=>b[1]-a[1]).slice(0,6);
  return P.poemPromos(volumes,countries,true);
}
P.poemPromos = (volumes=[],countries=[],more=false) => `<div class="poem-discover">
    <section>
      <a class="poem-promo anthologies" href="#/library?kind=anthology"><img src="/images/poems-anthologies.webp" alt="" width="370" height="240"><strong>${t("Anthologies")}</strong></a>
      ${volumes.map(b=>`<a href="#/book/${enc(b.id)}">${esc(L(b,"title"))}</a>`).join("")}
      ${more?`<a class="promo-more" href="#/library?kind=anthology">${t("All anthologies")} →</a>`:""}
    </section>
    <section>
      <a class="poem-promo countries" href="#/poets#countries"><strong>${t("Poets by Country")}</strong><img src="/images/poems-countries.webp" alt="" width="370" height="240" loading="lazy"></a>
      ${countries.map(([name])=>`<a href="#/poets?type=member&country=${enc(name)}">${esc(P.countryName(name))}</a>`).join("")}
      ${more?`<a class="promo-more" href="#/poets#countries">${t("All countries")} →</a>`:""}
    </section>
  </div>`;
const LEN_MIN=[1,4,8,10,14,20,30,50], LEN_MAX=[4,8,10,14,20,30,50,100];
const SORT_OPTS=[["relevance","Relevance"],["new","Newest first"],["liked","Most liked"],["views","Most read"],["short","Shortest first"],["long","Longest first"],["title","Title A–Z"],["random","Random"]];
async function poemsHub(){
  const lang=P.lang;
  const [catalog, side, directory] = await Promise.all([
    api("GET","/poem-collections?lang="+lang), P.sidebar({premium:true,discovery:poemDiscovery()}),api("GET","/poem-authors")
  ]);
  const categories=readingCategories(lang);
  const available=categories.filter(c=>catalog.categories.includes(c));
  const cat=c=>`<a href="#/poems?cat=${enc(c)}&lang=${lang}">${esc(P.catName(c).toLowerCase())}</a>`;
  const bcat=c=>`<b><a href="#/poems?cat=${enc(c)}&lang=${lang}">${esc(t("{cat} poems",{cat:P.catName(c).toLowerCase()}))}</a></b>`;
  const tiles=available.map(c=>({label:P.catName(c),href:"#/poems?cat="+enc(c)+"&lang="+lang,art:c.toLowerCase()}));
  const guides=PN.forms.map(f=>({label:L(f,"name"),href:"#/form/"+f.id,art:f.id}));
  for(const f of PN.forms) if(catalog.forms.includes(f.name))
    tiles.push({label:L(f,"name"),href:"#/poems?form="+enc(f.name)+"&lang="+lang,art:f.id});
  const opt=(v,l,sel)=>`<option value="${esc(v)}"${sel?" selected":""}>${esc(l)}</option>`;
  return `<div class="grid"><div class="poems-hub">
    <div class="breadcrumb-box"><a href="#/">${t("Home")}</a> » ${t("Poems")}</div>
    <h1>${t("Poems by Form, Theme & Occasion | Read & Share Poems on POETIO")}</h1>
    <p><a href="/my/unread">${t("Unread poems")}</a> · <a href="/explore/forms">${t("Poets by form")}</a></p>
    <p>${t("Search {poems} by form, theme, length, language or keyword. The collection includes {classics} and examples marked as samples.",{poems:tn(catalog.total,"{n} poem","{n} poems"),classics:tn(catalog.classics,"{n} classic poem","{n} classic poems")})} <a href="#/forms">${t("What is a poetic form?")}</a></p>
    <p>${t("Poems on themes such as")} ${["Love","Family","Nature","Friendship","Loss","Hope"].map(cat).join(", ")}, ${t("in forms such as")} <a href="#/form/sonnet">${esc(P.formName("Sonnet"))}</a>, <a href="#/form/haiku">${esc(P.formName("Haiku"))}</a> ${t("or")} <a href="#/form/free-verse">${esc(P.formName("Free Verse"))}</a>. ${t("Read short, long, recommended and classic poems on every")} <a href="#types">${t("topic")}</a>.</p>
    <h2 id="search">${t("Poem Search Engine")}</h2>
    <form id="poem-search" class="psearch">
      <div class="ps-head"><b>${t("Search:")}</b>
        <label class="inline"><input type="radio" name="ps-type" value="all" checked> ${t("All poems")}</label>
        <label class="inline"><input type="radio" name="ps-type" value="member"> ${t("Member poems")}</label>
        <label class="inline"><input type="radio" name="ps-type" value="famous"> ${t("Classic poems")}</label></div>
      <div class="ps-row">
        <label>${t("Min length:")} <select id="ps-minl">${opt("",t("Any"))}${LEN_MIN.map(n=>opt(n,tn(n,"{n} line","{n} lines"))).join("")}</select></label>
        <label>${t("Max length:")} <select id="ps-maxl">${opt("",t("Any"))}${LEN_MAX.map(n=>opt(n,tn(n,"{n} line","{n} lines"))).join("")}</select></label>
        <label>${t("Sort order:")} <select id="ps-sort">${SORT_OPTS.map(([v,l])=>opt(v,t(l))).join("")}</select></label></div>
      <div class="ps-row">
        <label>${t("Form:")} <select id="ps-form">${opt("",t("All forms"))}${PN.forms.map(f=>opt(f.name,L(f,"name"))).join("")}</select></label>
        <label>${t("Category:")} <select id="ps-cat">${opt("",t("All categories"))}${categories.map(c=>opt(c,P.catName(c))).join("")}</select></label>

        <label>${t("Language:")} <select id="ps-lang"><option value="all">${lang==='ro'?'Toate limbile':'All languages'}</option>${PN.langs.map(l=>opt(l,P.langName(l),l===P.lang)).join("")}</select></label></div>
      <div class="ps-row">${authorFilters(directory.authors,'ps')}</div>
      <div class="ps-row">
        <label>${t("Search words:")} <input id="ps-q" type="search" maxlength="100"></label>
        <select id="ps-mode" aria-label="${esc(t("How to match the words"))}">${opt("all",t("All words"))}${opt("any",t("Any word"))}${opt("exact",t("Exact phrase"))}</select>
        <button class="btn-post ps-go">${t("Search")}</button></div>
    </form>
    ${tiles.length?`<h2 id="types">${t("Popular Types of Poems")}</h2>
    <p class="gallery-intro">${t("Read poems by theme or form.")} <a href="#form-guides">${t("See the guides")}</a></p>
    ${collectionGrid(tiles)}`:""}
    <h2 id="form-guides">${t("Guides to Poetic Forms")}</h2>
    <p class="gallery-intro">${t("Definitions, rules and examples for each form.")}</p>
    ${collectionGrid(guides)}
    <h2>${t("Explore Poems for Every Emotion, Occasion, Style and Stage of Life")}</h2>
    <p>${t("Whether you are looking for a poem to comfort, celebrate, or simply enjoy, you are in the right place. Poetry can say what ordinary conversation often cannot, and every poem here offers a different voice: from classics read for two centuries to poems published by our members this week.")}</p>
    <p>${t("Browse")} ${PN.categories.filter(c=>available.includes(c)).map(bcat).join(", ")}. ${t("Members write in Romanian, English and many other languages, and new poems are added every day.")}</p>
    <p>${t("The collection also covers the major")} <a href="#/forms"><b>${t("poetic forms")}</b></a>: ${t("sonnets, villanelles, ballads, odes, elegies and ghazals, as well as haiku, tanka and free verse. If you are learning to write, reading the same form in different hands is one of the best ways to understand rhyme, rhythm, metre and imagery.")}</p>
    <p>${t("Students, teachers and readers can use it to compare styles, discover classic poets and find examples for class; writers come for a prompt, a form to try, or a reminder of how other poets put feelings into words.")}</p>
    <h2>${t("Related Pages")}</h2>
    <ul class="related">${[["#/poets?type=famous","Classic Poets by Country"],["#types","Poem Topics"],["#/poems?type=member","New Poems"],["#/poems?sort=random","Random Poems"],["#/poems?type=famous","Classic Poems"],["#/featured","Recommended Poems"],["#/poems?sort=liked","Most Liked Poems"],["#/poems?maxl=8&sort=short","Short Poems"],["#/poems?minl=30&sort=long","Long Poems"],["#/poems?cat=Love","Love Poems"],["#/poems?cat=Loss","Poems about Loss"],["#/forms","Poetic Forms"],["#/tools/prompts","Writing Prompts"]].map(([h,l])=>`<li><a href="${h}">${t(l)}</a></li>`).join("")}</ul>
  </div>${side}</div>`;
}
/* ---------- single poem ---------- */
pages.poem = async (params, id) => {
  const lang=params.get("lang");
  const d = await api("GET","/poems/"+enc(id)+(["ro","en"].includes(lang)?"?lang="+lang:""));
  const p=d.poem, poet=d.poet;
  const entered=[...d.contests.map(c=>`<a href="#/contest/${esc(c.id)}">${esc(L(c,"title"))}</a>`),...d.challenges.map(c=>`<a href="#/challenge/${c.id}">${esc(L(c,"title"))}</a>`)];
  return `<div class="grid"><div>
    <div class="breadcrumb"><a href="#/poems">${t("Poems")}</a> › <a href="#/poems?cat=${enc(p.category)}&lang=${enc(p.lang)}">${esc(P.catName(p.category))}</a></div>
    <article class="card">
      <div class="poem-head"><h1 lang="${esc(p.lang)}">${esc(p.title)}${p.featured?` <span class="badge-featured" title="${esc(t("Recommended"))}">✦</span>`:""}</h1>
        <div class="byline">${P.avatar(poet.name)}<div><a href="#/poet/${esc(poet.id)}"><b>${esc(poet.name)}</b></a>${P.premiumBadge(poet.premium)}${P.sampleBadge(poet.sample)}<div class="small muted">${poet.famous?esc(poet.years):t("Posted {date}",{date:P.fmtDate(p.date)})}</div></div></div>
      </div>
      ${p.external_text
        ? `<div class="external-poem-card"><h2>${t("Full poem")}</h2><p>${t("The complete poem is available from the original source.")}</p>${p.source_url?`<a class="btn btn-sm" href="${esc(p.source_url)}" target="_blank" rel="noopener noreferrer">${t("Read the full poem")} ↗</a>`:""}</div>`
        : `<div class="poem-full" lang="${esc(p.lang)}">${P.poemHtml(p.body)}</div>`}
      ${P.artPanel("poem",p.id,p.art,p.mine,d.canModerate,p.selected)}
      ${p.audio||p.mine?`<section class="pt-audio">
        ${p.audio?`<audio controls preload="none" aria-label="${P.lang==='ro'?'Recitare':'Poem reading'}" src="/api/recordings/${enc(id)}"></audio>`:''}
        ${p.mine?`<details><summary>${P.lang==='ro'?'Recitarea mea':'My reading'}</summary>
          <form id="recording"><label>${P.lang==='ro'?'Fișier MP3 propriu, maximum 4 MB și 5 minute. Se publică lângă poezie.':'Your MP3, up to 4 MB and 5 minutes. It will be public on this poem.'}
          <input type="file" accept=".mp3,audio/mpeg" required></label>
          <button>${P.lang==='ro'?(p.audio?'Înlocuiește recitarea':'Publică recitarea'):(p.audio?'Replace audio':'Publish audio')}</button>
          <output role="status"></output></form></details>`:''}
        ${p.audio&&(p.mine||d.canModerate)?`<button class="btn-ghost btn-sm" id="remove-audio">${P.lang==='ro'?'Șterge recitarea':'Remove recording'}</button>`:''}</section>`:''}
      ${p.analysis||''}
      ${p.source_url?`<p class="small"><a href="${esc(p.source_url)}">${P.lang==="ro"?"Sursa textului":"Text source"}</a></p>`:""}
      ${p.bilingual?`<p class="small muted"><a href="/poem/${enc(p.id)}?lang=${p.lang==="ro"?"en":"ro"}" hreflang="${p.lang==="ro"?"en":"ro"}">${p.lang==="ro"?t("Read the English original"):t("Read the Romanian translation")}</a></p>`:""}
      ${p.notes?`<section class="poem-notes"><h3>${t("Notes from the poet")}</h3>${P.paras(p.notes)}</section>`:""}
      ${p.keywords.length?`<p class="kw small">${t("Keywords:")} ${p.keywords.map(k=>`<a href="#/search?q=${enc(k)}">${esc(k)}</a>`).join(", ")}</p>`:""}
      <div class="meta">${p.categories.map(c=>`<a class="tag" href="#/poems?cat=${enc(c)}&lang=${enc(p.lang)}">${esc(P.catName(c))}</a>`).join("")}<a class="tag" href="#/form/${esc(P.formSlug(p.form))}">${esc(P.formName(p.form))}</a><a class="tag" href="#/poems?lang=${esc(p.lang)}">${esc(P.langName(p.lang))}</a>${poet.famous?`<span class="small">${t("Public domain")}</span>`:`<span class="small">© ${esc(poet.name)}</span>`}<span class="small">👁 ${p.views}</span></div>
      ${entered.length?`<p class="small">🏆 ${t("Entered in")} ${entered.join(", ")}</p>`:""}
      ${d.books.length?`<p class="small">📚 ${t("Included in")} ${d.books.map(b=>`<a href="#/book/${esc(b.id)}">${esc(L(b,"title"))}</a>`).join(", ")}</p>`:""}
      <div class="actions">
        <button class="like ${p.liked?"on":""}" id="like-btn">♥ ${p.liked?t("Liked"):t("Like")} · <span id="like-n">${p.likes}</span></button>
        <button class="btn-ghost" id="print-btn">🖨 ${t("Print")}</button>
        ${P.ME&&!p.mine&&!p.poet_sample?`<a class="btn btn-ghost" href="/my/unread">${t("Unread poems")}</a>`:""}
        ${p.mine?`<a class="btn btn-ghost" href="#/write?edit=${esc(p.id)}">✎ ${t("Edit")}</a>`:""}
        ${p.mine?`<a class="btn btn-ghost" href="/poetry/anthology?poem=${enc(p.id)}">${P.lang==='ro'?'Propune în antologie':'Submit to anthology'}</a>`:''}
        ${p.mine||d.canModerate?`<button class="btn-ghost" id="del-btn">🗑 ${t("Delete")}</button>`:""}
        ${d.canModerate&&!p.poet_sample&&!p.famous?`<button class="btn-ghost" id="feat-btn" data-on="${p.featured?0:1}">✦ ${p.featured?t("Remove from recommended"):t("Recommend")}</button>`:""}
        ${P.ME&&!p.mine?`<button class="btn-ghost report-btn" data-kind="poem" data-target="${esc(p.id)}">⚑ ${t("Report")}</button>`:""}
      </div>
      ${P.shareLinks("/poem/"+enc(p.id),p.title+" – "+poet.name,p.bilingual ? p.lang : false)}
      <h3>${t("Comments")} (${d.comments.length})</h3>
      ${P.commentsBlock(d.comments,{canPost:!!P.ME,next:P.here(),delPath:"/comments/",reportKind:"comment",closed:!!d.commentsOff&&!(P.ME&&(P.ME.id===d.poet.id||d.canModerate))})}
    </article>
  </div><aside class="side stack">
    <div class="card"><h3>${t("About the poet")}</h3><div class="byline">${P.avatar(poet.name)}<a href="#/poet/${esc(poet.id)}"><b>${esc(poet.name)}</b></a></div><p class="small">${esc(L(poet,"bio"))}</p><p class="small muted">${tn(poet.poems,"{n} poem","{n} poems")}</p></div>
    ${d.related.length?`<div class="card"><h3>${t("More poems")}</h3>${d.related.map(P.poemRow).join("")}</div>`:""}
  </aside></div>`;
};
pages.poem.after = (params, id) => {
  P.setupArt();
  if(P.ME && $(".poem-full")) api("POST","/me/reads/"+enc(id),{}).catch(()=>{});
  const rec=$('#recording'),discard=$('#remove-audio'),record='/me/recordings/'+enc(id);
  if(rec)rec.onsubmit=async e=>{
    e.preventDefault();
    const file=$('input',rec).files[0], out=$('output',rec),btn=$('button',rec);
    if(!file||btn.disabled)return;
    if(file.size>4194304){out.textContent=P.lang==='ro'?'Fișierul depășește 4 MB.':'File exceeds 4 MB.';return}
    const member=P.ME?.id;
    btn.disabled=true;out.textContent=P.lang==='ro'?'Se încarcă…':'Uploading…';
    try{
      const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(file)});
      if(!rec.isConnected||member!==P.ME?.id)return;
      await api('POST',record,{mp3:data.split(',')[1]});
      if(rec.isConnected)P.route({keepScroll:true});
    }catch(error){out.textContent=error.message}finally{btn.disabled=false}
  };
  if(discard)discard.onclick=()=>P.confirmDo(P.lang==='ro'?'Ștergi această recitare?':'Remove this recording?',async()=>{
    await api('DELETE',record);if(discard.isConnected)P.route({keepScroll:true});
  });
  const like=$("#like-btn");
  like.onclick=async()=>{
    if(!P.ME){ location.hash=P.loginLink(P.here()); return; }
    P.busy(like,true);
    try{ const r=await api("POST",`/poems/${enc(id)}/like`); like.classList.toggle("on",r.liked); like.innerHTML=`♥ ${r.liked?t("Liked"):t("Like")} · <span id="like-n">${r.likes}</span>`; P.updateLike(id,r); }
    catch(e){ P.toast(e.message); } finally{ P.busy(like,false); }
  };
  $("#print-btn").onclick=()=>window.print();
  const del=$("#del-btn");
  if(del) del.onclick=()=>P.confirmDo(t("Delete this poem? This cannot be undone."), async()=>{ await api("DELETE","/poems/"+enc(id)); P.invalidate(); P.toast(t("Poem deleted")); location.hash="#/poems"; });
  const feat=$("#feat-btn");
  if(feat) feat.onclick=async()=>{ try{ const on=feat.dataset.on==="1"; await api("PUT","/admin/poems/"+enc(id),{featured:on}); P.invalidate(); P.route({keepScroll:true}); }catch(e){ P.toast(e.message); } };
  P.bindComments(`/poems/${enc(id)}/comments`);
};

/* ---------- poets ---------- */
pages.poets = async (params) => {
  if(!["type","country","sort","q"].some(k=>params.has(k))) return poetsHub();   // bare /poets: the poets hub
  const type=params.get("type")||"all", country=params.get("country")||"", sort=POET_SORTS[params.get("sort")]?params.get("sort"):"", search=(params.get("q")||"").trim();
  const page=Math.max(1, parseInt(params.get("page"),10)||1);
  const q=new URLSearchParams({type}); if(country) q.set("country",country); if(sort) q.set("sort",sort); if(search) q.set("q",search);
  const famousOnly=type==="famous";
  const [r,side]=await Promise.all([api("GET",`/poets?${q}&limit=${famousOnly?300:POETS_PAGE}&offset=${famousOnly?0:(page-1)*POETS_PAGE}`), P.sidebar()]);
  const pagesN=famousOnly?1:Math.max(1, Math.ceil(r.total/POETS_PAGE));
  if(page>pagesN&&r.total&&!famousOnly) return P.redirect("/poets?"+q);
  const href=n=>"#/poets?"+q+(n>1?"&page="+n:"");
  const pager=()=>{ if(pagesN<2) return "";
    const from=Math.max(1,Math.min(page-2,pagesN-4)), to=Math.min(pagesN,from+4), nums=[];
    for(let i=from;i<=to;i++) nums.push(i===page?`<span class="gp-cur" aria-current="page">${i}</span>`:`<a class="gp" href="${href(i)}">${i}</a>`);
    return `<nav class="green-pager" aria-label="${esc(t("Pages"))}">${page>1?`<a class="gp" href="${href(page-1)}">${t("Previous")}</a>`:""}${nums.join("")}${to<pagesN?`<a class="gp" href="${href(Math.min(pagesN,to+1))}">…</a>`:""}${page<pagesN?`<a class="gp" href="${href(page+1)}">${t("Next")}</a>`:""}</nav>`; };
  const plain=!country&&!sort&&!search;
  const tab=(k,l)=>`<a href="#/poets?type=${k}" class="${plain&&type===k?"active":""}">${l}</a>`;
  const title = type==="famous" && plain ? t("Classic Poets") : type==="sample" ? t("Sample accounts") : search ? P.tText("Poets matching “{q}”",{q:search}) : country ? `${type==="famous"?t("Classic Poets"):type==="member"?t("Member Poets"):t("Poets")} – ${P.countryName(country)}` : sort ? t(POET_SORTS[sort]) : t("Poets");
  return `<div class="grid"><div class="section-main"><h1>${esc(title)}</h1>
  <nav class="member-nav"><a href="/resources/new-poets">${P.lang==="ro"?"Cei mai buni poeți noi":"Best new poets"}</a><a href="/resources#reading">${P.lang==="ro"?"Colecții de autori":"Poet collections"}</a></nav>
  ${type==="famous"?(P.exploreLinks?.()||""):""}
  ${type==="sample"?`<p class="notice">${t("These example profiles were created by POETIO to demonstrate the site.")}</p>`:`<p class="muted">${t("Discover classic poets and the members writing today.")}</p>`}
  <div class="tabs">${tab("all",t("All Poets"))}${tab("member",t("Member Poets"))}<a href="#/poets?type=member&sort=new" class="${sort==="new"&&!country&&!search?"active":""}">${t("New Poets")}</a>${tab("famous",t("Classic Poets"))}${tab("sample",t("Sample accounts"))}</div>
  ${r.total>POETS_PAGE?`<p class="small muted">${t("Page {n} of {total}",{n:page,total:pagesN})}</p>`:""}
  ${type==="famous"
    ? `<div class="table-wrap"><table class="data famous-poets-table"><thead><tr><th class="num">${t("No.")}</th><th>${t("Period")}</th><th>${t("Poet")}</th><th>${t("Country")}</th><th>${t("Top poems")}</th></tr></thead><tbody>
      ${r.items.map((p,i)=>`<tr><td class="num famous-poets-number">${i+1}</td><td class="nowrap">${esc(p.years||"—")}</td><td><a href="#/poet/${esc(p.id)}">${esc(p.name)}</a>${P.premiumBadge(p.premium)}${P.sampleBadge(p.sample)}</td><td>${p.country?esc(P.countryName(p.country)):"—"}</td><td>${(p.topPoems||[]).map((x,j)=>`<div class="top-poem"><span class="top-poem-rank">${j+1}.</span> <a href="#/poem/${enc(x.id)}">${esc(x.title)}</a> <span class="muted">♥ ${x.likes||0}</span>${x.description?`<div class="small muted">${esc(x.description)}</div>`:""}</div>`).join("")||"—"}</td></tr>`).join("")||`<tr><td colspan="5" class="muted">${t("No poets yet.")}</td></tr>`}
      </tbody></table></div>`
    : `<div class="cards">${r.items.map(P.poetCard).join("")||`<p class="muted">${t("No poets yet.")}</p>`}</div>`}${pager()}</div>${side}</div>`;
};
pages.poets.after = () => {
  const f=$("#poet-search"); if(f) f.onsubmit=e=>{ e.preventDefault(); const q=$("#poet-q").value.trim(); location.hash=q?"#/poets?q="+enc(q):"#/poets?type=member"; };
};
const POET_PAGE = 30, POETS_PAGE = 48;
const POET_SORTS = {new:"New Poets", poems:"Poets with the Most Poems", liked:"Most Liked Poets", active:"Most Active in the Community"};
async function poetsHub(){
  const [byCountry, side] = await Promise.all([api("GET","/poet-countries"), P.sidebar()]);
  const counts=new Map(); Object.entries(byCountry.countries).forEach(([name,n])=>{ const c=P.countryCode(name); if(c) counts.set(c,(counts.get(c)||0)+n); });
  const rows=P.COUNTRIES.filter(([c])=>counts.has(c)).map(([c,n])=>({c,n,label:P.countryName(n),k:counts.get(c)})).sort((a,b)=>a.label.localeCompare(b.label,P.lang));
  return `<div class="grid"><div class="poets-hub">
    <div class="breadcrumb-box"><a href="#/">${t("Home")}</a> » ${t("Poets")}</div>
    <h1>${t("Discover POETIO Member Poets | International & Contemporary Poets")}</h1>
    ${P.exploreLinks?.()||""}
    <p><a href="/collections?group=member">${P.lang==='ro'?'Top 100 după formă, țară și colecție':'Top 100 by form, country and collection'}</a></p>
    <p><a href="/my/friends">${t("Find friends")}</a> · <a href="/my/online">${t("Members online")}</a></p>
    <p>${t("Search and find the contemporary poets who publish on POETIO, read their poems and follow the ones you like. You can also browse poets by country.")}</p>
    <div class="poets-banner" aria-hidden="true"><span>🌍</span><span class="pb-text">${t("Poets from every country, one community")}</span></div>
    <p><a href="#/poets?type=sample">${t("Sample accounts")}</a> · ${t("These example profiles were created by POETIO to demonstrate the site.")}</p>
    <form id="poet-search" class="poet-search" role="search"><input id="poet-q" type="search" maxlength="60" placeholder="${esc(t("Search for a poet…"))}" aria-label="${esc(t("Search for a poet…"))}"><button class="btn-post">${t("Search")}</button></form>
    <hr>
    <h2>${t("Member Poets")}</h2>
    <ul class="plain-links">${[["#/poets?type=member&sort=new","New Poets"],["#/poets?type=member&sort=poems","Poets with the Most Poems"],["#/poets?type=member&sort=liked","Most Liked Poets"],["#/poets?type=member&sort=active","Most Active in the Community"],["#/poets?type=member","All Member Poets"],["#/explore/winners","Contest Winners"]].map(([h,l])=>`<li><a href="${h}">${t(l)}</a></li>`).join("")}</ul>
    <h2>${t("Classic Poets")}</h2>
    <ul class="plain-links"><li><a href="#/poets?type=famous">${t("All Classic Poets")}</a></li><li><a href="#/links">${t("Classic Poets by Country")}</a></li></ul>
    <h2>${t("What is a Poet?")}</h2>
    <div class="poet-quote" aria-hidden="true">✒️</div>
    <p>${t("A poet is someone who pays close attention to the world and to words, and who tries to put into lines what is hard to say any other way. Some poets write every day; others write a few poems in a lifetime. Some publish books; most write for themselves, for the people they love, or for a reader they will never meet.")}</p>
    <p>${t("What poets share is the work: listening to the sound of a line, choosing one word over another, cutting what does not belong, and trusting a single image to carry a feeling. Anyone who does that work is a poet, whatever their age, country or language. On POETIO, every member who publishes a poem has a poet page.")}</p>
    <h2 id="countries">${t("Member Poets by Country")}</h2>
    <div class="table-wrap"><table class="data country-table"><thead><tr><th>${t("Country")}</th><th class="num">${t("Poets")}</th><th class="center">${t("Flag")}</th></tr></thead><tbody>
      ${rows.map(r=>`<tr><td><a href="#/poets?type=member&country=${enc(r.n)}">${esc(r.label)}</a></td><td class="num">${r.k||""}</td><td class="center">${P.flag(r.n)}</td></tr>`).join("")}
    </tbody></table></div>
    <p class="small muted">${t("Flags: Twemoji, licensed CC BY 4.0.")}</p>
  </div>${side}</div>`;
}
const SORTS = {date:"Date", title:"Title", views:"Views", liked:"Likes"};
pages.poet = async (params, id, rel) => {
  if(id==="me"&&!P.ME) return P.needLogin("/poet/me");
  const slug = id==="me" ? P.ME.id : id;
  if(rel==="followers"||rel==="following"){
    const r=await api("GET",`/poets/${enc(slug)}/${rel}`);
    return `<nav class="breadcrumb" aria-label="${esc(t("Breadcrumb"))}"><a href="#/">${t("Home")}</a> » <a href="#/poets">${t("Poets")}</a> » <a href="#/poet/${esc(r.poet.id)}">${esc(r.poet.name)}</a></nav>
      <h1>${rel==="followers"?t("Followers"):t("Following")}</h1>
      <div class="cards">${r.items.map(P.poetCard).join("")||`<p class="muted">${t("Nobody yet.")}</p>`}</div>`;
  }
  const best = params.get("top")==="10";
  const sort = best?"liked":SORTS[params.get("sort")] ? params.get("sort") : "date";
  const page = best?1:Math.max(1, parseInt(params.get("page"),10)||1);
  const tab = params.get("tab")==="bio" ? "bio" : "poems";
  const [d, list, side] = await Promise.all([
    api("GET","/poets/"+enc(id)),
    api("GET",`/poems?poet=${enc(slug)}&limit=${best?10:POET_PAGE}&offset=${(page-1)*POET_PAGE}${sort==="date"?"":"&sort="+sort}`),
    P.sidebar()]);
  const poet=d.poet, base=`#/poet/${esc(poet.id)}`, name=P.html(`<b>${esc(poet.name)}</b>`);
  const url = ({s=sort, pg=1, tb="poems", anchor=""}={}) => { const q=[]; if(tb!=="poems") q.push("tab="+tb); if(s!=="date") q.push("sort="+s); if(pg>1) q.push("page="+pg); return base+(q.length?"?"+q.join("&"):"")+anchor; };
  const pagesN = best?1:Math.max(1, Math.ceil(list.total/POET_PAGE));
  const intro = poet.famous
    ? t("Below are poems by {name}{years}, one of the classic poets on POETIO. Their texts are in the public domain.",{name, years: poet.years?` (${poet.years})`:""})
    : t("Below are poems written by {name}{from}. If a poem speaks to you, leave a comment and say what touched you: a line, an image, a sound. Specific, kind words help every poet grow.",{name, from: poet.country?P.tText(", a poet from {country}",{country:P.countryName(poet.country)}):""});
  const follow = poet.me||poet.famous ? "" : `<button class="linkish follow-link" id="follow-btn">${poet.following?"✓ "+t("Following"):"+ "+t("Follow this poet")}</button>`;
  const stat = (n, label, href) => `<span class="pstat">${href?`<a href="${href}">`:""}<b${label==="followers"?' id="fol-n"':""}>${n}</b> ${t(label)}${href?"</a>":""}</span>`;

  const pager = () => pagesN<2 ? "" : `<nav class="pager" aria-label="${esc(t("Pages"))}">
    ${page>1?`<a href="${url({pg:page-1, anchor:"#poems-list"})}">« ${t("Previous")}</a>`:`<span class="muted">« ${t("Previous")}</span>`} |
    ${page<pagesN?`<a href="${url({pg:page+1, anchor:"#poems-list"})}">${t("Next")} »</a>`:`<span class="muted">${t("Next")} »</span>`}
    <span class="small muted">${t("Page {n} of {total}",{n:page,total:pagesN})}</span></nav>`;
  const th = (k, cls="") => `<th class="${cls}"${sort===k?` aria-sort="${k==="title"?"ascending":"descending"}"`:""}><a href="${url({s:k, anchor:"#poems-list"})}">${t(SORTS[k])}${sort===k?" ▾":""}</a></th>`;
  const poemsTab = list.items.length ? `${pager()}
    <div class="table-wrap"><table class="data poems-table"><thead><tr>${th("date")}${th("title")}${th("views","num hide-sm")}${th("liked","num")}<th class="hide-sm">${t("Form")}</th></tr></thead><tbody>
    ${list.items.map(p=>`<tr><td class="nowrap">${P.fmtDate(p.date)}</td><td>${p.pinned&&sort==="date"?`<span class="pin" title="${esc(t("Shown first by the poet"))}">📌</span> `:""}<a href="#/poem/${esc(p.id)}">${esc(p.title)}</a>${p.featured?` <span class="badge-featured" title="${esc(t("Recommended"))}">✦</span>`:""}${p.lang&&p.lang!==P.lang?` <span class="lang-tag">${esc(p.lang.toUpperCase())}</span>`:""}</td>
      <td class="num hide-sm">${p.views}</td><td class="num"><span aria-hidden="true">♥</span><span class="sr-only">${esc(t("Likes"))}: </span>${p.likes}</td><td class="hide-sm"><a href="#/form/${esc(P.formSlug(p.form))}">${esc(P.formName(p.form))}</a></td></tr>`).join("")}
    </tbody></table></div>${pager()}`
    : poet.poems ? `<div class="empty card">${t("No poems on this page in the selected language.")} ${page>1?`<a href="${url({pg:1})}">${t("Poems")}</a>`:""}</div>`
    : `<div class="empty card">${t("No poems yet.")} ${poet.me?`<a href="#/write">${t("Write your first poem")}</a>`:""}</div>`;
  const books = poet.books.length||poet.me ? `<div class="section-head" id="books"><h2>${t("Books")}</h2>${poet.me?`<a href="#/books/new">+ ${t("New book")}</a>`:""}</div>
      <div class="cards">${poet.books.map(b=>`<a class="book-tile" href="#/book/${esc(b.id)}" style="--h:${P.hue(b.title)}"><span>${esc(L(b,"title"))}</span></a>`).join("")||`<p class="muted">${t("No books yet.")}</p>`}</div>` : "";
  const bioTab = `<div class="card">${L(poet,"bio")?P.paras(L(poet,"bio")):`<p class="muted">${poet.me?t("You have not written a bio yet."):t("This poet has not written a bio yet.")}</p>`}
      ${poet.me?`<p><a class="btn btn-sm btn-ghost" href="#/account">${t("Edit profile")}</a></p>`:""}
      <table class="kv">${poet.famous?(poet.years?`<tr><th>${t("Years")}</th><td>${esc(poet.years)}</td></tr>`:""):`<tr><th>${t("Member since")}</th><td>${P.fmtDate(poet.joined)}</td></tr>`}
        ${poet.country?`<tr><th>${t("Country")}</th><td>${P.flag(poet.country)} ${esc(P.countryName(poet.country))}</td></tr>`:""}
        <tr><th>${t("Poems")}</th><td>${list.total}</td></tr><tr><th>${t("Likes received")}</th><td>${poet.likes}</td></tr></table></div>
    ${books}`;

  return `<div class="grid"><div>
    <nav class="breadcrumb" aria-label="${esc(t("Breadcrumb"))}"><a href="#/">${t("Home")}</a> » <a href="#/poems">${t("Poems")}</a> » <a href="#/poets${poet.famous?"?type=famous":""}">${poet.famous?t("Classic Poets"):t("Poets")}</a> » <span aria-current="page">${esc(poet.name)}</span></nav>
    ${P.artPanel("cover",poet.id,poet.cover,poet.me,P.isStaff())}
    <h1 class="poet-name">${esc(poet.name)}</h1>
    ${poet.badges?.games?`<a class="reward-strip" href="/rewards">★ ${poet.badges.points} ${P.lang==='ro'?'puncte în joc':'quiz points'} · ${poet.badges.games} ${P.lang==='ro'?'runde':'rounds'} ${poet.badges.perfect?(P.lang==='ro'?'· Rundă perfectă':'· Perfect round'):''}</a>`:''}
    ${poet.photo?`<img class="poet-photo" src="${esc(poet.photo)}" alt="${esc(t("Photo of {name}",{name:poet.name}))}">`:""}
    <div class="poet-bar">${P.avatar(poet.name,"",poet.photo)}
      <span class="poet-badges">${poet.premium?`<span class="pill pill-premium">★ Premium</span>`:""}${P.roleBadge(poet.role)}${poet.famous?`<span class="tag">${t("Classic")}</span>`:""}${P.sampleBadge(poet.sample)}</span>
      <span class="grow"></span>
      ${stat(list.total,"poems")}${stat(poet.likes,"likes")}${poet.famous?"":stat(poet.followers,"followers",`${base}/followers`)+stat(poet.followingCount,"following",`${base}/following`)}
      ${poet.me?`<a class="btn btn-sm" href="#/write">✍ ${t("New poem")}</a><a class="btn btn-sm btn-ghost" href="#/account#photo">${poet.photo?t("Change photo"):t("Add a photo")}</a>`:""}
      ${poet.canManage?`<a class="btn btn-sm" href="#/admin/users/${enc(poet.id)}">${t("Manage account")}</a>`:""}
      ${P.ME&&!poet.me&&!poet.famous?`<button class="linkish report-btn" data-kind="user" data-target="${esc(poet.id)}" title="${esc(t("Report"))}">⚑ ${t("Report")}</button>`:""}
    </div>
    ${poet.banned?`<p class="notice">${t("This account is suspended.")}</p>`:""}
    ${poet.sample?`<p class="notice">${t("This is a sample account created by the POETIO team to show how the site works. It is not a real member.")}</p>`:""}
    <p>${intro}</p>
    <p class="poet-links"><a href="${url({anchor:"#poems-list"})}">${t("Read poems by {name}",{name:poet.name})}</a>
      <a href="${url({s:"liked", anchor:"#poems-list"})}">${t("Most liked poems by {name}",{name:poet.name})}</a>
      <a href="/poet/${enc(poet.id)}?top=10#poems-list">Top 10</a>
      <a href="/poems?poet=${enc(poet.id)}&maxl=14&sort=short">${P.lang==='ro'?'Poezii scurte':'Short poems'}</a>
      ${poet.hasQuotes?`<a href="/poetry/quotes?type=classic&author=${enc(poet.name)}">${t('Quotes')}</a>`:''}
      ${poet.publications.map(k=>`<a href="/poetry/${k}?${k==='quotes'?'type=member&writer=':'author='}${enc(poet.id)}">${esc(PN.portal.titles[k][P.lang==='ro'?0:1])}</a>`).join(' ')}
      ${poet.books.length?`<a href="${url({tb:"bio", anchor:"#books"})}">${t("Books by {name}",{name:poet.name})} (${poet.books.length})</a>`:""}
      ${!poet.sample&&!poet.famous?`<a href="/blog?author=${enc(poet.id)}">${t('Blog')}</a>`:''}
      ${poet.canMessage?`<a href="/poetry/duels?poet=${enc(poet.id)}">${P.lang==='ro'?'Invită la duel':'Invite to a duel'}</a>`:''}
      ${follow} ${poet.canMessage?` · <a href="/my/messages?to=${enc(poet.id)}">${t("Send message")}</a>`:""}</p>
    <hr class="sep">
    <div class="tabs" id="poems-list"><a href="${url({tb:"poems"})}" class="${tab==="poems"?"active":""}">${t("Poems")} (${list.total})</a><a href="${url({tb:"bio"})}" class="${tab==="bio"?"active":""}">${t("Biography")}</a></div>
    ${best?`<h2>Top 10 · ${t("Likes")}</h2><ol class="extra-rank">${list.items.map(p=>`<li><a href="/poem/${enc(p.id)}">${esc(p.title)}</a> · ♥ ${p.likes}</li>`).join("")}</ol><a href="/poet/${enc(poet.id)}#poems-list">${t("All")}</a>`:tab==="bio"?bioTab:poemsTab}
    ${poet.me&&P.ME.premium&&tab==="poems"?`<p class="small"><a href="#/stats">📊 ${t("Statistics")}</a></p>`:""}
  </div>${side}</div>`;
};
pages.poet.after = (params,id) => {
  P.setupArt();
  P.bindReports();
  const b=$("#follow-btn");
  if(b) b.onclick=async()=>{
    if(!P.ME){ location.hash=P.loginLink("/poet/"+id); return; }
    P.busy(b,true);
    try{ const r=await api("POST",`/poets/${enc(id)}/follow`); b.textContent=r.following?"✓ "+t("Following"):"+ "+t("Follow this poet"); const n=$("#fol-n"); if(n) n.textContent=r.followers; }
    catch(e){ P.toast(e.message); } finally{ P.busy(b,false); }
  };
};

/* ---------- write / edit ---------- */
pages.write = async (params) => {
  if(!P.ME) return P.needLogin("/write"+(params.toString()?"?"+params:""));
  let edit=null, contest=null, challenge=null;
  if(params.get("edit")){ const d=await api("GET","/poems/"+enc(params.get("edit"))+"?original=1"); if(!d.poem.mine) return `<div class="empty">${t("You can only edit your own poems.")}</div>`; edit=d.poem; }
  if(params.get("contest")){ try{ contest=await api("GET","/contests/"+enc(params.get("contest"))); }catch(e){} }
  if(params.get("challenge")){ try{ challenge=await api("GET","/challenges/"+enc(params.get("challenge"))); }catch(e){} }
  const cf = contest && !/any form/i.test(contest.forms) ? contest.forms.split(",")[0].trim() : null;
  const pf = edit?edit.form:(params.get("form")||cf||"Free Verse");
  const pl = edit?edit.lang:P.lang;
  const cats = edit?edit.categories:[];
  let note="";
  const prompt=params.get("prompt");
  if(!edit && /^\d+$/.test(prompt||"") && PN.prompts[P.lang]?.[Number(prompt)]){
    note=esc(PN.prompts[P.lang][Number(prompt)]);
  }
  if(contest) note = contest.status==="open"&&!contest.myEntry
    ? t("This poem will be entered in {title} (max {n} lines, {forms}).",{title:L(contest,"title"),n:contest.maxLines,forms:P.formsLabel(contest.forms)})
    : t("{title}: you already entered or entries are closed. The poem will be published but not entered.",{title:L(contest,"title")});
  if(challenge) note = challenge.status==="open"&&!challenge.myEntry
    ? t("This poem answers the weekly challenge “{title}”: {prompt}",{title:L(challenge,"title"),prompt:L(challenge,"prompt")})
    : t("{title}: you already answered or the challenge is closed. The poem will be published but not entered.",{title:L(challenge,"title")});
  const req=`<span class="req" title="${esc(t("Required field"))}">▸</span>`;
  const pin=edit?edit.pinned:false;
  return `<div class="grid"><div class="submit-page">
    <h1>${edit?t("Edit Poem"):t("Poem Submission Form")}</h1>
    <p class="small">${req} = ${t("required field")} | ${t("Edit or delete your poems at any time:")} <a href="#/poet/me">${t("My Poems")}</a></p>
    ${note?`<p class="notice">${note}</p>`:""}
    ${edit?"":`<p class="submit-hint">${t("Keep a copy of your poems on your own computer before publishing them. Please publish at most {n} poems in 24 hours.",{n:POEMS_PER_DAY})}</p>`}
    <div class="draft-bar">
      <span id="draft-status" role="status">${t("Drafts are saved in this browser until you publish, discard them or sign out.")}</span>
      <button type="button" class="linkish" id="draft-discard" hidden>${t("Discard draft")}</button>
    </div>
    <form id="write-form" class="submit-form" novalidate>
      <fieldset class="sf-row"><legend>${t("Show first: put this poem at the top of my poet page, before my other poems.")}</legend>
        <label class="inline"><input type="radio" name="w-pin" value="1" ${pin?"checked":""}> ${t("Yes")}</label>
        <label class="inline"><input type="radio" name="w-pin" value="0" ${pin?"":"checked"}> ${t("No")}</label>
        <div class="small muted">${t("If you choose No, the poem takes its place among your other poems, newest first.")}</div></fieldset>
      <div class="sf-row"><label for="w-title">${t("Poem Title")} ${req}</label><input id="w-title" maxlength="${Math.max(120,edit?.title.length||0)}" required value="${esc(edit?edit.title:"")}"></div>
      <div class="sf-row form-grid2">
        <div><label for="w-form">${t("Form")}</label><select id="w-form">${PN.forms.map(f=>`<option value="${esc(f.name)}" ${f.name===pf?"selected":""}>${esc(L(f,"name"))}</option>`).join("")}</select></div>
        <div><label for="w-lang">${t("Language of the poem")}</label><select id="w-lang">${PN.langs.map(l=>`<option value="${l}" ${l===pl?"selected":""}>${esc(P.langName(l))}</option>`).join("")}</select></div>
      </div>
      <div class="sf-row"><label for="w-body">${t("Poem Text")} ${req}</label>
        <p class="small">${t("Only bold, italics and centering are allowed. Select the text, then click the button.")}</p>
        <div class="fmt-bar" role="toolbar" aria-label="${esc(t("Formatting"))}"><button type="button" data-fmt="b" title="${esc(t("Bold"))}"><b>B</b></button><button type="button" data-fmt="i" title="${esc(t("Italics"))}"><i>I</i></button><button type="button" data-fmt="center">${t("Center")}</button></div>
        <div class="body-banner">${t("Poems in any language are welcome. AI-generated poems are not allowed. No links, title or other text here: only the poem.")}</div>
        <textarea id="w-body" class="w-body" required maxlength="${BODY_MAX}" placeholder="${esc(t("Start writing… line breaks are kept exactly as you type them."))}">${esc(edit?edit.body:"")}</textarea>
        <div class="small muted sf-count"><span id="w-count"></span><span>${t("Characters remaining:")} <b id="w-left">${BODY_MAX}</b></span></div>
      </div>
      <fieldset class="sf-row"><legend>${t("Categories")} ${req}</legend>
        <p class="small">${t("Choose up to {n} categories.",{n:MAX_CATS})} ${t("Selected:")} <b id="w-catn" class="ok">0</b></p>
        <div class="cat-grid">${PN.categories.map(c=>`<label class="inline"><input type="checkbox" name="w-cat" value="${esc(c)}" ${cats.includes(c)?"checked":""}> ${esc(P.catName(c))}</label>`).join("")}</div></fieldset>
      <div class="sf-row"><label for="w-kw">${t("Keywords")}</label><input id="w-kw" maxlength="300" value="${esc(edit?edit.keywords.join(", "):"")}">
        <div class="small muted">${t("Up to {n} keywords separated by commas, for example: sea, childhood, grandmother, first snow",{n:MAX_KW})}</div></div>
      <div class="sf-row"><label for="w-notes">${t("Notes about the poem (no poems here)")}</label>
        <p class="small">${t("What inspired the poem, a dedication, a word readers may not know. The poem itself goes only in the Poem Text box above.")}</p>
        <textarea id="w-notes" class="w-notes" maxlength="2000">${esc(edit&&edit.notes||"")}</textarea></div>
      <div class="sf-row"><p>${t("Not allowed on POETIO:")}</p><ul class="small-list">
        <li>${t("sexually explicit content or nudity, even in images or links")}</li>
        <li>${t("hate, harassment or threats against anyone")}</li>
        <li>${t("poems by other authors, or poems generated by AI")}</li>
        <li>${t("advertising and spam")}</li></ul></div>
      ${edit?"":`<div class="sf-row"><h3 class="terms-h"><a href="#/terms">${t("Terms:")}</a></h3>
        <p><b>${t("By publishing a poem,")}</b> ${t("I confirm that it is my own original work, written by me and not generated by AI, and that I have the right to publish it. I keep the copyright. I give POETIO permission to show the poem on the site under my name, including in editors' anthologies and contest results on the site, for as long as it stays published. I have read the")} <a href="#/terms">${t("Terms of Use")}</a> ${t("and agree to them.")}</p></div>
      <label class="inline agree"><input type="checkbox" id="w-agree"> ${t("I have read the terms above and agree to them.")}</label>`}
      <p class="sf-actions"><button id="w-submit" class="btn-post">${edit?t("Save Changes"):t("Post Poem")}</button> <a href="${edit?"#/poem/"+esc(edit.id):"#/poet/me"}">${t("Cancel")}</a></p>
    </form>
  </div><aside class="side stack"><div class="card" id="form-help"></div>
    <div class="card"><h3>${t("Tips")}</h3><ul class="small"><li>${t("Read it aloud before you publish.")}</li><li>${t("Cut every word that isn't working.")}</li><li>${t("End on an image, not an explanation.")}</li><li>${t("Give it a title that opens a door.")}</li></ul>
    <p class="small"><a href="#/tools/syllables">${t("Syllable counter")}</a> · <a href="#/tools/rhymes">${t("Rhyme finder")}</a></p></div></aside></div>`;
};
const BODY_MAX=10000, MAX_CATS=6, MAX_KW=7, POEMS_PER_DAY=5;
pages.write.after = async (params) => {
  const form=$("#write-form"); if(!form) return;
  const body=$("#w-body"), cnt=$("#w-count"), fsel=$("#w-form"), left=$("#w-left");
  const draft=P.writeDrafts.open(params);
  const status=$("#draft-status"), discard=$("#draft-discard");
  const inputs=$$("input[id]:not(#w-agree),textarea,select",form);
  const choices=$$("input[name=w-cat],input[name=w-pin]",form);
  const showStatus=(time,restored)=>{
    const at=new Date(time).toLocaleTimeString(P.lang==="ro"?"ro-RO":"en-GB",{hour:"2-digit",minute:"2-digit"});
    let message=P.tText(restored?"Draft restored. Saved at {time}.":"Draft saved at {time}.",{time:at});
    if(draft.mode==="tab") message+=" "+P.tText("This version is saved in this tab only.");
    if(draft.mode==="memory") message=P.tText("Browser storage unavailable. Copy your text before reloading.");
    status.classList.toggle("warning",draft.mode!=="browser");
    if(status.textContent!==message) status.textContent=message;
    discard.hidden=false;
  };
  const remember=()=>{
    if(!P.ME || !form.isConnected) return;
    const time=Date.now();
    draft.write({
      time,
      fields:Object.fromEntries(inputs.map(el=>[el.id,el.value])),
      checked:choices.filter(el=>el.checked).map(el=>el.name+":"+el.value)
    });
    showStatus(time,false);
  };
  const saved=draft.saved;
  if(saved){
    inputs.forEach(el=>{ if(typeof saved.fields[el.id]==="string") el.value=saved.fields[el.id]; });
    choices.forEach(el=>{ el.checked=saved.checked.includes(el.name+":"+el.value); });
    showStatus(saved.time,true);
  }
  // An exercise can supply an initial text. Ask before replacing a separate draft.
  if(!params.has("edit") && params.get("from")==="magnetic"){
    let verse;
    try { verse=sessionStorage.getItem("poetio_draft"); } catch { /* storage disabled */ }
    if(verse){
      if(!saved || await P.confirmDialog(P.tText("Replace the current draft with the poem from the game?"))){
        form.reset();
        body.value=verse;
        remember();
      }
      try { sessionStorage.removeItem("poetio_draft"); } catch { /* storage disabled */ }
    }
  }
  const onEdit=e=>{ if(e.target.id!=="w-agree") remember(); };
  form.addEventListener("input",onEdit);
  form.addEventListener("change",onEdit);
  const drop=async()=>{
    if(!(await P.confirmDialog(P.tText("Discard this draft and all unpublished changes?")))) return false;
    draft.remove();
    return true;
  };
  discard.onclick=async()=>{ if(await drop()) P.route({keepScroll:true}); };
  $(".sf-actions a",form).addEventListener("click",async e=>{
    if(!discard.hidden && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && !(await drop())) e.preventDefault();
  });
  const plain=v=>v.replace(/<\/?(?:b|i|center)>/g,"");
  const upd=()=>{ const v=plain(body.value); const lines=v.split("\n").filter(l=>l.trim()).length, words=(v.match(/\S+/g)||[]).length;
    cnt.textContent=`${tn(lines,"{n} line","{n} lines")} · ${tn(words,"{n} word","{n} words")}`; left.textContent=BODY_MAX-body.value.length; };
  const help=()=>{ const f=PN.forms.find(x=>x.name===fsel.value); $("#form-help").innerHTML=f?`<h3>${esc(L(f,"name"))}</h3><div class="small muted">${esc(L(f,"lines"))}</div><p class="small">${esc(L(f,"def"))}</p>`:""; };
  body.addEventListener("input",upd); fsel.addEventListener("change",help); upd(); help();
  // bold / italics / center: wrap the selected text in the tag (the only markup the site keeps)
  form.querySelectorAll("[data-fmt]").forEach(btn=>btn.onclick=()=>{
    const tag=btn.dataset.fmt, a=body.selectionStart, b=body.selectionEnd;
    if(a===b){ P.toast(t("Select some text in the poem first.")); body.focus(); return; }
    const sel=body.value.slice(a,b), open=`<${tag}>`, close=`</${tag}>`;
    const on = sel.startsWith(open)&&sel.endsWith(close);
    const rep = on ? sel.slice(open.length, sel.length-close.length) : open+sel+close;
    body.focus(); body.setSelectionRange(a,b);
    if(!document.execCommand||!document.execCommand("insertText",false,rep)) body.setRangeText(rep,a,b,"end");   // execCommand keeps undo
    body.setSelectionRange(a,a+rep.length); upd(); remember();
  });
  const boxes=[...form.querySelectorAll('input[name="w-cat"]')], catn=$("#w-catn");
  const catUpd=()=>{ const n=boxes.filter(x=>x.checked).length; catn.textContent=n; boxes.forEach(x=>{ x.disabled=!x.checked&&n>=MAX_CATS; }); };
  boxes.forEach(x=>x.addEventListener("change",catUpd)); catUpd();
  form.onsubmit=async e=>{
    e.preventDefault();
    const fail=(msg,el)=>{ P.toast(msg); if(el){ el.focus(); el.scrollIntoView({block:"center"}); } };
    const categories=boxes.filter(x=>x.checked).map(x=>x.value);
    if(!$("#w-title").value.trim()) return fail(t("Please give the poem a title."),$("#w-title"));
    if(!body.value.trim()) return fail(t("Please write the poem."),body);
    if(!categories.length) return fail(t("Please choose at least one category."),boxes[0]);
    const agree=$("#w-agree"); if(agree&&!agree.checked) return fail(t("Please confirm that you have read and agree to the terms."),agree);
    const data={title:$("#w-title").value, body:body.value, categories, form:fsel.value, lang:$("#w-lang").value,
      keywords:$("#w-kw").value, notes:$("#w-notes").value, pinned:(form.querySelector('input[name="w-pin"]:checked')||{}).value==="1", agree:true};
    const btn=$("#w-submit"); P.busy(btn,true); form.inert=true; discard.disabled=true;
    try{
      const editId=params.get("edit");
      if(!editId){
        if(params.get("contest")) data.contest=params.get("contest");
        if(params.get("challenge")) data.challenge=params.get("challenge");
      }
      const r=editId ? await api("PUT","/poems/"+enc(editId),data) : await api("POST","/poems",data);
      // Both endpoints confirm the saved poem by its slug. A successful HTTP status alone is insufficient.
      if(r.error || r.ok===false || typeof r.id!=="string" || !/^[a-z0-9][a-z0-9_-]*$/i.test(r.id) || (editId && r.id!==editId)){
        throw new Error(t("Save not confirmed. Check My Poems before trying again."));
      }
      draft.remove();
      P.invalidate();
      if(!form.isConnected) return;
      P.toast(editId ? t("Poem updated") : r.entered ? t("Poem published and entered!") : r.entryError ? P.tText("Published — but not entered: {reason}",{reason:P.apiMessage(r.entryKey||r.entryError, r.entryParams)}) : t("Poem published!"));
      P.go("/poem/"+enc(r.id));
    }catch(err){ form.inert=false; discard.disabled=false; P.toast(err.message); P.busy(btn,false); }
  };
};

/* ---------- sign in / join / account ---------- */
pages.join = async (params, sub, arg, view, previous) => {
  if(P.ME) return P.redirect("/account");
  const mode=params.get("mode")==="register"?"register":"login";
  const next=params.get("next")||"";
  const nextQ=next?"&next="+enc(next):"";
  if(mode==="login") return `<div class="grid"><div><div class="login-box">
    <h1 class="login-title">${t("Login")}</h1>
    ${next.startsWith("/write")?`<p class="login-next">${t("Sign in or create a free account to continue to the poem editor.")}</p>`:""}
    ${next.startsWith("/my/") && P.hasMemberPage(next.split(/[/?]/)[2])?
      `<p class="login-next">${P.lang==="ro"?"Autentifică-te pentru a continua la":"Sign in to continue to"} <b>${P.memberHeading(next.split(/[/?]/)[2])}</b>.</p>`:""}
    <form id="auth-form" class="login-form">
      <label for="a-user">${t("User Name:")}</label><input id="a-user" autocomplete="username" required maxlength="24" autofocus>
      <label for="a-pass">${t("Password:")}</label>
      <div class="login-password">
        <input id="a-pass" type="password" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" required>
        <button type="button" class="password-toggle" aria-controls="a-pass" aria-label="${t("Show password")}" title="${t("Show password")}">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M1.5 12Q12 -3 22.5 12Q12 27 1.5 12Z"/><circle cx="12" cy="12" r="3"/>
            <path class="eye-slash" d="M3 3l18 18"/>
          </svg>
        </button>
      </div>
      <label class="inline check login-remember"><input type="checkbox" id="a-remember" checked> <span>${t("Remember me next time.")}</span></label>
      <button type="submit" class="login-btn">${t("Log In")}</button>
    </form>
    <hr class="login-hr">
    <p class="login-join"><a href="#/join?mode=register${nextQ}">${t("Create a free account")}</a></p>
    <p class="login-note">${t("For your security, an account is locked for 15 minutes after 7 failed login attempts.")}</p>
    <p class="login-forgot"><a href="#/recover">${t("I forgot my login information")}</a></p>
  </div></div><aside class="side" aria-busy="true"></aside></div>`;
  // registration, laid out like the reference: a two-column table of fields, the sidebar on the right
  // Switching the language reuses this form's challenge and its original start time.
  const ch=previous?.dataset?.challenge
    ? {token:previous.dataset.challenge,question:previous.dataset.question}
    : await api("GET","/register/challenge");
  const shownAt=previous?.dataset?.shownAt || Date.now();
  const row=(lab,id,input,note="")=>`<tr><th scope="row"><label for="${id}">${lab}</label></th><td>${note}${input}</td></tr>`;
  const sep=`<tr class="reg-sep"><td colspan="2"><hr></td></tr>`;
  return `<div class="grid"><div><div class="reg-box">
    <h1 class="reg-title">${t("Registration - Sign Up for Your Free POETIO Account!")}</h1>
    <hr class="reg-hr">
    <p class="reg-warn">${t("Choose a username you want to keep. You can change your pen name later.")}</p>
    <p class="reg-intro">${t("Your pen name, country, short bio and photo can be added after registering, on your profile page.")}</p>
    <form id="auth-form" data-challenge="${esc(ch.token)}" data-question="${esc(ch.question)}" data-shown-at="${shownAt}">
    <table class="reg-table"><tbody>
      ${sep.replace('class="reg-sep"','class="reg-sep reg-first"')}
      ${row(t("User Name:"),"a-user",`<input id="a-user" autocomplete="username" required minlength="3" maxlength="24" pattern="[A-Za-z0-9_]{3,24}"><span class="reg-hint">${t("Use only letters, numbers and _. No spaces.")}</span>`)}
      ${sep}
      ${row(t("Password:"),"a-pass",`<input id="a-pass" type="password" autocomplete="new-password" required minlength="8" maxlength="200"><span class="reg-hint">${t("At least 8 characters.")}</span>`)}
      ${row(t("Confirm Password:"),"a-pass2",`<input id="a-pass2" type="password" autocomplete="new-password" required minlength="8" maxlength="200">`)}
      ${sep}
      ${row(t("E-mail:"),"a-email",`<input id="a-email" type="email" autocomplete="email" maxlength="120">`,`<b class="reg-note">${t("Optional. Used only to help you recover your account; never shown publicly.")}</b>`)}
      ${row(t("Confirm E-mail:"),"a-email2",`<input id="a-email2" type="email" autocomplete="off" maxlength="120">`)}
      ${sep}
      ${row(t("Create Security Question:"),"a-q",`<input id="a-q" required minlength="5" maxlength="120" placeholder="${esc(t("e.g. My first pet's name?"))}"><span class="reg-hint">${t("If you forget your password, you can set a new one by answering it.")}</span>`)}
      ${row(t("Security Question Answer:"),"a-ans",`<input id="a-ans" required minlength="2" maxlength="80" autocomplete="off">`)}
      ${sep}
      ${row(t("What does {sum} equal?",{sum:ch.question||"?"}),"a-sum",`<input id="a-sum" class="reg-sum" required inputmode="numeric" pattern="[0-9]{1,2}" maxlength="2" autocomplete="off">`)}
      ${sep}
      <tr><th scope="row"></th><td><a class="reg-terms" href="#/terms" target="_blank">${t("Terms of Use")}</a> · <a class="reg-terms" href="#/privacy" target="_blank">${t("Privacy Policy")}</a>
        <label class="reg-accept"><input type="checkbox" id="a-accept" required> <span>${t("I am at least 16, I've read the Terms of Use and the Privacy Policy above and agree to them.")}</span></label></td></tr>
      <tr class="reg-sep reg-end"><td colspan="2"></td></tr>
    </tbody></table>
    <div class="hp" aria-hidden="true"><label for="a-web">Website</label><input id="a-web" tabindex="-1" autocomplete="off"></div>
    <div class="reg-submit"><button type="submit" class="reg-btn">${t("Register")}</button></div>
    </form>
    <p class="reg-login">${t("Already a member?")} <a href="#/join${next?"?next="+enc(next):""}">${t("Login")}</a></p>
  </div></div><aside class="side" aria-busy="true"></aside></div>`;
};
pages.join.after = (params) => {
  fillSidebar();
  const f=$("#auth-form"); if(!f) return;
  const register=params.get("mode")==="register", next=params.get("next")||(register?"/account":"/poet/me");
  const shownAt=Number(f.dataset.shownAt);   // anti-spam: the server refuses sign-ups filled in under 3 seconds
  if(register){   // the browser checks that both copies match before sending
    const same=(a,b,msg)=>{ const x=$(a), y=$(b); const chk=()=>y.setCustomValidity(x.value===y.value?"":t(msg)); x.addEventListener("input",chk); y.addEventListener("input",chk); chk(); };
    same("#a-pass","#a-pass2","The two passwords are not the same.");
    same("#a-email","#a-email2","The two e-mail addresses are not the same.");
  }else{
    const pass=$("#a-pass",f), toggle=$(".password-toggle",f);
    const setVisible=visible=>{
      pass.type=visible?"text":"password";
      toggle.title=t(visible?"Hide password":"Show password");
      toggle.setAttribute("aria-label",toggle.title);
    };
    toggle.onclick=()=>setVisible(pass.type==="password");
    f.addEventListener("submit",()=>setVisible(false));
  }
  f.onsubmit=async e=>{
    e.preventDefault(); const btn=$('button[type="submit"]',f); P.busy(btn,true);
    try{
      const r = register
        ? await api("POST","/register",{username:$("#a-user").value.trim(),password:$("#a-pass").value,password2:$("#a-pass2").value,email:$("#a-email").value.trim(),email2:$("#a-email2").value.trim(),question:$("#a-q").value,answer:$("#a-ans").value,challenge:f.dataset.challenge,challengeAnswer:$("#a-sum").value,accept:$("#a-accept").checked,website:$("#a-web").value,elapsed:Date.now()-shownAt})
        : await api("POST","/login",{username:$("#a-user").value.trim(),password:$("#a-pass").value,remember:$("#a-remember").checked});
      P.ME=r.user; P.unread=0; P.renderUser(); P.invalidate(); P.refreshUnread(true); P.updatePresence(); P.toast(P.tText(register?"Welcome, {name}!":"Welcome back, {name}!",{name:P.ME.name}));
      P.redirect(/^\/(?![\\/])/.test(next)?next:"/poet/me");
    }catch(err){ P.toast(err.message); P.busy(btn,false); }
  };
};
/* ---------- forgotten password: answer the security question, choose a new password ---------- */
pages.recover = async () => {
  if(P.ME) return P.redirect("/account");
  return `<div class="grid"><div><div class="login-box">
    <h1 class="login-title">${t("Forgot your login information?")}</h1>
    <form id="rec1" class="login-form">
      <label for="r-user">${t("User Name:")}</label><input id="r-user" autocomplete="username" required maxlength="24">
      <button class="login-btn">${t("Continue")}</button>
    </form>
    <form id="rec2" class="login-form" hidden>
      <p class="rec-q"><b>${t("Your security question:")}</b> <span id="r-q"></span></p>
      <label for="r-ans">${t("Security Question Answer:")}</label><input id="r-ans" required maxlength="80" autocomplete="off">
      <label for="r-pass">${t("New password:")}</label><input id="r-pass" type="password" autocomplete="new-password" required minlength="8" maxlength="200">
      <label for="r-pass2">${t("Confirm Password:")}</label><input id="r-pass2" type="password" autocomplete="new-password" required minlength="8" maxlength="200">
      <button class="login-btn">${t("Set New Password")}</button>
    </form>
    <hr class="login-hr">
    <p class="login-note">${t("For your security, an account is locked for 15 minutes after 7 failed login attempts.")}</p>
    <p class="login-note">${t("Forgot your user name, or your account has no security question? Write to us through the {contact}.",{contact:P.html(`<a href="#/contact">${t("contact form")}</a>`)})}</p>
    <p class="login-forgot"><a href="#/join">${t("Back to Login")}</a></p>
  </div></div><aside class="side" aria-busy="true"></aside></div>`;
};
pages.recover.after = () => {
  fillSidebar();
  const f1=$("#rec1"), f2=$("#rec2"); if(!f1) return;
  f1.onsubmit=async e=>{ e.preventDefault(); const b=$("button",f1); P.busy(b,true);
    try{ const r=await api("POST","/recover/question",{username:$("#r-user").value.trim()});
      $("#r-q").textContent=r.question; $("#r-user").readOnly=true; b.hidden=true; f2.hidden=false; $("#r-ans").focus(); }
    catch(err){ P.toast(err.message); P.busy(b,false); } };
  const p1=$("#r-pass"), p2=$("#r-pass2"), chk=()=>p2.setCustomValidity(p1.value===p2.value?"":t("The two passwords are not the same."));
  p1.addEventListener("input",chk); p2.addEventListener("input",chk);
  f2.onsubmit=async e=>{ e.preventDefault(); const b=$("button",f2); P.busy(b,true);
    try{ const r=await api("POST","/recover",{username:$("#r-user").value.trim(),answer:$("#r-ans").value,password:p1.value});
      P.ME=r.user; P.unread=0; P.renderUser(); P.invalidate(); P.refreshUnread(true); P.toast(t("Your new password is set. You are signed in.")); P.redirect("/account"); }
    catch(err){ P.toast(err.message); P.busy(b,false); } };
};
/* Resizes a chosen picture in the browser (longest side 1200 px, JPEG) so the upload stays under the server's 600 KB limit. */
P.shrinkPhoto = async file => {
  if(!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error(t("Choose a JPG, PNG or WebP image."));
  if(file.size>20e6) throw new Error(t("That image is too large."));
  let img;
  try { img = await createImageBitmap(file, {imageOrientation:"from-image"}); }
  catch(e){ img = await new Promise((ok,fail)=>{ const r=new FileReader(); r.onload=()=>{ const i=new Image(); i.onload=()=>ok(i); i.onerror=()=>fail(new Error(t("This image could not be read."))); i.src=r.result; }; r.onerror=()=>fail(new Error(t("This image could not be read."))); r.readAsDataURL(file); }); }
  const w0=img.width, h0=img.height, k=Math.min(1, 1200/Math.max(w0,h0));
  const c=document.createElement("canvas"); c.width=Math.max(1,Math.round(w0*k)); c.height=Math.max(1,Math.round(h0*k));
  const g=c.getContext("2d"); g.fillStyle="#fff"; g.fillRect(0,0,c.width,c.height); g.drawImage(img,0,0,c.width,c.height); img.close?.();
  for (const q of [0.86,0.76,0.66,0.56]) { const d=c.toDataURL("image/jpeg",q); if (d.length*0.75 < 590*1024) return d; }
  throw new Error(t("That image is too large."));
};
/* ---------- recommended poems of the week: full poems, 10 per page ---------- */
const FEAT_PAGE = 10;
pages.featured = async (params) => {
  const page=Math.max(1, parseInt(params.get("page"),10)||1);
  const [r, side]=await Promise.all([api("GET",`/poems?sort=recommended&full=1&limit=${FEAT_PAGE}&offset=${(page-1)*FEAT_PAGE}`), P.sidebar()]);
  const pages_=Math.max(1, Math.ceil(r.total/FEAT_PAGE));
  if(page>pages_&&r.total) return P.redirect("/featured");
  if(!r.total) return `<div class="grid"><div class="featured-page">
    <div class="breadcrumb-box"><a href="#/">${t("Home")}</a> » ${t("Recommended Poems")}</div>
    <h1>${t("Recommended Poems of the Week")}</h1>
    <p>${t("No recommended poems yet.")}</p>
    <p><a href="#/top/new">${t("Top New Poems")}</a> · <a href="#/potd">${t("Poem of the Day")}</a></p>
    ${P.isStaff()?`<p><a class="btn" href="#/admin/poems">${t("Choose poems to recommend")}</a></p>`:""}
  </div>${side}</div>`;
  if(r.automatic) return `<div class="grid"><div class="featured-page">
    <div class="breadcrumb-box"><a href="#/">${t("Home")}</a> » ${t("Recommended Poems")}</div>
    <h1>${t("Recommended Poems of the Week")}</h1>
    <p class="selection-note">${t("Automatic weekly selection. One poem per poet.")}</p>
    <div class="cards weekly-picks">${r.items.map(p=>P.poemCard(p)).join("")}</div>
    <p><a href="#/poems?sort=new">${t("New Poems")} →</a></p>
    ${P.isStaff()?`<p><a class="btn" href="#/admin/poems">${t("Choose poems to recommend")}</a></p>`:""}
  </div>${side}</div>`;
  const href=n=>`#/featured${n>1?"?page="+n:""}`;
  const pager=()=>{ if(pages_<2) return "";
    const from=Math.max(1,Math.min(page-2,pages_-4)), to=Math.min(pages_,from+4), nums=[];
    for(let i=from;i<=to;i++) nums.push(i===page?`<span class="gp-cur" aria-current="page">${i}</span>`:`<a class="gp" href="${href(i)}">${i}</a>`);
    return `<nav class="green-pager" aria-label="${esc(t("Pages"))}">${page>1?`<a class="gp" href="${href(page-1)}">${t("Previous")}</a>`:""}${nums.join("")}${to<pages_?`<a class="gp" href="${href(Math.min(pages_,to+1))}">…</a>`:""}${page<pages_?`<a class="gp" href="${href(page+1)}">${t("Next")}</a>`:""}</nav>`; };
  const card=p=>{
    const year=String(p.date||"").slice(0,4);
    const tags=[...p.categories.map(c=>[`#/poems?cat=${enc(c)}`,P.catName(c)]),...p.keywords.map(k=>[`#/search?q=${enc(k)}`,k]),[`#/form/${esc(P.formSlug(p.form))}`,P.formName(p.form)]];
    return `<article class="feat-poem" lang="${esc(p.lang)}">
      <div class="feat-bar">${P.avatar(p.poet_name,"",p.poet_photo)}
        <a class="fb-btn" href="#/poet/${esc(p.poet)}">${esc(p.poet_name)}</a>${P.premiumBadge(p.poet_premium)}${P.sampleBadge(p.poet_sample)}
        <a class="fb-btn" href="#/form/${esc(P.formSlug(p.form))}">${esc(P.formName(p.form))}</a>
        <a class="fb-btn" href="#/poem/${esc(p.id)}#comments" aria-label="${esc(t("Comments"))}: ${p.comments}" title="${esc(t("Comments"))}"><span aria-hidden="true">💬</span> ${p.comments}</a>
        <button class="fb-btn feat-like ${p.liked?"on":""}" data-id="${esc(p.id)}" title="${esc(t("Like"))}" aria-pressed="${p.liked}" aria-label="${esc(t("Like"))}: ${p.likes}"><span aria-hidden="true">♥</span> <span>${p.likes}</span></button>
        <button class="fb-btn feat-link" data-id="${esc(p.id)}" title="${esc(t("Copy link"))}" aria-label="${esc(t("Copy link"))}">🔗</button>
      </div>
      <div class="feat-body">
        <h2><a href="#/poem/${esc(p.id)}">${esc(p.title)}</a></h2>
        <div class="poem-full">${P.poemHtml(p.body)}</div>
        <p class="feat-copy">${p.famous?`${t("Public domain")} · <a href="#/poet/${esc(p.poet)}">${esc(p.poet_name)}</a>`:`${t("Copyright ©")} <a href="#/poet/${esc(p.poet)}">${esc(p.poet_name)}</a> | ${t("Year posted {year}",{year})}`}</p>
        <div class="feat-tags">${tags.map(([h,l])=>`<a href="${h}">${esc(l)}</a>`).join("")}</div>
      </div>
    </article>`; };
  return `<div class="grid"><div class="featured-page">
    <div class="breadcrumb-box"><a href="#/">${t("Home")}</a> » ${t("Recommended Poems")}</div>
    <h1>${t("Recommended Poems of the Week")}</h1>
    <p>${t("POETIO's editors read the poems our members publish and recommend the ones that stay with them. The newest recommendations come first.")}</p>
    <p>${t("You will find love poems and nature poems, free verse and sonnets, humour and grief, written in many languages by poets just starting out and by poets with years of practice.")}</p>
    <p>${t("Read them slowly, discover new poets, and leave a comment: specific, kind words help every poet grow.")}</p>
    <p><a href="#why">${t("Why these poems were recommended")}</a> | <a href="#join-us">${t("Become part of the POETIO community")}</a></p>
    <hr>
    ${pager()}
    <p><b>${t("Updated by the editors:")}</b> ${t("new recommendations are added as the editors read new poems. Page {page} of {total}.",{page,total:pages_})}</p>${r.items.map(card).join("")}
    ${pager()}
    <hr>
    <h2 id="why">${t("Why these poems were recommended")}</h2>
    <p>${t("The editors look for craft, originality, emotional truth and the ability to reach a reader. A recommendation is not a prize: it is an invitation to read. Every member's poem can be recommended; there is nothing to pay and nothing to apply for.")}</p>
    <h2 id="join-us">${t("Become part of the POETIO community")}</h2>
    <p>${t("Enjoyed these poems? Join POETIO for free: publish your own poems in any language, follow the poets you like, comment, and take part in contests and weekly challenges.")}
      ${P.ME?`<a href="#/write">${t("Write a Poem")}</a>`:`<a href="#/join?mode=register">${t("Join Free")}</a>`}</p>
  </div>${side}</div>`;
};
pages.featured.after = () => {
  document.querySelectorAll(".feat-like").forEach(b=>b.onclick=async()=>{
    if(!P.ME){ location.hash=P.loginLink(P.here()); return; }
    P.busy(b,true);
    try{ const r=await api("POST",`/poems/${enc(b.dataset.id)}/like`); b.classList.toggle("on",r.liked); b.setAttribute("aria-pressed",String(r.liked)); b.querySelector("span").textContent=r.likes; P.updateLike(b.dataset.id,r); }
    catch(e){ P.toast(e.message); } finally{ P.busy(b,false); }
  });
  document.querySelectorAll(".feat-link").forEach(b=>b.onclick=()=>{ const u=location.origin+"/poem/"+b.dataset.id;
    (navigator.clipboard&&window.isSecureContext?navigator.clipboard.writeText(u):Promise.reject()).then(()=>P.toast(t("Link copied")),()=>P.askDialog({title:t("Copy this link:"), input:true, value:u, confirmLabel:t("Done")}).catch(()=>{})); });
};
/* ---------- member rankings ---------- */
pages.top = async (params, sub) => {
  const all = sub==="all-time", sort = params.get("sort")||"";
  const [r, side] = await Promise.all([api("GET",`/top?period=${all?"all":"new"}`), P.sidebar()]);
  const coll = (a,b)=>a.localeCompare(b, P.lang, {sensitivity:"base"});
  const items = [...r.items];
  if (sort==="title") items.sort((a,b)=>coll(a.title,b.title)||a.rank-b.rank);
  else if (sort==="poet") items.sort((a,b)=>coll(a.poet_name,b.poet_name)||a.rank-b.rank);
  const base = all ? "#/top/all-time" : "#/top/new";
  const th = (key,label)=>{ const on = key===(sort==="title"||sort==="poet"?sort:"rank");
    return `<th${on?' aria-sort="ascending"':""}><a href="${base}${key==="rank"?"":"?sort="+key}">${label}</a></th>`; };
  const weeks = P.html(`<b>${t("{n} weeks",{n:r.days/7})}</b>`);
  const seeAlso = (all ? [["#/top/new",t("Top New Poems")],["#/poems?type=member",t("New Poems - All")],["#/featured",t("Recommended Poems of the Week")]]
    : [["#/poems?type=member",t("New Poems - All")],["#/top/all-time",t("Top Member Poems")]]).map(([h,l])=>`<li><a href="${h}">${l}</a></li>`).join("");
  const rows = items.map(p=>`<tr><td class="top-rank">${p.rank}</td>
    <td><a href="#/poem/${esc(p.id)}">${esc(p.title)}</a></td>
    <td><a href="#/poet/${esc(p.poet)}">${esc(p.poet_name)}</a>${P.sampleBadge(p.sample)}</td>
    <td class="top-num" title="${esc(t("Likes"))}"><span aria-hidden="true">♥</span><span class="sr-only">${esc(t("Likes"))}: </span>${p.likes}</td>
    <td class="top-num"><a href="#/poem/${esc(p.id)}#comments" class="mp-com" title="${esc(t("Comments"))}">💬 ${p.comments}</a></td></tr>`).join("");
  return `<div class="grid"><div class="top-page">
    <div class="breadcrumb-box"><a href="#/">${t("Home")}</a> » <a href="#/poems">${t("Poems")}</a> » ${t(all?"Top Member Poems":"Top New Poems")}</div>
    <h1>${t(all?"Top Member Poems":"Top New Poems")} (${items.length})</h1>
    <p>${all?"":t("Poems published in the last {weeks}.",{weeks})+" "}${t("Member poems are ranked by likes, then comments, then reads.")}</p>
    <p>${t("See also:")}</p><ul class="top-see">${seeAlso}</ul>
    ${items.length?`<div class="top-wrap"><table class="top-table">
      <thead><tr>${th("rank",t("Rank"))}${th("title",t("Poem Title"))}${th("poet",t("Poet"))}<th><span aria-hidden="true">♥</span><span class="sr-only">${t("Likes")}</span></th><th><span aria-hidden="true">💬</span><span class="sr-only">${t("Comments")}</span></th></tr></thead>
      <tbody>${rows}</tbody></table></div>`
      :`<p class="muted">${all?t("No member poems yet."):t("No poems were posted in the past {weeks}.",{weeks})} <a href="#/write">${t("Write a Poem")}</a></p>`}
  </div>${withSideBox(side, premiumBox())}</div>`;
};
/* ---------- member home: every setting and personal page in one place ---------- */
/* ---------- My Admin Home (reference layout) and its lists: /my/inbox, /my/outbox, /my/favorites, /my/favorited, /my/entries ---------- */
const MY_PAGE = 30;
const premiumBox = () => `<div class="my-prem-side">${t("Track your poems with statistics and publish unlimited books with {premium}.",{premium:P.html(`<a href="#/premium">${t("Free Premium")}</a>`)})}</div>`;
const withSideBox = (side, box) => side.replace('<aside class="side">', '<aside class="side">'+box);
async function myList(sub, params){
  const page=Math.max(1, parseInt(params.get("page"),10)||1), off=(page-1)*MY_PAGE;
  const TITLES={inbox:"My Inbox (Comments)",outbox:"My Outbox (Comments)",favorites:"My Favorite Poems",favorited:"My Poems that are Member Favorites",entries:"My Contest Entries"};
  const INTRO={inbox:"Comments other members left on your poems, newest first.",outbox:"Comments you wrote on other poems, newest first.",
    favorites:"Poems you liked. Press ♥ on a poem to add it here.",favorited:"Your poems that other members liked, most liked first.",entries:"The poems you entered in contests."};
  const [r, side]=await Promise.all([
    sub==="inbox"||sub==="outbox" ? api("GET",`/me/comments?box=${sub==="outbox"?"out":"in"}&offset=${off}`)
    : sub==="entries" ? api("GET","/me/home").then(h=>({items:h.entries,total:h.entries.length}))
    : api("GET",`/me/${sub}?offset=${off}`), P.sidebar()]);
  const pages_=Math.max(1, Math.ceil(r.total/MY_PAGE));
  const href=n=>`#/my/${sub}${n>1?"?page="+n:""}`;
  const pager=pages_<2?"":`<nav class="green-pager" aria-label="${esc(t("Pages"))}">${page>1?`<a class="gp" href="${href(page-1)}">${t("Previous")}</a>`:""}<span class="gp-cur" aria-current="page">${page}</span>${page<pages_?`<a class="gp" href="${href(page+1)}">${t("Next")}</a>`:""}</nav>`;
  let body;
  if(!r.items.length) body=`<p class="muted">${t("Nothing here yet.")}</p>`;
  else if(sub==="inbox"||sub==="outbox") body=`<div class="my-comments">${r.items.map(c=>`<div class="comment">
      ${sub==="inbox"?`<a href="#/poet/${esc(c.poet)}"><b>${esc(c.name)}</b></a> ${t("on")} `:`${t("On")} `}<a href="#/poem/${esc(c.poem)}#comments"><i>${esc(c.poem_title)}</i></a>${sub==="outbox"?` ${t("by")} <a href="#/poet/${esc(c.author)}">${esc(c.author_name)}</a>`:""}
      <span class="small muted">· ${P.fmtDate(c.date)}</span><div style="white-space:pre-line">${esc(c.text)}</div></div>`).join("")}</div>`;
  else if(sub==="entries") body=`<ul class="my-links">${r.items.map(e=>`<li><a href="#/poem/${esc(e.poem)}">${esc(e.poem_title)}</a> → <a href="#/contest/${esc(e.contest)}">${esc(L(e,"title"))}</a></li>`).join("")}</ul>`;
  else body=`<div class="cards">${r.items.map(p=>P.poemCard(p)).join("")}</div>`;
  return `<div class="grid"><div class="my-page">
    <p class="small"><a href="#/my">← ${t("My Admin Home")}</a></p>
    <h1 class="my-title">${t(TITLES[sub])} <span class="muted my-count">(${r.total})</span></h1>
    <p>${t(INTRO[sub])}</p>${body}${pager}
  </div>${side}</div>`;
}
/* My Poems: the member's own grid (reference layout: cream note, search box, sortable blue table, numbered pager) */
async function myPoems(params){
  const q=(params.get("q")||"").trim(), sort=params.get("sort")||"", dir=params.get("dir")||"", page=Math.max(1, parseInt(params.get("page"),10)||1);
  const r=await api("GET",`/me/poems?q=${enc(q)}&sort=${enc(sort)}&dir=${enc(dir)}&page=${page}`);
  const pages_=Math.max(1, Math.ceil(r.total/r.perPage));
  const link=o=>{ const x=new URLSearchParams(); const v={q,sort:r.sort,dir:r.dir,page:1,...o};
    if(v.q) x.set("q",v.q); if(v.sort!=="date") x.set("sort",v.sort); if(!(v.sort==="date"&&v.dir==="desc")&&!(v.sort!=="date"&&v.dir===((v.sort==="title"||v.sort==="form")?"asc":"desc"))) x.set("dir",v.dir); if(v.page>1) x.set("page",v.page);
    const s=x.toString(); return "#/my/poems"+(s?"?"+s:""); };
  const th=(key,label)=>{ const on=r.sort===key, nd=on?(r.dir==="asc"?"desc":"asc"):((key==="title"||key==="form")?"asc":"desc");
    return `<th${on?` aria-sort="${r.dir==="asc"?"ascending":"descending"}"`:""}><a href="${link({sort:key,dir:nd})}">${label}</a>${on?(r.dir==="asc"?" ▲":" ▼"):""}</th>`; };
  const pager=()=>{ if(pages_<2) return ""; const from=Math.max(1,Math.min(page-4,pages_-9)), to=Math.min(pages_,from+9), cells=[];
    for(let i=from;i<=to;i++) cells.push(i===page?`<span aria-current="page">${i}</span>`:`<a href="${link({page:i})}">${i}</a>`);
    if(to<pages_) cells.push(`<a href="${link({page:to+1})}" aria-label="${esc(t("Next"))}">…</a>`);
    return `<nav class="mp-pager" aria-label="${esc(t("Pages"))}">${cells.join("")}</nav>`; };
  const rows=r.items.map(p=>`<tr>
    <td><a href="#/write?edit=${esc(p.id)}">${t("Edit")}</a></td>
    <td class="mp-title"><button type="button" class="mp-pin${p.pinned?" on":""}" data-pin="${esc(p.id)}" aria-pressed="${p.pinned}" title="${esc(p.pinned?t("Pinned to the top of your public page — click to unpin"):t("Pin to the top of your public page"))}">📍</button> <a href="#/poem/${esc(p.id)}">${esc(p.title)}</a></td>
    <td>${p.views}</td>
    <td><a href="#/poem/${esc(p.id)}#comments" class="mp-com" title="${esc(t("Comments"))}">💬 ${p.comments}</a></td>
    <td class="nowrap">${P.fmtDate(p.date)}</td>
    <td>${p.featured?`<span class="mp-feat" title="${esc(t("Recommended"))}">✦</span>`:""}</td>
    <td>${esc(P.formName(p.form))}</td>
    <td><span aria-hidden="true">♥</span><span class="sr-only">${esc(t("Likes"))}: </span>${p.likes}</td>
    <td class="mp-del"><button type="button" class="mp-x" data-del="${esc(p.id)}" data-title="${esc(p.title)}" title="${esc(t("Delete"))}" aria-label="${esc(t("Delete")+": "+p.title)}">✖</button></td></tr>`).join("");
  return `<div class="mp-page">
    <h1 class="my-title">${t("My Poems")}</h1>
    <div class="my-url">
      <p><b>${t("This page is for you only!")}</b> ${t("Others can see your poems on your public POETIO poems page here:")}<br><a href="${esc(r.url)}">${esc(r.url)}</a></p>
      <p>📍 ${t("Pin a Favorite Poem. You can pin poems to the top of your {profile} so visitors immediately see the work you are most proud of.",{profile:P.html(`<a href="#/poet/me">${t("public profile")}</a>`)})}</p>
    </div>
    <div class="my-roundbox mp-search"><h2>${t("Search My Poems")}</h2>
      <p>${t("Use quotation marks to find an \"exact phrase\" in your poems.")}</p>
      <form id="mp-form" class="mp-form"><label for="mp-q" class="sr-only">${t("Search My Poems")}</label><input id="mp-q" value="${esc(q)}" maxlength="100">
        <button class="reg-btn">${t("Search My Poems")}</button> <a href="#/my/poems">${t("Reset")}</a></form>
    </div>
    <p class="mp-count"><b>${q?t("{n} of your {all} poems match your search.",{n:r.total,all:r.all}):t("You have {n} poems.",{n:r.all})}</b></p>
    <p class="mp-actions"><a href="#/write">${t("Add New Poem")}</a> | <a href="#" id="mp-export">${t("Export Poems")}</a> | <a href="#/my">${t("My Admin Home")}</a></p>
    ${r.items.length?`<div class="mp-wrap">${pager()}
    <table class="mp-table"><thead><tr><th>${t("Edit")}</th>${th("title",t("Go to Poem"))}${th("views",t("Views"))}${th("comments","💬")}${th("date",t("Posted"))}${th("featured",t("Featured"))}${th("form",t("Form"))}${th("likes","♥")}<th><span class="sr-only">${t("Delete")}</span></th></tr></thead>
    <tbody>${rows}</tbody></table>${pager()}</div>`:`<p class="muted">${q?t("No poems match your search."):r.all?t("No poems on this page in the selected language."):t("You have no poems yet.")} <a href="#/write">${t("Write a Poem")}</a></p>`}
  </div>`;
}
pages.my = async (params, sub) => {
  if(!P.ME) return P.needLogin(P.here());
  if(P.hasMemberPage?.(sub)) return P.memberPage(params,sub);
  if(sub==="poems") return myPoems(params);
  if(sub) { if(["inbox","outbox","favorites","favorited","entries"].includes(sub)) return myList(sub, params); return P.redirect("/my"); }
  const [h, side]=await Promise.all([api("GET","/me/home"), P.sidebar()]), me=P.ME;
  const li=(href,label,n)=>`<li><a href="${href}">${esc(label)}</a>${n!=null?` <span class="muted">(${n})</span>`:""}</li>`;
  const ul=items=>`<ul class="my-links">${items.filter(Boolean).join("")}</ul>`;
  const banner = me.premium
    ? `<div class="my-banner">★ ${t("You are a Premium Member.")} <a href="#/stats">${t("See your statistics")}</a></div>`
    : h.premiumRequest&&h.premiumRequest.status==="pending"
      ? `<div class="my-banner">${t("Your Premium request from {date} is waiting for a decision.",{date:P.fmtDate(h.premiumRequest.date)})}</div>`
      : `<div class="my-banner">${t("Become a {premium} today.",{premium:P.html(`<a href="#/premium">${t("Premium Member")}</a>`)})}</div>`;
  // link texts are plain text (P.tText does not escape); the HTML snippet escapes them once, the page escapes the snippet again
  const snippets=[P.tText("Poems by {name} on POETIO",{name:me.name}), P.tText("Read poetry by {name}",{name:me.name}), P.tText("Read my poetry on POETIO")]
    .map(label=>({ label, html:`<a href="${esc(h.url)}" target="_blank">${esc(label)}</a>` }));
  const admin=P.isAdmin();
  const feats=[t("Unlimited books in the library (free members: 1)."),t("Poem statistics: views, likes and comments for every poem."),t("Poem analysis: syllables per line, rhyme scheme and likely form."),t("Turn comments on your poems on or off."),t("The ★ Premium badge next to your name.")];
  return `<div class="grid"><div class="my-page">
    <h1 class="my-title">${t("My Admin Home:")} <span class="my-name">${esc(me.name)}</span></h1>
    <p>${t("Access all of your POETIO settings and features from this page.")}</p>
    <div class="my-url">
      <p><b>${t("This is the link to your public poetry page on POETIO:")}</b><br><a href="${esc(h.url)}">${esc(h.url)}</a> | <a href="#" id="my-copy" data-copy="${esc(h.url)}">${t("Copy link")}</a></p>
    </div>
    ${banner}
    ${P.isStaff()?`<div class="my-status ok">${admin?t("You are an administrator of POETIO."):t("You are an editor of POETIO.")} <a href="#/admin">${t("Administration")}</a></div>`:""}
    <div class="my-cols">
      <div>
        <h2>${t("Community")}</h2>
        ${ul([li("/my/messages",t("Private messages"),h.unreadMessages||null),li("/my/online",t("Members online")),li("/forum/wall",t("Community wall")),li("/my/friends",t("Find friends")),li("/my/unread",t("Unread poems")),li("/my/duels",t("Duel history")),li("/poetry/memorial","In memoriam"),li("/blog?author="+enc(me.id),P.lang==="ro"?"Blogul meu":"My blog")])}
        <h2>${t("My writing")}</h2>
        ${ul([li("/my/quotes",t("My quotes")),li("/my/stories",t("My stories")),li("/my/articles",t("My articles")),li("/my/wall",t("My wall posts")),P.isStaff()&&li("/my/memorial",t("My tributes"))])}
        <h2>${t("Personal Profile Links")}</h2>
        ${ul([li("#/account",t("My Profile & Settings")),li("#/account#photo",t("Change Profile Photo")),li("#/account#password",t("Change Password")),li("#/account#recovery",t("Change Email Address")),li("#/account#recovery",t("Change Security Question and Answer"))])}
        <h2>${t("My Links")}</h2>
        ${ul([li("#/my/poems",t("My Poems"),h.poems),li("#/write",t("Write a Poem")),li("#/my/inbox",t("My Inbox (Comments)"),h.inbox),li("#/my/outbox",t("My Outbox (Comments)"),h.outbox),li("#/notifications",t("Notifications"),h.unread||null)])}
        <hr>
        ${ul([h.books?li("#/poet/me?tab=bio#books",t("My Books"),h.books):"",li("#/books/new",t("Publish a Book"))])}
        <hr>
        ${ul([li("#/my/favorites",t("My Favorite Poems"),h.favorites),li("#/poet/me/following",t("My Favorite Poets"),h.following),li("#/poet/me/followers",t("My Followers"),h.followers),li("#/my/entries",t("My Contest Entries"),h.entries.length)])}
        <hr>
        ${ul([li("#/my/favorited",t("My Poems that are Member Favorites"),h.favorited),li("#/poems?following=1",t("Poems of Poets I Follow"))])}
        <h2>${t("Other Account Info")}</h2>
        ${ul([li("#/account#data",t("Download My Data")),li("#/account#data",t("Delete / Close My Account"))])}
      </div>
      <div class="stack">
        <div class="my-roundbox"><h2>${t("Premium Member Links")}</h2>
          ${me.premium?`<p>${t("Thank you for being a Premium Member! Your features:")}</p>`:`<p><a href="#/premium">${t("Get your ★ Premium Membership today")}</a> ${t("and access the GREAT features below.")}</p>`}
          <ul class="my-feats">${feats.map(f=>`<li>${esc(f)}</li>`).join("")}</ul>
          <div class="my-roundbox my-inner"><h3>${t("Premium Member Tools")}</h3>
            ${me.premium||P.isStaff()?ul([li("#/stats",t("My Poem Statistics")),li("#/tools/analysis",t("Poem Analysis")),li("#/books/new",t("Publish a Book (unlimited)")),li("#/account#settings",t("Allow or turn off comments"))])
              :`<p class="small muted">${t("Available after you become a Premium Member.")}</p>`}
          </div>
        </div>
        ${P.isStaff()?`<div class="my-roundbox"><h2>${t("POETIO Team Links")}</h2>${ul([li("#/admin/overview",t("Overview")),li("#/admin/reports",t("Reports")),li("#/admin/poems",t("Poems")),li("#/admin/comments",t("Comments")),admin&&li("#/admin/users",t("Users")),admin&&li("#/admin/premium",t("Premium requests")),admin&&li("#/admin/messages",t("Messages"))])}</div>`:""}
        <div class="my-share"><h2>${t("Links to My Poetry")}</h2>
          <p class="small">${t("Put these links on your website or blog so readers can find your poems on POETIO. Copy the HTML from a box and paste it into your page.")}</p>
          ${snippets.map((s,i)=>`<div class="snip"><a href="${esc(h.url)}" target="_blank" rel="noopener">${esc(s.label)}</a>
            <textarea readonly rows="3" id="snip-${i}" aria-label="${esc(t("HTML code"))}">${esc(s.html)}</textarea>
            <button type="button" class="btn-ghost snip-copy" data-for="snip-${i}">${t("Copy HTML")}</button></div>`).join("")}
        </div>
      </div>
    </div>
  </div>${me.premium?side:withSideBox(side, premiumBox())}</div>`;
};
function myPoemsAfter(params){
  const f=$("#mp-form"); if(!f) return;
  f.onsubmit=e=>{ e.preventDefault(); const v=$("#mp-q").value.trim(); location.hash="#/my/poems"+(v?"?q="+enc(v):""); };
  $$("[data-pin]").forEach(b=>b.onclick=async()=>{ P.busy(b,true);
    try{ const r=await api("POST",`/me/poems/${enc(b.dataset.pin)}/pin`,{pinned:!b.classList.contains("on")});
      b.classList.toggle("on",r.pinned); b.setAttribute("aria-pressed",String(r.pinned));
      b.title=r.pinned?t("Pinned to the top of your public page — click to unpin"):t("Pin to the top of your public page");
      P.invalidate(); P.toast(r.pinned?t("Pinned"):t("Unpinned")); }
    catch(err){ P.toast(err.message); } finally{ P.busy(b,false); } });
  $$("[data-del]").forEach(b=>b.onclick=()=>P.confirmDo(P.tText("Delete “{title}” for good? This cannot be undone.",{title:b.dataset.title}), async()=>{
    await api("DELETE","/poems/"+enc(b.dataset.del)); P.invalidate(); P.toast(t("Poem deleted")); P.route({keepScroll:true}); }));
  const ex=$("#mp-export");
  ex.onclick=async e=>{ e.preventDefault();
    try{ const d=await api("GET","/me/export");
      const txt=d.poems.slice().sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at))).map(p=>`${p.title}\n${String(p.created_at).slice(0,10)}${p.form?" · "+p.form:""}\n\n${P.plainPoem(p.body)}\n`).join("\n----------\n\n");
      const url=URL.createObjectURL(new Blob([`${P.ME.name} — POETIO\n\n`+txt],{type:"text/plain;charset=utf-8"}));
      const a=document.createElement("a"); a.href=url; a.download=`poetio-poems-${P.ME.id}-${P.today()}.txt`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),5000); }
    catch(err){ P.toast(err.message); } };
}
pages.my.after = (params, sub) => {
  if(P.hasMemberPage?.(sub)) return P.memberAfter(params,sub);
  if(sub==="poems") return myPoemsAfter(params);
  const copy=async(text)=>{ try{ await navigator.clipboard.writeText(text); P.toast(t("Copied")); }catch(e){ P.toast(t("Select the text and copy it with Ctrl+C.")); } };
  const c=$("#my-copy"); if(c) c.onclick=e=>{ e.preventDefault(); copy(c.dataset.copy); };
  document.querySelectorAll(".snip-copy").forEach(b=>b.onclick=()=>{ const ta=$("#"+b.dataset.for); ta.select(); copy(ta.value); });
  document.querySelectorAll(".snip textarea").forEach(ta=>ta.onfocus=()=>ta.select());
};
/* ---------- Profile & Settings (reference layout: links, peach Profile box, Yes/No settings, Premium box, sidebar) ---------- */
pages.account = async () => {
  if(!P.ME) return P.needLogin("/account");
  const [r, side]=await Promise.all([P.fetchSession(), P.sidebar()]);
  if(!r.user || r.user.id!==P.ME?.id) throw new Error(t("Could not verify your session."));
  const me=r.user, rec=r.recovery||{email:"",question:""}, st=r.settings||{};
  const premium=me.premium||me.role==="admin"||me.role==="editor";
  const jump=(id,l)=>`<a href="#/account" data-jump="${id}">${l}</a>`;
  const yn=(name,on,label,note="",dis=false)=>`<div class="set-row"><div class="set-label">${label}</div>
    <label class="set-radio"><input type="radio" name="${name}" value="1"${on?" checked":""}${dis?" disabled":""}> ${t("Yes")}</label>
    <label class="set-radio"><input type="radio" name="${name}" value="0"${on?"":" checked"}${dis?" disabled":""}> ${t("No")}</label>
    ${note?`<div class="set-note">${note}</div>`:""}</div>`;
  const link=`${location.origin}/poet/${me.id}`;
  return `<div class="grid"><div><div class="acct-box">
    <h1 class="reg-title">${t("Profile & Settings")}</h1>
    <p>${t("Manage your POETIO settings and personal information on this page.")} ${P.premiumBadge(me.premium)}${P.roleBadge(me.role)}</p>
    <p class="acct-links">${jump("photo",t("Change Profile Photo"))}<br>${jump("password",t("Change Password"))}<br>${jump("recovery",t("Change Email Address"))}<br>${jump("recovery",t("Change Security Question and Answer"))}</p>
    <p class="acct-tabs">${jump("profile",t("Profile"))} | ${jump("settings",t("Settings"))} | ${jump("data",t("Your data"))} <b class="acct-req">${t("Fields marked * are required.")}</b></p>
    <form id="prof-form">
    <h2 id="profile" class="acct-h">${t("Profile")}</h2>
    <div class="acct-peach">
      <label for="p-name">${t("Pen Name:")}<span class="req">*</span></label><input id="p-name" required minlength="2" maxlength="40" value="${esc(me.name)}">
      <span class="set-note">${t("Shown on your poems and comments.")}</span>
      <div class="acct-field"><b>${t("Link to Your Poems:")}</b><br><a href="#/poet/${esc(me.id)}">${esc(link)}</a>
        <span class="set-note">${t("User name: {user}. User names cannot be changed.",{user:me.username})}</span></div>
      <label for="p-email-ro">${t("E-mail:")}</label>
      <div class="acct-inline"><input id="p-email-ro" class="acct-ro" readonly tabindex="-1" value="${esc(rec.email||"")}" placeholder="${esc(t("(none)"))}"> ${jump("recovery",t("Update Email"))}</div>
      <label for="p-country">${t("Country:")}</label><select id="p-country">${P.countryOptions(me.country)}</select>
      <label for="p-bio">${t("Short bio:")}</label><textarea id="p-bio" class="short" maxlength="300">${esc(me.bio)}</textarea>
    </div>
    <h2 id="settings" class="acct-h">${t("Settings")}</h2>
    ${yn("s-nc",st.notifyComments!==false,t("Comment Notifications:"),t("Notify me (in My Member Area) when someone comments on my poetry."))}
    ${yn("s-nr",st.notifyReplies!==false,t("Reply Notifications:"),t("Notify me when someone replies in a forum topic I wrote in."))}
    ${yn("s-online",st.showOnline,t("Show me online"),t("Visible only to signed-in members when my profile is in the directory."))}
    ${yn("s-messages",st.allowMessages,t("Allow private messages"),t("Turning this off stops new messages in both directions. Your conversations remain available."))}
    ${yn("s-dir",st.showInDirectory!==false,t("Show Me in the Member Directory:"),t("When set to No, you are left out of the poet lists and the member faces on the home page. Your poems and your poet page stay public."))}
    <div class="acct-peach acct-prem">
      <h3><a href="#/premium">${t("Premium Member Features")}</a></h3>
      ${yn("s-ac",st.allowComments!==false,t("Allow Commenting on My Poetry:"),premium?t("When set to No, nobody can leave new comments on your poems."):t("This is a {premium} feature.",{premium:P.html(`<a href="#/premium">${t("Premium")}</a>`)}),!premium)}
    </div>
    <hr class="acct-hr">
    <p class="acct-btns"><button class="reg-btn">${t("Submit")}</button> <button type="button" class="reg-btn" id="prof-cancel">${t("Cancel")}</button></p>
    </form>

    <p><a href="/poet/me#profile-cover">${P.lang==='ro'?'Coperta profilului':'Profile cover'} · ★ Premium</a></p>
    <h2 id="photo" class="acct-h">${t("Profile photo")}</h2>
    <div class="photo-row">${P.avatar(me.name,"avatar-lg",me.photo)}<div class="grow">
      <p class="small muted">${t("JPG, PNG or WebP. It appears on your poet page and next to your name. Use a photo of yourself or an image you have the right to use.")}</p>
      <label for="ph-file" class="sr-only">${t("Choose a photo")}</label><input type="file" id="ph-file" accept="image/jpeg,image/png,image/webp">
      <p class="mt-sm"><button type="button" class="reg-btn" id="ph-up">${t("Upload photo")}</button> ${me.photo?`<button type="button" class="btn-ghost" id="ph-del">${t("Remove photo")}</button>`:""}</p>
    </div></div>

    <h2 id="password" class="acct-h">${t("Change password")}</h2>
    <form id="pw-form" class="acct-form">
      <label for="pw-cur">${t("Current password")}</label><input id="pw-cur" type="password" autocomplete="current-password" required>
      <label for="pw-new">${t("New password")}</label><input id="pw-new" type="password" autocomplete="new-password" required minlength="8" maxlength="200">
      <p class="mt-sm"><button class="reg-btn">${t("Change Password")}</button></p>
    </form>

    <h2 id="recovery" class="acct-h">${t("E-mail and Security Question")}</h2>
    <p class="small muted">${t("If you forget your password, you can set a new one by answering your security question. Your e-mail address is optional and never shown publicly.")}</p>
    ${rec.question?"":`<p class="warn-line">${t("Your account has no security question yet: add one so you can recover it.")}</p>`}
    <form id="rec-form" class="acct-form">
      <label for="rc-email">${t("E-mail (optional)")}</label><input id="rc-email" type="email" maxlength="120" value="${esc(rec.email)}">
      <label for="rc-q">${t("Security question")}</label><input id="rc-q" ${rec.question?"":"required "}minlength="5" maxlength="120" value="${esc(rec.question)}">
      <label for="rc-a">${t("Answer")} ${rec.question?`<span class="muted small">(${t("leave empty to keep the current answer")})</span>`:""}</label><input id="rc-a" ${rec.question?"":"required "}minlength="2" maxlength="80" autocomplete="off">
      <label for="rc-pw">${t("Current password")}</label><input id="rc-pw" type="password" autocomplete="current-password" required>
      <p class="mt-sm"><button class="reg-btn">${t("Save")}</button></p>
    </form>

    <h2 class="acct-h">${t("Premium")}</h2>${me.premium?`<p>★ ${t("Your account is Premium.")} <a href="#/stats">${t("See your statistics")}</a></p>`:`<p class="muted">${t("Unlimited books, statistics and advanced tools.")} <a href="#/premium">${t("Learn more")}</a></p>`}

    <h2 id="data" class="acct-h">${t("Your data")}</h2><p class="small muted">${t("Download a copy of everything POETIO keeps about you, or delete your account and everything you published.")} <a href="#/privacy">${t("Privacy Policy")}</a></p>
    <p><button class="btn-ghost" id="export-btn">⬇ ${t("Download my data")}</button></p>
    <form id="del-form" class="acct-form"><label for="del-pw">${t("Delete my account — type your password to confirm")}</label><input id="del-pw" type="password" autocomplete="current-password" required>
      <p class="mt-sm"><button class="btn-danger">${t("Delete my account")}</button></p></form>
    <hr class="acct-hr">
    <p><button class="btn-ghost" id="signout">${t("Sign out")}</button></p>
  </div></div>${side}</div>`;
};
pages.account.after = () => {
  const pf=$("#prof-form"); if(!pf) return;
  $$("[data-jump]").forEach(a=>a.onclick=e=>{ e.preventDefault(); const el=document.getElementById(a.dataset.jump); if(el) el.scrollIntoView({behavior:"smooth",block:"start"}); });
  const radio=n=>{ const x=$(`input[name="${n}"]:checked`); return x?x.value==="1":undefined; };
  pf.onsubmit=async e=>{ e.preventDefault(); const b=$("button",pf); P.busy(b,true);
    try{ const settings={notifyComments:radio("s-nc"),notifyReplies:radio("s-nr"),showInDirectory:radio("s-dir"),showOnline:radio("s-online"),allowMessages:radio("s-messages")};
      if(!$('input[name="s-ac"]').disabled) settings.allowComments=radio("s-ac");
      const r=await api("PUT","/me",{name:$("#p-name").value,country:$("#p-country").value,bio:$("#p-bio").value,settings}); P.ME=r.user; P.renderUser(); P.invalidate(); P.updatePresence(); P.toast(t("Profile saved")); }
    catch(err){ P.toast(err.message); } finally{ P.busy(b,false); } };
  $("#prof-cancel").onclick=()=>P.route({keepScroll:true});   // drops the unsaved changes
  const up=$("#ph-up"), del=$("#ph-del");
  up.onclick=async()=>{ const f=$("#ph-file").files[0]; if(!f){ P.toast(t("Choose a photo first.")); return; } P.busy(up,true);
    try{ const data=await P.shrinkPhoto(f); const r=await api("PUT","/me/photo",{data}); P.ME=r.user; P.renderUser(); P.invalidate(); P.toast(t("Photo saved")); P.route({keepScroll:true}); }
    catch(err){ P.toast(err.message); P.busy(up,false); } };
  if(del) del.onclick=()=>P.confirmDo(t("Remove your profile photo?"), async()=>{ const r=await api("DELETE","/me/photo"); P.ME=r.user; P.invalidate(); P.toast(t("Photo removed")); P.route({keepScroll:true}); });
  const rf=$("#rec-form");
  rf.onsubmit=async e=>{ e.preventDefault(); const b=$("button",rf); P.busy(b,true);
    try{ await api("PUT","/me/recovery",{email:$("#rc-email").value.trim(),question:$("#rc-q").value,answer:$("#rc-a").value,current:$("#rc-pw").value}); P.toast(t("Saved")); P.route({keepScroll:true}); }
    catch(err){ P.toast(err.message); P.busy(b,false); } };
  const pw=$("#pw-form");
  pw.onsubmit=async e=>{ e.preventDefault(); const b=$("button",pw); P.busy(b,true);
    try{ await api("PUT","/me/password",{current:$("#pw-cur").value,password:$("#pw-new").value}); pw.reset(); P.toast(t("Password changed")); }
    catch(err){ P.toast(err.message); } finally{ P.busy(b,false); } };
  $("#signout").onclick=P.signOut;
  $("#export-btn").onclick=async e=>{ const b=e.currentTarget; P.busy(b,true);
    try{ const data=await api("GET","/me/export"); const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
      const a=document.createElement("a"); a.href=url; a.download=`poetio-${P.ME.id}-${P.today()}.json`; document.body.appendChild(a); a.click(); a.parentNode.removeChild(a); setTimeout(()=>URL.revokeObjectURL(url),5000); }
    catch(err){ P.toast(err.message); } finally{ P.busy(b,false); } };
  const df=$("#del-form");
  df.onsubmit=async e=>{ e.preventDefault();
    if(!(await P.confirmDialog(P.tText("Delete your account for good? Your poems, comments, forum posts and books will be deleted too. This cannot be undone.")))) return;
    const b=$("button",df); P.busy(b,true);
    try{
      const result=await api("DELETE","/me",{password:$("#del-pw").value});
      if(result.ok!==true) throw new Error(t("Invalid server response. Please check before trying again."));
      P.endSession();
      P.toast(P.tText("Your account has been deleted."));
    }
    catch(err){ P.toast(err.message); P.busy(b,false); } };
};

/* ---------- search ---------- */
pages.search = async (params) => {
  const q=(params.get("q")||"").trim();
  const inp=$("#search-input"); if(inp) inp.value=q;
  if(!q) return `<h1>${t("Search")}</h1><p class="muted">${t("Type something in the search box above.")}</p>`;
  const [r, side]=await Promise.all([api("GET","/search?q="+enc(q)),P.sidebar()]), ql=PN.searchKey(q);
  const total=r.poemTotal ?? r.poems.length;
  const exactTitle=r.poems.some(p=>PN.searchKey(p.title)===ql);
  const byAuthor=r.poets.filter(p=>PN.searchContains(p.name,ql));
  const results=byAuthor.length ? r.poems.filter(p=>byAuthor.some(a=>a.id===p.poet)) : [];
  const other=r.poems.filter(p=>!results.includes(p));
  const terms=r.terms||[];
  const forms=PN.forms.filter(f=>PN.searchContains([f.name,f.name_ro,f.def,f.def_ro].join(" "),ql));
  const sec=(title,n,html)=>n?`<h2 class="mt">${title} (${n})</h2>${html}`:"";
  return `<div class="grid"><div class="search-results"><h1>${t("Results for “{q}”",{q})}</h1>
    ${terms.map(d=>`<p><a href="/dictionary/${d.id}#definition"><b>${t("Dictionary")} · ${esc(L(d,"name"))}</b></a> — ${esc(L(d,"def"))}</p>`).join("")}
    ${sec(t("Poets"),r.poets.length,`<div class="cards">${r.poets.map(P.poetCard).join("")}</div>`)}
    <h2 class="mt">${t("Poems")} (${total})</h2>
    ${total && !exactTitle && !byAuthor.length?`<p class="muted">${t("No exact title match. These poems match your search in other ways.")}</p>`:""}
    ${total>r.poems.length?`<p><a href="#/poems?q=${enc(q)}">${t("Browse all matching poems")} →</a></p>`:""}
    ${results.length && other.length && !exactTitle ? `<h3>${t("Poems by matching authors")}</h3>${poemTable(results)}<h3>${t("Other matches")}</h3>${poemTable(other)}` : r.poems.length?poemTable(r.poems):`<p class="muted">${t("No poems found.")}</p>`}
    ${sec(t("Books"),r.books.length,`<div class="card">${r.books.map(b=>`<div class="list-row"><div class="grow"><a class="title" href="#/book/${esc(b.id)}">${esc(L(b,"title"))}</a><div class="small muted">${esc(b.author_name)}${P.sampleBadge(b.sample)}</div></div></div>`).join("")}</div>`)}
    ${sec(t("Forum"),r.threads.length,`<div class="card">${r.threads.map(th=>`<div class="list-row"><a class="title" href="#/thread/${th.id}">${esc(th.title)}</a>${P.sampleBadge(th.sample)}</div>`).join("")}</div>`)}
    ${sec(t("Blog"),r.posts.length,`<div class="card">${r.posts.map(po=>`<div class="list-row"><a class="title" href="#/post/${esc(po.id)}">${esc(L(po,"title"))}</a></div>`).join("")}</div>`)}
    ${sec(t("Poetic Forms"),forms.length,`<div class="pill-row">${forms.map(f=>`<a class="tag" href="#/form/${f.id}">${esc(L(f,"name"))}</a>`).join("")}</div>`)}
    </div>${side}</div>`;
};

/* ---------- forms & quotes ---------- */
const CHOOSE_FORMS = [
  ["A short, focused poem", ["haiku","tanka","cinquain","epigram"], "Small forms make every word count and keep the poem on one image, one moment or one idea."],
  ["A poem that rhymes", ["limerick","sonnet","villanelle","ballad"], "Their rhyme schemes give the poem a clear structure and a music the reader can hear."],
  ["A poem without required rhyme", ["free-verse","prose-poetry","found-poetry"], "You can give all your attention to images, voice and meaning, without fitting a rhyme scheme."],
  ["A poem that tells a story", ["narrative","ballad","epic"], "They have room for characters, places, conflict and events, and carry the reader from beginning to end."],
  ["A personal or emotional poem", ["lyric","elegy","ode"], "They are made for expressing feelings, honouring someone or something and thinking about what matters."],
  ["A poem for live performance", ["spoken-word","ballad"], "Voice, rhythm, pace and contact with the audience are at the centre of these forms."],
  ["A visually creative poem", ["concrete","diamante","acrostic"], "Shape, layout or hidden letters become part of what the poem says."],
  ["A challenging formal poem", ["sestina","villanelle","pantoum","ghazal"], "Repeated lines, returning end-words and strict rhymes turn structure into a puzzle worth solving."],
  ["A beginner-friendly poem", ["acrostic","couplet","cinquain","free-verse"], "They give you a simple frame, or enough freedom, to start writing without complicated rules."],
];
const formById = id => PN.forms.find(f=>f.id===id);
const formLink = id => { const f=formById(id); return f?`<a href="#/form/${f.id}">${esc(L(f,"name"))}</a>`:""; };
/* the famous example (or a POETIO example) of a form, as HTML */
function formExample(g){
  const ex=g.ex; if(!ex) return "";
  if(ex.none) return `<p class="small"><i>${esc(L(ex,"note"))}</i></p>`;
  const body=`<div class="fx-lines${ex.center?" center":""}">${esc(ex.own?L(ex,"lines"):ex.lines)}</div>`;
  const head=ex.own ? `<div class="small"><i>${t("Example written by the POETIO team")}</i></div>` : `<div><i>${esc(L(ex,"t"))}</i> ${t("by")} ${esc(L(ex,"by"))}</div>`;
  return `${head}${body}${!ex.own&&ex.note?`<div class="small muted fx-note">${esc(L(ex,"note"))}</div>`:""}`;
}
pages.forms = async () => {
  const side = await P.sidebar();
  const guide = PN.formGuide.filter(g=>formById(g.id));
  const fold = s => s.normalize("NFD").replace(/[̀-ͯ]/g,"");
  const az = [...PN.forms.map(f=>{ const g=PN.formGuide.find(x=>x.id===f.id); return {name:L(f,"name"), def:g?L(g,"d"):L(f,"def"), id:f.id}; }),
    ...PN.formsAZ.map(([n,nro,d,dro])=>({name:P.lang==="ro"?nro:n, def:P.lang==="ro"?dro:d}))]
    .sort((a,b)=>a.name.localeCompare(b.name,P.lang));
  const byLetter = new Map(); az.forEach(x=>{ const k=fold(x.name)[0].toUpperCase(); if(!byLetter.has(k)) byLetter.set(k,[]); byLetter.get(k).push(x); });
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
  const fl = id => formLink(id);
  return `<div class="grid"><div class="types-page">
    <div class="breadcrumb-box"><a href="#/">${t("Home")}</a> » <a href="#/poems">${t("Poems")}</a> » ${t("Types of Poems")}</div>
    <h1>${t("Types of Poems: 30 Popular Poetry Forms With Examples")}</h1>
    <p>${t("Discover the main types of poems and poetic forms, each with a clear definition and an example. Read about popular forms such as")} ${fl("acrostic")}, ${fl("haiku")}, ${fl("lyric")}, ${fl("narrative")} ${t("and")} ${fl("sonnet")}, ${t("and learn how each one works: its length, its rhyme scheme or meter and the way it shapes a poem, so you can recognise every major form and try writing it yourself.")}</p>
    <p><b>${t("See also:")}</b></p>
    <ul class="see-also">${[["art-form","Poetry as a Literary Art Form"],["top-30","30 Popular Forms of Poetry"],["choose","Choose a Poetry Form"],["understanding","Understanding the Types of Poetry"],["a-z","Complete A–Z Guide"]].map(([a,l])=>`<li><a href="#${a}">${t(l)}</a></li>`).join("")}<li><a href="#/tools/syllables">${t("Syllable Counter")}</a></li><li><a href="#/tools/rhymes">${t("Rhyme Finder")}</a></li></ul>
    <h2 id="art-form">${t("Poetry as a Literary Art Form")}</h2>
    <p>${t("Poetry is the art of using language for its sound and shape as much as for its meaning. Through rhythm, rhyme, imagery and the length of the line, a poem says in a few words what prose would need pages for. It is one of the oldest arts: people sang, prayed and told their history in verse long before they wrote it down, and every culture has its own forms.")}</p>
    <p>${t("Knowing the types of poetry, its forms and its genres helps readers notice how a poem is built, and helps writers choose the shape that suits what they want to say. A form is not a cage: it is a tool, and the best poets know when to keep its rules and when to break them.")}</p>
    <h2 id="top-30">${t("30 Popular Forms of Poetry")}</h2>
    <p>${t("Poetry takes many forms, each offering a different way to shape ideas, images, stories and feelings. Below are 30 of the forms most often read, taught and written today, from strict forms such as the sonnet and the villanelle to the open field of free verse. For each one you will find its definition, its length, its rhyme scheme or meter and a famous example. Follow a form's name to read POETIO members' poems in that form, or to write your own.")}</p>
    <div class="table-wrap"><table class="data forms-table"><thead><tr><th class="num">${t("No.")}</th><th>${t("Form")}</th></tr></thead><tbody>
    ${guide.map((g,i)=>{ const f=formById(g.id); return `<tr id="f-${f.id}"><td class="num">${i+1}</td><td>
      <h3><a href="#/form/${f.id}">${esc(L(f,"name"))}</a></h3>
      <h4>${t("Definition")}</h4><p>${esc(L(g,"d"))}</p>
      <p><a href="#/form/${f.id}">${t("Full definition and {form} poems",{form:L(f,"name")})}</a></p>
      <h4>${t("Length")}</h4><p>${esc(L(g,"len"))}</p>
      <h4>${t("Rhyme Scheme or Meter")}</h4><p>${esc(L(g,"rm"))}</p>
      <h4>${g.ex&&g.ex.own?t("Example"):t("Famous Example or Excerpt")}</h4>${formExample(g)}
    </td></tr>`; }).join("")}
    </tbody></table></div>
    <h2 id="choose">${t("Choose a Poetry Form")}</h2>
    <p>${t("The best form depends on what you want to say and how much structure you enjoy. Some forms set firm rules for rhyme, meter and line length; others leave you almost free. Use this table to find a form that fits your subject, your experience and your style.")}</p>
    <div class="table-wrap"><table class="data choose-table"><thead><tr><th>${t("What Do You Want to Write?")}</th><th>${t("Forms to Consider")}</th><th>${t("Why They Fit")}</th></tr></thead><tbody>
      ${CHOOSE_FORMS.map(([w,ids,why])=>`<tr><td>${t(w)}</td><td>${ids.map(fl).join(", ")}</td><td>${t(why)}</td></tr>`).join("")}
    </tbody></table></div>
    <p>${t("Forms often overlap, so there is no single right choice. Try more than one and notice how each structure changes the rhythm, the emphasis and the meaning of your poem.")}</p>
    <h2 id="understanding">${t("Understanding the Types of Poetry")}</h2>
    <p>${t("People use several words for the kinds of poems. A form is a set of rules about lines, rhyme or meter, like the sonnet or the haiku. A type or genre describes what a poem does: it tells a story (narrative, epic, ballad), expresses a feeling (lyric, elegy, ode) or plays with how it looks or sounds (concrete, spoken word). A poem can belong to several at once: a ballad is a form and a story, an elegy can be a sonnet.")}</p>
    <p>${t("Learning the types of poetry deepens the pleasure of reading and gives writers more tools. Read the examples aloud, then try writing a few lines in a form you have never used: the limits of a form often lead to words you would not have found otherwise.")}</p>
    <h2 id="a-z">${t("Complete A–Z Guide")}</h2>
    <p class="az-letters">${letters.map(l=>byLetter.has(l)?`<a href="#az-${l}">${l}</a>`:`<span class="muted">${l}</span>`).join(" ")}</p>
    <p>${t("Poetry goes far beyond the best-known forms. Use this A–Z guide to explore traditional, modern and experimental forms from around the world. Choose a letter to see each form's definition; forms with a link have their own page with poems by POETIO members.")}</p>
    ${letters.filter(l=>byLetter.has(l)).map(l=>`<h3 id="az-${l}" class="az-head">${l}</h3><dl class="az-list">${byLetter.get(l).map(x=>`<dt>${x.id?`<a href="#/form/${x.id}">${esc(x.name)}</a>`:esc(x.name)}</dt><dd>${esc(x.def)}</dd>`).join("")}</dl>`).join("")}
  </div>${side}</div>`;
};
pages.form = async (params, id) => {
  const f=PN.forms.find(x=>x.id===id); if(!f) return P.notFound();
  const g=PN.formGuide.find(x=>x.id===id);
  const [list, side] = await Promise.all([api("GET","/poems?limit=24&sort=liked&form="+enc(f.name)), P.sidebar()]);
  return `<div class="grid"><div>
    <div class="breadcrumb"><a href="#/forms">${t("Types of Poems")}</a> › ${esc(L(f,"name"))}</div>
    <div class="card"><h1>${esc(L(f,"name"))}</h1><div class="muted small">${esc(L(f,"lines"))}</div><p>${esc(L(f,"def"))}</p>
    ${g?`<h3>${t("Length")}</h3><p>${esc(L(g,"len"))}</p><h3>${t("Rhyme Scheme or Meter")}</h3><p>${esc(L(g,"rm"))}</p><h3>${g.ex&&g.ex.own?t("Example"):t("Famous Example or Excerpt")}</h3><div class="form-ex">${formExample(g)}</div>`
       :`<h3>${t("Example")}</h3><div class="form-example">${esc(L(f,"example"))}</div>`}
    <p style="margin-top:16px"><a class="btn" href="#/write?form=${enc(f.name)}">${t("Write a {form}",{form:L(f,"name")})}</a> <a class="linkish" href="#/forms#f-${f.id}">${t("All types of poems")}</a></p></div>
    ${list.items.length?`<div class="section-head mt"><h2>${t("{form} Poems",{form:L(f,"name")})}</h2>${list.total>list.items.length?`<a href="#/poems?form=${enc(f.name)}">${t("See all")}</a>`:""}</div>
    <div class="cards">${list.items.map(p=>P.poemCard(p)).join("")}</div>`:""}
  </div>${side}</div>`;
};
/* ---------- Poem of the Day (/potd): one recommended poem a day, and the last week's ---------- */
pages.potd = async () => {
  const [r, side] = await Promise.all([api("GET","/potd"), P.sidebar()]);
  const day = d => new Date(d+"T12:00:00Z").toLocaleDateString(P.lang==="ro"?"ro-RO":"en-GB",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
  const p = r.poem;
  return `<div class="grid"><div class="potd-page">
    <div class="breadcrumb-box"><a href="#/">${t("Home")}</a> » <a href="#/poems">${t("Poems")}</a> » ${t("Poem of the Day")}</div>
    <h1>${t("Poem of the Day")}</h1>
    <p>${r.byVotes?(P.lang==='ro'?'Poezia unui membru cu cele mai multe aprecieri primite ieri.':'A member poem with the most likes received yesterday.'):p?.famous?t("Today’s selection comes from the classic poetry collection."):(P.lang==='ro'?'În lipsa voturilor de ieri, citim o recomandare a redacției.':'With no votes yesterday, today’s pick comes from the editors.')}</p>
    ${p?`<article class="potd card" lang="${esc(p.lang)}">
      <div class="potd-date">${esc(day(r.date))}</div>
      <h2><a href="#/poem/${esc(p.id)}">${esc(p.title)}</a></h2>
      <div class="byline">${P.avatar(p.poet_name,"",p.poet_photo)}<div><a href="#/poet/${esc(p.poet)}"><b>${esc(p.poet_name)}</b></a>${P.premiumBadge(p.poet_premium)}${P.sampleBadge(p.poet_sample)}<div class="small muted">${esc(P.formName(p.form))} · ${esc(P.catName(p.category))}</div></div></div>
      <div class="poem-full">${P.poemHtml(p.body)}</div>
      <p><a class="btn" href="#/poem/${esc(p.id)}#comments">${t("Read and comment")}</a> <a class="linkish" href="#/featured">${t("All recommended poems")}</a></p>
    </article>`:`<div class="empty card">${t("No poem today yet.")}</div>`}
    ${r.previous.length?`<h2 class="mt">${t("Previous Poems of the Day")}</h2>
    <div class="table-wrap"><table class="data"><thead><tr><th>${t("Date")}</th><th>${t("Poem")}</th><th>${t("Poet")}</th></tr></thead><tbody>
      ${r.previous.map(x=>`<tr><td class="nowrap">${P.fmtDate(x.date)}</td><td><a href="#/poem/${esc(x.poem.id)}">${esc(x.poem.title)}</a></td><td><a href="#/poet/${esc(x.poem.poet)}">${esc(x.poem.poet_name)}</a>${P.sampleBadge(x.poem.poet_sample)}</td></tr>`).join("")}
    </tbody></table></div>`:""}
  </div>${side}</div>`;
};
pages.quotes = (params) => {
  const tp=params.get("topic")||"";
  const topics=[...new Set(PN.quotes.map(q=>q.topic))];
  const list=PN.quotes.filter(q=>!tp||q.topic===tp);
  return `<div class="breadcrumb"><a href="#/tools">${t("Tools & Games")}</a></div><h1>${t("Poetry Quotes")}</h1><p><a href="/forum/quotes">${t("Member quotes")}</a> · <a href="/my/quotes">${t("My quotes")}</a></p><p class="muted">${t("Words about words: what poets have said about poetry, love, life and time.")}</p>
  <div class="tabs"><a href="#/quotes" class="${tp?"":"active"}">${t("All")}</a>${topics.map(x=>`<a href="#/quotes?topic=${enc(x)}" class="${x===tp?"active":""}">${esc(P.lang==="ro"?({Wisdom:"Înțelepciune",Inspiration:"Inspirație",Motivation:"Motivație",Friendship:"Prietenie"}[x]||t(x)):x)}</a>`).join("")}</div>
  <div class="cards">${list.map(q=>`<div class="card"><blockquote>“${esc(L(q,"text"))}”<footer>— ${esc(q.by)}, <i>${esc(q.src)}</i></footer></blockquote><a href="/quote/${PN.quotes.indexOf(q)+1}">${P.lang==="ro"?"Deschide citatul":"Open quote"} →</a></div>`).join("")}</div>
  ${P.lang==="ro"?`<p class="small muted mt">${t("Quotes translated into Romanian by the POETIO team.")}</p>`:""}`;
};

pages.about = () => `<div class="narrow-wide"><h1>${t("About POETIO")}</h1>
  <p>${t("POETIO is an international home for poets and poetry readers. Members publish poems in any language, comment on each other's work, follow the poets they love and take part in contests and weekly challenges.")}</p>
  <p>${t("Alongside new writing you'll find classic poems in the public domain, a library of members' books and editors' anthologies, a forum, a blog and tools and games for poets.")}</p>
  <p>${t("The interface is available in Romanian and English. Poems posted by members remain the property of their authors.")}</p>
  ${P.ME?"":`<p><a class="btn" href="#/join?mode=register">${t("Join Free")}</a></p>`}</div>`;
})();
