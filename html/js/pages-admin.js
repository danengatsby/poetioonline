/* POETIO pages: Premium, statistics, administration */
(function(){
"use strict";
const {pages, api, t, tn, L, esc, enc, $, $$} = P;

/* ---------- Premium (reference layout: about, request box, info table, perks table with ✓/✗, Premium Members in the sidebar) ---------- */
pages.premium = async () => {
  const [r, side] = await Promise.all([api("GET","/premium"), P.sidebar()]);
  let action;
  if(!P.ME) action=`<p><a class="reg-btn btn" href="${P.loginLink("/premium")}">${t("Sign in to request Premium")}</a></p>`;
  else if(r.premium) action=`<p class="ok"><b>★ ${t("Your account is Premium.")}</b></p><p><a class="btn" href="#/stats">${t("See your statistics")}</a> <a class="btn btn-ghost" href="#/tools/analysis">${t("Poem analysis")}</a></p>`;
  else if(r.request&&r.request.status==="pending") action=`<p class="notice">${t("Your request from {date} is being reviewed by the team.",{date:P.fmtDate(r.request.date)})}</p>`;
  else action=`${r.request&&r.request.status==="denied"?`<p class="notice">${t("Your previous request was not approved. You can send a new one.")}</p>`:""}
    <form id="prem-form"><label for="prem-msg">${t("Tell us a few words about yourself and your writing (optional)")}</label><textarea id="prem-msg" class="short" maxlength="1000"></textarea><p><button class="reg-btn">★ ${t("Request Premium")}</button></p></form>`;
  const Y=`<span class="pk-yes" role="img" aria-label="${esc(t("Yes"))}">✓</span>`, N=`<span class="pk-no" role="img" aria-label="${esc(t("No"))}">✕</span>`;
  const perks=[
    [t("Your poems and name are flagged with a ★ everywhere on POETIO."),1,0],
    [t("Turn on and off commenting on your poems."),1,0],
    [t("Poem statistics: views, likes and comments for every poem."),1,0],
    [t("Poem analysis: syllables per line, rhyme scheme and likely form."),1,0],
    [t("Publish unlimited books in the POETIO library (free members: {n}).",{n:r.freeBookLimit}),1,0],
    [t("Receive more exposure: your name in the Premium Members lists on the home page and on this page."),1,0],
    [t("Post a biography and a profile photo."),1,1],
    [t("Post poems (up to {n} a day) and edit or delete them at any time.",{n:r.poemsPerDay}),1,1],
    [t("Enter all poetry contests and weekly challenges."),1,1],
    [t("Save favorite poems and follow poets."),1,1],
    [t("Send and receive comments, and take part in the forum."),1,1],
    [t("Use the tools and games: syllable counter, rhyme finder, writing prompts and more."),1,1],
  ];
  const box=`<div class="my-prem-side">${t("Get more exposure for your poetry and more features with a {premium}.",{premium:P.html(`<a href="#/premium#prem-request">${t("Premium Membership")}</a>`)})}</div>`;
  const list=`<div class="prem-members"><h2>${t("Premium Members")}</h2>${r.members.length?`<ul>${r.members.map(m=>`<li><a href="#/poet/${esc(m.id)}">${esc(m.name)}</a></li>`).join("")}</ul>`:`<p class="muted">${t("No Premium members yet.")}</p>`}</div>`;
  return `<div class="grid"><div class="prem-page">
    <h1 class="reg-title">${t("About POETIO Premium Membership (PM)")}</h1>
    <p>${t("Premium Membership on POETIO is free. Members can ask for it, and the POETIO team grants it after reviewing the request. With Premium you receive extra tools and more exposure on POETIO.")}</p>
    <div id="prem-request" class="prem-pay">
      <h2>${t("POETIO Premium Membership Request")}</h2>
      <p class="prem-price">${t("Free — no payment, no expiry")}</p>
      ${action}
      <p class="small muted">${t("Premium is granted by the POETIO team after reviewing your request.")}</p>
    </div>
    <h2 class="acct-h">${t("Premium Membership Info")}</h2>
    <table class="prem-table"><thead><tr><th>${t("Level")}</th><th>${t("Price")}</th><th>${t("Description")}</th></tr></thead><tbody>
      <tr><td>${t("Free Member")}</td><td>${t("Free")}</td><td>${t("Everything you need to publish and share your poetry.")}</td></tr>
      <tr class="prem-hl"><td>${t("Premium Member (PM)")}</td><td>${t("Free, on request")}</td><td>${t("Granted by the POETIO team after reviewing your request. It does not expire.")}</td></tr>
    </tbody></table>
    <h2 class="acct-h">${t("Premium Membership Perks")}</h2>
    <table class="prem-table prem-perks"><thead><tr><th>${t("Features")}</th><th class="pk-col">${t("Premium")}</th><th class="pk-col">${t("Free")}</th></tr></thead><tbody>
      ${perks.map(([f,p,fr])=>`<tr><td>${esc(f)}</td><td class="pk-col pk-prem">${p?Y:N}</td><td class="pk-col">${fr?Y:N}</td></tr>`).join("")}
    </tbody></table>
  </div>${side.replace('<aside class="side">','<aside class="side">'+box+list)}</div>`;
};
pages.premium.after = () => {
  const f=$("#prem-form");
  if(f) f.onsubmit=async e=>{ e.preventDefault(); const b=$("button",f); P.busy(b,true);
    try{ await api("POST","/premium/request",{message:$("#prem-msg").value}); P.toast(t("Request sent!")); P.route(); }catch(err){ P.toast(err.message); P.busy(b,false); } };
};

/* ---------- statistics (Premium) ---------- */
pages.stats = async () => {
  if(!P.ME) return P.needLogin("/stats");
  let r;
  try{ r=await api("GET","/me/stats"); }catch(e){ if(e.status===402) return `<div class="empty"><h1>📊 ${t("Statistics")}</h1><p>${esc(e.message)}</p><a class="btn" href="#/premium">${t("Discover Premium")}</a></div>`; throw e; }
  const T=r.totals;
  return `<h1>📊 ${t("Statistics")}</h1>
  <div class="stat-row">${[["Poems",T.poems],["Views",T.views],["Likes",T.likes],["Comments",T.comments],["Followers",T.followers]].map(([k,v])=>`<div class="card stat"><b>${v}</b>${t(k)}</div>`).join("")}</div>
  <p class="muted">${t("{n} new followers in the last 30 days.",{n:T.followers30})}</p>
  <div class="card mt table-wrap"><table class="data"><thead><tr><th>${t("Poem")}</th><th>${t("Published")}</th><th class="num">${t("Views")}</th><th class="num">${t("Likes")}</th><th class="num">${t("Comments")}</th><th class="num">${t("Books")}</th></tr></thead>
  <tbody>${r.poems.map(p=>`<tr><td><a href="#/poem/${esc(p.id)}">${esc(p.title)}</a></td><td>${P.fmtDate(p.date)}</td><td class="num">${p.views}</td><td class="num">${p.likes}</td><td class="num">${p.comments}</td><td class="num">${p.books}</td></tr>`).join("")||`<tr><td colspan="6" class="muted">${t("No poems yet.")}</td></tr>`}</tbody></table></div>`;
};

/* ---------- admin ---------- */
const ADMIN_TABS = [["overview","Overview"],["users","Users",true],["poems","Poems"],["comments","Comments"],["reports","Reports"],["contests","Contests",true],["challenges","Challenges"],["premium","Premium requests",true],["messages","Messages",true],["content","Blog & anthologies"]];
const adminNav = active => `<div class="tabs">${ADMIN_TABS.filter(x=>!x[2]||P.isAdmin()).map(([k,l])=>`<a href="#/admin/${k}" class="${active===k?"active":""}">${t(l)}</a>`).join("")}</div>`;
pages.admin = async (params, tab="overview", arg) => {
  if(!P.ME) return P.needLogin("/admin");
  if(!P.isStaff()) return `<div class="empty"><h1>${t("Administration")}</h1><p>${t("Editors and admins only.")}</p></div>`;
  const head = `<h1>${t("Administration")}</h1>${adminNav(tab==="contest"?"contests":tab)}`;
  const view = ADMIN[tab];
  if(!view) return P.notFound();
  return head + await view(params, arg);
};
pages.admin.after = (params, tab="overview", arg) => { const f=ADMIN_AFTER[tab]; if(f) f(params, arg); };
const ADMIN = {}, ADMIN_AFTER = {};

ADMIN.overview = async () => {
  const c=(await api("GET","/admin/overview")).counts;
  const box=(k,v,href)=>`<a class="card stat" href="${href||"#/admin"}"><b>${v}</b>${t(k)}</a>`;
  return `<div class="stat-row">${box("Members",c.members,"#/admin/users")}${box("Premium",c.premium,"#/admin/users")}${box("Poems",c.poems,"#/admin/poems")}${box("Comments",c.comments,"#/admin/comments")}${box("Forum topics",c.threads,"#/forum")}${box("Books",c.books,"#/library")}${box("Blog posts",c.posts,"#/blog")}</div>
  <div class="stat-row mt">${box("Open reports",c.reports,"#/admin/reports")}${box("Premium requests",c.premiumRequests,"#/admin/premium")}${P.isAdmin()?box("Messages",c.messages,"#/admin/messages"):""}${box("Sign-ups (7 days)",c.signups7,"#/admin/users")}${box("New poems (7 days)",c.poems7,"#/admin/poems")}${box("Suspended",c.banned,"#/admin/users")}</div>`;
};

ADMIN.users = async (params) => {
  if(!P.isAdmin()) return `<p class="muted">${t("Admins only.")}</p>`;
  const q=params.get("q")||"";
  const r=await api("GET","/admin/users?q="+enc(q));
  return `<form id="u-search" class="filters"><input id="u-q" type="search" value="${esc(q)}" placeholder="${esc(t("Search by username or pen name"))}"><button>${t("Search")}</button></form>
  <div class="card table-wrap"><table class="data"><thead><tr><th>${t("Member")}</th><th>${t("Joined")}</th><th class="num">${t("Poems")}</th><th>${t("Role")}</th><th>Premium</th><th>${t("Suspended")}</th><th></th></tr></thead><tbody>
  ${r.items.map(u=>`<tr data-u="${esc(u.id)}"><td><a href="#/poet/${esc(u.id)}">${esc(u.name)}</a><div class="small muted">${u.username?"@"+esc(u.username):t("sample account")}</div></td><td>${P.fmtDate(u.joined)}</td><td class="num">${u.poems}</td>
    <td><select class="u-role">${["member","editor","admin"].map(x=>`<option value="${x}" ${u.role===x?"selected":""}>${t(x[0].toUpperCase()+x.slice(1))}</option>`).join("")}</select></td>
    <td><input type="checkbox" class="u-prem" ${u.premium?"checked":""} aria-label="Premium"></td><td><input type="checkbox" class="u-ban" ${u.banned?"checked":""} aria-label="${esc(t("Suspended"))}"></td>
    <td>${u.username?`<button class="linkish u-pw">${t("Reset password")}</button>`:""}${u.photo?`<br><button class="linkish u-photo">${t("Remove photo")}</button>`:""}</td></tr>`).join("")}</tbody></table></div>`;
};
ADMIN_AFTER.users = () => {
  const f=$("#u-search"); if(!f) return;
  f.onsubmit=e=>{ e.preventDefault(); location.hash="#/admin/users?q="+enc($("#u-q").value.trim()); };
  $$("tr[data-u]").forEach(tr=>{
    const save=async(body,el)=>{ try{ await api("PUT","/admin/users/"+enc(tr.dataset.u),body); P.toast(t("Saved")); }catch(e){ P.toast(e.message); P.route({keepScroll:true}); } };
    $(".u-role",tr).onchange=e=>save({role:e.target.value});
    $(".u-prem",tr).onchange=e=>save({premium:e.target.checked});
    const ph=$(".u-photo",tr);
    if(ph) ph.onclick=()=>P.confirmDo(t("Remove this member's profile photo?"), async()=>{ await api("PUT","/admin/users/"+enc(tr.dataset.u),{removePhoto:true}); P.toast(t("Photo removed")); P.route({keepScroll:true}); });
    const pw=$(".u-pw",tr);
    if(pw) pw.onclick=()=>P.confirmDo(t("Give this member a new temporary password? They will be signed out everywhere."), async()=>{
      const r=await api("POST","/admin/users/"+enc(tr.dataset.u)+"/password");
      prompt(P.tText("Temporary password (send it to the member; they can change it in their account):"), r.password); });
    $(".u-ban",tr).onchange=e=>{ if(e.target.checked && !confirm(t("Suspend this account? They will be signed out and cannot post."))){ e.target.checked=false; return; } save({banned:e.target.checked}); };
  });
};

ADMIN.poems = async (params) => {
  const q=params.get("q")||"", feat=params.get("featured")||"";
  const r=await api("GET",`/admin/poems?q=${enc(q)}${feat?"&featured=1":""}`);
  return `<form id="p-search" class="filters"><input id="p-q" type="search" value="${esc(q)}" placeholder="${esc(t("Search poems"))}"><label class="inline"><input type="checkbox" id="p-feat" ${feat?"checked":""}> ${t("Recommended only")}</label><button>${t("Search")}</button></form>
  <div class="card table-wrap"><table class="data"><thead><tr><th>${t("Poem")}</th><th>${t("Poet")}</th><th>${t("Published")}</th><th class="num">♥</th><th>${t("Recommended")}</th><th></th></tr></thead><tbody>
  ${r.items.map(p=>`<tr data-p="${esc(p.id)}"><td><a href="#/poem/${esc(p.id)}">${esc(p.title)}</a></td><td>${esc(p.poet_name)}</td><td>${P.fmtDate(p.date)}</td><td class="num">${p.likes}</td><td><input type="checkbox" class="p-feat" ${p.featured?"checked":""} aria-label="${esc(t("Recommended"))}"></td><td><button class="linkish p-del">${t("Delete")}</button></td></tr>`).join("")}</tbody></table>
  <p class="small muted">${tn(r.total,"{n} poem","{n} poems")}</p></div>`;
};
ADMIN_AFTER.poems = () => {
  const f=$("#p-search"); if(!f) return;
  f.onsubmit=e=>{ e.preventDefault(); location.hash=`#/admin/poems?q=${enc($("#p-q").value.trim())}${$("#p-feat").checked?"&featured=1":""}`; };
  $$("tr[data-p]").forEach(tr=>{
    $(".p-feat",tr).onchange=async e=>{ try{ await api("PUT","/admin/poems/"+enc(tr.dataset.p),{featured:e.target.checked}); P.invalidate(); P.toast(t("Saved")); }catch(err){ P.toast(err.message); } };
    $(".p-del",tr).onclick=()=>P.confirmDo(t("Delete this poem? This cannot be undone."), async()=>{ await api("DELETE","/poems/"+enc(tr.dataset.p)); tr.remove(); P.toast(t("Poem deleted")); });
  });
};

const DEL_PATH = {poem:"/comments/", reply:"/replies/", post:"/blog-comments/"};
const LINK = {poem:x=>"#/poem/"+x, reply:x=>"#/thread/"+x, post:x=>"#/post/"+x};
ADMIN.comments = async () => {
  const r=await api("GET","/admin/comments");
  return `<div class="card">${r.items.map(c=>`<div class="list-row" data-del="${esc(DEL_PATH[c.kind]+c.id)}"><div class="grow"><div class="small muted"><a href="#/poet/${esc(c.poet)}">${esc(c.name)}</a> · ${esc(P.fmtDateTime(c.at))} · ${t({poem:"on the poem",reply:"in the forum topic",post:"on the blog post"}[c.kind])} <a href="${LINK[c.kind](enc(c.target))}">${esc(c.target_title)}</a></div><div style="white-space:pre-line">${esc(c.text)}</div></div><button class="linkish c-del">${t("Delete")}</button></div>`).join("")||`<p class="muted">${t("Nothing here.")}</p>`}</div>`;
};
ADMIN_AFTER.comments = () => $$("[data-del]").forEach(row=>{ const b=$(".c-del",row); if(b) b.onclick=()=>P.confirmDo(t("Delete this comment?"), async()=>{ await api("DELETE",row.dataset.del); row.remove(); }); });

const REPORT_LINK = {poem:x=>"#/poem/"+enc(x), user:x=>"#/poet/"+enc(x), thread:x=>"#/thread/"+enc(x)};
ADMIN.reports = async () => {
  const r=await api("GET","/admin/reports");
  return `<p class="small muted">${t("Comments and replies are listed by their number; find them in the Comments tab.")}</p>
  <div class="card">${r.items.map(x=>`<div class="list-row ${x.resolved?"resolved":""}" data-r="${x.id}"><div class="grow"><b>${t({poem:"Poem",comment:"Comment",thread:"Forum topic",reply:"Forum reply",post_comment:"Blog comment",user:"Member"}[x.kind])}</b> ${REPORT_LINK[x.kind]?`<a href="${REPORT_LINK[x.kind](x.target)}">${esc(x.target)}</a>`:"#"+esc(x.target)}
    <div style="white-space:pre-line">${esc(x.reason)}</div><div class="small muted">${t("Reported by")} <a href="#/poet/${esc(x.poet)}">${esc(x.name)}</a> · ${esc(P.fmtDateTime(x.at))}</div></div>
    <button class="btn-sm ${x.resolved?"btn-ghost":""} r-tog">${x.resolved?t("Reopen"):t("Mark resolved")}</button></div>`).join("")||`<p class="muted">${t("No reports. 🎉")}</p>`}</div>`;
};
ADMIN_AFTER.reports = () => $$("[data-r]").forEach(row=>{ $(".r-tog",row).onclick=async()=>{ try{ await api("PUT","/admin/reports/"+row.dataset.r,{resolved:!row.classList.contains("resolved")}); P.route({keepScroll:true}); }catch(e){ P.toast(e.message); } }; });

ADMIN.contests = async () => {
  if(!P.isAdmin()) return `<p class="muted">${t("Admins only.")}</p>`;
  const r=await api("GET","/contests");
  return `<p><a class="btn btn-sm" href="#/admin/contest/new">+ ${t("New contest")}</a></p>
  <div class="card">${r.items.map(c=>`<div class="list-row"><div class="grow"><a class="title" href="#/contest/${esc(c.id)}">${esc(L(c,"title"))}</a><div class="small muted">${P.fmtDate(c.opens)} – ${P.fmtDate(c.deadline)} · ${tn(c.entries,"{n} entry","{n} entries")}</div></div><a class="btn btn-sm btn-ghost" href="#/admin/contest/${esc(c.id)}">✎ ${t("Edit")}</a></div>`).join("")}</div>`;
};
ADMIN.contest = async (params, id) => {
  if(!P.isAdmin()) return `<p class="muted">${t("Admins only.")}</p>`;
  const c = id && id!=="new" ? await api("GET","/contests/"+enc(id)) : null;
  const v=(k,d="")=>esc(c?(c[k]==null?"":c[k]):d);
  return `<h2>${c?t("Edit contest"):t("New contest")}</h2><form id="k-form" class="card"><div class="form-grid2">
    <div><label for="k-t">${t("Title (English)")}</label><input id="k-t" maxlength="120" value="${v("title")}"></div>
    <div><label for="k-tr">${t("Title (Romanian)")}</label><input id="k-tr" maxlength="120" value="${v("title_ro")}"></div>
    <div><label for="k-d">${t("Description (English)")}</label><textarea id="k-d" class="short" maxlength="2000">${v("desc")}</textarea></div>
    <div><label for="k-dr">${t("Description (Romanian)")}</label><textarea id="k-dr" class="short" maxlength="2000">${v("desc_ro")}</textarea></div>
    <div><label for="k-o">${t("Opens")}</label><input id="k-o" type="date" required value="${v("opens",P.today())}"></div>
    <div><label for="k-dl">${t("Deadline")}</label><input id="k-dl" type="date" required value="${v("deadline")}"></div>
    <div><label for="k-p">${t("Prize")}</label><input id="k-p" required maxlength="120" value="${v("prize")}"></div>
    <div><label for="k-j">${t("Judge")}</label><input id="k-j" required maxlength="80" value="${v("judge","POETIO")}"></div>
    <div><label for="k-f">${t("Forms")} <span class="small muted">(${t("“Any form” or a comma-separated list, e.g. Haiku, Senryu")})</span></label><input id="k-f" required maxlength="120" value="${v("forms","Any form")}" list="k-forms"><datalist id="k-forms"><option value="Any form">${PN.forms.map(f=>`<option value="${esc(f.name)}">`).join("")}</datalist></div>
    <div><label for="k-m">${t("Max lines")}</label><input id="k-m" type="number" min="1" max="400" required value="${v("maxLines","40")}"></div>
  </div>
  <label for="k-w">${t("Winners (poem addresses, one per line, in order)")}</label><textarea id="k-w" class="short" placeholder="harbour-sonnet">${esc(c&&c.winnerSlugs?c.winnerSlugs.join("\n"):"")}</textarea>
  <p class="mt"><button>${c?t("Save Changes"):t("Create contest")}</button> ${c?`<button type="button" class="btn-ghost" id="k-del">🗑 ${t("Delete contest")}</button>`:""}</p></form>`;
};
ADMIN_AFTER.contest = (params, id) => {
  const f=$("#k-form"); if(!f) return;
  const editing = id && id!=="new";
  f.onsubmit=async e=>{ e.preventDefault(); const b=$("button",f); P.busy(b,true);
    const data={title:$("#k-t").value,title_ro:$("#k-tr").value,description:$("#k-d").value,description_ro:$("#k-dr").value,opens:$("#k-o").value,deadline:$("#k-dl").value,prize:$("#k-p").value,judge:$("#k-j").value,forms:$("#k-f").value,maxLines:$("#k-m").value,winners:$("#k-w").value.split("\n").map(s=>s.trim().replace(/^.*#\/poem\//,"")).filter(Boolean)};
    try{ const r = editing ? await api("PUT","/admin/contests/"+enc(id),data) : await api("POST","/admin/contests",data); P.invalidate(); P.toast(t("Saved")); location.hash="#/contest/"+r.id; }
    catch(err){ P.toast(err.message); P.busy(b,false); } };
  const d=$("#k-del"); if(d) d.onclick=()=>P.confirmDo(t("Delete this contest and all its entries?"), async()=>{ await api("DELETE","/admin/contests/"+enc(id)); P.invalidate(); location.hash="#/admin/contests"; });
};

ADMIN.challenges = async () => {
  const r=await api("GET","/challenges");
  const all=[r.current,...r.upcoming,...r.past].filter(Boolean);
  const mon=new Date(); mon.setUTCDate(mon.getUTCDate()+((8-mon.getUTCDay())%7||7)); const sun=new Date(mon.getTime()+6*864e5);
  return `<div class="form-grid2"><form id="ch-form" class="card"><h2>${t("New challenge")}</h2>
    <label for="ch-t">${t("Title (English)")}</label><input id="ch-t" maxlength="120"><label for="ch-tr">${t("Title (Romanian)")}</label><input id="ch-tr" maxlength="120">
    <label for="ch-p">${t("Prompt (English)")}</label><textarea id="ch-p" class="short" maxlength="1000"></textarea><label for="ch-pr">${t("Prompt (Romanian)")}</label><textarea id="ch-pr" class="short" maxlength="1000"></textarea>
    <div class="form-grid2"><div><label for="ch-s">${t("Starts")}</label><input id="ch-s" type="date" required value="${mon.toISOString().slice(0,10)}"></div><div><label for="ch-e">${t("Ends")}</label><input id="ch-e" type="date" required value="${sun.toISOString().slice(0,10)}"></div></div>
    <p class="small muted">${t("If no challenge covers a week, POETIO picks one automatically from its prompt list.")}</p><p><button>${t("Create challenge")}</button></p></form>
  <div class="card"><h2>${t("Challenges")}</h2>${all.map(c=>`<div class="list-row"><div class="grow"><a class="title" href="#/challenge/${c.id}">${esc(L(c,"title"))}</a><div class="small muted">${P.fmtDate(c.starts)} – ${P.fmtDate(c.ends)} · ${tn(c.entries,"{n} answer","{n} answers")}</div></div><button class="linkish ch-del" data-id="${c.id}">${t("Delete")}</button></div>`).join("")}</div></div>`;
};
ADMIN_AFTER.challenges = () => {
  const f=$("#ch-form"); if(!f) return;
  f.onsubmit=async e=>{ e.preventDefault(); const b=$("button",f); P.busy(b,true);
    try{ const r=await api("POST","/admin/challenges",{title:$("#ch-t").value,title_ro:$("#ch-tr").value,prompt:$("#ch-p").value,prompt_ro:$("#ch-pr").value,starts:$("#ch-s").value,ends:$("#ch-e").value}); P.invalidate(); location.hash="#/challenge/"+r.id; }
    catch(err){ P.toast(err.message); P.busy(b,false); } };
  $$(".ch-del").forEach(b=>b.onclick=()=>P.confirmDo(t("Delete this challenge?"), async()=>{ await api("DELETE","/admin/challenges/"+b.dataset.id); P.invalidate(); P.route({keepScroll:true}); }));
};

ADMIN.premium = async () => {
  if(!P.isAdmin()) return `<p class="muted">${t("Admins only.")}</p>`;
  const r=await api("GET","/admin/premium");
  return `<div class="card">${r.items.map(x=>`<div class="list-row" data-q="${x.id}"><div class="grow"><a href="#/poet/${esc(x.poet)}"><b>${esc(x.name)}</b></a> <span class="small muted">@${esc(x.username)} · ${P.fmtDate(x.date)}</span>${x.message?`<div style="white-space:pre-line">${esc(x.message)}</div>`:""}</div>
    ${x.status==="pending"?`<button class="btn-sm q-yes">✓ ${t("Approve")}</button> <button class="btn-sm btn-ghost q-no">${t("Decline")}</button>`:`<span class="status ${x.status==="approved"?"open":"closed"}">${t(x.status==="approved"?"Approved":"Declined")}</span>`}</div>`).join("")||`<p class="muted">${t("No requests yet.")}</p>`}</div>`;
};
ADMIN_AFTER.premium = () => $$("[data-q]").forEach(row=>{
  const go=async approve=>{ try{ await api("PUT","/admin/premium/"+row.dataset.q,{approve}); P.route({keepScroll:true}); }catch(e){ P.toast(e.message); } };
  const y=$(".q-yes",row), n=$(".q-no",row); if(y) y.onclick=()=>go(true); if(n) n.onclick=()=>go(false);
});

ADMIN.messages = async () => {
  if(!P.isAdmin()) return `<p class="muted">${t("Admins only.")}</p>`;
  const r=await api("GET","/admin/messages");
  return `<div class="card">${r.items.map(m=>`<div class="list-row ${m.handled?"resolved":""}" data-m="${m.id}"><div class="grow"><b>${esc(m.name)}</b> ${m.email?`&lt;<a href="mailto:${esc(m.email)}">${esc(m.email)}</a>&gt;`:`<span class="small muted">${t("no e-mail")}</span>`}
    ${m.poet?` · <a href="#/poet/${esc(m.poet)}">@${esc(m.username||m.poet)}</a>`:""} <span class="small muted">· ${esc(P.fmtDateTime(m.at))}</span>
    <div style="white-space:pre-line">${esc(m.message)}</div></div><button class="btn-sm ${m.handled?"btn-ghost":""} m-tog">${m.handled?t("Reopen"):t("Mark resolved")}</button></div>`).join("")||`<p class="muted">${t("No messages yet.")}</p>`}</div>`;
};
ADMIN_AFTER.messages = () => $$("[data-m]").forEach(row=>{ $(".m-tog",row).onclick=async()=>{ try{ await api("PUT","/admin/messages/"+row.dataset.m,{handled:!row.classList.contains("resolved")}); P.route({keepScroll:true}); }catch(e){ P.toast(e.message); } }; });

ADMIN.content = async () => `<div class="cards">
  <div class="card"><h3>${t("Blog")}</h3><p class="small muted">${t("Write news and craft articles in English and Romanian.")}</p><a class="btn btn-sm" href="#/blog/new">+ ${t("New post")}</a> <a class="btn btn-sm btn-ghost" href="#/blog">${t("All posts")}</a></div>
  <div class="card"><h3>${t("Anthologies")}</h3><p class="small muted">${t("Collect poems from any poet into an anthology for the library.")}</p><a class="btn btn-sm" href="#/books/new?kind=anthology">+ ${t("New anthology")}</a> <a class="btn btn-sm btn-ghost" href="#/library?kind=anthology">${t("All anthologies")}</a></div>
  <div class="card"><h3>${t("Forum")}</h3><p class="small muted">${t("Pin, lock or delete topics directly on the forum pages.")}</p><a class="btn btn-sm btn-ghost" href="#/forum">${t("Go to forum")}</a></div></div>`;
})();
