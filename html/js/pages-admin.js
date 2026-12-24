/* POETIO pages: Premium, statistics, administration */
(function(){
"use strict";
const {pages, api, t, tn, L, esc, enc, $, $$} = P;

/* ---------- Premium membership requests ---------- */
pages.premium = async () => {
  const status = P.ME ? await api("GET","/premium?status=1") : null;
  const request = status?.request;
  let title = t("Free Premium");
  let message = t("You become a Premium member once an administrator approves your request.");
  let action = "";
  if(!status) {
    action = `<a class="btn" href="${P.loginLink("/premium")}">${t("Sign in to continue")}</a>`;
  } else if(status.premium) {
    title = t("You are a Premium Member.");
    message = "";
  } else if(request?.status==="pending") {
    message = t("Your request from {date} is awaiting approval from an administrator.",{date:P.fmtDate(request.date)});
  } else {
    const retry = request?.status==="denied";
    if(retry) message = t("Your previous request was not approved.");
    action = `<form id="prem-form"><button type="submit">${t(retry?"Send a new request":"Send request")}</button></form>`;
  }
  return `<section class="prem-page" id="prem-request" aria-labelledby="prem-title">
    <div class="prem-star" aria-hidden="true">★</div>
    <h1 id="prem-title">${title}</h1>
    ${!P.ME?`<p>${t("Sign in to request Premium from the POETIO team.")}</p>`:""}
    <ul class="prem-benefits">
      <li><a href="/poet/me#profile-cover">${P.lang==='ro'?'Copertă personalizată pe profil':'Custom profile cover'}</a></li>
      <li><a href="/my/poems">${P.lang==='ro'?'Imagini, YouTube și o poezie la alegere în rotația autorilor de pe prima pagină':'Images, YouTube and one selected poem in the homepage rotation'}</a></li>
      <li>${P.lang==='ro'?'Lectură fără mesaje sponsorizate':'No sponsored messages while reading'}</li>
      <li><a href="/poetry/contests">${P.lang==='ro'?'Organizează și jurizează concursuri de poezie.':'Host and judge poetry contests.'}</a></li>
      ${["Publish as many books as you like. A standard account includes one book.","Poem statistics: views, likes and comments for every poem.","Poem analysis: syllables per line, rhyme scheme and likely form.","Turn comments on your poems on or off.","The ★ Premium badge next to your name."].map(label=>`<li>${t(label)}</li>`).join("")}
    </ul>
    ${message?`<p>${message}</p>`:""}
    ${action}
    ${status?.premium?`<p><a href="#/stats">${t("Statistics")}</a> · <a href="#/tools/analysis">${t("Poem Analysis")}</a></p>`:""}
    <p class="prem-terms">${t("Premium can be withdrawn if the rules are broken.")} <a href="#/terms">${t("Terms of Use")}</a></p>
    ${P.isAdmin()?`<p><a href="#/admin/premium">${t("Review Premium requests")}</a></p>`:""}
  </section>`;
};
pages.premium.after = () => {
  const form=$("#prem-form");
  if(!form) return;
  form.onsubmit=async e=>{
    e.preventDefault();
    const button=$("button",form);
    if(button.disabled) return;
    P.busy(button,true);
    try {
      await api("POST","/premium/request",{message:""});
      if(!form.isConnected) return;
      P.toast(t("Request sent!"));
      P.route();
    } catch(err) {
      if(!form.isConnected) return;
      if(err.status===409) return P.route();
      P.toast(err.message);
      P.busy(button,false);
    }
  };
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
const ADMIN_TABS = [["overview","Overview"],["accesses","Access log",true],["users","Users",true],["poems","Poems"],["comments","Comments"],["reports","Reports"],["contests","Contests",true],["challenges","Challenges"],["premium","Premium requests",true],["messages","Messages",true],["content","Blog & anthologies"]];
const adminNav = active => `<div class="tabs">${ADMIN_TABS.filter(x=>!x[2]||P.isAdmin()).map(([k,l])=>`<a href="#/admin/${k}" class="${active===k?"active":""}">${k==="accesses"?accessLabel("Accesări","Access log"):t(l)}</a>`).join("")}</div>`;
pages.admin = async (params, tab="overview", arg) => {
  if(!P.ME) return P.needLogin(["users","accesses"].includes(tab)?"/admin/"+tab:"/admin");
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
  return `<p><a href="/sponsors">${P.lang==='ro'?'Moderează mesajele sponsorizate':'Review sponsored messages'}</a></p><div class="stat-row">${box("Members",c.members,"#/admin/users")}${box("Premium",c.premium,"#/admin/users")}${box("Poems",c.poems,"#/admin/poems")}${box("Comments",c.comments,"#/admin/comments")}${box("Forum topics",c.threads,"#/forum")}${box("Books",c.books,"#/library")}${box("Blog posts",c.posts,"#/blog")}</div>
  <div class="stat-row mt">${box("Open reports",c.reports,"#/admin/reports")}${box("Premium requests",c.premiumRequests,"#/admin/premium")}${P.isAdmin()?box("Messages",c.messages,"#/admin/messages"):""}${box("Sign-ups (7 days)",c.signups7,"#/admin/users")}${box("New poems (7 days)",c.poems7,"#/admin/poems")}${box("Suspended",c.banned,"#/admin/users")}</div>${accessPanel()}`;
};

const accessLabel=(ro,en)=>P.lang==="ro"?ro:en;
function accessPanel(){
  if(!P.isAdmin()) return "";
  const tr=accessLabel, hint=tr("IP, pagină, membru, poet sau titlu","IP, page, member, poet or title");
  return `<section class="card access-log" aria-labelledby="access-heading">
    <div class="access-line">
      <h2 id="access-heading">${tr("Jurnal de accesări","Access log")}</h2>
      <button type="button" class="btn-ghost btn-sm" data-refresh>${tr("Actualizează","Refresh")}</button>
    </div>
    <p class="small muted">${tr("Ultimele 14 zile · Fără administratori și roboți identificați · Ora României · Locație aproximativă după IP","Last 14 days · Excludes administrators and detected bots · Bucharest time · Approximate location by IP")} · <a href="https://db-ip.com" rel="noopener noreferrer" target="_blank">IP Geolocation by DB-IP</a></p>
    <form class="access-filter" autocomplete="off">
      <input type="search" maxlength="120" aria-label="${hint}" placeholder="${hint}" />
      <select aria-label="${tr("Tip vizitator","Visitor type")}">
        <option value="">${tr("Toate accesările","All visits")}</option>
        <option value="member">${tr("Membri","Members")}</option>
        <option value="guest">${tr("Vizitatori","Guests")}</option>
      </select>
      <button>${tr("Caută","Search")}</button>
      <button type="reset" class="btn-ghost">${tr("Resetează","Reset")}</button>
    </form>
    <div class="access-line" data-pager></div>
    <div data-results></div>
  </section>`;
}

function loadAccessPanel(){
  const root=$(".access-log");
  if(!root || !P.isAdmin()) return;
  const tr=accessLabel, locale=P.lang==="ro"?"ro-RO":"en-GB";
  const dates=new Intl.DateTimeFormat(locale,{timeZone:"Europe/Bucharest",dateStyle:"short"});
  const times=new Intl.DateTimeFormat(locale,{timeZone:"Europe/Bucharest",timeStyle:"medium",hourCycle:"h23"});
  const countries=Intl.DisplayNames ? new Intl.DisplayNames([locale],{type:"region"}) : null;
  const form=$("form",root), input=$("input",form), select=$("select",form);
  const pager=$("[data-pager]",root), result=$("[data-results]",root);
  const headers=["IP",tr("Locație","Location"),tr("Data și ora","Date and time"),tr("Pagina accesată","Page visited"),tr("Membru","Member"),"Poet",tr("Titlu poem","Poem title")];
  const renderRow=row=>{
    const loc=row.location, code=loc?.country;
    const country=/^[A-Z]{2}$/.test(code) ? countries?.of(code) || code : "";
    const place=[loc?.city || loc?.region,country].filter(Boolean).join(", ");
    const href=esc(row.page)+(["ro","en"].includes(row.lang)?"?lang="+row.lang:"");
    const cells=[
      `<bdi>${esc(row.ip)}</bdi>`,
      place ? esc(place) : `<span class="muted">${tr("Necunoscută","Unknown")}</span>`,
      `<time datetime="${new Date(row.at).toISOString()}">${dates.format(row.at)} <strong>${times.format(row.at)}</strong></time>`,
      `<a href="${href}">${esc(decodeURIComponent(row.page))}</a>`,
      row.member ? `<a href="/poet/${enc(row.member)}">${esc(row.name)}</a>` : `<span class="muted">${tr("Vizitator","Guest")}</span>`,
      row.poet ? `<a href="/poet/${enc(row.poet)}">${esc(row.poetName)}</a>` : "—",
      row.title ? `<a href="${href}">${esc(row.title)}</a>` : "—"
    ];
    return `<tr>${cells.map((v,i)=>`<td data-label="${headers[i]}"><div>${v}</div></td>`).join("")}</tr>`;
  };
  let request=0, filters={};
  async function load(page=1){
    const id=++request;
    if(page===1 && !filters.snapshot) filters={q:input.value,kind:select.value};
    pager.innerHTML=`<span role="status">${t("Loading…")}</span>`;
    result.setAttribute("aria-busy","true");
    try {
      const data=await api("POST","/admin/accesses",{...filters,page});
      if(id!==request || !root.isConnected || !P.isAdmin()) return;
      filters.snapshot=data.snapshot;
      const start=(data.page-1)*data.size;
      pager.innerHTML=`<span role="status">${data.total?`${start+1}–${start+data.rows.length} / ${data.total.toLocaleString(locale)}`:tr("Nicio accesare găsită","No visits found")}</span>
        <div><button class="btn-sm btn-ghost" data-prev ${data.page<=1?"disabled":""}>${tr("Înapoi","Previous")}</button>
        <button class="btn-sm btn-ghost" data-next ${start+data.size>=data.total?"disabled":""}>${tr("Înainte","Next")}</button></div>`;
      $("[data-prev]",pager).onclick=()=>load(data.page-1);
      $("[data-next]",pager).onclick=()=>load(data.page+1);
      result.innerHTML=data.total?`<table aria-labelledby="access-heading"><thead><tr>${headers.map(h=>`<th scope="col">${h}</th>`).join("")}</tr></thead>
        <tbody>${data.rows.map(renderRow).join("")}</tbody></table>`:"";
    } catch(e) {
      if(id!==request || !root.isConnected) return;
      result.innerHTML="";
      pager.innerHTML=`<span role="alert">${esc(e.message)}</span>`;
    } finally { if(id===request) result.removeAttribute("aria-busy"); }
  }
  const refresh=()=>{ filters={}; load(); };
  form.onsubmit=e=>{ e.preventDefault(); refresh(); };
  select.onchange=refresh;
  form.onreset=e=>{ e.preventDefault(); input.value=select.value=""; refresh(); };
  $("[data-refresh]",root).onclick=refresh;
  refresh();
}
ADMIN.accesses=async()=>P.isAdmin()?accessPanel():P.notFound();
ADMIN_AFTER.overview=ADMIN_AFTER.accesses=loadAccessPanel;


function accountListUrl(q, sample=false){
  const search=new URLSearchParams();
  if(q) search.set("q",q);
  if(sample) search.set("scope","sample");
  return "/admin/users"+(search.size?"?"+search:"");
}
function accountUrl(id, q, remove=false){
  const search=new URLSearchParams();
  if(q) search.set("q",q);
  if(remove) search.set("action","delete");
  return "/admin/users/"+enc(id)+(search.size?"?"+search:"");
}
async function accountEditor(id, q, remove){
  const u=await api("GET","/admin/users/"+enc(id));
  const back=esc(accountListUrl(q)), label=esc(u.name);
  const fields=remove?`
    <div class="account-warning">
      <strong>${t("This permanently deletes the account and its content.")}</strong>
      <dl>${[["poems","Poems"],["books","Books"],["topics","Forum topics"],["posts","Blog posts"]].map(([key,title])=>
        `<div><dt>${t(title)}</dt><dd>${u.counts[key]}</dd></div>`).join("")}</dl>
      <p>${t("The profile, comments, replies and likes will be removed. Discussions on deleted content will also disappear. This cannot be undone.")}</p>
    </div>
    <p>${t("For a temporary restriction, use the Suspended checkbox in the user list.")}</p>
    <label for="confirm-user">${t("Type {username} to confirm.",{username:P.html("<strong>"+esc(u.username)+"</strong>")})}</label>
    <input id="confirm-user" required maxlength="24" autocomplete="off" autocapitalize="off" spellcheck="false">
    <label for="confirm-admin">${t("Your administrator password")}</label>
    <input id="confirm-admin" type="password" maxlength="200" required autocomplete="current-password">`
    :`<div id="member-photo" class="member-photo">
      <div class="member-photo-preview">${P.avatar(u.name,"avatar-lg",u.photo)}</div>
      <div class="member-photo-tools">
        <strong>${t("Profile photo")}</strong>
        <div class="small muted" id="photo-hint">${t("JPG, PNG or WebP up to 20 MB.")}</div>
        <input type="file" id="member-file" accept="image/jpeg,image/png,image/webp" hidden aria-label="${esc(t("Choose a photo"))}">
        <div class="member-photo-options">
          <button type="button" class="btn-ghost btn-sm" id="member-choose" aria-describedby="photo-hint">${t(u.hasPhoto?"Change photo":"Add a photo")}</button>
          <button type="button" class="linkish" id="member-revert" hidden>${t("Discard photo selection")}</button>
        </div>
        <div class="small" role="status" id="member-photo-status">${u.hasPhoto&&!u.photo?t("The current photo is hidden while this account is suspended."):""}</div>
      </div>
    </div>
    <label for="account-pen">${t("Pen name")}</label>
    <input id="account-pen" required minlength="2" maxlength="40" value="${label}">
    <label for="account-country">${t("Country")}</label>
    <select id="account-country">${P.countryOptions(u.country)}</select>
    <label for="account-bio">${t("Short bio")}</label>
    <textarea id="account-bio" class="short" maxlength="300" rows="5">${esc(u.bio)}</textarea>`;
  return `<section class="account-editor">
    <a href="${back}">← ${t("Users")}</a>
    <h2>${t(remove?"Delete account":"Edit account")}</h2>
    <div class="account-heading"><strong>${label}</strong> <span class="muted">@${esc(u.username)}</span>
      <a href="/poet/${enc(id)}">${t("View profile")}</a></div>
    <form id="account-editor" data-revision="${esc(u.revision)}" data-username="${esc(u.username)}">
      ${fields}
      <p class="bad" role="alert" hidden></p>
      <div class="account-buttons">
        <button type="submit" class="${remove?"btn-danger":""}">${t(remove?"Permanently delete account":"Save Changes")}</button>
        <a class="btn btn-ghost" href="${back}">${t("Cancel")}</a>
      </div>
    </form>
    ${remove?"":`<a class="account-delete" href="${esc(accountUrl(id,q,true))}">${t("Delete account")}</a>`}
  </section>`;
}
function bindMemberPhoto(form,submit){
  const input=$("#member-file",form), choose=$("#member-choose",form), revert=$("#member-revert",form);
  const preview=$(".member-photo-preview",form), status=$("#member-photo-status",form);
  const original=preview.innerHTML, initial=status.textContent;
  let photo;
  function reset(){
    photo=undefined;
    preview.innerHTML=original;
    status.textContent=initial;
    status.classList.remove("bad");
    revert.hidden=true;
    input.value="";
  }
  function busy(value){
    choose.disabled=input.disabled=revert.disabled=value;
    P.busy(submit,value);
  }
  choose.onclick=()=>input.click();
  revert.onclick=()=>{ reset(); choose.focus(); };
  input.onchange=async()=>{
    const file=input.files[0];
    if(!file) return;
    reset();
    busy(true);
    status.textContent=t("Preparing photo…");
    try{
      photo=await P.shrinkPhoto(file);
      preview.innerHTML=P.avatar("","avatar-lg",photo);
      revert.hidden=false;
      status.textContent=t("Preview only. Save changes to update the photo.");
    }catch(err){
      status.classList.add("bad");
      status.textContent=err.message;
    }finally{
      busy(false);
    }
  };
  return {get data(){return photo;},busy};
}
function bindAccountEditor(params,id){
  const form=$("#account-editor");
  if(!form) return;
  const remove=params.get("action")==="delete", button=$("button[type=submit]",form), alert=$("[role=alert]",form);
  const picker=remove?null:bindMemberPhoto(form,button);
  const busy=value=>picker?picker.busy(value):P.busy(button,value);
  const error=message=>{ alert.textContent=message; alert.hidden=false; };
  form.onsubmit=async e=>{
    e.preventDefault();
    if(button.disabled) return;
    if(remove && $("#confirm-user",form).value!==form.dataset.username){
      error(P.tText("Type the exact username to confirm deletion."));
      $("#confirm-user",form).focus();
      return;
    }
    const body=remove?{confirmUsername:$("#confirm-user",form).value,current:$("#confirm-admin",form).value}
      :{name:$("#account-pen",form).value,country:$("#account-country",form).value,bio:$("#account-bio",form).value};
    if(picker?.data) body.photo=picker.data;
    body.revision=form.dataset.revision;
    if(remove) $("#confirm-admin",form).value="";
    alert.hidden=true;
    busy(true);
    try {
      await api(remove?"DELETE":"PUT","/admin/users/"+enc(id)+(remove?"":"/profile"),body);
      P.invalidate();
      if(!form.isConnected) return;
      P.toast(t(remove?"Account deleted.":"Profile updated."));
      P.go(accountListUrl(params.get("q")));
    }catch(err){
      error(err.message);
      busy(false);
    }
  };
}
ADMIN.users = async (params,id) => {
  if(!P.isAdmin()) return `<p class="muted">${t("Admins only.")}</p>`;
  const q=params.get("q")||"", sample=params.get("scope")==="sample";
  if(id) return accountEditor(id,q,params.get("action")==="delete");
  const r=await api("GET","/admin/users?scope="+(sample?"sample":"registered")+"&q="+enc(q));
  const search=`<form id="u-search" class="filters">
    <input id="u-q" type="search" value="${esc(q)}" placeholder="${esc(t("Search by username or pen name"))}" aria-label="${esc(t("Search by username or pen name"))}">
    <select id="u-scope" aria-label="${esc(t("Account type"))}">
      <option value="registered">${t("Registered members")}</option><option value="sample" ${sample?"selected":""}>${t("Sample accounts")}</option>
    </select><button>${t("Search")}</button></form>`;
  if(!r.items.length) return search+`<p class="muted">${t("No matching accounts.")}</p>`;
  return search+`<div class="account-table"><table class="data"><thead><tr>
    ${["Member","Joined","Poems","Role","Premium","Suspended","Actions"].map(k=>`<th scope="col">${t(k)}</th>`).join("")}
    </tr></thead><tbody>${r.items.map(u=>`<tr data-u="${esc(u.id)}">
    <td><div class="account-person">${u.username?P.avatar(u.name,"",u.photoUrl):""}
      <div><a href="/poet/${enc(u.id)}"><strong>${esc(u.name)}</strong></a><div class="small muted">${u.username?"@"+esc(u.username):t("sample account")}</div></div></div></td>
    <td data-label="${t("Joined")}">${P.fmtDate(u.joined)}</td><td data-label="${t("Poems")}">${u.poems}</td>
    <td data-label="${t("Role")}"><select class="u-role" aria-label="${esc(t("Role"))}" ${u.id===P.ME.id||u.protectedOwner?"disabled":""}>${["member","editor","admin"].map(x=>`<option value="${x}" ${u.role===x?"selected":""}>${t(x[0].toUpperCase()+x.slice(1))}</option>`).join("")}</select></td>
    <td data-label="Premium"><input type="checkbox" class="u-prem" ${u.protectedOwner?"disabled":""} ${u.premium?"checked":""} aria-label="Premium"></td>
    <td data-label="${t("Suspended")}"><input type="checkbox" class="u-ban" ${u.banned?"checked":""} aria-label="${esc(t("Suspended"))}" ${u.id===P.ME.id||u.protectedOwner?"disabled":""}></td>
    <td><div class="account-actions">
      ${u.canManage?`<a class="btn btn-sm u-edit" href="${esc(accountUrl(u.id,q))}">${t("Edit")}</a>
        <a class="u-delete account-delete" href="${esc(accountUrl(u.id,q,true))}">${t("Delete")}</a>`:""}
      ${u.id===P.ME.id?`<a class="btn btn-sm" href="/account">${t("Account")}</a>`:""}
      ${u.canResetPassword?`<button class="linkish u-pw">${t("Reset password")}</button>`:""}
      ${u.canManage?`<a class="u-set-photo" href="${esc(accountUrl(u.id,q))}#member-photo">${t(u.photo?"Change photo":"Add a photo")}</a>`:""}
      ${u.photo&&!u.protectedOwner?`<button class="linkish u-photo">${t("Remove photo")}</button>`:""}
    </div></td></tr>`).join("")}</tbody></table></div>`;
};
ADMIN_AFTER.users = (params,id) => {
  if(id) return bindAccountEditor(params,id);
  const f=$("#u-search"); if(!f) return;
  f.onsubmit=e=>{ e.preventDefault(); P.go(accountListUrl($("#u-q").value.trim(),$("#u-scope").value==="sample")); };
  $("#u-scope").onchange=()=>f.requestSubmit();
  $$("tr[data-u]").forEach(tr=>{
    const save=async(body,el)=>{ try{ await api("PUT","/admin/users/"+enc(tr.dataset.u),body); P.toast(t("Saved")); if("role" in body) P.route({keepScroll:true}); }catch(e){ P.toast(e.message); P.route({keepScroll:true}); } };
    $(".u-role",tr).onchange=e=>save({role:e.target.value});
    $(".u-prem",tr).onchange=e=>save({premium:e.target.checked});
    const ph=$(".u-photo",tr);
    if(ph) ph.onclick=()=>P.confirmDo(t("Remove this member's profile photo?"), async()=>{ await api("PUT","/admin/users/"+enc(tr.dataset.u),{removePhoto:true}); P.toast(t("Photo removed")); P.route({keepScroll:true}); });
    const pw=$(".u-pw",tr);
    if(pw) pw.onclick=()=>P.confirmDo(t("Give this member a new temporary password? They will be signed out everywhere."), async()=>{
      const r=await api("POST","/admin/users/"+enc(tr.dataset.u)+"/password");
      await P.askDialog({title:P.tText("Temporary password (send it to the member; they can change it in their account):"), input:true, value:r.password, confirmLabel:P.tText("Done")}); });
    $(".u-ban",tr).onchange=async e=>{ if(e.target.checked && !(await P.confirmDialog(t("Suspend this account? They will be signed out and cannot post.")))){ e.target.checked=false; return; } save({banned:e.target.checked}); };
  });
};

ADMIN.poems = async (params) => {
  const q=params.get("q")||"", feat=params.get("featured")||"";
  const r=await api("GET",`/admin/poems?q=${enc(q)}${feat?"&featured=1":""}`);
  return `<form id="p-search" class="filters"><input id="p-q" type="search" value="${esc(q)}" placeholder="${esc(t("Search poems"))}"><label class="inline"><input type="checkbox" id="p-feat" ${feat?"checked":""}> ${t("Recommended only")}</label><button>${t("Search")}</button></form>
  <div class="card table-wrap"><table class="data"><thead><tr><th>${t("Poem")}</th><th>${t("Poet")}</th><th>${t("Published")}</th><th class="num">♥</th><th>${t("Recommended")}</th><th></th></tr></thead><tbody>
  ${r.items.map(p=>`<tr data-p="${esc(p.id)}"><td><a href="#/poem/${esc(p.id)}">${esc(p.title)}</a></td><td>${esc(p.poet_name)}</td><td>${P.fmtDate(p.date)}</td><td class="num">${p.likes}</td><td>${p.poet_sample?P.sampleBadge(true):p.famous?t("Classic"):`<input type="checkbox" class="p-feat" ${p.featured?"checked":""} aria-label="${esc(t("Recommended"))}">`}</td><td><button class="linkish p-del">${t("Delete")}</button></td></tr>`).join("")}</tbody></table>
  <p class="small muted">${tn(r.total,"{n} poem","{n} poems")}</p></div>`;
};
ADMIN_AFTER.poems = () => {
  const f=$("#p-search"); if(!f) return;
  f.onsubmit=e=>{ e.preventDefault(); location.hash=`#/admin/poems?q=${enc($("#p-q").value.trim())}${$("#p-feat").checked?"&featured=1":""}`; };
  $$("tr[data-p]").forEach(tr=>{
    const checkbox=$(".p-feat",tr);
    if(checkbox) checkbox.onchange=async ()=>{
      checkbox.disabled=true;
      try{ await api("PUT","/admin/poems/"+enc(tr.dataset.p),{featured:checkbox.checked}); P.invalidate(); P.toast(t("Saved")); }
      catch(err){ checkbox.checked=!checkbox.checked; P.toast(err.message); }
      finally{ checkbox.disabled=false; }
    };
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
