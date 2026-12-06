/* POETIO pages: contests, weekly challenges, library, forum, blog, community */
(function(){
"use strict";
const {pages, api, t, tn, L, esc, enc, $, $$} = P;

/* ---------- contests ---------- */
const contestTabs = active => `<div class="tabs"><a href="#/contests" class="${active==="contests"?"active":""}">🏆 ${t("Contests")}</a><a href="#/challenges" class="${active==="challenges"?"active":""}">✍ ${t("Weekly Challenges")}</a></div>`;
pages.contests = async () => {
  const r=await api("GET","/contests");
  const groups={open:[],soon:[],closed:[]};
  r.items.forEach(c=>groups[c.status].push(c));
  groups.closed.reverse();
  const card=c=>{ const st=P.statusInfo(c.status,c.opens,c.deadline); return `<div class="card contest"><span class="status ${st.key}">${esc(st.label)}</span><h3 style="margin-top:.5em"><a href="#/contest/${esc(c.id)}">${esc(L(c,"title"))}</a></h3><p class="small">${esc(L(c,"desc"))}</p><div class="meta"><span class="prize">🏆 ${esc(P.tText(c.prize))}</span><span>📝 ${esc(P.formsLabel(c.forms))}</span><span>👥 ${tn(c.entries,"{n} entry","{n} entries")}</span><span>⏰ ${P.fmtDate(c.deadline)}</span></div></div>`; };
  return `<h1>${t("Poetry Contests")}</h1>${contestTabs("contests")}
  <p class="muted">${t("Free to enter. One entry per member. New contests every month — pick one and share your best work.")}</p>
  ${P.isAdmin()?`<p><a class="btn btn-sm" href="#/admin/contest/new">+ ${t("New contest")}</a></p>`:""}
  <h2>${t("Open Now")}</h2><div class="cards">${groups.open.map(card).join("")||`<p class="muted">${t("None right now.")}</p>`}</div>
  <h2 class="mt">${t("Coming Soon")}</h2><div class="cards">${groups.soon.map(card).join("")||`<p class="muted">${t("None scheduled.")}</p>`}</div>
  <h2 class="mt">${t("Recently Closed")}</h2><div class="cards">${groups.closed.map(card).join("")||`<p class="muted">${t("None yet.")}</p>`}</div>`;
};
pages.contest = async (params, id) => {
  const [c, side] = await Promise.all([api("GET","/contests/"+enc(id)), P.sidebar()]);
  const st=P.statusInfo(c.status,c.opens,c.deadline);
  let enter="";
  if(c.myEntry) enter=`<h3>${t("Your entry")}</h3>${P.poemRow(c.myEntry)}`;
  else if(c.status==="open"){
    const ok=c.myPoems.filter(p=>p.eligible);
    if(!P.ME) enter=`<p class="notice"><a href="${P.loginLink("/contest/"+id)}">${t("Sign in or join")}</a> ${t("to enter this contest.")}</p>`;
    else if(!ok.length) enter=`<p class="notice">${c.myPoems.length?t("None of your poems fit this contest's rules yet."):t("You have no poems yet.")} <a href="#/write?contest=${esc(c.id)}">${t("Write a poem for this contest")} →</a></p>`;
    else enter=`<h3>${t("Enter the contest")}</h3><form id="enter-form" class="filters"><select id="enter-poem" aria-label="${esc(t("Your poem"))}">${ok.map(p=>`<option value="${esc(p.id)}">${esc(p.title)} (${esc(P.formName(p.form))})</option>`).join("")}</select><button>${t("Enter Poem")}</button><a class="btn btn-ghost" href="#/write?contest=${esc(c.id)}">${t("Write a new one")}</a></form>`;
  }
  const rows=[["Prize",P.tText(c.prize)],["Judge",c.judge],["Form",P.formsLabel(c.forms)],["Max lines",c.maxLines],["Opens",P.fmtDate(c.opens)],["Deadline",P.fmtDate(c.deadline)],["Entries",c.entries]];
  return `<div class="grid"><div>
    <div class="breadcrumb"><a href="#/contests">${t("Contests")}</a> › ${esc(L(c,"title"))}</div>
    <div class="card"><span class="status ${st.key}">${esc(st.label)}</span><h1 style="margin-top:.4em">${esc(L(c,"title"))}</h1><p>${esc(L(c,"desc"))}</p>
      <table class="kv">${rows.map(([k,v])=>`<tr><th>${t(k)}</th><td>${esc(v)}</td></tr>`).join("")}</table>
      <h3 class="mt">${t("Rules")}</h3>
      <ul class="small"><li>${t("One entry per member.")}</li><li>${t("Your poem must be your own original work.")}</li><li>${t("Maximum {n} lines, form: {forms}.",{n:c.maxLines,forms:P.formsLabel(c.forms)})}</li><li>${t("Previously published poems are welcome if you hold the rights.")}</li><li>${t("Winners are announced within 7 days of the deadline.")}</li></ul>
      ${enter}
      ${P.isAdmin()?`<p class="mt"><a class="btn btn-sm btn-ghost" href="#/admin/contest/${esc(c.id)}">✎ ${t("Edit contest")}</a></p>`:""}
    </div>
    ${c.winners&&c.winners.length?`<div class="section-head mt"><h2>🏆 ${t("Winners")}</h2></div>${c.winners.map((p,i)=>`<div class="card mb"><b>${[t("1st Place"),t("2nd Place"),t("3rd Place")][i]||t("Honorable mention")}</b>${P.poemRow(p)}</div>`).join("")}`:""}
    ${c.entryList?`<div class="section-head mt"><h2>${t("All entries")} (${c.entryList.length})</h2><span class="small muted">${t("Visible to editors only")}</span></div><div class="card">${c.entryList.filter(Boolean).map(P.poemRow).join("")||`<p class="muted">${t("No entries yet.")}</p>`}</div>`:""}
  </div>${side}</div>`;
};
pages.contest.after = (params,id) => {
  const f=$("#enter-form");
  if(f) f.onsubmit=async e=>{ e.preventDefault(); const btn=$("button",f); P.busy(btn,true);
    try{ await api("POST",`/contests/${enc(id)}/enter`,{poem:$("#enter-poem").value}); P.invalidate(); P.toast(t("Entered! Good luck.")); P.route(); }
    catch(err){ P.toast(err.message); P.busy(btn,false); } };
};

/* ---------- weekly challenges ---------- */
pages.challenges = async () => {
  const r=await api("GET","/challenges");
  const row=c=>`<div class="list-row"><div class="grow"><a class="title" href="#/challenge/${c.id}">${esc(L(c,"title"))}</a><div class="small muted">${P.fmtDate(c.starts)} – ${P.fmtDate(c.ends)} · ${tn(c.entries,"{n} answer","{n} answers")}</div></div></div>`;
  return `<h1>${t("Weekly Challenges")}</h1>${contestTabs("challenges")}
  <p class="muted">${t("A new writing prompt every Monday. No prizes, no judges — just a reason to write this week.")}</p>
  ${P.isStaff()?`<p><a class="btn btn-sm" href="#/admin/challenges">+ ${t("New challenge")}</a></p>`:""}
  ${r.current?P.challengeBox(r.current):`<p class="muted">${t("No challenge this week.")}</p>`}
  ${r.upcoming.length?`<h2 class="mt">${t("Coming Soon")}</h2><div class="card">${r.upcoming.map(row).join("")}</div>`:""}
  <h2 class="mt">${t("Past challenges")}</h2><div class="card">${r.past.map(row).join("")||`<p class="muted">${t("None yet.")}</p>`}</div>`;
};
pages.challenge = async (params, id) => {
  const c=await api("GET","/challenges/"+enc(id));
  const st=P.statusInfo(c.status,c.starts,c.ends);
  let action="";
  if(c.myEntry) action=`<p class="notice">✓ ${t("You answered this challenge with")} <a href="#/poem/${esc(c.myEntry.id)}">${esc(c.myEntry.title)}</a>.</p>`;
  else if(c.status==="open"){
    if(!P.ME) action=`<p class="notice"><a href="${P.loginLink("/challenge/"+id)}">${t("Sign in or join")}</a> ${t("to answer the challenge.")}</p>`;
    else action=`<p><a class="btn" href="#/write?challenge=${c.id}">✍ ${t("Write a new poem")}</a></p>
      ${c.myPoems.length?`<form id="ch-form" class="filters"><select id="ch-poem" aria-label="${esc(t("Your poem"))}">${c.myPoems.map(p=>`<option value="${esc(p.id)}">${esc(p.title)}</option>`).join("")}</select><button class="btn-ghost">${t("Use an existing poem")}</button></form>`:""}`;
  }
  return `<div class="breadcrumb"><a href="#/challenges">${t("Weekly Challenges")}</a></div>
  <div class="card challenge-box"><span class="status ${st.key}">${esc(st.label)}</span><h1 style="margin-top:.4em">${esc(L(c,"title"))}</h1>
    <p class="lead">${esc(L(c,"prompt"))}</p><p class="small muted">${P.fmtDate(c.starts)} – ${P.fmtDate(c.ends)}</p>${action}
    ${P.isStaff()?`<button class="btn-ghost btn-sm" id="ch-del">🗑 ${t("Delete challenge")}</button>`:""}</div>
  <h2 class="mt">${t("Answers")} (${c.poems.length})</h2>
  ${c.poems.length?`<div class="cards">${c.poems.map(p=>P.poemCard(p)).join("")}</div>`:`<div class="empty card">${t("No answers yet. Be the first!")}</div>`}`;
};
pages.challenge.after = (params,id) => {
  const f=$("#ch-form");
  if(f) f.onsubmit=async e=>{ e.preventDefault(); try{ await api("POST",`/challenges/${enc(id)}/enter`,{poem:$("#ch-poem").value}); P.toast(t("Thanks for answering!")); P.invalidate(); P.route(); }catch(err){ P.toast(err.message); } };
  const d=$("#ch-del");
  if(d) d.onclick=()=>P.confirmDo(t("Delete this challenge?"), async()=>{ await api("DELETE","/admin/challenges/"+enc(id)); P.invalidate(); location.hash="#/challenges"; });
};

/* ---------- library ---------- */
const bookTile = b => `<a class="book" href="#/book/${esc(b.id)}"><div class="book-cover" style="--h:${P.hue(b.title)}"><span>${esc(L(b,"title"))}</span><small>${esc(b.author_name)}</small></div>
  <div class="small"><b>${esc(L(b,"title"))}</b><br><span class="muted">${b.kind==="anthology"?t("Anthology"):t("Book")} · ${tn(b.poems,"{n} poem","{n} poems")}</span></div></a>`;
pages.library = async (params) => {
  const kind=params.get("kind")||"";
  const r=await api("GET","/books"+(kind?"?kind="+kind:""));
  const tab=(k,l)=>`<a href="#/library${k?"?kind="+k:""}" class="${kind===k?"active":""}">${l}</a>`;
  return `<h1>${t("Library")}</h1><p class="muted">${t("Members' books and anthologies selected by the editors. Read them like a book, poem after poem.")}</p>
  <div class="tabs">${tab("",t("All"))}${tab("anthology",t("Anthologies"))}${tab("book",t("Members' books"))}</div>
  <p>${P.ME?`<a class="btn btn-sm" href="#/books/new">+ ${t("Publish a book from your poems")}</a>`:""} ${P.isStaff()?`<a class="btn btn-sm btn-ghost" href="#/books/new?kind=anthology">+ ${t("New anthology")}</a>`:""}</p>
  <div class="shelf">${r.items.map(bookTile).join("")||`<p class="muted">${t("The library is empty for now.")}</p>`}</div>`;
};
pages.book = async (params, id, sub) => {
  if(sub==="edit") return bookEditor(params, id);
  const r=await api("GET","/books/"+enc(id)); const b=r.book;
  return `<div class="breadcrumb"><a href="#/library">${t("Library")}</a> › ${b.kind==="anthology"?t("Anthologies"):t("Members' books")}</div>
  <div class="book-head card"><div class="book-cover big" style="--h:${P.hue(b.title)}"><span>${esc(L(b,"title"))}</span><small>${esc(b.author_name)}</small></div>
    <div><h1>${esc(L(b,"title"))}</h1><p class="muted">${b.kind==="anthology"?t("Anthology edited by {name}",{name:b.author_name}):t("by {name}",{name:b.author_name})} · ${P.fmtDate(b.date)} · ${tn(b.poems,"{n} poem","{n} poems")}</p>
    ${L(b,"description")?`<p>${esc(L(b,"description"))}</p>`:""}
    <h3>${t("Contents")}</h3><ol class="toc">${r.poems.map((p,i)=>`<li><a href="#bk-${i}" class="toc-link">${esc(p.title)}</a> <span class="small muted">— ${esc(p.poet_name)}</span></li>`).join("")}</ol>
    ${b.canEdit?`<p><a class="btn btn-sm btn-ghost" href="#/book/${esc(b.id)}/edit">✎ ${t("Edit")}</a> <button class="btn-sm btn-ghost" id="book-del">🗑 ${t("Delete")}</button></p>`:""}</div></div>
  <div class="reader">${r.poems.map((p,i)=>`<section class="reader-page" id="bk-${i}"><div class="small muted">${i+1} / ${r.poems.length}</div><h2>${esc(p.title)}</h2><div class="small"><a href="#/poet/${esc(p.poet)}">${esc(p.poet_name)}</a></div><div class="poem-full" lang="${esc(p.lang)}">${P.poemHtml(p.body)}</div><a class="small" href="#/poem/${esc(p.id)}">${t("Open poem page")} →</a></section>`).join("")}</div>`;
};
pages.book.after = (params, id, sub) => {
  if(sub==="edit") return bookEditorAfter(params, id);
  $$(".toc-link").forEach(a=>a.onclick=e=>{ e.preventDefault(); const el=document.getElementById(a.getAttribute("href").slice(1)); if(el) el.scrollIntoView({behavior:"smooth"}); });
  const d=$("#book-del");
  if(d) d.onclick=()=>P.confirmDo(t("Delete this book? The poems themselves are kept."), async()=>{ await api("DELETE","/books/"+enc(id)); location.hash="#/library"; });
};
pages.books = async (params, sub) => sub==="new" ? bookEditor(params, null) : (location.hash="#/library", null);
pages.books.after = (params, sub) => { if(sub==="new") bookEditorAfter(params, null); };

let bookSel=[];  // [{id,title,poet_name}]
async function bookEditor(params, id){
  if(!P.ME) return P.needLogin(P.here());
  let b=null, kind=params.get("kind")==="anthology"?"anthology":"book";
  if(id){ const r=await api("GET","/books/"+enc(id)); if(!r.book.canEdit) return `<div class="empty">${t("You cannot edit this book.")}</div>`; b=r.book; kind=b.kind; bookSel=r.poems.map(p=>({id:p.id,title:p.title,poet_name:p.poet_name})); }
  else bookSel=[];
  if(kind==="anthology"&&!P.isStaff()) return `<div class="empty">${t("Only editors can create anthologies.")}</div>`;
  const mine=await api("GET","/poems?limit=60&poet="+enc(P.ME.id));
  const limitNote = kind==="book"&&!P.ME.premium&&!P.isStaff()&&!id ? `<p class="notice">${t("Free accounts can publish 1 book. Premium members can publish unlimited books.")} <a href="#/premium">${t("Learn more")}</a></p>` : "";
  return `<div class="breadcrumb"><a href="#/library">${t("Library")}</a></div>
  <h1>${id?t("Edit book"):kind==="anthology"?t("New anthology"):t("Publish a book")}</h1>${limitNote}
  <form id="book-form" class="card">
    <div class="form-grid2">
      <div><label for="b-title">${t("Title (English)")}</label><input id="b-title" maxlength="120" value="${esc(b?b.title:"")}"></div>
      <div><label for="b-title-ro">${t("Title (Romanian)")}</label><input id="b-title-ro" maxlength="120" value="${esc(b&&b.title_ro||"")}"></div>
      <div><label for="b-desc">${t("Description (English)")}</label><textarea id="b-desc" class="short" maxlength="1000">${esc(b?b.description:"")}</textarea></div>
      <div><label for="b-desc-ro">${t("Description (Romanian)")}</label><textarea id="b-desc-ro" class="short" maxlength="1000">${esc(b&&b.description_ro||"")}</textarea></div>
    </div>
    <p class="small muted">${t("Fill in at least one language.")}</p>
    <div class="form-grid2 mt">
      <div><h3>${t("Contents")}</h3><ol id="sel-list" class="sel-list"></ol></div>
      <div><h3>${kind==="anthology"?t("Add poems"):t("Your poems")}</h3>
        ${kind==="anthology"?`<input id="b-search" type="search" placeholder="${esc(t("Search all poems…"))}"><div id="b-results" class="pick-list"></div>`:""}
        <div class="pick-list">${mine.items.map(p=>`<button type="button" class="pick" data-id="${esc(p.id)}" data-title="${esc(p.title)}" data-poet="${esc(p.poet_name)}">+ ${esc(p.title)}</button>`).join("")||`<p class="muted small">${t("You have no poems yet.")}</p>`}</div></div>
    </div>
    <p class="mt"><button id="b-save">${id?t("Save Changes"):t("Publish")}</button></p>
  </form>`;
}
function bookEditorAfter(params, id){
  const form=$("#book-form"); if(!form) return;
  const kind = params.get("kind")==="anthology" ? "anthology" : "book";
  const draw=()=>{ $("#sel-list").innerHTML = bookSel.map((p,i)=>`<li><span class="grow">${esc(p.title)} <span class="small muted">— ${esc(p.poet_name)}</span></span><button type="button" class="linkish" data-mv="${i}" data-d="-1" aria-label="${esc(t("Move up"))}">↑</button><button type="button" class="linkish" data-mv="${i}" data-d="1" aria-label="${esc(t("Move down"))}">↓</button><button type="button" class="linkish" data-rm="${i}" aria-label="${esc(t("Remove"))}">✕</button></li>`).join("") || `<li class="muted small">${t("Add poems from the list.")}</li>`;
    $$("[data-mv]").forEach(b=>b.onclick=()=>{ const i=+b.dataset.mv, j=i+(+b.dataset.d); if(j<0||j>=bookSel.length) return; [bookSel[i],bookSel[j]]=[bookSel[j],bookSel[i]]; draw(); });
    $$("[data-rm]").forEach(b=>b.onclick=()=>{ bookSel.splice(+b.dataset.rm,1); draw(); }); };
  const bindPicks=()=>$$(".pick").forEach(b=>b.onclick=()=>{ if(!bookSel.some(p=>p.id===b.dataset.id)){ bookSel.push({id:b.dataset.id,title:b.dataset.title,poet_name:b.dataset.poet}); draw(); } });
  draw(); bindPicks();
  const s=$("#b-search");
  if(s){ let h; s.oninput=()=>{ clearTimeout(h); h=setTimeout(async()=>{ const q=s.value.trim(); if(!q){ $("#b-results").innerHTML=""; return; }
    try{ const r=await api("GET","/poems?limit=20&q="+enc(q)); $("#b-results").innerHTML=r.items.map(p=>`<button type="button" class="pick" data-id="${esc(p.id)}" data-title="${esc(p.title)}" data-poet="${esc(p.poet_name)}">+ ${esc(p.title)} <span class="muted">— ${esc(p.poet_name)}</span></button>`).join(""); bindPicks(); }catch(e){} },250); }; }
  form.onsubmit=async e=>{
    e.preventDefault(); const btn=$("#b-save"); P.busy(btn,true);
    const data={title:$("#b-title").value,title_ro:$("#b-title-ro").value,description:$("#b-desc").value,description_ro:$("#b-desc-ro").value,poems:bookSel.map(p=>p.id),kind};
    try{ const r = id ? await api("PUT","/books/"+enc(id),data) : await api("POST","/books",data); P.toast(t("Saved")); location.hash="#/book/"+r.id; }
    catch(err){ P.toast(err.message); P.busy(btn,false); }
  };
}

/* ---------- forum ---------- */
pages.forum = async (params, cat, sub) => {
  if(!cat){
    const r=await api("GET","/forum");
    return `<h1>${t("Forum")}</h1><p class="muted">${t("Talk craft, ask for feedback and meet other poets. Be kind, be specific.")}</p>
    <div class="card forum-table">${r.categories.map(f=>`<div class="forum-row"><div class="grow"><a class="title" href="#/forum/${f.id}">${esc(L(f,"name"))}</a><div class="small muted">${esc(L(f,"desc"))}</div></div>
      <div class="small muted forum-num">${tn(f.threads,"{n} topic","{n} topics")}<br>${tn(f.posts,"{n} post","{n} posts")}</div>
      <div class="small forum-last">${f.last?`<a href="#/thread/${f.last.id}">${esc(f.last.title)}</a><br><span class="muted">${P.fmtDate(f.last.date)}</span>`:`<span class="muted">—</span>`}</div></div>`).join("")}</div>`;
  }
  if(sub==="new"){
    if(!P.ME) return P.needLogin(`/forum/${cat}/new`);
    const r=await api("GET","/forum/"+enc(cat));
    return `<div class="breadcrumb"><a href="#/forum">${t("Forum")}</a> › <a href="#/forum/${esc(cat)}">${esc(L(r.forum,"name"))}</a></div>
    <h1>${t("New topic")}</h1><form id="th-form" class="card">
      <label for="th-title">${t("Title")}</label><input id="th-title" required minlength="3" maxlength="150">
      <label for="th-body">${t("Message")}</label><textarea id="th-body" required maxlength="10000"></textarea>
      <p class="mt"><button>${t("Post topic")}</button></p></form>`;
  }
  const r=await api("GET","/forum/"+enc(cat));
  return `<div class="breadcrumb"><a href="#/forum">${t("Forum")}</a></div>
  <div class="section-head"><h1 style="margin:0">${esc(L(r.forum,"name"))}</h1><a class="btn btn-sm" href="#/forum/${esc(cat)}/new">+ ${t("New topic")}</a></div>
  <p class="muted">${esc(L(r.forum,"desc"))}</p>
  <div class="card">${r.items.map(th=>`<div class="list-row"><div class="grow"><a class="title" href="#/thread/${th.id}">${th.pinned?"📌 ":""}${th.locked?"🔒 ":""}${esc(th.title)}</a><div class="small muted">${esc(th.name)} · ${P.fmtDate(th.date)}</div></div><div class="small muted right">${tn(th.replies,"{n} reply","{n} replies")}<br>${P.fmtDate(th.last)}</div></div>`).join("")||`<p class="muted">${t("No topics yet. Start the first one!")}</p>`}</div>`;
};
pages.forum.after = (params, cat, sub) => {
  const f=$("#th-form");
  if(f) f.onsubmit=async e=>{ e.preventDefault(); const b=$("button",f); P.busy(b,true);
    try{ const r=await api("POST",`/forum/${enc(cat)}/threads`,{title:$("#th-title").value,body:$("#th-body").value}); location.hash="#/thread/"+r.id; }
    catch(err){ P.toast(err.message); P.busy(b,false); } };
};
const postBox = (x, kind) => `<div class="forum-post card"><div class="forum-author">${P.avatar(x.name)}<div><a href="#/poet/${esc(x.poet)}"><b>${esc(x.name)}</b></a>${P.premiumBadge(x.premium)}${P.roleBadge(x.role)}${P.sampleBadge(x.sample)}<div class="small muted">${P.fmtDateTime(x.date)}</div></div></div>
  <div class="forum-body">${P.paras(x.body)}</div>
  <div class="small right">${x.canDelete?`<button class="linkish" data-del-${kind}="${x.id}">${t("Delete")}</button>`:""} ${P.ME&&!x.canDelete?`<button class="linkish report-btn" data-kind="${kind}" data-target="${x.id}">${t("Report")}</button>`:""}</div></div>`;
pages.thread = async (params, id) => {
  const r=await api("GET","/threads/"+enc(id)); const th=r.thread;
  return `<div class="breadcrumb"><a href="#/forum">${t("Forum")}</a> › <a href="#/forum/${esc(th.category)}">${esc(L(r.forum,"name"))}</a></div>
  <h1>${th.pinned?"📌 ":""}${th.locked?"🔒 ":""}${esc(th.title)}</h1>
  ${th.canModerate?`<p class="small"><button class="btn-sm btn-ghost" id="th-pin">${th.pinned?t("Unpin"):t("Pin")}</button> <button class="btn-sm btn-ghost" id="th-lock">${th.locked?t("Unlock"):t("Lock")}</button></p>`:""}
  ${postBox(th,"thread")}
  ${r.replies.map(x=>postBox(x,"reply")).join("")}
  ${th.locked&&!th.canModerate?`<p class="notice">🔒 ${t("This thread is locked.")}</p>`:P.ME?`<form id="rp-form" class="card"><label for="rp-body">${t("Your reply")}</label><textarea id="rp-body" class="short" required maxlength="10000"></textarea><p><button>${t("Reply")}</button></p></form>`:`<p class="notice"><a href="${P.loginLink("/thread/"+id)}">${t("Sign in or join")}</a> ${t("to reply.")}</p>`}`;
};
pages.thread.after = (params, id) => {
  P.bindReports();
  $$("[data-del-thread]").forEach(b=>b.onclick=()=>P.confirmDo(t("Delete this whole topic?"), async()=>{ const r=await api("DELETE","/threads/"+enc(id)); location.hash="#/forum/"+r.category; }));
  $$("[data-del-reply]").forEach(b=>b.onclick=()=>P.confirmDo(t("Delete this reply?"), async()=>{ await api("DELETE","/replies/"+b.dataset.delReply); P.route({keepScroll:true}); }));
  const pin=$("#th-pin"), lock=$("#th-lock");
  if(pin) pin.onclick=async()=>{ try{ await api("PUT","/threads/"+enc(id),{pinned:pin.textContent===t("Pin")}); P.route({keepScroll:true}); }catch(e){ P.toast(e.message); } };
  if(lock) lock.onclick=async()=>{ try{ await api("PUT","/threads/"+enc(id),{locked:lock.textContent===t("Lock")}); P.route({keepScroll:true}); }catch(e){ P.toast(e.message); } };
  const f=$("#rp-form");
  if(f) f.onsubmit=async e=>{ e.preventDefault(); const b=$("button",f); P.busy(b,true);
    try{ await api("POST",`/threads/${enc(id)}/replies`,{body:$("#rp-body").value}); P.route({keepScroll:true}); }
    catch(err){ P.toast(err.message); P.busy(b,false); } };
};

/* ---------- blog ---------- */
pages.blog = async (params, sub) => {
  if(sub==="new") return postEditor(null);
  const r=await api("GET","/blog");
  return `<h1>${t("Blog")}</h1><p class="muted">${t("News, craft notes and announcements from the POETIO team.")}</p>
  ${P.isStaff()?`<p><a class="btn btn-sm" href="#/blog/new">+ ${t("New post")}</a></p>`:""}
  <div class="stack">${r.items.map(p=>`<article class="card"><div class="small muted">${P.fmtDate(p.date)} · ${esc(p.author_name)}</div><h2 style="margin:.2em 0"><a href="#/post/${esc(p.id)}" style="color:inherit">${esc(L(p,"title"))}</a></h2><p>${esc(L(p,"body").split("\n")[0].slice(0,240))}…</p><a href="#/post/${esc(p.id)}">${t("Read more")} →</a> <span class="small muted">· 💬 ${p.comments}</span></article>`).join("")||`<p class="muted">${t("No posts yet.")}</p>`}</div>`;
};
pages.blog.after = (params, sub) => { if(sub==="new") postEditorAfter(null); };
pages.post = async (params, id, sub) => {
  if(sub==="edit") return postEditor(id);
  const r=await api("GET","/blog/"+enc(id)); const p=r.post;
  const other = P.lang==="ro" ? (p.title!==p.title_ro && p.title ? "en" : null) : (p.title_ro && p.title_ro!==p.title ? "ro" : null);
  return `<div class="narrow-wide"><div class="breadcrumb"><a href="#/blog">${t("Blog")}</a></div>
  <article class="card"><div class="small muted">${P.fmtDate(p.date)} · ${esc(p.author_name)}</div><h1>${esc(L(p,"title"))}</h1>
    <div class="prose">${P.paras(L(p,"body"))}</div>
    ${other?`<p class="small muted">${t("Also available in")} <button class="linkish" id="other-lang" data-l="${other}">${other==="ro"?"Română":"English"}</button></p>`:""}
    ${p.canEdit?`<p><a class="btn btn-sm btn-ghost" href="#/post/${esc(p.id)}/edit">✎ ${t("Edit")}</a> <button class="btn-sm btn-ghost" id="post-del">🗑 ${t("Delete")}</button></p>`:""}
    <h3>${t("Comments")} (${r.comments.length})</h3>
    ${P.commentsBlock(r.comments,{canPost:!!P.ME,next:"/post/"+p.id,delPath:"/blog-comments/",reportKind:"post_comment"})}
  </article></div>`;
};
pages.post.after = (params, id, sub) => {
  if(sub==="edit") return postEditorAfter(id);
  const o=$("#other-lang"); if(o) o.onclick=()=>P.setLang(o.dataset.l);
  const d=$("#post-del"); if(d) d.onclick=()=>P.confirmDo(t("Delete this post?"), async()=>{ await api("DELETE","/blog/"+enc(id)); location.hash="#/blog"; });
  P.bindComments(`/blog/${enc(id)}/comments`);
};
async function postEditor(id){
  if(!P.isStaff()) return `<div class="empty">${t("Editors and admins only.")}</div>`;
  const p = id ? (await api("GET","/blog/"+enc(id))).post : null;
  return `<div class="breadcrumb"><a href="#/blog">${t("Blog")}</a></div><h1>${p?t("Edit post"):t("New post")}</h1>
  <form id="post-form" class="card"><div class="form-grid2">
    <div><h3>English</h3><label for="po-t">${t("Title")}</label><input id="po-t" maxlength="160" value="${esc(p?p.title:"")}"><label for="po-b">${t("Text")}</label><textarea id="po-b">${esc(p?p.body:"")}</textarea></div>
    <div><h3>Română</h3><label for="po-tr">${t("Title")}</label><input id="po-tr" maxlength="160" value="${esc(p&&p.title_ro||"")}"><label for="po-br">${t("Text")}</label><textarea id="po-br">${esc(p&&p.body_ro||"")}</textarea></div>
  </div><p class="small muted">${t("Leave an empty line between paragraphs. Fill in at least one language.")}</p><p><button>${p?t("Save Changes"):t("Publish")}</button></p></form>`;
}
function postEditorAfter(id){
  const f=$("#post-form"); if(!f) return;
  f.onsubmit=async e=>{ e.preventDefault(); const b=$("button",f); P.busy(b,true);
    const data={title:$("#po-t").value,body:$("#po-b").value,title_ro:$("#po-tr").value,body_ro:$("#po-br").value};
    try{ const r = id ? await api("PUT","/blog/"+enc(id),data) : await api("POST","/blog",data); P.toast(t("Saved")); location.hash="#/post/"+r.id; }
    catch(err){ P.toast(err.message); P.busy(b,false); } };
}

/* ---------- community ---------- */
const ACT = {
  poem: a=>t("{name} published {title}",{name:P.html(`<a href="#/poet/${esc(a.poet)}">${esc(a.name)}</a>`),title:P.html(`<a href="#/poem/${esc(a.target)}">${esc(a.title)}</a>`)}),
  comment: a=>t("{name} commented on {title}",{name:P.html(`<a href="#/poet/${esc(a.poet)}">${esc(a.name)}</a>`),title:P.html(`<a href="#/poem/${esc(a.target)}">${esc(a.title)}</a>`)}),
  thread: a=>t("{name} started the topic {title}",{name:P.html(`<a href="#/poet/${esc(a.poet)}">${esc(a.name)}</a>`),title:P.html(`<a href="#/thread/${esc(a.target)}">${esc(a.title)}</a>`)}),
  reply: a=>t("{name} replied in {title}",{name:P.html(`<a href="#/poet/${esc(a.poet)}">${esc(a.name)}</a>`),title:P.html(`<a href="#/thread/${esc(a.target)}">${esc(a.title)}</a>`)}),
  book: a=>t("{name} published the book {title}",{name:P.html(`<a href="#/poet/${esc(a.poet)}">${esc(a.name)}</a>`),title:P.html(`<a href="#/book/${esc(a.target)}">${esc(a.title)}</a>`)}),
  join: a=>t("{name} joined POETIO",{name:P.html(`<a href="#/poet/${esc(a.poet)}">${esc(a.name)}</a>`)}),
};
const ICON = {poem:"✍",comment:"💬",thread:"🗨",reply:"↩",book:"📚",join:"👋"};
/* ---------- notifications ---------- */
const who = n => n.actor ? P.html(`<a href="#/poet/${esc(n.actor)}"><b>${esc(n.actor_name)}</b></a>`) : P.html("<b>POETIO</b>");
const poemLink = (slug, title, hash="") => P.html(`<a href="#/poem/${esc(slug)}${hash}">${esc(title)}</a>`);
const NOTE = {
  comment: n => ["💬", t("{name} commented on your poem {title}",{name:who(n),title:poemLink(n.target,n.title,"#comments")})],
  like: n => ["♥", t("{name} liked your poem {title}",{name:who(n),title:poemLink(n.target,n.title)})],
  follow: n => ["👤", t("{name} started following you",{name:who(n)})],
  reply: n => ["↩", t("{name} replied in the topic {title}",{name:who(n),title:P.html(`<a href="#/thread/${esc(n.target)}">${esc(n.title)}</a>`)})],
  contest_win: n => ["🏆", t("Your poem {poem} won place {place} in {contest}",{poem:poemLink(n.extra.poem,n.extra.poem_title),place:String(n.extra.place),
    contest:P.html(`<a href="#/contest/${esc(n.target)}">${esc(L({title:n.title,title_ro:n.extra.title_ro},"title"))}</a>`)})],
  premium_approved: n => ["★", `${t("Your account is now Premium.")} <a href="#/premium">${t("Learn more")}</a>`],
  premium_denied: n => ["★", t("Your Premium request was not approved this time.")],
};
pages.notifications = async () => {
  if (!P.ME) return P.needLogin("/notifications");
  const r = await api("GET","/notifications");
  const rows = r.items.filter(n=>NOTE[n.kind]).map(n=>{ const [icon,text]=NOTE[n.kind](n);
    return `<div class="list-row note${n.read?"":" unread"}"><span class="act-icon" aria-hidden="true">${icon}</span><div class="grow">${text}${n.read?"":` <span class="sr-only">(${t("new")})</span>`}</div><span class="small muted">${esc(P.fmtDateTime(n.at))}</span></div>`; });
  return `<h1>${t("Notifications")}</h1>
  <p class="muted">${t("Comments and likes on your poems, new followers, replies in your forum topics, contest results and Premium decisions.")}</p>
  <div class="card">${rows.join("") || `<p class="muted">${t("No notifications yet.")}</p>`}</div>`;
};
pages.notifications.after = async () => { try { P.setUnread((await api("POST","/notifications/read",{})).unread); } catch(e) {} };

pages.community = async () => {
  const r=await api("GET","/community");
  return `<h1>${t("Community")}</h1><p class="muted">${t("What's happening on POETIO right now.")}</p>
  <div class="stat-row">${[["Members",r.stats.members],["Poems",r.stats.poems],["Comments",r.stats.comments],["Forum topics",r.stats.threads]].map(([k,v])=>`<div class="card stat"><b>${v}</b>${t(k)}</div>`).join("")}</div>
  <div class="grid mt"><div class="card"><h2>${t("Latest activity")}</h2>${r.activity.map(a=>`<div class="list-row"><span class="act-icon">${ICON[a.type]}</span><div class="grow">${ACT[a.type](a)}</div><span class="small muted">${P.fmtDate(a.at)}</span></div>`).join("")}</div>
  <aside class="side stack">
    <div class="card"><h3>${t("Most appreciated poets")}</h3>${r.topPoets.map(p=>`<div class="list-row">${P.avatar(p.name)}<div class="grow"><a href="#/poet/${esc(p.id)}"><b>${esc(p.name)}</b></a>${P.premiumBadge(p.premium)}</div><span class="small muted">♥ ${p.likes}</span></div>`).join("")}</div>
    <div class="card"><h3>${t("Newest members")}</h3>${r.newest.map(p=>`<div class="list-row">${P.avatar(p.name)}<div class="grow"><a href="#/poet/${esc(p.id)}">${esc(p.name)}</a><div class="small muted">${P.fmtDate(p.joined)}</div></div></div>`).join("")||`<p class="muted small">${t("No new members yet.")}</p>`}</div>
    <div class="card"><h3>${t("Get involved")}</h3><p class="small"><a href="#/challenges">✍ ${t("Answer the weekly challenge")}</a><br><a href="#/forum/workshop">🗨 ${t("Ask for feedback in the workshop")}</a><br><a href="#/contests">🏆 ${t("Enter a contest")}</a></p></div>
  </aside></div>`;
};

/* ---------- site links: every section on one page ---------- */
pages.links = async () => {
  let countries=[];
  try{ const r=await api("GET","/poets?type=famous"); const m=new Map(); r.items.forEach(p=>{ if(p.country) m.set(p.country,(m.get(p.country)||0)+1); });
    countries=[...m].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])); }catch(e){}
  const sec=(title,items)=>`<h2>${esc(title)}</h2>${items.filter(Boolean).map(([h,l])=>`<a href="${esc(h)}">${esc(l)}</a>`).join("")}`;
  const T=ls=>ls.map(x=>x&&[x[0],t(x[1])]);
  const classic=t("Classic Poems"), classicPoets=t("Classic Poets");
  return `<h1>${t("Site Links")}</h1>
  <p class="muted">${t("Every section of POETIO on one page. The most used links are also at the bottom of every page.")}</p>
  <div class="links-grid">
    <div class="links-col">
      ${sec(t("Member Area"),T([["#/poet/me","My Profile"],["#/account","Profile and Settings"],["#/write","Write a Poem"],["#/poet/me#poems-list","Edit My Poems"],["#/notifications","Notifications"],["#/poet/me/followers","Followers"],["#/poems?following=1","Poems of Poets I Follow"],["#/books/new","Publish a Book"],["#/stats","Poem Statistics"],["#/contests","Poetry Contests"],["#/challenges","Weekly Challenges"],["#/premium","Premium"],P.isStaff()&&["#/admin","Admin"]]))}
      ${sec(t("Community"),T([["#/forum","Poetry Forum"],["#/blog","Blog"],["#/community","Community Activity"],["#/about","About Us"],["#/contact","Contact"]]))}
      ${sec(t("Member Poems"),T([["#/featured","Recommended Poems of the Week"],["#/top/new","Poems - Top 100 New"],["#/top/all-time","Poems - Top 100 All-Time"],["#/poems?type=member","New Poems"],["#/poems?type=member&sort=liked","Most Liked Poems"],["#/poems?type=member&sort=views","Most Read Poems"],["#/library?kind=book","Member Books"],["#/library?kind=anthology","Anthologies"]]))}
      ${sec(t("Member Poets"),T([["#/poets?type=member","Member Poets"],["#/poets?type=member&sort=new","New Poets"],["#/poets","All Poets"]]))}
    </div>
    <div class="links-col">
      ${sec(classic,[["#/poems?type=famous",t("All Classic Poems")],
        ...PN.langs.filter(l=>l!=="other").map(l=>["#/poems?type=famous&lang="+l,`${classic} – ${P.langName(l)}`]),
        ...["Love","Nature","Death","Seasons","Loss"].map(c=>["#/poems?type=famous&cat="+enc(c),`${classic} – ${P.catName(c)}`]),
        ["#/poems?type=famous&form=Sonnet",`${classic} – ${P.formName("Sonnet")}`],["#/poems?type=famous&form=Ballad",`${classic} – ${P.formName("Ballad")}`]])}
      ${sec(classicPoets,[["#/poets?type=famous",t("All Classic Poets")],...countries.map(([c,n])=>["#/poets?type=famous&country="+enc(c),`${classicPoets} – ${t(c)} (${n})`])])}
      ${sec(t("Poems by Form"),PN.forms.map(f=>["#/form/"+f.id,L(f,"name")]))}
    </div>
    <div class="links-col">
      ${sec(t("Poetry Resources"),T([["#/forms","Poetic Forms"],["#/tools/syllables","Syllable Counter"],["#/tools/rhymes","Rhyme Finder"],["#/tools/prompts","Writing Prompts"],["#/tools/analysis","Poem Analysis"],["#/quotes","Poetry Quotes"],["#/library","Library"],["#/search","Search"]]))}
      ${sec(t("Fun & Games"),T([["#/game/verse","Complete the verse"],["#/game/author","Who wrote it?"],["#/game/magnetic","Magnetic poetry"],["#/challenges","Weekly challenge"]]))}
      ${sec(t("Poems by Topic"),PN.categories.map(c=>["#/poems?cat="+enc(c),P.catName(c)]))}
      ${sec(t("Rules and Help"),T([["#/terms","Terms of Use"],["#/privacy","Privacy Policy"],["#/contact","Contact"]]))}
    </div>
  </div>`;
};
})();
