/* Member pages are never part of the public HTML or the history cache. */
(function(){
"use strict";
const {api,pages,esc,enc,t,tn,$,$$}=P;
const l=(en,ro)=>P.lang==="ro"?ro:en;
const writing={quotes:"My quotes",stories:"My stories",articles:"My articles",wall:"My wall posts",memorial:"My tributes"};
const sections={messages:"Private messages",friends:"Find friends",online:"Members online",unread:"Unread poems",duels:"Duel history"};
const link=(url,label)=>`<a href="${esc(url)}">${esc(label)}</a>`;
const pm=id=>"/my/messages?to="+enc(id);
const page=q=>Math.min(100000,Math.max(1,parseInt(q.get("page"),10)||1));
const action=(href,text)=>`<a class="btn btn-sm" href="${esc(href)}">${esc(text)}</a>`;
const settings=()=>link("/account#settings",t("Settings"));
const empty=text=>`<p class="notice">${esc(text)}</p>`;
const date=at=>`<time class="small muted">${esc(P.fmtDateTime(at))}</time>`;
const person=u=>`<div class="byline">${P.avatar(u.name,"",u.photo)}<div><b>${link("/poet/"+enc(u.id),u.name)}</b>
  ${u.country?`<div class="small muted">${esc(P.countryName(u.country))}</div>`:""}</div></div>`;
const messageLink=u=>u.id===P.ME.id?"":action(pm(u.id),t("Send message"));
function pager(q,more) {
  const n=page(q);
  const href=i=>{const params=new URLSearchParams(q);params.set("page",i);return location.pathname+"?"+params};
  return n>1||more?`<nav class="member-actions">${n>1?link(href(n-1),t("Previous")):""} ${n} ${more?link(href(n+1),t("Next")):""}</nav>`:"";
}
const memberNav=active=>`<nav class="member-nav">${Object.entries(sections).map(([k,v])=>
  `<a href="/my/${k}"${active===k?' aria-current="page"':''}>${t(v)}</a>`).join("")}</nav>`;
P.communityLinks=()=>`<nav class="member-nav">
  ${link("/forum/wall",t("Community wall"))}${link("/my/online",t("Members online"))}
  ${link("/my/friends",t("Find friends"))}${link("/my/messages",t("Private messages"))}
  ${link("/forum/quotes",t("Member quotes"))}${link("/forum/stories",t("Short stories"))}
  ${link("/forum/articles",t("Articles"))}${link("/explore/memorial","In memoriam")}</nav>`;
P.exploreLinks=()=>`<nav class="member-nav">${[["classics","Classic poets A–Z"],["periods","Poets by period"],["movements","Literary movements"],
  ["women","Women poets"],["forms","Poets by form"],["haiku","Haiku"],["sonnet","Sonnet"],["winners","Top 100 contest winners"],["recent","Recent publications"]]
  .map(([k,v])=>link("/explore/"+k,t(v))).join("")}</nav>`;
pages.explore=async(q,key)=> (await api("GET","/explore/"+enc(key||"classics")+"?ui="+P.lang)).html;

// A visible, signed-in tab sends a heartbeat only after the member opts in.
let lastBeat=0;
async function beat(force=false){
  if(!P.ME?.visibleOnline || document.hidden || !force && Date.now()-lastBeat<18000) return;
  lastBeat=Date.now();
  try { await api("POST","/me/presence",{visible:true}); } catch { lastBeat=0; }
}
P.updatePresence=()=>beat(true);
document.addEventListener("visibilitychange",()=>beat(true));
setInterval(()=>beat(),20000);
const onlineList=items=>items.map(u=>`<div class="member-row">${person(u)}${u.id===P.ME.id?l("You","Tu"):messageLink(u)}</div>`).join("")||
  empty(l("Nobody is visible right now.","Niciun membru nu este vizibil acum."));
function visibility(data){
  return `<p>${data.visible?l("You are visible.","Ești vizibil în listă."):l("You are hidden.","Nu apari în listă.")}
    ${data.listed?`<button type="button" class="btn-ghost btn-sm" id="toggle-online" aria-pressed="${data.visible}">${data.visible?
      l("Hide my status","Ascunde-mă"):t("Show me online")}</button>`:l("Enable your directory listing first.","Activează mai întâi afișarea în director.")}
    ${settings()}</p>`;
}
async function online(){
  await beat(true);
  const data=await api("GET","/me/online");
  return `<p>${l("Members active in the past minute who opted to appear here. This list updates automatically.","Aici apar membrii activi în ultimul minut care au ales să fie vizibili. Lista se actualizează automat.")}</p>
    <div id="visibility">${visibility(data)}</div>
    <div id="online-list" aria-live="polite">${onlineList(data.items)}</div>`;
}
function onlineAfter(el){
  const status=$("#visibility");
  let revision=0;
  async function refresh(){
    const version=++revision;
    const data=await api("GET","/me/online");
    if(!el.isConnected || version!==revision) return;
    if(data.visible!==P.ME.visibleOnline){
      P.ME.visibleOnline=data.visible;
      if(data.visible) beat(true);
    }
    updateHtml(status,visibility(data));
    updateHtml(el,onlineList(data.items));
  }
  status.onclick=async e=>{
    const b=e.target.closest("#toggle-online");
    if(!b || b.disabled) return;
    b.disabled=true;
    revision++;
    try{
      const data=await api("PUT","/me/presence",{visible:b.getAttribute("aria-pressed")!=="true"});
      P.ME.visibleOnline=data.visible;
      if(el.isConnected) await refresh();
    }catch(err){P.toast(err.message)} finally {b.disabled=false;}
  };
  watch(el,refresh,5000);
}
async function friends(q){
  const mutual=q.get("mutual")==="1";
  const typed=q.get("q")?.trim()||"";
  const country=typed && P.COUNTRIES.find(([,value])=>PN.searchKey(P.countryName(value))===PN.searchKey(typed));
  const data=await api("GET","/me/friends?"+new URLSearchParams({q:country?country[1]:typed,page:page(q),mutual:mutual?"1":"0"}));
  return `<p>${l("Follow a poet to see their new poems. When you follow each other, you appear in each other’s friends list.","Urmărește un poet pentru a-i vedea poeziile noi. Când vă urmăriți reciproc, apăreți în lista de prieteni.")}</p>
    <form id="friend-search" class="member-actions">
    <input type="search" maxlength="80" name="q" aria-label="${t("Search")}" placeholder="${l("Name, username or country","Nume, utilizator sau țară")}" value="${esc(q.get("q"))}">
    <label><input type="checkbox" name="mutual" value="1"${mutual?' checked':''}> ${l("Friends only","Doar prieteni")}</label>
    <button>${t("Search")}</button></form>
    ${data.items.map(u=>`<div class="member-row">${person(u)}<div class="member-actions">
      ${u.followsMe?`<span class="tag">${u.following?l("Friends","Prieteni"):l("Follows you","Te urmărește")}</span>`:""}
      <button class="btn-ghost btn-sm" data-friend="${esc(u.id)}">${u.following?t("Unfollow"):t("Follow this poet")}</button>
      ${messageLink(u)}</div></div>`).join("")||empty(l("No members matched.","Nu am găsit membri."))}${pager(q,data.more)}`;
}
function chatLines(items){
  return items.map(m=>`<div class="chat-line${m.mine?' mine':''}" data-id="${m.id}" data-new="${m.unread}">
    <div>${esc(m.body)}</div>${date(m.at)}</div>`).join("")||empty(l("Write the first message.","Trimite primul mesaj."));
}
function inbox(data,q){
  return `${data.enabled?"":empty(l("You have disabled private messaging.","Ai dezactivat mesajele private."))}
    ${data.items.map(u=>`<a class="member-row inbox-row" href="${esc(pm(u.id))}">${P.avatar(u.name,"",u.photo)}
      <div class="grow"><b>${esc(u.name)}</b> ${u.unread?`<span class="tag">${t("Unread")} · ${u.unread}</span>`:""}
      <div>${esc(u.preview)}</div></div>${date(u.at)}</a>`).join("")||empty(l("No conversations yet.","Nu ai încă nicio conversație."))}
    ${pager(q,data.more)}
    ${data.blocked.length?`<h2>${l("Blocked members","Membri blocați")}</h2>${data.blocked.map(u=>link(pm(u.id),u.name)).join(" · ")}`:""}`;
}
async function messages(q){
  const to=q.get("to");
  if(!to){
    const data=await api("GET","/me/messages?page="+page(q));
    return `<div class="member-actions">${action("/my/friends",l("New message","Mesaj nou"))} ${settings()}</div>
      <div id="inbox" aria-live="polite">${inbox(data,q)}</div>`;
  }
  const data=await api("GET","/me/messages/"+enc(to));
  return `<div class="member-row">${person(data.peer)}
    <div class="member-actions">${link("/my/messages",l("All conversations","Toate conversațiile"))}
    <button class="btn-ghost btn-sm" id="block-peer" data-block="${Number(!data.blocked)}">${data.blocked?l("Unblock","Deblochează"):l("Block messages","Blochează mesajele")}</button></div></div>
    <button class="linkish" id="earlier"${data.more?"":" hidden"}>${l("Earlier messages","Mesaje mai vechi")}</button>
    <div id="conversation" role="log" aria-label="${t("Private messages")}">${chatLines(data.items)}</div>
    <form id="send-message"${data.enabled?"":" hidden"}><label for="message-body">${t("Message")}</label>
       <textarea maxlength="4000" required id="message-body" rows="3"></textarea>
       <button>${t("Send message")}</button></form>
    <p id="chat-unavailable"${data.enabled?" hidden":""}>${t("Messaging is unavailable.")} ${settings()}</p>`;
}
function chatAfter(to){
  const box=$("#conversation"), form=$("#send-message"), earlier=$("#earlier");
  if(!box) return;
  const path="/me/messages/"+enc(to);
  let updating=false,marking=false,pending=false;
  async function mark(){
    if(!box.isConnected || document.hidden || marking || box.scrollHeight-box.scrollTop-box.clientHeight>60) return;
    const last=$$('[data-new="1"]',box).at(-1);
    if(!last) return;
    marking=true;
    try{ await api("POST",path+"/read",{through:Number(last.dataset.id)}); }
    finally {marking=false;}
    $$('[data-new="1"]',box).filter(el=>Number(el.dataset.id)<=Number(last.dataset.id)).forEach(el=>el.dataset.new="0");
    P.refreshUnread(true);
  }
  box.scrollTop=box.scrollHeight;
  box.onscroll=()=>mark().catch(()=>{});
  mark().catch(()=>{});
  async function refresh(){
    if(!box.isConnected || document.hidden) return;
    if(updating){pending=true;return;}
    updating=true;
    try{
      const last=Number(box.lastElementChild?.dataset.id||0);
      const data=await api("GET",path+"?after="+last);
      if(!box.isConnected) return;
      form.hidden=!data.enabled;
      $("#chat-unavailable").hidden=data.enabled;
      const block=$("#block-peer");
      block.dataset.block=String(Number(!data.blocked));
      block.textContent=data.blocked?l("Unblock","Deblochează"):l("Block messages","Blochează mesajele");
      const additions=data.items.filter(m=>m.id>last);
      if(additions.length){
        const bottom=box.scrollHeight-box.scrollTop-box.clientHeight<60;
        if(!last) box.replaceChildren();
        box.insertAdjacentHTML("beforeend",chatLines(additions));
        if(bottom || additions.at(-1).mine) box.scrollTop=box.scrollHeight;
      }
      if(data.more) pending=true;
      await mark();
    } finally {
      updating=false;
      if(pending){pending=false;refresh().catch(()=>{});}
    }
  }
  earlier.onclick=async()=>{
    earlier.disabled=true;
    try{
      const data=await api("GET",path+"?before="+box.firstElementChild.dataset.id);
      const height=box.scrollHeight;
      if(data.items.length) box.insertAdjacentHTML("afterbegin",chatLines(data.items));
      box.scrollTop=box.scrollHeight-height;
      earlier.hidden=!data.more;
    } catch(e){P.toast(e.message)} finally {earlier.disabled=false;}
  };
  $("#block-peer").onclick=async e=>{
    try{ await api("PUT",path+"/block",{blocked:e.currentTarget.dataset.block==="1"}); await refresh(); }
    catch(err){P.toast(err.message)}
  };
  if(form) form.onsubmit=async e=>{
    e.preventDefault();
    const area=$("#message-body",form), button=$("button",form), body=area.value.trim();
    if(!body || button.disabled) return;
    button.disabled=area.disabled=true;
    try{
      await api("POST",path,{body});
      area.value="";
      await refresh();
    }catch(err){P.toast(err.message)} finally {button.disabled=area.disabled=false;area.focus();}
  };
  watch(box,refresh,5000);
}
// Only the active view polls. Preserve focus and don't announce identical updates.
function updateHtml(el,html){
  const template=document.createElement("template");
  template.innerHTML=html;
  if(el.innerHTML===template.innerHTML) return false;
  const target=document.activeElement, focus=el.contains(target);
  el.replaceChildren(template.content);
  if(focus){
    const replacement=$$("button,a",el).find(b=>target.id?b.id===target.id:b.href===target.href);
    replacement?.focus({preventScroll:true});
  }
  return true;
}
function watch(el,fn,ms){
  let busy=false;
  const refresh=async()=>{
    if(!el.isConnected || busy || document.hidden) return;
    busy=true;
    try {await fn()} catch(e) {
      if(el.isConnected && [401,403,404].includes(e.status)) P.route();
    } finally {busy=false;}
  };
  const id=setInterval(refresh,ms);
  document.addEventListener("visibilitychange",refresh);
  P.stopMemberUpdates=()=>{
    clearInterval(id);
    document.removeEventListener("visibilitychange",refresh);
    P.stopMemberUpdates=null;
  };
}
async function unread(q){
  const type=q.get("type")||"all";
  const data=await api("GET","/me/unread?"+new URLSearchParams({type,page:page(q)}));
  return `<p>${l("Opening a poem while signed in marks both language versions as read. Earlier visits are not tracked.","Când deschizi o poezie autentificat, ambele versiuni sunt marcate drept citite. Vizitele de dinaintea introducerii funcției nu sunt înregistrate.")}</p>
    <nav class="member-nav">${[["all","All poems"],["member","Member poems"],["famous","Classic Poems"]].map(([key,title])=>
      `<a href="/my/unread?type=${key}"${type===key?' aria-current="page"':''}>${t(title)}</a>`).join("")}</nav>
    <div class="member-row"><b>${tn(data.total,"{n} poem","{n} poems")}</b>
      <button class="linkish" id="clear-reads">${l("Clear reading history","Șterge istoricul lecturilor")}</button></div>
    ${data.items.map(P.poemRow).join("")||empty(l("Nothing left to read here.","Ai citit toate poeziile din această selecție."))}${pager(q,page(q)*24<data.total)}`;
}
async function duels(q){
  const data=await api("GET","/me/duels?page="+page(q));
  return `<p>${link("/game/duel",t("Poetry Duel"))} · ${l("Only duels you chose to save appear here.","Aici apar doar duelurile pe care ai ales să le salvezi.")}</p>
    ${data.items.map(d=>`<details class="saved-duel"><summary><b>${esc(d.prompt)}</b> · ${date(d.at)}</summary>
      <div class="duel-pair">${[d.first,d.second].map((body,i)=>`<article><h3>${t(i?"Second poet":"First poet")}</h3><div>${esc(body)}</div></article>`).join("")}</div>
      <button class="linkish" data-delete-duel="${d.id}">${t("Delete")}</button></details>`).join("")||
      empty(l("No saved duels yet.","Nu ai încă dueluri salvate."))}${pager(q,data.more)}`;
}
async function works(q,sub){
  const edit=q.get("edit");
  if(edit){
    const {thread}=await api("GET","/threads/"+enc(edit));
    if(thread.category!==sub || thread.poet!==P.ME.id || thread.locked) return P.notFound();
    return `<form id="edit-writing" data-id="${thread.id}">
      ${sub==="wall"?"":`<label for="work-title">${t("Title")}</label><input id="work-title" value="${esc(thread.title)}" required minlength="3" maxlength="150">`}
      <label for="work-body">Text</label><textarea id="work-body" required maxlength="${sub==="wall"?1200:10000}">${esc(thread.body)}</textarea>
      <div class="member-actions"><button>${t("Save")}</button>${link("/my/"+sub,t("Cancel"))}</div></form>`;
  }
  const data=await api("GET","/me/writing/"+sub+"?page="+page(q));
  return `<div class="member-actions">${action("/forum/"+sub+(sub==="wall"?"":"/new"),l("New post","Publică un text"))}
    ${link("/forum/"+sub,l("Public page","Pagina publică"))}</div>
    ${data.items.map(w=>`<div class="member-row"><div><b>${link("/thread/"+w.id,w.title)}</b><br>${date(w.at)}</div>
      <div class="member-actions">${w.locked?"":link("/my/"+sub+"?edit="+w.id,t("Edit"))}
      <button class="linkish" data-delete-work="${w.id}">${t("Delete")}</button></div></div>`).join("")||
      empty(l("No posts yet.","Nu ai publicat încă niciun text aici."))}${pager(q,data.more)}`;
}

const loaders={messages,online,friends,unread,duels};
P.hasMemberPage=sub=>Object.hasOwn(loaders,sub)||Object.hasOwn(writing,sub);
P.memberHeading=sub=>t(Object.hasOwn(writing,sub)?writing[sub]:sections[sub]);
P.memberPage=async(q,sub)=>{
  const own=Object.hasOwn(writing,sub);
  const body=await (own?works(q,sub):loaders[sub](q));
  return `<section class="member-page"><h1>${P.memberHeading(sub)}</h1>
    ${own?`<nav class="member-nav">${Object.entries(writing).filter(([k])=>k!=="memorial"||P.isStaff()).map(([k,v])=>
      `<a href="/my/${k}"${sub===k?' aria-current="page"':''}>${t(v)}</a>`).join("")}</nav>`:memberNav(sub)}${body}</section>`;
};
P.memberAfter=(q,sub)=>{
  if(sub==="messages" && q.get("to")) chatAfter(q.get("to"));
  const list=$("#inbox");
  if(list) watch(list,async()=>{
    const data=await api("GET","/me/messages?page="+page(q));
    if(list.isConnected && updateHtml(list,inbox(data,q))) P.refreshUnread(true);
  },5000);
  const online=$("#online-list");
  if(online) onlineAfter(online);
  const search=$("#friend-search");
  if(search) search.onsubmit=e=>{e.preventDefault();P.go("/my/friends?"+new URLSearchParams(new FormData(search)));};
  $$("[data-friend]").forEach(b=>b.onclick=async()=>{
    b.disabled=true;
    try{await api("POST","/poets/"+enc(b.dataset.friend)+"/follow",{}); P.invalidate(); if(b.isConnected) P.route({keepScroll:true});}
    catch(e){P.toast(e.message);b.disabled=false;}
  });
  const clear=$("#clear-reads");
  if(clear) clear.onclick=()=>P.confirmDo(l("Mark all poems as unread?","Marchezi toate poeziile drept necitite?"),async()=>{
    await api("DELETE","/me/reads"); P.route();
  });
  $$("[data-delete-duel]").forEach(b=>b.onclick=()=>P.confirmDo(l("Delete this duel?","Ștergi acest duel?"),async()=>{
    await api("DELETE","/me/duels/"+b.dataset.deleteDuel); P.route({keepScroll:true});
  }));
  $$("[data-delete-work]").forEach(b=>b.onclick=()=>P.confirmDo(l("Delete this post and its replies?","Ștergi textul și răspunsurile primite?"),async()=>{
    await api("DELETE","/threads/"+b.dataset.deleteWork); P.route({keepScroll:true});
  }));
  const edit=$("#edit-writing");
  if(edit) edit.onsubmit=async e=>{
    e.preventDefault();
    try{
      await api("PUT","/me/writing/"+edit.dataset.id,{title:$("#work-title")?.value,body:$("#work-body").value});
      if(edit.isConnected) P.go("/my/"+sub);
    } catch(err){P.toast(err.message)}
  };
};
})();

